/* Tuition Desk – smart whiteboard.
   Three stacked canvases: background (paper / PDF page / image), ink, and a
   scratch layer for live previews. Each page keeps its own vector items so
   undo/redo and export stay crisp. Boards autosave per student in IndexedDB. */
const Board = (() => {
  const W = 1920, H = 1080;
  const COLORS = ['#111827', '#1d4ed8', '#dc2626', '#16a34a', '#ea580c', '#7c3aed', '#ffffff'];
  const TEXT_SIZE = { 2: 30, 4: 42, 8: 60, 16: 84 };
  let bg, ink, tmp, bgX, inkX, tmpX, stage;
  let pages = [], cur = 0, owner = 'general', ownerLabel = 'General board';
  let tool = 'pen', color = COLORS[0], size = 4;
  let drawing = null, saveTimer = null;
  const imgCache = new Map();

  /* ---------- IndexedDB (autosave) ---------- */
  const DB = (() => {
    let dbp;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(window.TD_DEMO ? 'td-demo-boards' : 'td-boards', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('boards');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => {
      const t = db.transaction('boards', mode); const req = fn(t.objectStore('boards'));
      t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); }); };
    return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)) };
  })();

  const newPage = (bgType) => ({ bg: bgType || (pages[cur] && pages[cur].bg) || 'plain', img: null, items: [], undo: [], redo: [] });
  const page = () => pages[cur];

  /* ---------- drawing helpers ---------- */
  function drawBg(ctx, p) {
    const dark = p.bg === 'dark' || p.bg === 'green';
    ctx.fillStyle = p.bg === 'dark' ? '#1f2a2e' : p.bg === 'green' ? '#23473a' : '#ffffff';
    ctx.fillRect(0, 0, W, H);
    if (p.bg === 'ruled') {
      ctx.strokeStyle = '#c7d7f0'; ctx.lineWidth = 2;
      for (let y = 120; y < H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = '#f2a7a7'; ctx.beginPath(); ctx.moveTo(150, 0); ctx.lineTo(150, H); ctx.stroke();
    } else if (p.bg === 'grid') {
      for (let x = 0; x <= W; x += 40) { ctx.strokeStyle = x % 200 ? '#e6edf5' : '#c5d3e3'; ctx.lineWidth = x % 200 ? 1 : 2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y <= H; y += 40) { ctx.strokeStyle = y % 200 ? '#e6edf5' : '#c5d3e3'; ctx.lineWidth = y % 200 ? 1 : 2; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    }
    if (p.img) {
      const im = imgCache.get(p.img);
      if (im && im.complete) {
        const s = Math.min(W / im.width, H / im.height), w = im.width * s, h = im.height * s;
        if (!dark) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
        ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
      } else {
        const n = new Image(); n.onload = () => render(); n.src = p.img; imgCache.set(p.img, n);
      }
    }
  }

  function pathStroke(ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 1) { ctx.lineTo(pts[0][0] + 0.1, pts[0][1]); }
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    if (pts.length > 1) { const l = pts[pts.length - 1]; ctx.lineTo(l[0], l[1]); }
    ctx.stroke();
  }

  function drawItem(ctx, it) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = it.c; ctx.fillStyle = it.c; ctx.lineWidth = it.w;
    if (it.t === 'stroke') {
      if (it.mode === 'erase') { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; }
      if (it.mode === 'hl') { ctx.globalAlpha = 0.35; ctx.lineCap = 'butt'; }
      pathStroke(ctx, it.pts);
    } else if (it.t === 'line' || it.t === 'arrow') {
      ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke();
      if (it.t === 'arrow') {
        const a = Math.atan2(it.y2 - it.y1, it.x2 - it.x1), L = 18 + it.w * 3;
        ctx.beginPath(); ctx.moveTo(it.x2, it.y2);
        ctx.lineTo(it.x2 - L * Math.cos(a - 0.45), it.y2 - L * Math.sin(a - 0.45));
        ctx.lineTo(it.x2 - L * Math.cos(a + 0.45), it.y2 - L * Math.sin(a + 0.45));
        ctx.closePath(); ctx.fill();
      }
    } else if (it.t === 'rect') {
      ctx.strokeRect(Math.min(it.x1, it.x2), Math.min(it.y1, it.y2), Math.abs(it.x2 - it.x1), Math.abs(it.y2 - it.y1));
    } else if (it.t === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse((it.x1 + it.x2) / 2, (it.y1 + it.y2) / 2, Math.abs(it.x2 - it.x1) / 2 || 1, Math.abs(it.y2 - it.y1) / 2 || 1, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (it.t === 'text') {
      ctx.font = `${it.bold ? '700' : '500'} ${it.size}px ${it.hand ? 'Caveat, cursive' : 'Inter, sans-serif'}`;
      ctx.textBaseline = 'top';
      it.text.split('\n').forEach((ln, i) => ctx.fillText(ln, it.x, it.y + i * it.size * 1.3));
    }
    ctx.restore();
  }

  function render() {
    if (!bgX) return;
    const p = page();
    drawBg(bgX, p);
    inkX.clearRect(0, 0, W, H);
    p.items.forEach(it => drawItem(inkX, it));
    tmpX.clearRect(0, 0, W, H);
    document.getElementById('pInfo').textContent = `${cur + 1} / ${pages.length}`;
    document.getElementById('ppInfo').textContent = `${cur + 1} / ${pages.length}`;
    document.getElementById('bgSel').value = p.bg;
  }

  function commit(item) {
    const p = page();
    p.undo.push(p.items.slice()); if (p.undo.length > 100) p.undo.shift();
    p.redo = [];
    p.items.push(item);
    render(); scheduleSave();
  }

  /* ---------- pointer input ---------- */
  function pos(e) {
    const r = tmp.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) * W / r.width), Math.round((e.clientY - r.top) * H / r.height)];
  }

  function down(e) {
    if (e.button === 2) return;
    const [x, y] = pos(e);
    if (tool === 'text') { e.preventDefault(); openText(e, x, y); return; }
    if (tool === 'laser') { moveLaser(e); return; }
    tmp.setPointerCapture(e.pointerId);
    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      drawing = { t: 'stroke', mode: tool === 'pen' ? 'pen' : tool === 'highlighter' ? 'hl' : 'erase',
        c: color, w: tool === 'highlighter' ? size * 6 : tool === 'eraser' ? size * 8 : size, pts: [[x, y]] };
    } else {
      drawing = { t: tool, c: color, w: size, x1: x, y1: y, x2: x, y2: y };
    }
    preview();
  }

  function move(e) {
    if (tool === 'laser') { moveLaser(e); return; }
    if (!drawing) return;
    const [x, y] = pos(e);
    if (drawing.t === 'stroke') {
      const l = drawing.pts[drawing.pts.length - 1];
      if (Math.abs(l[0] - x) + Math.abs(l[1] - y) < 2) return;
      drawing.pts.push([x, y]);
    } else {
      drawing.x2 = x; drawing.y2 = y;
      if (e.shiftKey && (drawing.t === 'rect' || drawing.t === 'ellipse')) {
        const d = Math.max(Math.abs(x - drawing.x1), Math.abs(y - drawing.y1));
        drawing.x2 = drawing.x1 + Math.sign(x - drawing.x1) * d; drawing.y2 = drawing.y1 + Math.sign(y - drawing.y1) * d;
      }
    }
    preview();
  }

  function up() {
    if (!drawing) return;
    const d = drawing; drawing = null;
    tmpX.clearRect(0, 0, W, H);
    if (d.t !== 'stroke' && Math.abs(d.x2 - d.x1) + Math.abs(d.y2 - d.y1) < 4) { render(); return; }
    commit(d);
  }

  function preview() {
    tmpX.clearRect(0, 0, W, H);
    if (!drawing) return;
    if (drawing.mode === 'erase') {
      // erase live on the ink layer, final render redraws from items
      inkX.clearRect(0, 0, W, H); page().items.forEach(it => drawItem(inkX, it)); drawItem(inkX, drawing);
      tmpX.save(); tmpX.strokeStyle = '#9ca3af'; tmpX.lineWidth = 2; const l = drawing.pts[drawing.pts.length - 1];
      tmpX.beginPath(); tmpX.arc(l[0], l[1], drawing.w / 2, 0, Math.PI * 2); tmpX.stroke(); tmpX.restore();
    } else drawItem(tmpX, drawing);
  }

  let laserHide, laser = { on: false }, media = null;
  function moveLaser(e) {
    const dot = document.getElementById('laserDot');
    const r = stage.getBoundingClientRect();
    dot.style.left = (e.clientX - r.left) + 'px'; dot.style.top = (e.clientY - r.top) + 'px';
    dot.classList.remove('hidden');
    const tr = tmp.getBoundingClientRect(); laser = { x: (e.clientX - tr.left) * W / tr.width, y: (e.clientY - tr.top) * H / tr.height, on: true };
    clearTimeout(laserHide); laserHide = setTimeout(() => { dot.classList.add('hidden'); laser.on = false; }, 2500);
  }

  function openText(e, x, y) {
    const r = stage.getBoundingClientRect(), tr = tmp.getBoundingClientRect();
    const ta = document.createElement('textarea');
    const fs = TEXT_SIZE[size] || 42, scale = tr.width / W;
    ta.className = 'text-input';
    ta.style.left = (e.clientX - r.left) + 'px'; ta.style.top = (e.clientY - r.top) + 'px';
    ta.style.fontSize = (fs * scale) + 'px'; ta.style.color = color === '#ffffff' ? '#111' : color;
    ta.placeholder = 'Type… (click outside to place)';
    stage.appendChild(ta); setTimeout(() => ta.focus(), 0);
    const done = () => {
      const text = ta.value.replace(/\s+$/, ''); ta.remove();
      if (text) commit({ t: 'text', c: color, size: fs, x, y, text });
    };
    ta.addEventListener('blur', done, { once: true });
    ta.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ta.value = ''; ta.blur(); } if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) ta.blur(); });
  }

  /* ---------- pages ---------- */
  function go(i) { cur = Math.max(0, Math.min(pages.length - 1, i)); render(); scheduleSave(); }
  function addPage(p, replaceIfEmpty) {
    const cp = page();
    if (replaceIfEmpty && cp && !cp.items.length && !cp.img) { pages[cur] = p; }
    else { pages.splice(cur + 1, 0, p); cur++; }
    render(); scheduleSave();
  }
  function isEmpty() { return pages.length === 1 && !pages[0].items.length && !pages[0].img; }

  /* ---------- files ---------- */
  async function openPdf(file) {
    if (!window.pdfjsLib) { toast('PDF viewer could not load – check internet.'); return; }
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    toast('Opening ' + file.name + '…');
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const c = document.createElement('canvas'), cx = c.getContext('2d');
    let first = true;
    for (let n = 1; n <= pdf.numPages; n++) {
      const pg = await pdf.getPage(n);
      const v0 = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: Math.min(W / v0.width, H / v0.height) * 1.25 });
      c.width = vp.width; c.height = vp.height;
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: cx, viewport: vp }).promise;
      const p = newPage('plain'); p.img = c.toDataURL('image/jpeg', 0.85);
      addPage(p, first); first = false;
      document.getElementById('pInfo').textContent = `Loading ${n}/${pdf.numPages}`;
    }
    toast(`${pdf.numPages} page(s) added – write on them like a board.`);
  }

  function openImage(file) {
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => { // downscale big photos so autosave stays small
        const s = Math.min(1, 2400 / Math.max(im.width, im.height));
        const c = document.createElement('canvas'); c.width = im.width * s; c.height = im.height * s;
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const p = newPage('plain'); p.img = c.toDataURL('image/jpeg', 0.88); addPage(p, true);
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  /* ---------- media ---------- */
  function ytId(u) {
    const m = String(u).match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/); return m ? m[1] : null;
  }
  /* YouTube IFrame API – lets the student's screen play the same video in sync */
  let ytP = null;
  function ytApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    return ytP || (ytP = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev && prev(); res(window.YT); };
      const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = () => { ytP = null; rej(); };
      document.head.appendChild(sc); setTimeout(() => { if (!(window.YT && window.YT.Player)) { ytP = null; rej(); } }, 10000);
    }));
  }
  function ytState(m) {
    const p = m && m.player; if (!p || !p.getPlayerState) return m ? { id: m.id, state: -1, time: 0, rate: 1 } : null;
    return { id: m.id, state: p.getPlayerState(), time: p.getCurrentTime ? p.getCurrentTime() : 0, rate: p.getPlaybackRate ? p.getPlaybackRate() : 1 };
  }
  function ytEmit(m, periodic) { if (media !== m) return; const st = ytState(m); if (periodic && st.state !== 1) return; document.dispatchEvent(new CustomEvent('board-yt', { detail: st })); }
  function playMedia({ url, file, stream, title }) {
    if (media && media.tick) clearInterval(media.tick);
    try { media && media.player && media.player.destroy(); } catch (e) {}
    const body = document.getElementById('mediaBody'); body.innerHTML = '';
    if (stream) {
      const v = document.createElement('video'); v.controls = false; v.autoplay = true; v.muted = true; v.playsInline = true; v.srcObject = stream;
      body.appendChild(v); v.play().catch(() => {}); document.getElementById('mediaTitle').textContent = title || 'Video'; media = { kind: 'video', el: v };
    } else if (file) {
      const v = document.createElement('video'); v.controls = true; v.autoplay = true; v.src = URL.createObjectURL(file);
      body.appendChild(v); document.getElementById('mediaTitle').textContent = file.name; media = { kind: 'video', el: v };
    } else {
      const id = ytId(url);
      if (!id) { toast('That does not look like a YouTube link.'); return false; }
      const start = +(String(url).match(/[?&]t=(\d+)/) || [])[1] || 0;
      const holder = document.createElement('div'); holder.id = 'ytHolder'; body.appendChild(holder);
      document.getElementById('mediaTitle').textContent = 'YouTube';
      media = { kind: 'youtube', id, player: null };
      const m = media;
      ytApi().then(YT => {
        if (media !== m) return;
        m.player = new YT.Player('ytHolder', { videoId: id, playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1, start },
          events: { onStateChange: () => ytEmit(m), onReady: () => ytEmit(m), onPlaybackRateChange: () => ytEmit(m) } });
        m.el = null; clearInterval(m.tick); m.tick = setInterval(() => ytEmit(m, true), 4000);
      }).catch(() => {
        const f = document.createElement('iframe');
        f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&start=${start}`;
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; holder.replaceWith(f); m.el = f;
      });
    }
    document.getElementById('mediaBox').classList.remove('hidden');
    document.dispatchEvent(new CustomEvent('board-media', { detail: media }));
    return true;
  }
  function closeMedia() { if (media && media.tick) clearInterval(media.tick); try { media && media.player && media.player.destroy(); } catch (e) {} media = null; document.dispatchEvent(new CustomEvent('board-yt', { detail: null })); document.dispatchEvent(new CustomEvent('board-media', { detail: null })); document.getElementById('mediaBody').innerHTML = ''; document.getElementById('mediaBox').classList.add('hidden'); }

  /* ---------- export ---------- */
  function loadImg(src) {
    const have = imgCache.get(src);
    if (have && have.complete && have.naturalWidth) return Promise.resolve();
    return new Promise(res => { const n = new Image(); n.onload = n.onerror = () => res(); n.src = src; imgCache.set(src, n); });
  }
  async function composite(i) {
    if (pages[i].img) await loadImg(pages[i].img);
    return new Promise(res => {
      const keep = cur; cur = i; render();
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.drawImage(bg, 0, 0); x.drawImage(ink, 0, 0);
      cur = keep; render(); res(c);
    });
  }
  function fileBase() { return (ownerLabel || 'board').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '_' + new Date().toISOString().slice(0, 10); }
  async function savePng() {
    const c = await composite(cur);
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `${fileBase()}_p${cur + 1}.png`; a.click();
  }
  async function savePdf() {
    if (!window.jspdf) { toast('PDF export could not load – check internet.'); return; }
    const doc = new jspdf.jsPDF({ orientation: 'landscape', unit: 'px', format: [W, H], compress: true });
    for (let i = 0; i < pages.length; i++) {
      const c = await composite(i);
      if (i) doc.addPage([W, H], 'landscape');
      doc.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, W, H);
    }
    doc.save(fileBase() + '.pdf');
  }

  /* ---------- persistence ---------- */
  const strip = ps => ps.map(p => ({ bg: p.bg, img: p.img, items: p.items }));
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 800); }
  function saveNow() { return DB.set(owner, { pages: strip(pages), cur, label: ownerLabel, at: Date.now() }).catch(() => {}); }
  async function open(key, label) {
    clearTimeout(saveTimer); if (pages.length) await saveNow();
    owner = key || 'general'; ownerLabel = label || 'General board';
    let d = null; try { d = await DB.get(owner); } catch (e) {}
    pages = d && d.pages && d.pages.length ? d.pages.map(p => Object.assign({ undo: [], redo: [] }, p)) : [newPage('plain')];
    cur = d ? Math.min(d.cur || 0, pages.length - 1) : 0;
    const sel = document.getElementById('boardOwner'); if (sel && sel.value !== owner) sel.value = owner;
    render();
  }

  /* ---------- notes → page(s) ---------- */
  function addTextPages(title, text) {
    const meas = document.createElement('canvas').getContext('2d');
    const lines = [];
    const wrap = (s, font, max) => { meas.font = font; const out = []; let ln = '';
      s.split(/\s+/).forEach(w => { const t = ln ? ln + ' ' + w : w; if (meas.measureText(t).width > max && ln) { out.push(ln); ln = w; } else ln = t; });
      out.push(ln); return out; };
    String(text).split('\n').forEach(raw => {
      let r = raw.trim();
      if (/^\|.*\|$/.test(r)) { if (/^\|[\s:|-]+\|$/.test(r)) return; r = r.slice(1, -1).split('|').map(c => c.trim()).join('   ·   '); }
      if (!r) { lines.push({ s: '', size: 18 }); return; }
      const h = r.match(/^#{1,3}\s*(.*)/), b = r.match(/^[-*•]\s+(.*)/);
      const size = h ? 46 : 36, bold = !!h, txt = h ? h[1] : b ? '•  ' + b[1] : r;
      wrap(txt.replace(/\*\*/g, ''), `${bold ? 700 : 500} ${size}px Inter`, W - 240).forEach((s, i) => lines.push({ s: (b && i ? '    ' : '') + s, size, bold }));
    });
    let first = true, y = 0, p = null;
    const start = () => { p = newPage('plain'); p.items.push({ t: 'text', c: '#0f766e', size: 56, bold: true, x: 110, y: 60, text: title }); y = 150; };
    start();
    lines.forEach(l => {
      if (y + l.size * 1.35 > H - 50) { addPage(p, first); first = false; start(); }
      if (l.s) p.items.push({ t: 'text', c: '#111827', size: l.size, bold: l.bold, x: 120, y, text: l.s });
      y += l.size * 1.35;
    });
    addPage(p, first);
  }

  /* ---------- UI wiring ---------- */
  function setTool(t) {
    tool = t;
    document.querySelectorAll('.tool').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
    tmp.style.cursor = t === 'laser' ? 'none' : t === 'text' ? 'text' : 'crosshair';
  }
  function setColor(c) {
    color = c;
    document.querySelectorAll('.swatch').forEach(s => s.classList.toggle('active', s.dataset.c === c));
    document.querySelectorAll('.size-dot i').forEach(i => i.style.background = c === '#ffffff' ? '#94a3b8' : c);
    if (tool === 'eraser' || tool === 'laser') setTool('pen');
  }

  function init() {
    bg = document.getElementById('bgCanvas'); ink = document.getElementById('inkCanvas'); tmp = document.getElementById('tmpCanvas');
    stage = document.getElementById('stage');
    bgX = bg.getContext('2d'); inkX = ink.getContext('2d'); tmpX = tmp.getContext('2d');

    const cg = document.getElementById('colorGroup');
    COLORS.forEach(c => { const b = document.createElement('button'); b.className = 'swatch'; b.dataset.c = c; b.style.background = c; b.title = c; b.onclick = () => setColor(c); cg.appendChild(b); });
    const pick = document.createElement('input'); pick.type = 'color'; pick.id = 'colorPick'; pick.title = 'More colours'; pick.value = '#ec4899';
    pick.oninput = () => setColor(pick.value); cg.appendChild(pick);
    setColor(COLORS[0]);

    document.querySelectorAll('.tool').forEach(b => b.onclick = () => setTool(b.dataset.tool));
    document.getElementById('sizeSel').onchange = e => size = +e.target.value;
    document.getElementById('bgSel').onchange = e => {
      page().bg = e.target.value;
      const dark = e.target.value === 'dark' || e.target.value === 'green';
      if (dark && color === '#111827') setColor('#ffffff'); if (!dark && color === '#ffffff') setColor('#111827');
      render(); scheduleSave();
    };

    tmp.addEventListener('pointerdown', down);
    tmp.addEventListener('pointermove', move);
    tmp.addEventListener('pointerup', up); tmp.addEventListener('pointercancel', up);
    tmp.addEventListener('contextmenu', e => e.preventDefault());

    const undo = () => { const p = page(); if (!p.undo.length) return; p.redo.push(p.items); p.items = p.undo.pop(); render(); scheduleSave(); };
    const redo = () => { const p = page(); if (!p.redo.length) return; p.undo.push(p.items); p.items = p.redo.pop(); render(); scheduleSave(); };
    document.getElementById('bUndo').onclick = undo;
    document.getElementById('bRedo').onclick = redo;
    document.getElementById('bClear').onclick = () => { const p = page(); if (!p.items.length) return; p.undo.push(p.items); p.redo = []; p.items = []; render(); scheduleSave(); toast('Page cleared – Undo brings it back.'); };

    document.getElementById('pPrev').onclick = () => go(cur - 1);
    document.getElementById('pNext').onclick = () => go(cur + 1);
    document.getElementById('ppPrev').onclick = () => go(cur - 1);
    document.getElementById('ppNext').onclick = () => go(cur + 1);
    document.getElementById('ppExit').onclick = () => document.exitFullscreen();
    document.getElementById('pAdd').onclick = () => addPage(newPage(page().bg));
    document.getElementById('pDel').onclick = () => {
      if (pages.length === 1) { pages[0] = newPage(pages[0].bg); render(); scheduleSave(); return; }
      if (!confirm(`Delete page ${cur + 1}?`)) return;
      pages.splice(cur, 1); go(Math.min(cur, pages.length - 1));
    };

    document.getElementById('fPdf').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openPdf(f).catch(err => toast('Could not open PDF: ' + err.message)); };
    document.getElementById('fImg').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openImage(f); };

    const vd = document.getElementById('vidDlg');
    document.getElementById('bMedia').onclick = () => { document.getElementById('vidUrl').value = ''; vd.showModal(); };
    document.getElementById('vidCancel').onclick = () => vd.close();
    document.getElementById('vidPlay').onclick = () => { if (playMedia({ url: document.getElementById('vidUrl').value })) vd.close(); };
    document.getElementById('vidFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) { playMedia({ file: f }); vd.close(); } };
    document.getElementById('mediaClose').onclick = closeMedia;

    document.getElementById('bPng').onclick = savePng;
    document.getElementById('bPdf').onclick = savePdf;
    document.getElementById('bNewBoard').onclick = () => {
      if (!isEmpty() && !confirm('Start a fresh board? Save the current one as PDF first if you need it.')) return;
      pages = [newPage('plain')]; cur = 0; render(); scheduleSave();
    };
    const view = document.getElementById('view-board');
    const setPresentUi = on => { view.classList.toggle('presenting', on); document.body.classList.toggle('is-presenting', on); const b = document.getElementById('bPresent'); const sp = b.querySelector('span'); if (sp) sp.textContent = on ? 'Exit' : 'Present'; b.dataset.tip = on ? 'Exit full screen (Esc)' : 'Full screen with tools (F)'; };
    const present = () => {
      if (document.fullscreenElement) return document.exitFullscreen();
      if (view.classList.contains('fake-full')) { view.classList.remove('fake-full'); return setPresentUi(false); }
      if (view.requestFullscreen) view.requestFullscreen().catch(() => { view.classList.add('fake-full'); setPresentUi(true); });
      else { view.classList.add('fake-full'); setPresentUi(true); } // iPhone: full-window instead
    };
    document.getElementById('bPresent').onclick = present;
    document.addEventListener('fullscreenchange', () => {
      setPresentUi(document.fullscreenElement === view);
    });
    // thickness dots
    const dots = document.getElementById('sizeDots'), sel = document.getElementById('sizeSel');
    if (dots) {
      [[2, 'Thin'], [4, 'Medium'], [8, 'Thick'], [16, 'Bold']].forEach(([v, n]) => {
        const b = document.createElement('button'); b.className = 'size-dot' + (v === size ? ' active' : ''); b.dataset.tip = n; b.setAttribute('aria-label', n);
        b.innerHTML = `<i style="width:${Math.min(4 + v * 1.1, 20)}px;height:${Math.min(4 + v * 1.1, 20)}px"></i>`;
        b.onclick = () => { sel.value = v; size = v; dots.querySelectorAll('.size-dot').forEach(x => x.classList.toggle('active', x === b)); };
        dots.appendChild(b);
      });
    }
    // close the Save menu after choosing
    document.querySelectorAll('.wb-menu-list button').forEach(b => b.addEventListener('click', () => b.closest('details').open = false));
    document.addEventListener('click', e => { const m = document.querySelector('.wb-menu[open]'); if (m && !m.contains(e.target)) m.open = false; });

    document.addEventListener('keydown', e => {
      if (!document.getElementById('view-board').classList.contains('active')) return;
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const map = { p: 'pen', h: 'highlighter', e: 'eraser', l: 'line', a: 'arrow', r: 'rect', c: 'ellipse', t: 'text', k: 'laser' };
      const k = e.key.toLowerCase();
      if (map[k]) setTool(map[k]);
      else if (k === 'f') document.getElementById('bPresent').click();
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') go(cur + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(cur - 1);
    });
    window.addEventListener('beforeunload', saveNow);
    return open('general', 'General board');
  }

  return { init, open, addTextPages, render, get owner() { return owner; }, layers: () => ({ bg, ink, tmp, laser, media, W, H }), ytNow: () => (media && media.kind === 'youtube' ? ytState(media) : null), playMedia, closeMedia, addImagePage: src => { const p = newPage('plain'); p.img = src; addPage(p, true); } };
})();
