/* Tuition Desk – PDF builder (A4, works for English and Malayalam),
   WhatsApp + share helpers. Pages are laid out on canvas so any script
   the browser can show (incl. Malayalam) prints correctly. */
const Docs = (() => {
  const PW = 1240, PH = 1754, M = 90, CW = PW - 2 * M;
  const FONT = "Inter, 'Noto Sans Malayalam', sans-serif";
  const TEAL = '#0f766e', INK = '#1d2430', MUTED = '#6b7484', LINE = '#d9dee5';

  async function fontsReady() {
    try {
      await Promise.all([
        document.fonts.load(`500 20px Inter`), document.fonts.load(`700 20px Inter`),
        document.fonts.load(`400 20px "Noto Sans Malayalam"`, 'അ'), document.fonts.load(`700 20px "Noto Sans Malayalam"`, 'അ')
      ]);
    } catch (e) {}
  }

  /* inline **bold** → runs */
  function runs(text, bold) {
    const out = []; let b = !!bold;
    String(text).split('**').forEach((s, i) => { if (i) b = !b; if (s) out.push({ s, b }); });
    return out;
  }

  function layoutRuns(ctx, rs, size, maxW) {
    const lines = []; let line = [], w = 0;
    const words = [];
    rs.forEach(r => r.s.split(/(\s+)/).forEach(t => { if (t) words.push({ s: t, b: r.b }); }));
    words.forEach(wd => {
      ctx.font = `${wd.b ? 700 : 400} ${size}px ${FONT}`;
      const ww = ctx.measureText(wd.s).width;
      if (w + ww > maxW && line.length && !/^\s+$/.test(wd.s)) { lines.push(line); line = []; w = 0; }
      if (!line.length && /^\s+$/.test(wd.s)) return;
      line.push({ s: wd.s, b: wd.b, w: ww }); w += ww;
    });
    if (line.length) lines.push(line);
    return lines;
  }

  function mdToBlocks(md) {
    const blocks = []; const L = String(md || '').replace(/\r/g, '').split('\n');
    for (let i = 0; i < L.length; i++) {
      const raw = L[i], t = raw.trim();
      if (!t) { blocks.push({ space: 10 }); continue; }
      if (/^\|.*\|$/.test(t)) { // markdown table
        const rows = [];
        while (i < L.length && /^\|.*\|$/.test(L[i].trim())) {
          const cells = L[i].trim().slice(1, -1).split('|').map(c => c.trim());
          if (!cells.every(c => /^:?-{2,}:?$/.test(c))) rows.push(cells);
          i++;
        }
        i--; blocks.push({ table: { head: rows[0] || [], rows: rows.slice(1) } }); continue;
      }
      let m;
      if ((m = t.match(/^###\s+(.*)/))) blocks.push({ h3: m[1] });
      else if ((m = t.match(/^##\s+(.*)/))) blocks.push({ h2: m[1] });
      else if ((m = t.match(/^#\s+(.*)/))) blocks.push({ h1: m[1] });
      else if (/^(-{3,}|_{3,})$/.test(t)) blocks.push({ hr: 1 });
      else if ((m = t.match(/^[-*•]\s+(.*)/))) blocks.push({ li: m[1], indent: raw.match(/^\s{2,}/) ? 1 : 0 });
      else if ((m = t.match(/^(\d+)[.)]\s+(.*)/))) blocks.push({ li: m[2], n: m[1], indent: raw.match(/^\s{2,}/) ? 1 : 0 });
      else blocks.push({ p: t });
    }
    return blocks;
  }

  /* Build pages. opts: {title, subtitle, info:[[k,v]..], blocks, footer} */
  async function build(opts) {
    await fontsReady();
    const S = Store.s.settings || {};
    const pages = []; let ctx, y;
    const newPage = () => {
      const c = document.createElement('canvas'); c.width = PW; c.height = PH;
      ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PW, PH);
      ctx.fillStyle = TEAL; ctx.fillRect(0, 0, PW, 14);
      ctx.textBaseline = 'alphabetic';
      ctx.font = `600 20px ${FONT}`; ctx.fillStyle = TEAL;
      ctx.fillText((S.tutor || 'Tuition Desk') + (S.phone ? '  ·  ' + S.phone : ''), M, 58);
      if (opts.headRight) { ctx.font = `400 20px ${FONT}`; ctx.fillStyle = MUTED; const w = ctx.measureText(opts.headRight).width; ctx.fillText(opts.headRight, PW - M - w, 58); }
      ctx.fillStyle = LINE; ctx.fillRect(M, 74, CW, 2);
      y = 120; pages.push(c);
    };
    const need = h => { if (y + h > PH - 100) newPage(); };
    const text = (s, x, size, weight, color, maxW) => {
      const lines = layoutRuns(ctx, runs(s, weight >= 700), size, maxW || CW - (x - M));
      lines.forEach(line => {
        need(size * 1.45);
        let xx = x;
        line.forEach(r => { ctx.font = `${r.b ? 700 : weight === 600 ? 600 : 400} ${size}px ${FONT}`; ctx.fillStyle = color || INK; ctx.fillText(r.s, xx, y + size); xx += r.w; });
        y += size * 1.45;
      });
    };

    newPage();
    if (opts.title) { text(opts.title, M, 40, 700, INK); y += 4; }
    if (opts.subtitle) { text(opts.subtitle, M, 22, 400, MUTED); }
    if (opts.info && opts.info.length) {
      y += 10; const colW = CW / 2;
      for (let i = 0; i < opts.info.length; i += 2) {
        need(36);
        [opts.info[i], opts.info[i + 1]].forEach((kv, j) => { if (!kv) return;
          ctx.font = `400 20px ${FONT}`; ctx.fillStyle = MUTED; ctx.fillText(kv[0] + ':', M + j * colW, y + 22);
          const kw = ctx.measureText(kv[0] + ':  ').width;
          ctx.font = `600 20px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(String(kv[1] ?? ''), M + j * colW + kw, y + 22);
        });
        y += 34;
      }
    }
    if (opts.title || opts.info) { y += 10; ctx.fillStyle = LINE; ctx.fillRect(M, y, CW, 2); y += 24; }

    (opts.blocks || []).forEach(b => {
      if (b.space != null) { y += b.space; return; }
      if (b.pagebreak) { newPage(); return; }
      if (b.hr) { need(30); ctx.fillStyle = LINE; ctx.fillRect(M, y + 10, CW, 2); y += 30; return; }
      if (b.h1) { y += 14; need(80); text(b.h1, M, 34, 700, TEAL); y += 4; return; }
      if (b.h2) { y += 12; need(70); text(b.h2, M, 28, 700, INK); y += 2; return; }
      if (b.h3) { y += 8; need(60); text(b.h3, M, 24, 700, TEAL); return; }
      if (b.p != null) { text(b.p, M, 22, 400); y += 6; return; }
      if (b.li != null) {
        const ind = M + 10 + (b.indent ? 36 : 0); need(34);
        ctx.font = `600 22px ${FONT}`; ctx.fillStyle = TEAL; ctx.fillText(b.n ? b.n + '.' : '•', ind, y + 22);
        text(b.li, ind + 34, 22, 400); y += 4; return;
      }
      if (b.q) {
        const q = b.q; y += 6; need(70);
        const top = y;
        ctx.font = `700 22px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(q.n + '.', M, y + 22);
        if (q.marks) { ctx.font = `400 19px ${FONT}`; ctx.fillStyle = MUTED; const s = `[${q.marks}]`; ctx.fillText(s, PW - M - ctx.measureText(s).width, top + 22); }
        text(q.text, M + 44, 22, 400, INK, CW - 44 - 70);
        if (q.options && q.options.length) {
          const half = (CW - 60) / 2, long = q.options.some(o => String(o).length > 32);
          q.options.forEach((o, i) => {
            const lab = String.fromCharCode(97 + i) + ') ';
            if (long || i % 2 === 0) need(34);
            const x = M + 60 + (long ? 0 : (i % 2) * half);
            ctx.font = `400 21px ${FONT}`; ctx.fillStyle = INK;
            const yy = y; ctx.fillText(lab + o, x, yy + 21);
            if (q.answer != null && b.showAns && String(q.answer).trim() === String(o).trim()) { ctx.fillStyle = TEAL; ctx.fillText('✓', x - 26, yy + 21); }
            if (long || i % 2 === 1 || i === q.options.length - 1) y += 34;
          });
        }
        if (b.showAns && q.answer && !(q.options && q.options.length)) { text('Answer: ' + q.answer, M + 44, 20, 400, TEAL); }
        if (b.lines) for (let i = 0; i < b.lines; i++) { need(40); y += 40; ctx.fillStyle = '#c7cdd6'; ctx.fillRect(M + 44, y, CW - 44, 1); }
        y += 10; return;
      }
      if (b.table) {
        const head = b.table.head || [], rows = b.table.rows || [];
        const n = Math.max(head.length, ...rows.map(r => r.length), 1);
        const ws = b.table.widths || Array(n).fill(1 / n);
        const colX = []; let acc = M; ws.forEach(w => { colX.push(acc); acc += w * CW; });
        const drawRow = (cells, isHead) => {
          ctx.font = `${isHead ? 700 : 400} 19px ${FONT}`;
          const wrapped = cells.map((c, i) => layoutRuns(ctx, runs(String(c ?? ''), isHead), 19, ws[i] * CW - 20));
          const h = Math.max(1, ...wrapped.map(w => w.length)) * 27 + 16;
          if (y + h > PH - 100) { newPage(); if (!isHead && head.length) drawRow(head, true); }
          if (isHead) { ctx.fillStyle = '#eef6f5'; ctx.fillRect(M, y, CW, h); }
          wrapped.forEach((lines, i) => lines.forEach((line, li) => { let xx = colX[i] + 10;
            line.forEach(r => { ctx.font = `${r.b || isHead ? 700 : 400} 19px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(r.s, xx, y + 30 + li * 27); xx += r.w; }); }));
          y += h; ctx.fillStyle = LINE; ctx.fillRect(M, y, CW, 1);
        };
        y += 6; need(60); ctx.fillStyle = LINE; ctx.fillRect(M, y, CW, 1);
        if (head.length) drawRow(head, true);
        rows.forEach(r => drawRow(r, false));
        y += 14; return;
      }
    });

    if (opts.signature) { need(120); y += 60; ctx.fillStyle = INK; ctx.fillRect(PW - M - 300, y, 300, 1); ctx.font = `400 19px ${FONT}`; ctx.fillStyle = MUTED; ctx.fillText(opts.signature, PW - M - 300, y + 28); }

    pages.forEach((c, i) => {
      const x = c.getContext('2d'); x.font = `400 17px ${FONT}`; x.fillStyle = MUTED;
      const s = `Page ${i + 1} of ${pages.length}`; x.fillText(s, PW - M - x.measureText(s).width, PH - 50);
      if (opts.footer) x.fillText(opts.footer, M, PH - 50);
    });
    return pages;
  }

  async function pdf(opts) {
    const pages = await build(opts);
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    pages.forEach((c, i) => { if (i) doc.addPage(); doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297); });
    return doc.output('blob');
  }

  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function b64(blob) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); }); }
  function safeName(s) { return String(s).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_').slice(0, 80); }

  function phoneFull(p) {
    let d = String(p || '').replace(/\D/g, '');
    const cc = String((Store.s.settings && Store.s.settings.cc) || '91');
    if (d.length === 10) d = cc + d; else if (d.startsWith('0') && d.length === 11) d = cc + d.slice(1);
    return d;
  }
  function wa(phone, text) {
    const n = phoneFull(phone);
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
  async function shareFile(blob, name, text) {
    const file = new File([blob], name, { type: blob.type || 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); return true; } catch (e) { return false; }
    }
    download(blob, name);
    toast('This browser cannot share files directly – the PDF was downloaded. Attach it in WhatsApp.', 4000);
    return false;
  }

  /* Upload a PDF to Drive through Apps Script; returns {url,id} */
  async function upload(blob, name, studentId) {
    const out = await Store.call('upload', { name, mime: blob.type || 'application/pdf', b64: await b64(blob), studentId });
    return out;
  }

  /* quiz (structured) → blocks */
  function quizBlocks(quiz, showAns) {
    const blocks = [];
    if (quiz.instructions) blocks.push({ p: quiz.instructions }, { space: 8 });
    let sec = null;
    (quiz.questions || []).forEach((q, i) => {
      const t = q.type || (q.options && q.options.length ? 'mcq' : 'short');
      const name = t === 'mcq' ? 'Multiple choice questions' : t === 'long' ? 'Long answer questions' : 'Short answer questions';
      if (name !== sec) { sec = name; blocks.push({ h3: sec }); }
      blocks.push({ q: { n: i + 1, text: q.q, marks: q.marks, options: q.options, answer: q.answer }, showAns,
        lines: showAns ? 0 : t === 'long' ? 6 : t === 'short' ? 3 : 0 });
    });
    return blocks;
  }

  return { pdf, build, mdToBlocks, quizBlocks, download, upload, wa, shareFile, safeName, phoneFull, fontsReady };
})();
