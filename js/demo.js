/* Tuition Desk – practice mode helpers (only loaded with ?demo=1).
   Sample data, fake Google/AI answers, WhatsApp preview instead of sending,
   and events for the practice guide in demo.html. Nothing leaves the browser. */
(() => {
  if (!window.TD_DEMO) return;
  const KEY = 'td.demo.data.v1';
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
  const wd = new Date().getDay();

  function seed() {
    const st = (id, name, cls, syl, subs, room, slots, parent, extra) => Object.assign({ id, name, cls, syllabus: syl, subjects: subs, levels: {}, room, slots, parent, parentPhone: '9000000000', code: 'S' + (1000 + name.length * 37), pin: '1234', active: true, created: ymd(ago(40)), start: ymd(ago(40)), meet: '' }, extra || {});
    const diya = st('d1', 'Diya Nair', '7', 'Kerala State', ['Mathematics', 'Basic Science'], 'demodiya',
      [{ day: wd, time: '17:00', dur: 60, subject: 'Mathematics' }, { day: (wd + 3) % 7, time: '17:00', dur: 60, subject: 'Basic Science' }], 'Anita Nair', { levels: { Mathematics: 'support', 'Basic Science': 'good' }, school: 'Govt. HSS', fee: 2500, remarks: 'Confident in science, needs practice with fractions.' });
    const arjun = st('a1', 'Arjun Menon', '5', 'CBSE', ['English', 'Mathematics', 'EVS'], 'demoarjun',
      [{ day: wd, time: '16:00', dur: 45, subject: 'English' }, { day: (wd + 2) % 7, time: '16:00', dur: 45, subject: 'Mathematics' }], 'Rajesh Menon', { levels: { English: 'average', Mathematics: 'good', EVS: 'average' } });
    const rohan = st('r1', 'Rohan Pillai', '9', 'CBSE', ['Mathematics', 'Science'], 'demorohan',
      [{ day: wd, time: '18:30', dur: 90, subject: 'Science' }, { day: (wd + 1) % 7, time: '18:30', dur: 90, subject: 'Mathematics' }], 'Leena Pillai', { levels: { Mathematics: 'advanced', Science: 'good' } });
    const topics = ['Fractions – comparing', 'Fractions – adding unlike', 'Decimals – place value', 'Decimals – addition', 'Ratio – introduction', 'Integers – number line'];
    const sessions = topics.map((t, i) => ({ id: 'ds' + i, studentId: 'd1', date: ymd(ago(3 * (topics.length - i))), time: '17:00', dur: 60, subject: 'Mathematics', status: i === 2 ? 'absent' : 'present',
      topic: i === 2 ? '' : t, homework: i === 2 ? '' : 'Exercise ' + (i + 1) + '.1', score: i === 2 ? '' : String([2, 3, 0, 3, 4, 4][i]), hwDone: i > 0 && i !== 2 ? ['done', 'partial', 'done', 'done'][i % 4] : '', summary: i === 2 ? '' : 'Worked through examples and practice questions.', attention: i === 2 ? null : [72, 80, 0, 85, 90, 88][i] }));
    const data = {
      students: [diya, arjun, rohan], sessions, docs: [], tests: [{ id: 'dt1', studentId: 'd1', mode: 'paper', date: ymd(ago(5)), title: 'Unit test – Fractions', subject: 'Mathematics', got: 17, total: 25, remark: 'Good improvement' }],
      attention: [{ id: 'da1', studentId: 'd1', date: ymd(ago(6)), text: 'Gets confused when denominators are different – use fraction strips.', share: true }],
      syllabus: { '7|Kerala State|Mathematics': ['Fractions', 'Decimals', 'Ratio and Proportion', 'Integers', 'Area and Perimeter'] },
      content: [{ id: 'dc1', cls: '7', syllabus: 'Kerala State', subject: 'Mathematics', chapter: 'Fractions', kind: 'notes', level: 'support', updated: Date.now(),
        body: '# Fractions\n## Key ideas\n- A fraction shows **part of a whole**: 3/4 means 3 parts out of 4 equal parts.\n- The top number is the **numerator**, the bottom number is the **denominator**.\n- To add fractions with **different denominators**, first make the denominators the same.\n## Worked example\n1. 1/2 + 1/4 = 2/4 + 1/4 = **3/4**\n## Remember\n- Never add the denominators!' }],
      grades: {}, settings: { tutor: 'Maya (practice)', phone: '', cc: '91', meetAccount: 'mayakrishnadas@gmail.com' }, updatedAt: Date.now()
    };
    localStorage.setItem(KEY, JSON.stringify(data));
  }
  if (!localStorage.getItem(KEY)) seed();

  /* ---------- fake Google / AI ---------- */
  const wait = ms => new Promise(r => setTimeout(r, ms));
  window.DemoAPI = {
    async call(action, p) {
      await wait(action === 'save' || action === 'load' ? 50 : 700);
      switch (action) {
        case 'ping': return { ok: true, account: 'practice mode', ai: true };
        case 'load': return { ok: true, data: null, subs: [] };
        case 'save': return { ok: true };
        case 'subs': return { ok: true, subs: [] };
        case 'createMeet': return { ok: true, meet: 'https://meet.google.com/prc-tice-mde', eventId: 'demo' };
        case 'upload': return { ok: true, url: 'https://drive.google.com/practice-file', id: 'demo' };
        case 'books': return { ok: true, books: [{ id: 'b1', path: 'Class 7 / Mathematics / Sample textbook.pdf' }] };
        case 'chapters': return { ok: true, chapters: ['Chapter 1 (sample)', 'Chapter 2 (sample)', 'Chapter 3 (sample)'] };
        case 'ask': return { ok: true, text: `**Short answer:** this is a practice answer for "${p.q}".\n- In a real class, AI explains it at the student's level.\n- One simple example follows here.\n\nQuick check: can you say it in your own words?` };
        case 'remarks': return { ok: true, text: 'Practice remarks: steady progress this month.\n- Strength: regular attendance\n- Improve: homework completion' };
        case 'generate':
          if (p.kind === 'quiz') return { ok: true, quiz: { title: `${p.chapter} – Practice test`, instructions: 'Answer all questions.', questions: [
            { type: 'mcq', q: 'Which fraction is equal to 1/2?', options: ['2/4', '1/3', '3/5', '2/3'], answer: '2/4', marks: 1 },
            { type: 'mcq', q: '1/4 + 1/4 = ?', options: ['1/2', '2/8', '1/8', '2/4'], answer: '1/2', marks: 1 },
            { type: 'short', q: 'Explain what a denominator is.', answer: 'The number of equal parts the whole is divided into.', marks: 2 }] } };
          return { ok: true, text: `# ${p.chapter} – practice ${p.kind}\n## Sample content\n- This is sample text made in practice mode (level: ${p.level}).\n- In real use, AI writes full ${p.kind} for Class ${p.cls} ${p.syllabus} ${p.subject}.\n## Example\n1. A worked example appears here.` };
        default: return { ok: true };
      }
    }
  };

  /* ---------- nothing leaves the browser ---------- */
  const realOpen = window.open.bind(window);
  window.open = (url, name, feat) => {
    const u = String(url || '');
    if (/wa\.me\//.test(u)) { const q = new URL(u).searchParams.get('text') || ''; waPreview(u.match(/wa\.me\/(\d*)/)[1], q); emit('whatsapp'); return null; }
    if (/meet\.google\.com/.test(u)) { toast('Practice mode: in a real class this opens Google Meet as mayakrishnadas@gmail.com.', 4000); emit('meet'); return null; }
    if (/drive\.google\.com\/practice/.test(u)) { toast('Practice mode: this would open the file in Google Drive.'); return null; }
    if (/class\.html/.test(u) || /\?qa=1/.test(u)) return realOpen(url, name, feat);
    return realOpen(url, name, feat);
  };
  function waPreview(num, text) {
    let d = document.getElementById('waDemo');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'waDemo'; d.className = 'dlg small';
      d.innerHTML = `<form method="dialog"><h2>WhatsApp message (practice)</h2><p class="muted small">In real use WhatsApp opens with this message ready to send to <b class="wa-to"></b>.</p><div class="wa-bubble"></div><div class="dlg-actions"><span class="grow"></span><button class="btn primary">OK</button></div></form>`;
      document.body.appendChild(d);
    }
    d.querySelector('.wa-to').textContent = num ? '+' + num : 'a contact you pick';
    d.querySelector('.wa-bubble').innerHTML = String(text).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\*(.+?)\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
    d.showModal();
  }

  /* ---------- banner ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    document.body.classList.add('is-demo');
    const b = document.createElement('div'); b.className = 'demo-banner';
    b.innerHTML = `<b>Practice mode</b><span>Sample students · nothing is sent or saved to Google</span><button class="btn sm" id="demoReset">Reset practice data</button>`;
    document.body.prepend(b);
    b.querySelector('#demoReset').onclick = async () => { if (!confirm('Reset all practice data?')) return; localStorage.removeItem(KEY); indexedDB.deleteDatabase('td-demo-boards'); location.reload(); };
    watchEvents();
  });

  /* ---------- events for the practice guide ---------- */
  const inFrame = window.parent !== window;
  function emit(name) { if (inFrame) window.parent.postMessage({ tdDemo: name }, location.origin); }
  function watchEvents() {
    const $ = id => document.getElementById(id);
    document.addEventListener('submit', e => { if (e.target.id === 'stuForm') setTimeout(() => emit('student'), 300); }, true);
    $('tmpCanvas').addEventListener('pointerup', () => { const t = document.querySelector('.tool.active'); if (t) emit('tool-' + t.dataset.tool); });
    $('tmpCanvas').addEventListener('pointermove', () => { const t = document.querySelector('.tool.active'); if (t && t.dataset.tool === 'laser') emit('tool-laser'); });
    $('bgSel').addEventListener('change', () => emit('background'));
    $('pAdd').addEventListener('click', () => emit('page'));
    $('bUndo').addEventListener('click', () => emit('undo'));
    $('bPdf').addEventListener('click', () => emit('export'));
    $('fImg').addEventListener('change', () => emit('image'));
    $('fPdf').addEventListener('change', () => emit('image'));
    document.addEventListener('board-media', e => { if (e.detail) emit('video'); });
    $('liveModes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) emit('mode-' + b.dataset.mode); });
    $('livePip').addEventListener('change', () => emit('pip'));
    $('featList').addEventListener('change', () => emit('features'));
    document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) emit('present'); });
    let wasLive = false;
    new MutationObserver(() => { const on = document.body.classList.contains('is-live'); if (on && !wasLive) emit('live'); if (!on && wasLive) emit('end'); wasLive = on; }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => { if (!$('liveAlarm').classList.contains('hidden')) emit('alarm'); }).observe($('liveAlarm'), { attributes: true });
    new MutationObserver(() => { if (/raised a hand/.test($('toast').textContent)) emit('hand'); if (/is watching/.test($('liveStatus').textContent)) emit('joined'); }).observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  /* ---------- commands from the practice guide ---------- */
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data) return;
    const m = e.data;
    if (m.tdGo) { const b = document.querySelector(`#nav button[data-view="${m.tdGo}"]`); if (b) b.click(); }
    if (m.tdHighlight) setTimeout(() => {
      const el = document.querySelector(m.tdHighlight); if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('demo-hl'); setTimeout(() => el.classList.remove('demo-hl'), 3500);
    }, m.tdGo ? 250 : 0);
    if (m.tdAction === 'sample-image') { document.querySelector('#nav button[data-view="board"]').click(); Board.addImagePage(samplePicture()); emit('image'); }
    if (m.tdAction === 'sample-video') { document.querySelector('#nav button[data-view="board"]').click(); Board.playMedia({ stream: sampleVideo(), title: 'Sample video – moon phases' }); }
  });

  function samplePicture() {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1600, 900);
    x.fillStyle = '#0f766e'; x.font = '700 56px Inter, sans-serif'; x.fillText('Fractions – sample picture', 80, 110);
    const pie = (cx, cy, n, k, col, label) => {
      for (let i = 0; i < n; i++) { x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, 150, -Math.PI / 2 + i * 2 * Math.PI / n, -Math.PI / 2 + (i + 1) * 2 * Math.PI / n); x.closePath(); x.fillStyle = i < k ? col : '#eef2f6'; x.fill(); x.strokeStyle = '#334155'; x.lineWidth = 4; x.stroke(); }
      x.fillStyle = '#111827'; x.font = '600 48px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(label, cx, cy + 230); x.textAlign = 'left';
    };
    pie(330, 450, 2, 1, '#60a5fa', '1/2'); pie(800, 450, 4, 3, '#f59e0b', '3/4'); pie(1270, 450, 8, 5, '#34d399', '5/8');
    return c.toDataURL('image/png');
  }
  function sampleVideo() {
    const c = document.createElement('canvas'); c.width = 960; c.height = 540; const x = c.getContext('2d'); let t = 0;
    setInterval(() => {
      t += 0.02; x.fillStyle = '#0b1020'; x.fillRect(0, 0, 960, 540);
      for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect((i * 157) % 960, (i * 97) % 540, 2, 2); }
      x.fillStyle = '#fbbf24'; x.beginPath(); x.arc(150, 270, 60, 0, 7); x.fill();
      const mx = 480 + Math.cos(t) * 260, my = 270 + Math.sin(t) * 140;
      x.fillStyle = '#e5e7eb'; x.beginPath(); x.arc(mx, my, 50, 0, 7); x.fill();
      x.fillStyle = 'rgba(0,0,0,.75)'; x.beginPath(); x.arc(mx + 50 * Math.cos(t), my, 50, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.font = '600 30px Inter, sans-serif'; x.fillText('Sample video: the Moon goes round', 260, 500);
    }, 40);
    return c.captureStream(25);
  }
})();
