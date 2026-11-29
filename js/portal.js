/* Tuition Desk – parent / student portal */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const SCORE = { 5: 'Excellent', 4: 'Good', 3: 'Average', 2: 'Needs practice', 1: 'Struggling' };
  const STATUS = { present: 'Attended', absent: 'Absent', leave: 'On leave', cancelled: 'No class' };
  const HW = { done: 'Done ✅', partial: 'Partly done', not: 'Not done' };
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtD = s => parseD(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtT = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
  const toast = (m, ms = 3000) => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); };

  const params = new URLSearchParams(location.search);
  if (params.get('b')) try { localStorage.setItem('tdp.backend', params.get('b')); } catch (e) {}
  const BACKEND = window.TD_BACKEND || params.get('b') || localStorage.getItem('tdp.backend') || '';
  let cred = null, D = null, tab = 'daily', weekStart = null, month = ymd(new Date()).slice(0, 7);

  async function api(action, extra) {
    if (!BACKEND) throw new Error('This page is not set up yet. Please ask your tutor for the correct link.');
    const r = await fetch(BACKEND, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action }, cred, extra || {})) });
    const o = await r.json(); if (!o.ok) throw new Error(o.error || 'Something went wrong'); return o;
  }

  /* ---------- login ---------- */
  if (params.get('c')) $('lCode').value = params.get('c');
  try { const saved = JSON.parse(localStorage.getItem('tdp.cred')); if (saved) { cred = saved; load(); } } catch (e) {}
  $('lBtn').onclick = login; $('lPin').onkeydown = e => { if (e.key === 'Enter') login(); };
  async function login() {
    cred = { code: $('lCode').value.trim().toUpperCase(), pin: $('lPin').value.trim() };
    if (!cred.code || !cred.pin) { $('lErr').textContent = 'Enter the student code and PIN.'; return; }
    $('lBtn').disabled = true; $('lErr').textContent = '';
    const ok = await load(); $('lBtn').disabled = false;
    if (ok && $('lKeep').checked) localStorage.setItem('tdp.cred', JSON.stringify(cred));
  }
  async function load() {
    try {
      D = await api('portal');
      $('login').classList.add('hidden'); $('app').classList.remove('hidden');
      D.sessions.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
      render(); return true;
    } catch (e) {
      $('login').classList.remove('hidden'); $('app').classList.add('hidden'); $('lErr').textContent = e.message;
      if (/wrong/i.test(e.message)) localStorage.removeItem('tdp.cred'); return false;
    }
  }
  $('pOut').onclick = () => { localStorage.removeItem('tdp.cred'); cred = null; D = null; $('lPin').value = ''; $('app').classList.add('hidden'); $('login').classList.remove('hidden'); };

  /* ---------- render ---------- */
  function nextClass() {
    const now = new Date(); let best = null;
    (D.student.slots || []).forEach(sl => {
      for (let i = 0; i < 8; i++) {
        const d = new Date(now); d.setDate(now.getDate() + i);
        if (d.getDay() !== +sl.day) continue;
        const [h, m] = sl.time.split(':').map(Number); d.setHours(h, m, 0, 0);
        const end = new Date(d.getTime() + (+sl.dur || 60) * 60000);
        if (end > now) { if (!best || d < best.d) best = { d, sl, live: d <= now }; break; }
      }
    });
    return best;
  }
  function render() {
    const s = D.student;
    $('pName').textContent = s.name;
    $('pMeta').textContent = `Class ${s.cls} · ${s.syllabus}${s.school ? ' · ' + s.school : ''}`;
    const n = nextClass();
    $('pJoin').innerHTML = `<div><div class="muted small">${n ? (n.live ? 'Class is on now' : 'Next class') : 'Class timings'}</div>
      <b>${n ? (n.live ? 'Join now' : n.d.toLocaleDateString('en-IN', { weekday: 'long' }) + ', ' + fmtT(n.sl.time)) : (s.slots || []).map(x => DAYS[x.day] + ' ' + fmtT(x.time)).join(', ') || '–'}</b>
      ${n && n.sl.subject ? `<div class="muted small">${esc(n.sl.subject)}</div>` : ''}</div>
      ${s.meet ? `<a class="btn primary" href="${esc(s.meet)}" target="_blank" rel="noopener">🎥 Join Google Meet</a>` : ''}`;
    const pending = D.tests.filter(t => t.status === 'pending').length;
    $('pTestBadge').classList.toggle('hidden', !pending); $('pTestBadge').textContent = pending;
    document.querySelectorAll('#pTabs button').forEach(b => b.classList.toggle('active', b.dataset.t === tab));
    $('pBody').innerHTML = ({ daily, weekly, monthly, tests, docs }[tab])();
    $('pFoot').textContent = `Tutor: ${D.tutor.name}${D.tutor.phone ? ' · ' + D.tutor.phone : ''}`;
  }
  $('pTabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); window.scrollTo(0, 0); } };

  const stars = n => n ? `<span class="stars" title="${SCORE[n]}">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span> <span class="small muted">${SCORE[n]}</span>` : '';
  const sesCard = x => `<div class="card p-ses ${x.status}"><div class="p-ses-top"><b>${fmtD(x.date)}</b><span class="muted small">${fmtT(x.time)}${x.subject ? ' · ' + esc(x.subject) : ''}</span>
      ${x.status !== 'present' ? `<span class="badge ${x.status}">${STATUS[x.status]}</span>` : ''}</div>
      ${x.status === 'present' ? `${x.topic ? `<div class="p-row"><span>📘 Topic</span><div>${esc(x.topic)}</div></div>` : ''}
      ${x.score ? `<div class="p-row"><span>⭐ Understanding</span><div>${stars(+x.score)}</div></div>` : ''}
      ${x.homework ? `<div class="p-row"><span>📝 Homework</span><div>${esc(x.homework)}</div></div>` : ''}
      ${x.hwDone ? `<div class="p-row"><span>Previous homework</span><div>${HW[x.hwDone]}</div></div>` : ''}
      ${x.summary ? `<p class="p-sum">${esc(x.summary).replace(/\n/g, '<br>')}</p>` : ''}
      ${x.note ? `<div class="p-note">🔔 ${esc(x.note)}</div>` : ''}` : ''}</div>`;

  function daily() {
    const notes = (D.notes || []).slice(-3).reverse();
    return (notes.length ? `<div class="card p-note-card"><b>Notes from the tutor</b>${notes.map(n => `<div class="p-note">${esc(n.text)} <span class="muted small">· ${fmtD(n.date)}</span></div>`).join('')}</div>` : '') +
      (D.sessions.length ? D.sessions.slice(0, 30).map(sesCard).join('') : '<div class="empty">No classes recorded yet.</div>');
  }

  function stats(xs, from, to) {
    const held = xs.filter(x => x.status !== 'cancelled'), pres = held.filter(x => x.status === 'present');
    const sc = pres.filter(x => x.score), avg = sc.length ? sc.reduce((a, x) => a + +x.score, 0) / sc.length : null;
    const hw = xs.filter(x => x.hwDone), hwp = hw.length ? Math.round(hw.filter(x => x.hwDone === 'done').length * 100 / hw.length) : null;
    const ts = D.tests.filter(t => t.date >= from && t.date <= to && t.total);
    const tp = ts.length ? Math.round(ts.reduce((a, t) => a + t.got * 100 / t.total, 0) / ts.length) : null;
    return `<div class="stats p-stats">
      <div class="stat"><div class="n">${pres.length}/${held.length}</div><div class="l">Classes attended</div></div>
      <div class="stat"><div class="n">${avg ? avg.toFixed(1) : '–'}</div><div class="l">Understanding (of 5)</div></div>
      <div class="stat"><div class="n">${hwp == null ? '–' : hwp + '%'}</div><div class="l">Homework done</div></div>
      <div class="stat"><div class="n">${tp == null ? '–' : tp + '%'}</div><div class="l">Test average</div></div></div>`;
  }
  function weekly() {
    if (!weekStart) { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); weekStart = ymd(d); }
    const a = parseD(weekStart), b = new Date(a); b.setDate(a.getDate() + 6); const to = ymd(b);
    const xs = D.sessions.filter(x => x.date >= weekStart && x.date <= to);
    return `<div class="p-nav"><button class="btn sm" data-wk="-7">‹</button><b>${a.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${b.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</b><button class="btn sm" data-wk="7">›</button></div>
      ${stats(xs, weekStart, to)}${xs.length ? xs.map(sesCard).join('') : '<div class="empty">No classes this week.</div>'}`;
  }
  function monthly() {
    const [y, m] = month.split('-').map(Number), from = `${month}-01`, to = ymd(new Date(y, m, 0));
    const xs = D.sessions.filter(x => x.date >= from && x.date <= to);
    const sc = xs.filter(x => x.score).slice().reverse();
    const topics = xs.filter(x => x.status === 'present' && x.topic).slice().reverse();
    const ts = D.tests.filter(t => t.date >= from && t.date <= to);
    return `<div class="p-nav"><button class="btn sm" data-mo="-1">‹</button><b>${new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b><button class="btn sm" data-mo="1">›</button></div>
      ${stats(xs, from, to)}
      ${sc.length ? `<div class="card"><b>Understanding, class by class</b><div class="bars">${sc.map(x => `<div class="bar" title="${fmtD(x.date)}: ${SCORE[x.score]}"><i class="s${x.score}" style="height:${x.score * 20}%"></i><span>${parseD(x.date).getDate()}</span></div>`).join('')}</div></div>` : ''}
      <div class="card"><b>Topics covered</b>${topics.length ? `<ul class="p-list">${topics.map(x => `<li><span class="muted small">${parseD(x.date).getDate()} ${parseD(x.date).toLocaleDateString('en-IN', { month: 'short' })}</span> ${x.subject ? `<b>${esc(x.subject)}:</b> ` : ''}${esc(x.topic)}</li>`).join('')}</ul>` : '<p class="muted">No topics recorded.</p>'}</div>
      ${ts.length ? `<div class="card"><b>Tests</b>${ts.map(testLine).join('')}</div>` : ''}`;
  }
  $('pBody').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.wk) { const d = parseD(weekStart); d.setDate(d.getDate() + +b.dataset.wk); weekStart = ymd(d); render(); }
    if (b.dataset.mo) { const [y, m] = month.split('-').map(Number); month = ymd(new Date(y, m - 1 + +b.dataset.mo, 1)).slice(0, 7); render(); }
    if (b.dataset.start) startTest(b.dataset.start);
  });

  const testLine = t => `<div class="p-test"><div><b>${esc(t.title)}</b><div class="muted small">${fmtD(t.date)}${t.subject ? ' · ' + esc(t.subject) : ''}${t.mode === 'paper' ? ' · written test' : ''}</div>${t.remark ? `<div class="small">${esc(t.remark)}</div>` : ''}</div>
    <div class="p-score">${t.status === 'pending' ? `<button class="btn primary sm" data-start="${t.id}">Start test</button>` : t.total ? `<b>${t.got}/${t.total}</b><div class="muted small">${Math.round(t.got * 100 / t.total)}%${t.pending ? ' · being marked' : ''}</div>` : '<span class="badge">Being marked</span>'}</div></div>`;
  function tests() {
    const pend = D.tests.filter(t => t.status === 'pending'), done = D.tests.filter(t => t.status !== 'pending').sort((a, b) => b.date.localeCompare(a.date));
    return (pend.length ? `<div class="card"><b>To do</b>${pend.map(t => testLine(Object.assign({}, t, { date: t.date }))).join('')}${pend.some(t => t.due) ? '' : ''}</div>` : '') +
      `<div class="card"><b>Results</b>${done.length ? done.map(testLine).join('') : '<p class="muted">No results yet.</p>'}</div>`;
  }
  function docs() {
    return D.docs.length ? `<div class="card">${D.docs.slice().sort((a, b) => b.date.localeCompare(a.date)).map(d => `<a class="p-doc" href="${esc(d.url)}" target="_blank" rel="noopener"><span>📄</span><div><b>${esc(d.title)}</b><div class="muted small">${esc(d.kind)} · ${fmtD(d.date)}</div></div></a>`).join('')}</div>` : '<div class="empty">No documents shared yet.</div>';
  }

  /* ---------- test taking ---------- */
  let X = null, tick = null;
  function startTest(id) {
    const t = D.tests.find(x => x.id === id); if (!t) return;
    if (!confirm(`Start "${t.title}" now?\nTime: ${t.timeMin} minutes. The timer starts as soon as you begin.`)) return;
    const key = 'tdp.test.' + id; let saved = null; try { saved = JSON.parse(localStorage.getItem(key)); } catch (e) {}
    X = saved || { id, started: Date.now(), answers: [] };
    localStorage.setItem(key, JSON.stringify(X));
    $('xTitle').textContent = t.title; $('xMeta').textContent = `${t.questions.length} questions · ${t.questions.reduce((a, q) => a + (+q.marks || 0), 0)} marks${t.instructions ? ' · ' + t.instructions : ''}`;
    $('xBody').innerHTML = t.questions.map((q, i) => `<div class="card xq"><div class="xq-top"><b>Q${i + 1}.</b><span class="muted small">${q.marks} mark${q.marks == 1 ? '' : 's'}</span></div><p>${esc(q.q)}</p>
      ${q.type === 'mcq' ? q.options.map((o, j) => `<label class="xopt"><input type="radio" name="x${i}" value="${esc(o)}" ${X.answers[i] === o ? 'checked' : ''}><span>${String.fromCharCode(65 + j)}. ${esc(o)}</span></label>`).join('')
        : `<textarea data-x="${i}" rows="${q.type === 'long' ? 6 : 3}" placeholder="Write your answer">${esc(X.answers[i] || '')}</textarea>`}</div>`).join('');
    $('app').classList.add('hidden'); $('exam').classList.remove('hidden'); window.scrollTo(0, 0);
    const save = () => { localStorage.setItem(key, JSON.stringify(X)); $('xProg').textContent = `${X.answers.filter(a => a != null && a !== '').length} of ${t.questions.length} answered`; };
    $('xBody').oninput = e => { if (e.target.name) X.answers[+e.target.name.slice(1)] = e.target.value; if (e.target.dataset.x) X.answers[+e.target.dataset.x] = e.target.value; save(); };
    $('xBody').onchange = $('xBody').oninput; save();
    const endAt = X.started + t.timeMin * 60000;
    clearInterval(tick); tick = setInterval(() => {
      const left = Math.max(0, endAt - Date.now()), m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
      $('xTimer').textContent = `${pad(m)}:${pad(s)}`; $('xTimer').classList.toggle('low', left < 120000);
      if (!left) { clearInterval(tick); submit(t, true); }
    }, 500);
    $('xSubmit').onclick = () => { const un = t.questions.length - X.answers.filter(a => a != null && a !== '').length; if (confirm(un ? `${un} question(s) not answered. Submit anyway?` : 'Submit your answers?')) submit(t, false); };
  }
  async function submit(t, auto) {
    $('xSubmit').disabled = true; $('xSubmit').textContent = 'Submitting…';
    try {
      const r = await api('submit', { testId: t.id, answers: t.questions.map((q, i) => X.answers[i] ?? ''), secs: Math.round((Date.now() - X.started) / 1000) });
      clearInterval(tick); localStorage.removeItem('tdp.test.' + t.id);
      $('xBody').innerHTML = `<div class="card done-card"><div class="big-tick">✓</div><h2>${auto ? 'Time is up – answers submitted' : 'Test submitted'}</h2>
        ${r.mcqTotal != null ? `<p>Multiple-choice score: <b>${r.mcqGot}/${r.mcqTotal}</b></p>${r.pending ? '<p class="muted">Your written answers will be marked by the tutor.</p>' : `<p>Total: <b>${r.got}/${r.total}</b></p>`}` : '<p class="muted">Your tutor will share the result.</p>'}
        <button class="btn primary" id="xBack">Back</button></div>`;
      $('xSubmit').classList.add('hidden'); $('xTimer').textContent = '✓';
      $('xBack').onclick = async () => { $('exam').classList.add('hidden'); $('xSubmit').classList.remove('hidden'); $('xSubmit').disabled = false; $('xSubmit').textContent = 'Submit test'; tab = 'tests'; await load(); };
    } catch (e) {
      $('xSubmit').disabled = false; $('xSubmit').textContent = 'Submit test';
      toast('Could not submit: ' + e.message + ' – check internet and try again. Your answers are saved on this phone.', 6000);
    }
  }
})();
