/* Tuition Desk – tutor app */
(() => {
  const $ = id => document.getElementById(id);
  const S = () => Store.s;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const CLASSES = ['4', '5', '6', '7', '8', '9'];
  const SUBJECTS = ['English', 'Malayalam', 'Hindi', 'Mathematics', 'EVS', 'Science', 'Basic Science', 'Physics', 'Chemistry', 'Biology', 'Social Science', 'Computer / ICT', 'Sanskrit', 'Arabic'];
  const LEVELS = { support: 'Needs support', average: 'Average', good: 'Good', advanced: 'Advanced' };
  const KINDS = { notes: 'Key notes', exercise: 'Exercises', homework: 'Homework', revision: 'Revision sheet', quiz: 'Quiz / Test' };
  const STATUS = { present: 'Present', absent: 'Absent', leave: 'Leave', cancelled: 'Cancelled' };
  const SCORE = { 5: 'Excellent', 4: 'Good', 3: 'Average', 2: 'Needs practice', 1: 'Struggling' };

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtD = s => s ? parseD(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const fmtDay = s => parseD(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtT = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
  const stu = id => S().students.find(s => s.id === id);
  const clsLabel = s => `Class ${s.cls} · ${s.syllabus}`;
  const portalUrl = () => { const base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'portal.html'; return !window.TD_BACKEND && Store.conn.url ? base + '?b=' + encodeURIComponent(Store.conn.url) : base; };
  const meetUrl = u => { if (!u) return ''; const acct = S().settings.meetAccount || 'mayakrishnadas@gmail.com'; return u + (u.includes('?') ? '&' : '?') + 'authuser=' + encodeURIComponent(acct); };
  const levelOf = (s, sub) => (s && s.levels && s.levels[sub]) || 'average';
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const ensure = () => { const d = S(); ['students', 'sessions', 'content', 'docs', 'tests', 'attention'].forEach(k => d[k] = d[k] || []); d.syllabus = d.syllabus || {}; d.grades = d.grades || {}; d.settings = d.settings || { cc: '91' }; d.students.forEach(s => { if (!s.room) s.room = rid(); }); };
  let current = null; // student in focus (Quick Answer, studio default)

  /* ============ FEATURES (enable / disable) ============ */
  const FEATURES = [
    { k: 'meet', name: 'Google Meet + WhatsApp', desc: 'Create a Meet link and send it to the parent', basic: true },
    { k: 'board', name: 'Whiteboard', desc: 'Pens, shapes, text, PDFs, pictures, videos', basic: true },
    { k: 'live', name: 'Live class (student view window)', desc: 'Student sees your whiteboard, camera or screen live', basic: true },
    { k: 'watchdog', name: 'Attention watchdog', desc: 'Alarm when the student is not attentive', basic: true },
    { k: 'attendance', name: 'Attendance & class records', desc: 'Present / absent, topic, homework, understanding' },
    { k: 'notes', name: 'Notes & Papers (AI)', desc: 'Key notes, exercises, homework, tests as PDF; learning levels' },
    { k: 'tests', name: 'Online tests', desc: 'Assign tests, auto-marking, results' },
    { k: 'quick', name: 'Quick answer (Ctrl+K)', desc: 'Search notes / ask AI during class' },
    { k: 'parent', name: 'Parent portal & WhatsApp updates', desc: 'Parent login, class summaries, shared documents' },
    { k: 'reports', name: 'Progress & report cards', desc: 'Charts and monthly / weekly report PDF' },
    { k: 'attention', name: 'Special attention notes', desc: 'Private / shared notes about the student' }
  ];
  const feature = k => { const f = (S().settings || {}).features || {}; if (k in f) return !!f[k]; const d = FEATURES.find(x => x.k === k); return d ? !!d.basic : true; };
  window.App = { feature };
  function applyFeatures() {
    document.body.className = document.body.className.replace(/\bno-\S+/g, '').trim();
    FEATURES.forEach(f => { if (!feature(f.k)) document.body.classList.add('no-' + f.k); });
    if (document.body.classList.contains('no-live') && window.Live && Live.isOn()) Live.stop();
  }
  (() => { const st = document.createElement('style'); st.textContent = FEATURES.map(f => `body.no-${f.k} [data-feature~="${f.k}"]{display:none!important}`).join('\n'); document.head.appendChild(st); })();
  function renderFeatures() {
    $('featList').innerHTML = ['Basic', 'Optional'].map(g => `<div class="feat-group">${g}</div>` + FEATURES.filter(f => g === 'Basic' ? f.basic : !f.basic).map(f =>
      `<label class="feat"><span><b>${f.name}</b><span class="muted small">${f.desc}</span></span><span class="switch"><input type="checkbox" data-feat="${f.k}" ${feature(f.k) ? 'checked' : ''}><i></i><em>${feature(f.k) ? 'Enabled' : 'Disabled'}</em></span></label>`).join('')).join('');
  }
  $('featList').addEventListener('change', e => {
    const k = e.target.dataset.feat; if (!k) return;
    S().settings.features = Object.assign({}, S().settings.features, { [k]: e.target.checked });
    Store.save(); applyFeatures(); renderFeatures(); toast(FEATURES.find(f => f.k === k).name + (e.target.checked ? ' enabled' : ' disabled'));
  });

  /* ============ navigation ============ */
  function show(view) {
    const need = { board: 'board', studio: 'notes', tests: 'tests' }[view]; if (need && !feature(need)) view = 'today';
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
    document.body.dataset.view = view;
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.view === view || (view === 'student' && b.dataset.view === 'students')));
    ({ today: renderToday, students: renderStudents, studio: renderStudio, tests: renderTests, settings: renderSettings, board: renderBoardOwners }[view] || (() => {}))();
    window.scrollTo(0, 0);
    try { sessionStorage.setItem('td.view', view); } catch (e) {}
  }
  $('nav').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.view); };
  document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) show(g.dataset.go); });

  /* ============ TODAY ============ */
  function slotsOn(dateStr) {
    const wd = parseD(dateStr).getDay(), out = [];
    S().students.filter(s => s.active !== false).forEach(s => (s.slots || []).forEach(sl => {
      if (+sl.day === wd && (!s.start || s.start <= dateStr)) out.push({ s, time: sl.time, dur: +sl.dur || 60, subject: sl.subject || '' });
    }));
    S().sessions.filter(x => x.date === dateStr).forEach(x => {
      if (!out.some(o => o.s.id === x.studentId && o.time === x.time)) { const s = stu(x.studentId); if (s) out.push({ s, time: x.time, dur: x.dur, subject: x.subject, extra: true }); }
    });
    return out.sort((a, b) => a.time.localeCompare(b.time));
  }
  const sessionFor = (sid, date, time) => S().sessions.find(x => x.studentId === sid && x.date === date && x.time === time);

  function renderToday() {
    const d = $('todayDate').value || today(); $('todayDate').value = d;
    $('todayTitle').textContent = d === today() ? 'Today' : fmtDay(d);
    const hr = new Date().getHours(), nm = ((S().settings.tutor || 'Maya').split(' ')[0]) || 'Maya';
    $('todayHello').textContent = `${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}, ${nm} ${hr < 12 ? '☀️' : hr < 17 ? '🌼' : '🌙'}`;
    const Q = ['Every child you teach carries a little of your kindness with them.', 'Small steps every day make big learners.', 'Your patience today becomes their confidence tomorrow.',
      'A lovely day to help someone understand something new.', 'You light the way – one lesson at a time.', 'One clear explanation can change a whole year for a student.',
      'Breathe, smile, begin. You’ve got this.', 'The best lessons are taught with warmth – and you have plenty.', 'Proud of you for showing up for your students every day.',
      'Curious minds grow where teachers care – thank you for caring.'];
    $('todayQuote').textContent = '“' + Q[Math.floor(Date.now() / 864e5) % Q.length] + '”';
    const list = slotsOn(d);
    const done = list.filter(c => sessionFor(c.s.id, d, c.time)).length;
    $('todaySub').textContent = d === today() ? `${fmtDay(d)} · ${list.length} class${list.length === 1 ? '' : 'es'}${list.length ? `, ${done} recorded` : ''}` : `${list.length} class${list.length === 1 ? '' : 'es'}`;
    if (!S().students.length) {
      $('todayList').innerHTML = `<div class="empty welcome"><div class="big-emoji">🌱</div><b>A fresh, happy start!</b><br>Add your first student with their class timings and the day's classes will bloom here.<br><br><button class="btn primary" onclick="document.getElementById('btnAddStudent').click()">+ Add your first student</button> <a class="btn" href="demo.html">🎓 Practise first</a></div>`;
    } else if (!list.length) {
      $('todayList').innerHTML = `<div class="empty welcome"><div class="big-emoji">☕</div><b>No classes today</b><br>Enjoy a calm day – or plan something lovely for the next lesson.</div>`;
    } else {
      $('todayList').innerHTML = list.map(c => {
        const x = sessionFor(c.s.id, d, c.time);
        const lvl = c.subject ? levelOf(c.s, c.subject) : '';
        return `<div class="card class-card ${x ? 'done' : ''}">
          <div class="top"><div><div class="time">${fmtT(c.time)}</div><div class="muted small">${c.dur} min${c.extra ? ' · extra' : ''}</div></div>
          <div class="right" data-feature="attendance">${x ? `<span class="badge ${x.status}">${STATUS[x.status]}</span>` : '<span class="badge">Not recorded</span>'}</div></div>
          <div class="who">${esc(c.s.name)}</div>
          <div class="meta">${esc(clsLabel(c.s))}${c.subject ? ' · ' + esc(c.subject) : ''}${lvl ? `<span data-feature="notes"> · <span class="lvl ${lvl}">${LEVELS[lvl]}</span></span>` : ''}</div>
          ${x && x.topic ? `<div class="meta">Topic: ${esc(x.topic)}</div>` : ''}
          <div class="acts">
            <button class="btn sm primary" data-start="${c.s.id}" data-subj="${esc(c.subject)}">▶ Start class</button>
            <button class="btn sm" data-meetwa="${c.s.id}" data-feature="meet">🎥 Meet → WhatsApp</button>
            ${x ? '' : `<button class="btn sm" data-feature="attendance" data-quick="present" data-sid="${c.s.id}" data-t="${c.time}" data-dur="${c.dur}" data-subj="${esc(c.subject)}">✓ Present</button>
            <button class="btn sm" data-feature="attendance" data-quick="absent" data-sid="${c.s.id}" data-t="${c.time}" data-dur="${c.dur}" data-subj="${esc(c.subject)}">✗ Absent</button>`}
            <button class="btn sm" data-feature="attendance" data-rec="${c.s.id}" data-t="${c.time}" data-dur="${c.dur}" data-subj="${esc(c.subject)}">${x ? 'Edit record' : 'Record class'}</button>
          </div></div>`;
      }).join('');
    }
    renderWeek(d);
  }

  function renderWeek(dStr) {
    const d = parseD(dStr), mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    let html = '';
    for (let i = 0; i < 7; i++) {
      const day = new Date(mon); day.setDate(mon.getDate() + i); const ds = ymd(day);
      html += `<div class="day ${ds === today() ? 'today' : ''} ${ds === dStr ? 'sel' : ''}" data-day="${ds}"><h4>${DAYS[day.getDay()]} ${day.getDate()}</h4>` +
        slotsOn(ds).map(c => { const x = sessionFor(c.s.id, ds, c.time);
          return `<div class="slot ${x ? 'st-' + x.status : ''}"><b>${fmtT(c.time)}</b>${esc(c.s.name)}${c.subject ? ' · ' + esc(c.subject) : ''}</div>`; }).join('') + '</div>';
    }
    $('weekGrid').innerHTML = html;
  }
  $('weekGrid').onclick = e => { const d = e.target.closest('[data-day]'); if (d) { $('todayDate').value = d.dataset.day; renderToday(); } };
  $('todayDate').onchange = renderToday;

  $('todayList').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = $('todayDate').value;
    if (b.dataset.start) return startClass(b.dataset.start, b.dataset.subj);
    if (b.dataset.meetwa) return meetToWhatsApp(stu(b.dataset.meetwa));
    if (b.dataset.quick) {
      const s = stu(b.dataset.sid);
      const x = { id: Store.uid(), studentId: s.id, date: d, time: b.dataset.t, dur: +b.dataset.dur, subject: b.dataset.subj, status: b.dataset.quick };
      S().sessions.push(x); Store.save(); renderToday();
      if (x.status === 'absent') toastAction(`${s.name} marked absent.`, 'WhatsApp parent', () => Docs.wa(s.parentPhone, msgAbsent(s, x)));
      else toastAction(`${s.name} marked present.`, 'Add details', () => openSession({ id: x.id }));
      return;
    }
    if (b.dataset.rec) {
      const x = sessionFor(b.dataset.rec, d, b.dataset.t);
      openSession(x ? { id: x.id } : { studentId: b.dataset.rec, date: d, time: b.dataset.t, dur: +b.dataset.dur, subject: b.dataset.subj });
    }
  };
  $('btnExtraClass').onclick = () => {
    if (!S().students.length) return toast('Add a student first.');
    const n = new Date(); openSession({ date: $('todayDate').value || today(), time: `${pad(n.getHours())}:${pad(Math.round(n.getMinutes() / 15) * 15 % 60)}`, dur: 60 });
  };

  async function startClass(sid, subject) {
    const s = stu(sid); current = sid; if (subject) qaSubject = subject; updateQaContext();
    if (feature('board')) { show('board'); await Board.open(s.id, s.name); $('boardOwner').value = s.id; }
    if (feature('live') && feature('board')) { $('liveStudent').value = s.id; return startLive(s); }
    if (feature('meet')) { if (s.meet) window.open(meetUrl(s.meet), '_blank', 'noopener'); else meetToWhatsApp(s); }
  }

  /* ---- Google Meet → WhatsApp ---- */
  let meetFor = null;
  async function meetToWhatsApp(s) {
    if (s && s.meet) return Docs.wa(s.parentPhone, msgMeet(s));
    if (s && Store.conn.url) {
      toast('Creating Google Meet in mayakrishnadas@gmail.com…');
      try { const out = await Store.call('createMeet', { title: `Tuition – ${s.name} (Class ${s.cls})`, slots: s.slots, start: today(), guests: [s.email].filter(Boolean) });
        s.meet = out.meet; s.meetEventId = out.eventId; Store.save(); refresh(); return Docs.wa(s.parentPhone, msgMeet(s)); }
      catch (e) { toast('Could not create automatically: ' + e.message, 4000); }
    }
    meetFor = s; window.open('https://meet.google.com/new?authuser=' + encodeURIComponent(S().settings.meetAccount || 'mayakrishnadas@gmail.com'), '_blank', 'noopener');
    $('meetPaste').value = ''; $('meetKeep').checked = !!s; $('meetKeep').parentElement.classList.toggle('hidden', !s); $('meetDlg').showModal();
  }
  $('meetCancel').onclick = () => $('meetDlg').close();
  $('meetSend').onclick = () => {
    const u = $('meetPaste').value.trim(); const m = u.match(/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i);
    if (!m) return toast('Paste a Meet link like https://meet.google.com/abc-defg-hij');
    const link = 'https://' + m[0];
    $('meetDlg').close();
    if (meetFor) { if ($('meetKeep').checked) { meetFor.meet = link; Store.save(); refresh(); } Docs.wa(meetFor.parentPhone, msgMeet(Object.assign({}, meetFor, { meet: link }))); }
    else { navigator.clipboard && navigator.clipboard.writeText(link); window.open('https://wa.me/?text=' + encodeURIComponent(`Join the online class on Google Meet:\n${link}\n– ${tutor()}`), '_blank', 'noopener'); }
  };
  $('btnInstantMeet').onclick = () => { meetFor = null; meetToWhatsApp(null); };

  /* ---- Live class ---- */
  async function startLive(s) {
    if (!s) return toast('Choose a student first.');
    if (!s.room) { s.room = rid(); Store.save(); }
    const ok = await Live.start(s, { onEnd: liveEnded });
    if (ok) toastAction(`Live class started. Send ${s.name.split(' ')[0]} the view link?`, 'WhatsApp link', () => Docs.wa(s.parentPhone, msgLive(s)));
  }
  function liveEnded(sum, s) {
    const att = sum.attention != null ? `, attention ${sum.attention}%` : '';
    if (feature('attendance') && sum.minutes >= 1) {
      const n = new Date(Date.now() - sum.minutes * 60000);
      let x = S().sessions.find(y => y.studentId === s.id && y.date === today() && Math.abs(toMin(y.time) - toMin(`${pad(n.getHours())}:${pad(n.getMinutes())}`)) < 90);
      if (!x) { x = { id: Store.uid(), studentId: s.id, date: today(), time: `${pad(n.getHours())}:${pad(Math.floor(n.getMinutes() / 15) * 15)}`, dur: Math.max(15, Math.round(sum.minutes / 15) * 15), status: 'present' }; S().sessions.push(x); }
      x.attention = sum.attention; x.alerts = sum.events; Store.save();
      toastAction(`Class ended (${sum.minutes} min${att}).`, 'Add topic & homework', () => openSession({ id: x.id }));
    } else toast(`Class ended (${sum.minutes} min${att}, ${sum.alerts} attention alert${sum.alerts === 1 ? '' : 's'}).`, 5000);
    refresh();
  }
  const toMin = t => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
  $('liveStart').onclick = () => { const s = stu($('liveStudent').value); if (!s) return toast('Choose a student first.'); if (Board.owner !== s.id) { Board.open(s.id, s.name); $('boardOwner').value = s.id; } current = s.id; startLive(s); };
  $('liveEnd').onclick = () => { if (confirm('End the live class?')) Live.stop(); };
  $('liveWa').onclick = () => { const s = Live.student; if (s) Docs.wa(s.parentPhone, msgLive(s)); };

  /* ============ STUDENTS ============ */
  function monthStats(sid, ym) {
    const xs = S().sessions.filter(x => x.studentId === sid && x.date.startsWith(ym) && x.status !== 'cancelled');
    const pres = xs.filter(x => x.status === 'present').length;
    return { held: xs.length, present: pres, pct: xs.length ? Math.round(pres * 100 / xs.length) : null };
  }
  function renderStudents() {
    const q = $('stuSearch').value.trim().toLowerCase(), ym = today().slice(0, 7);
    const list = S().students.filter(s => !q || (s.name + ' class ' + s.cls + ' ' + s.syllabus + ' ' + (s.parent || '')).toLowerCase().includes(q))
      .sort((a, b) => (b.active !== false) - (a.active !== false) || a.name.localeCompare(b.name));
    if (!S().students.length) { $('studentList').innerHTML = `<div class="empty">No students yet. Click <b>+ Add student</b> to register one.</div>`; return; }
    $('studentList').innerHTML = `<table><thead><tr><th>Student</th><th>Class</th><th>Subjects &amp; level</th><th>Timings</th><th>Parent</th><th>This month</th></tr></thead><tbody>` +
      list.map(s => { const m = monthStats(s.id, ym);
        return `<tr class="click ${s.active === false ? 'inactive' : ''}" data-sid="${s.id}"><td><b>${esc(s.name)}</b>${s.active === false ? ' <span class="badge">inactive</span>' : ''}<div class="muted small">${esc(s.school || '')}</div></td>
        <td>${esc(s.cls)}<div class="muted small">${esc(s.syllabus)}</div></td>
        <td>${(s.subjects || []).map(x => `<span class="subj">${esc(x)} <span data-feature="notes" class="lvl ${levelOf(s, x)}">${LEVELS[levelOf(s, x)]}</span></span>`).join(' ')}</td>
        <td class="small">${(s.slots || []).map(sl => `${DAYS[sl.day]} ${fmtT(sl.time)}`).join('<br>') || '–'}</td>
        <td>${esc(s.parent || '')}<div class="muted small">${esc(s.parentPhone || '')}</div></td>
        <td>${m.held ? `${m.present}/${m.held} <span class="muted small">(${m.pct}%)</span>` : '<span class="muted">–</span>'}</td></tr>`; }).join('') + '</tbody></table>';
  }
  $('stuSearch').oninput = renderStudents;
  $('studentList').onclick = e => { const r = e.target.closest('[data-sid]'); if (r) openProfile(r.dataset.sid); };

  /* --- student dialog --- */
  const stuDlg = $('stuDlg'), stuForm = $('stuForm');
  let editingStu = null;
  stuForm.cls.innerHTML = CLASSES.map(c => `<option>${c}</option>`).join('');

  function levelRow(sub, val) {
    return `<div class="lvl-row" data-sub="${esc(sub)}"><span>${esc(sub)}</span><div class="seg">${Object.entries(LEVELS).map(([k, l]) =>
      `<label class="${k}"><input type="radio" name="lv_${esc(sub)}" value="${k}" ${val === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>`;
  }
  function drawSubjects(sel, levels) {
    const all = [...new Set([...SUBJECTS, ...sel])];
    $('subjBoxes').innerHTML = all.map(x => `<label class="chip"><input type="checkbox" value="${esc(x)}" ${sel.includes(x) ? 'checked' : ''}>${esc(x)}</label>`).join('');
    drawLevels(levels);
  }
  function chosenSubjects() {
    const s = [...$('subjBoxes').querySelectorAll('input:checked')].map(i => i.value);
    $('subjOther').value.split(',').map(x => x.trim()).filter(Boolean).forEach(x => { if (!s.includes(x)) s.push(x); });
    return s;
  }
  function currentLevels() {
    const out = {}; $('levelRows').querySelectorAll('.lvl-row').forEach(r => { const c = r.querySelector('input:checked'); out[r.dataset.sub] = c ? c.value : 'average'; }); return out;
  }
  function drawLevels(levels) {
    levels = Object.assign(currentLevels(), levels || {});
    const subs = chosenSubjects();
    $('levelRows').innerHTML = subs.length ? subs.map(x => levelRow(x, levels[x] || 'average')).join('') : '<p class="muted small">Tick subjects above to set the level for each.</p>';
  }
  $('subjBoxes').onchange = () => drawLevels(); $('subjOther').onchange = () => drawLevels();

  function slotRow(sl = {}) {
    const subs = chosenSubjects();
    const div = document.createElement('div'); div.className = 'slot-row';
    div.innerHTML = `<select class="sd">${DAYS.map((d, i) => `<option value="${i}" ${+sl.day === i ? 'selected' : ''}>${d}</option>`).join('')}</select>
      <input type="time" class="st" value="${sl.time || '17:00'}"><select class="sdur">${[30, 45, 60, 75, 90, 120].map(m => `<option ${+(sl.dur || 60) === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <input class="ssub" placeholder="Subject (optional)" value="${esc(sl.subject || '')}" list="subjList">
      <button type="button" class="btn sm" title="Remove">✕</button>`;
    div.querySelector('button').onclick = () => div.remove();
    $('slotRows').appendChild(div);
  }
  $('addSlot').onclick = () => { const rows = $('slotRows').querySelectorAll('.slot-row'); const last = rows[rows.length - 1];
    slotRow(last ? { day: (+last.querySelector('.sd').value + 1) % 7, time: last.querySelector('.st').value, dur: last.querySelector('.sdur').value } : {}); };

  function openStudent(id) {
    editingStu = id ? stu(id) : null;
    const s = editingStu || { syllabus: 'CBSE', cls: '6', active: true, subjects: [], levels: {}, slots: [], start: today() };
    $('stuDlgTitle').textContent = id ? 'Edit student' : 'Add student';
    ['name', 'cls', 'syllabus', 'school', 'parent', 'parentPhone', 'parentPhone2', 'phone', 'email', 'fee', 'start', 'meet', 'remarks'].forEach(k => { if (stuForm[k]) stuForm[k].value = s[k] ?? ''; });
    stuForm.active.checked = s.active !== false;
    $('subjOther').value = ''; $('levelRows').innerHTML = '';
    drawSubjects(s.subjects || [], s.levels || {});
    $('slotRows').innerHTML = ''; (s.slots || []).forEach(slotRow); if (!(s.slots || []).length) slotRow({ day: 1 });
    $('stuDelete').classList.toggle('hidden', !id);
    $('meetMsg').textContent = ''; delete stuForm.dataset.eventId;
    stuDlg.showModal(); stuForm.name.focus();
  }
  function readStudent() {
    const f = stuForm, o = {};
    ['name', 'cls', 'syllabus', 'school', 'parent', 'parentPhone', 'parentPhone2', 'phone', 'email', 'fee', 'start', 'meet', 'remarks'].forEach(k => o[k] = f[k].value.trim());
    o.active = f.active.checked; o.subjects = chosenSubjects(); o.levels = currentLevels();
    o.slots = [...$('slotRows').querySelectorAll('.slot-row')].map(r => ({ day: +r.querySelector('.sd').value, time: r.querySelector('.st').value, dur: +r.querySelector('.sdur').value, subject: r.querySelector('.ssub').value.trim() })).filter(x => x.time);
    return o;
  }
  $('btnAddStudent').onclick = () => openStudent(null);
  $('stuCancel').onclick = () => stuDlg.close();
  stuForm.onsubmit = e => {
    e.preventDefault();
    const o = readStudent();
    if (!o.subjects.length) return toast('Tick at least one subject.');
    if (!o.slots.length) return toast('Add at least one class timing.');
    if (Docs.phoneFull(o.parentPhone).length < 11) return toast('Enter the parent WhatsApp number (10 digits).');
    let s;
    if (editingStu) { s = Object.assign(editingStu, o); }
    else { s = Object.assign({ id: Store.uid(), created: today(), code: newCode(), pin: newPin(), room: rid(), meetEventId: stuForm.dataset.eventId || '' }, o); S().students.push(s); }
    delete stuForm.dataset.eventId;
    Store.save(); stuDlg.close();
    toast(`${s.name} saved.`);
    if (!editingStu) {
      if (feature('live')) toastAction(`${s.name} added.`, 'Send class link on WhatsApp', () => Docs.wa(s.parentPhone, msgLive(s)));
      else if (feature('meet')) toastAction(`${s.name} added.`, 'Send Meet link on WhatsApp', () => meetToWhatsApp(s));
      else if (feature('parent')) toastAction(`${s.name} added.`, 'Send portal login to parent', () => Docs.wa(s.parentPhone, msgLogin(s)));
    }
    const v = document.querySelector('.view.active').id.replace('view-', '');
    if (v === 'student') openProfile(s.id); else show(v);
  };
  $('stuDelete').onclick = () => {
    if (!editingStu || !confirm(`Delete ${editingStu.name} and all their class records? This cannot be undone. (Tip: untick "Active" instead to keep history.)`)) return;
    const id = editingStu.id;
    S().students = S().students.filter(s => s.id !== id);
    ['sessions', 'docs', 'tests', 'attention'].forEach(k => S()[k] = S()[k].filter(x => x.studentId !== id));
    Store.save(); stuDlg.close(); show('students');
  };
  $('btnCreateMeet').onclick = async () => {
    const o = readStudent();
    if (!o.name) return toast('Enter the student name first.');
    if (!Store.conn.url) return toast('Connect the Google Sheet in Settings first – the Meet is created in mayakrishnadas@gmail.com.', 4000);
    $('meetMsg').textContent = 'Creating Meet in Google Calendar…';
    try {
      const out = await Store.call('createMeet', { title: `Tuition – ${o.name} (Class ${o.cls})`, slots: o.slots, start: o.start || today(), guests: [o.email].filter(Boolean),
        eventId: editingStu && editingStu.meetEventId });
      stuForm.meet.value = out.meet; if (editingStu) editingStu.meetEventId = out.eventId; else stuForm.dataset.eventId = out.eventId;
      $('meetMsg').textContent = 'Meet link created and the class added to Google Calendar.';
    } catch (err) { $('meetMsg').textContent = 'Could not create Meet: ' + err.message; }
  };

  function newCode() { let c; do { c = 'S' + Math.floor(1000 + Math.random() * 9000); } while (S().students.some(s => s.code === c)); return c; }
  function newPin() { return String(Math.floor(1000 + Math.random() * 9000)); }

  /* ============ PROFILE ============ */
  let profId = null, profTab = 'overview', profMonth = today().slice(0, 7);
  function openProfile(id, tab) {
    profId = id; if (tab) profTab = tab; current = id; updateQaContext();
    show('student'); renderProfile();
  }
  function renderProfile() {
    const s = stu(profId); if (!s) return show('students');
    $('spName').textContent = s.name;
    $('spMeta').innerHTML = `${esc(clsLabel(s))}${s.school ? ' · ' + esc(s.school) : ''} · Parent: ${esc(s.parent || '–')} (${esc(s.parentPhone || '–')})`;
    const tb = document.querySelector(`#spTabs button[data-tab="${profTab}"]`); if (!tb || (tb.dataset.feature && !feature(tb.dataset.feature))) profTab = 'overview';
    document.querySelectorAll('#spTabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === profTab));
    $('spBody').innerHTML = ({ overview: tabOverview, progress: tabProgress, sessions: tabSessions, tests: tabTests, docs: tabDocs, attention: tabAttention, report: tabReport, parent: tabParent }[profTab])(s);
  }
  $('spTabs').onclick = e => { const b = e.target.closest('button'); if (b) { profTab = b.dataset.tab; renderProfile(); } };
  $('spEdit').onclick = () => openStudent(profId);
  $('spLog').onclick = () => { const n = new Date(); openSession({ studentId: profId, date: today(), time: `${pad(n.getHours())}:00`, dur: 60 }); };
  $('spStart').onclick = () => startClass(profId);
  $('spMeetWa').onclick = () => meetToWhatsApp(stu(profId));
  function tabOverview(s) {
    const row = (k, v) => v ? `<div class="kv"><span>${k}</span><div>${v}</div></div>` : '';
    return `<div class="grid2"><div class="card"><h3>Student</h3>
        ${row('Class', esc(clsLabel(s)))}${row('Subjects', (s.subjects || []).map(x => esc(x) + (feature('notes') ? ` <span class="lvl ${levelOf(s, x)}">${LEVELS[levelOf(s, x)]}</span>` : '')).join(', '))}
        ${row('Timings', (s.slots || []).map(sl => `${DAYS[sl.day]} ${fmtT(sl.time)} (${sl.dur} min)${sl.subject ? ' – ' + esc(sl.subject) : ''}`).join('<br>'))}
        ${row('Parent', esc(s.parent || ''))}${row('WhatsApp', esc(s.parentPhone || ''))}${row('School', esc(s.school || ''))}${row('Fee', s.fee ? '₹' + esc(s.fee) : '')}${row('Notes', esc(s.remarks || ''))}
        <button class="btn sm" onclick="document.getElementById('spEdit').click()">Edit details</button></div>
      <div class="card"><h3>Class links</h3>
        <div data-feature="meet"><div class="kv"><span>Google Meet</span><div>${s.meet ? `<a href="${esc(meetUrl(s.meet))}" target="_blank" rel="noopener">${esc(s.meet)}</a>` : '<span class="muted">Not created yet</span>'}</div></div>
          <div class="row-gap wrap" style="margin:6px 0 14px"><button class="btn sm primary" data-ov="meetwa">🎥 ${s.meet ? 'Send Meet link on WhatsApp' : 'Create Meet & send on WhatsApp'}</button>${s.meet ? `<button class="btn sm" data-ov="meetopen">Open Meet</button>` : ''}</div></div>
        <div data-feature="live"><div class="kv"><span>Student view window</span><div class="small break">${esc(Live.link(s))}</div></div>
          <div class="row-gap wrap" style="margin-top:6px"><button class="btn sm primary" data-ov="livewa">Send view link on WhatsApp</button><button class="btn sm" data-ov="livecopy">Copy</button></div></div>
      </div></div>`;
  }

  const sesOf = sid => S().sessions.filter(x => x.studentId === sid).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  function testPct(t) { const r = testResult(t); return r && r.total ? Math.round(r.got * 100 / r.total) : null; }

  function tabProgress(s) {
    const ym = today().slice(0, 7), m = monthStats(s.id, ym), xs = sesOf(s.id);
    const scored = xs.filter(x => x.score).slice(0, 12).reverse();
    const avg = scored.length ? (scored.reduce((a, x) => a + +x.score, 0) / scored.length).toFixed(1) : '–';
    const hw = xs.filter(x => x.hwDone).slice(0, 10); const hwPct = hw.length ? Math.round(hw.filter(x => x.hwDone === 'done').length * 100 / hw.length) : null;
    const tests = S().tests.filter(t => t.studentId === s.id).map(testPct).filter(v => v != null);
    const tAvg = tests.length ? Math.round(tests.reduce((a, b) => a + b, 0) / tests.length) : null;
    const bars = scored.map(x => `<div class="bar" title="${fmtD(x.date)}: ${SCORE[x.score]}"><i style="height:${x.score * 20}%" class="s${x.score}"></i><span>${parseD(x.date).getDate()}</span></div>`).join('');
    const att = S().attention.filter(a => a.studentId === s.id).slice(-3).reverse();
    return `<div class="stats">
        <div class="stat"><div class="n">${m.pct == null ? '–' : m.pct + '%'}</div><div class="l">Attendance this month (${m.present}/${m.held})</div></div>
        <div class="stat"><div class="n">${avg}</div><div class="l">Avg understanding (last ${scored.length || 0})</div></div>
        <div class="stat"><div class="n">${hwPct == null ? '–' : hwPct + '%'}</div><div class="l">Homework completed</div></div>
        <div class="stat"><div class="n">${tAvg == null ? '–' : tAvg + '%'}</div><div class="l">Average test score</div></div></div>
      <div class="grid2">
        <div class="card"><h3>Understanding, class by class</h3>${scored.length ? `<div class="bars">${bars}</div><p class="muted small">5 Excellent · 4 Good · 3 Average · 2 Needs practice · 1 Struggling</p>` : '<p class="muted">Record classes with an understanding rating to see the trend.</p>'}</div>
        <div class="card"><h3>Learning level by subject</h3><p class="muted small">Notes, exercises and tests are prepared at this level.</p>
          ${(s.subjects || []).map(x => `<div class="lvl-line"><span>${esc(x)}</span><select data-lvl="${esc(x)}">${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}" ${levelOf(s, x) === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <button class="btn sm" data-prep="${esc(x)}">Prepare material</button></div>`).join('')}</div>
      </div>
      <div class="grid2">
        <div class="card"><h3>Recent classes</h3>${xs.slice(0, 5).map(sesLine).join('') || '<p class="muted">No classes recorded yet.</p>'}</div>
        <div class="card"><h3>Special attention</h3>${att.map(a => `<div class="att-line"><span class="muted small">${fmtD(a.date)}</span> ${esc(a.text)} ${a.share ? '<span class="badge">shared</span>' : ''}</div>`).join('') || '<p class="muted">Nothing noted.</p>'}
          <button class="link" data-tabgo="attention">View all</button></div>
      </div>`;
  }
  const sesLine = x => `<div class="ses-line" data-ses="${x.id}"><div><b>${fmtD(x.date)}</b> <span class="muted small">${fmtT(x.time)} · ${esc(x.subject || '')}</span></div>
    <div>${x.status !== 'present' ? `<span class="badge ${x.status}">${STATUS[x.status]}</span>` : ''} ${esc(x.topic || '')} ${x.score ? `<span class="lvl s${x.score}">${SCORE[x.score]}</span>` : ''}</div></div>`;

  function tabSessions(s) {
    const xs = sesOf(s.id).filter(x => x.date.startsWith(profMonth)).reverse();
    const m = monthStats(s.id, profMonth);
    const hours = xs.filter(x => x.status === 'present').reduce((a, x) => a + (+x.dur || 0), 0) / 60;
    return `<div class="row-gap wrap" style="margin-bottom:12px"><input type="month" id="profMonth" value="${profMonth}">
      <span class="muted">${m.present} present of ${m.held} classes${m.pct != null ? ` (${m.pct}%)` : ''} · ${hours.toFixed(1)} hours taught${s.fee ? ` · Fee ₹${esc(s.fee)}` : ''}</span></div>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Status</th><th>Subject</th><th>Topic</th><th>Homework</th><th>Understanding</th><th></th></tr></thead><tbody>
      ${xs.map(x => `<tr class="click" data-ses="${x.id}"><td>${fmtD(x.date)}<div class="muted small">${fmtT(x.time)} · ${x.dur}m</div></td><td><span class="badge ${x.status}">${STATUS[x.status]}</span></td>
        <td>${esc(x.subject || '')}</td><td>${esc(x.topic || '')}</td><td>${esc(x.homework || '')}${x.hwDone ? `<div class="muted small">prev: ${x.hwDone}</div>` : ''}</td><td>${x.score ? SCORE[x.score] : ''}${x.attention != null ? `<div class="muted small">Attention ${x.attention}%${x.alerts && x.alerts.length ? ' · ' + x.alerts.length + ' alert(s)' : ''}</div>` : ''}</td>
        <td><button class="btn sm" data-wases="${x.id}" title="Send summary to parent">WhatsApp</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No classes recorded this month.</td></tr>'}
      </tbody></table></div>`;
  }

  function tabTests(s) {
    const ts = S().tests.filter(t => t.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    return `<div class="row-gap" style="margin-bottom:12px"><button class="btn" data-newpaper="1">+ Record paper test marks</button><button class="btn" data-prepq="1">Prepare a test</button></div>
      <div class="table-wrap">${testTable(ts, false)}</div>`;
  }
  function tabDocs(s) {
    const ds = S().docs.filter(d => d.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    return `<div class="row-gap" style="margin-bottom:12px"><label class="btn file">⬆ Upload a PDF / photo to send<input type="file" id="docUpload" accept="application/pdf,image/*" hidden></label>
      <span class="muted small">Question papers, report cards, worksheets… saved to Drive and shared with the parent.</span></div>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Portal</th><th></th></tr></thead><tbody>
      ${ds.map(d => `<tr><td>${fmtD(d.date)}</td><td>${esc(d.kind)}</td><td><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.title)}</a></td><td>${d.portal ? 'Visible' : 'Hidden'}</td>
        <td><button class="btn sm" data-wadoc="${d.id}">WhatsApp</button> <button class="btn sm" data-togdoc="${d.id}">${d.portal ? 'Hide' : 'Show'}</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing shared yet.</td></tr>'}
      </tbody></table></div>`;
  }
  function tabAttention(s) {
    const as = S().attention.filter(a => a.studentId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    return `<div class="card" style="margin-bottom:12px"><div class="row-gap wrap"><input id="attText" class="grow" placeholder="e.g. Confuses place value in 4-digit numbers; revise before test">
      <label class="check"><input type="checkbox" id="attShare"> Share with parent</label><button class="btn primary" id="attAdd">Add note</button></div></div>
      ${as.map(a => `<div class="card att-card"><div class="row-gap"><b>${fmtD(a.date)}</b><span class="grow"></span>
        <label class="check small"><input type="checkbox" data-attshare="${a.id}" ${a.share ? 'checked' : ''}> Parent can see</label>
        <button class="btn sm" data-attdone="${a.id}">${a.resolved ? 'Reopen' : 'Mark resolved'}</button><button class="btn sm danger" data-attdel="${a.id}">Delete</button></div>
        <p class="${a.resolved ? 'muted strike' : ''}">${esc(a.text)}</p></div>`).join('') || '<p class="muted">No special attention notes yet.</p>'}`;
  }
  function tabReport(s) {
    return `<div class="card report-card"><div class="form-grid">
      <label>Report for<select id="repKind"><option value="month">A month</option><option value="week">A week</option></select></label>
      <label>Period<input type="month" id="repMonth" value="${today().slice(0, 7)}"><input type="date" id="repWeek" class="hidden" value="${today()}"></label>
      <label class="full">Your remarks<textarea id="repRemarks" rows="4" placeholder="Overall progress, strengths, areas to improve, advice for parents"></textarea></label></div>
      <div class="row-gap wrap" style="margin-top:12px"><button class="btn" id="repAI">✨ Draft remarks with AI</button><span class="grow"></span>
      <button class="btn" id="repPdf">⬇ Download report card</button><button class="btn primary" id="repSend">Send to parent</button></div>
      <p class="muted small" id="repMsg"></p></div>`;
  }
  function tabParent(s) {
    return `<div class="grid2"><div class="card"><h3>Parent portal login</h3>
      <div class="cred"><div><span class="muted small">Portal</span><b>${esc(portalUrl())}</b></div><div><span class="muted small">Student code</span><b>${esc(s.code)}</b></div><div><span class="muted small">PIN</span><b>${esc(s.pin)}</b></div></div>
      <p class="muted small">The parent sees daily class summaries, weekly and monthly progress, test results and documents you've shared. The student uses the same login to take online tests.</p>
      <div class="row-gap wrap"><button class="btn primary" id="sendLogin">WhatsApp login to parent</button><button class="btn" id="newPin">Change PIN</button></div>
      ${Store.conn.url ? '' : '<p class="err small">The portal works once the Google Sheet is connected (Settings).</p>'}</div>
      <div class="card"><h3>Class link</h3>${s.meet ? `<p><a href="${esc(s.meet)}" target="_blank" rel="noopener">${esc(s.meet)}</a></p>` : '<p class="muted">No Meet link yet – Edit details → Create Meet link.</p>'}
      <button class="btn" id="sendMeet" ${s.meet ? '' : 'disabled'}>WhatsApp class link &amp; timings</button></div></div>`;
  }

  $('spBody').addEventListener('click', async e => {
    const s = stu(profId); const t = e.target.closest('[data-ov],[data-ses],[data-wases],[data-tabgo],[data-prep],[data-prepq],[data-newpaper],[data-wadoc],[data-togdoc],[data-attdone],[data-attdel],[data-test],button,a');
    if (!t) return;
    if (t.dataset.wases) { e.stopPropagation(); const x = S().sessions.find(y => y.id === t.dataset.wases); return Docs.wa(s.parentPhone, x.status === 'present' ? msgSummary(s, x) : msgAbsent(s, x)); }
    if (t.dataset.ses) return openSession({ id: t.dataset.ses });
    if (t.dataset.tabgo) { profTab = t.dataset.tabgo; return renderProfile(); }
    if (t.dataset.prep) return prepareFor(s.id, t.dataset.prep, 'notes');
    if (t.dataset.prepq) return prepareFor(s.id, (s.subjects || [])[0], 'quiz');
    if (t.dataset.newpaper) return openPaper(s.id);
    if (t.dataset.test) return openGrade(t.dataset.test);
    if (t.dataset.wadoc) { const d = S().docs.find(x => x.id === t.dataset.wadoc); return Docs.wa(s.parentPhone, msgDoc(s, d)); }
    if (t.dataset.togdoc) { const d = S().docs.find(x => x.id === t.dataset.togdoc); d.portal = !d.portal; Store.save(); return renderProfile(); }
    if (t.dataset.attdone) { const a = S().attention.find(x => x.id === t.dataset.attdone); a.resolved = !a.resolved; Store.save(); return renderProfile(); }
    if (t.dataset.attdel) { if (!confirm('Delete this note?')) return; S().attention = S().attention.filter(x => x.id !== t.dataset.attdel); Store.save(); return renderProfile(); }
    if (t.id === 'attAdd') { const v = $('attText').value.trim(); if (!v) return; S().attention.push({ id: Store.uid(), studentId: s.id, date: today(), text: v, share: $('attShare').checked }); Store.save(); return renderProfile(); }
    if (t.dataset.ov === 'meetwa') return meetToWhatsApp(s);
    if (t.dataset.ov === 'meetopen') return window.open(meetUrl(s.meet), '_blank', 'noopener');
    if (t.dataset.ov === 'livewa') return Docs.wa(s.parentPhone, msgLive(s));
    if (t.dataset.ov === 'livecopy') { navigator.clipboard.writeText(Live.link(s)); return toast('Copied.'); }
    if (t.id === 'sendLogin') return Docs.wa(s.parentPhone, msgLogin(s));
    if (t.id === 'sendMeet') return Docs.wa(s.parentPhone, msgMeet(s));
    if (t.id === 'newPin') { if (!confirm('Create a new PIN? The old one stops working.')) return; s.pin = newPin(); Store.save(); renderProfile(); return toast('New PIN: ' + s.pin); }
    if (t.id === 'repPdf' || t.id === 'repSend') return reportCard(s, t.id === 'repSend');
    if (t.id === 'repAI') return reportAI(s);
  });
  $('spBody').addEventListener('change', async e => {
    const s = stu(profId), t = e.target;
    if (t.id === 'profMonth') { profMonth = t.value; return renderProfile(); }
    if (t.dataset.lvl) { s.levels = s.levels || {}; s.levels[t.dataset.lvl] = t.value; Store.save(); return toast(`${t.dataset.lvl}: ${LEVELS[t.value]}`); }
    if (t.dataset.attshare) { const a = S().attention.find(x => x.id === t.dataset.attshare); a.share = t.checked; Store.save(); return; }
    if (t.id === 'repKind') { $('repMonth').classList.toggle('hidden', t.value !== 'month'); $('repWeek').classList.toggle('hidden', t.value !== 'week'); return; }
    if (t.id === 'docUpload' && t.files[0]) {
      const f = t.files[0]; t.value = '';
      const title = prompt('Title for this document', f.name.replace(/\.[^.]+$/, '')); if (!title) return;
      const kind = prompt('Type (e.g. Question paper, Worksheet, Report card)', 'Worksheet') || 'Document';
      await shareBlob(s, f, f.name, title, kind, true, null);
    }
  });

  /* ============ SESSION dialog ============ */
  const sesDlg = $('sesDlg'), sesForm = $('sesForm'); let editingSes = null;
  function fillSesSubjects(sid, val) {
    const s = stu(sid); const subs = s ? (s.subjects || []) : [];
    $('sesSubject').innerHTML = '<option value="">–</option>' + subs.map(x => `<option ${x === val ? 'selected' : ''}>${esc(x)}</option>`).join('');
  }
  function openSession(o) {
    editingSes = o.id ? S().sessions.find(x => x.id === o.id) : null;
    const x = editingSes || Object.assign({ status: 'present', dur: 60 }, o);
    $('sesStudent').innerHTML = S().students.filter(s => s.active !== false || s.id === x.studentId).map(s => `<option value="${s.id}">${esc(s.name)} – Class ${esc(s.cls)}</option>`).join('');
    if (x.studentId) $('sesStudent').value = x.studentId;
    fillSesSubjects($('sesStudent').value, x.subject);
    ['date', 'time', 'dur', 'status', 'topic', 'homework', 'score', 'hwDone', 'summary'].forEach(k => sesForm[k].value = x[k] ?? '');
    const att = editingSes && S().attention.find(a => a.sessionId === editingSes.id);
    sesForm.attention.value = att ? att.text : ''; sesForm.attShare.checked = att ? !!att.share : false;
    $('sesTitle').textContent = editingSes ? 'Class record' : 'Record a class';
    $('sesDelete').classList.toggle('hidden', !editingSes);
    sesDlg.showModal();
  }
  $('sesStudent').onchange = () => fillSesSubjects($('sesStudent').value);
  $('sesCancel').onclick = () => sesDlg.close();
  function saveSession() {
    const f = sesForm; if (!f.date.value || !f.time.value) { toast('Date and time are needed.'); return null; }
    const o = { studentId: f.studentId.value }; ['date', 'time', 'status', 'topic', 'homework', 'score', 'hwDone', 'summary', 'subject'].forEach(k => o[k] = f[k].value.trim()); o.dur = +f.dur.value || 60;
    let x = editingSes; if (x) Object.assign(x, o); else { x = Object.assign({ id: Store.uid() }, o); S().sessions.push(x); }
    const txt = f.attention.value.trim(); let att = S().attention.find(a => a.sessionId === x.id);
    if (txt) { if (att) Object.assign(att, { text: txt, share: f.attShare.checked }); else S().attention.push({ id: Store.uid(), sessionId: x.id, studentId: x.studentId, date: x.date, text: txt, share: f.attShare.checked }); }
    else if (att) S().attention = S().attention.filter(a => a !== att);
    Store.save(); sesDlg.close(); refresh(); return x;
  }
  sesForm.onsubmit = e => { e.preventDefault(); if (saveSession()) toast('Class saved.'); };
  $('sesSaveWa').onclick = () => { const x = saveSession(); if (!x) return; const s = stu(x.studentId); Docs.wa(s.parentPhone, x.status === 'present' ? msgSummary(s, x) : msgAbsent(s, x)); x.sentAt = Date.now(); Store.save(); };
  $('sesDelete').onclick = () => { if (!confirm('Delete this class record?')) return; S().sessions = S().sessions.filter(x => x !== editingSes); S().attention = S().attention.filter(a => a.sessionId !== editingSes.id); Store.save(); sesDlg.close(); refresh(); };

  function refresh() {
    const v = document.querySelector('.view.active').id.replace('view-', '');
    if (v === 'student') renderProfile(); else if (v === 'today') renderToday(); else if (v === 'students') renderStudents(); else if (v === 'tests') renderTests();
  }

  /* ============ messages ============ */
  const tutor = () => S().settings.tutor || 'Your tutor';
  const msgSummary = (s, x) => [`Dear ${s.parent || 'Parent'},`, `Class update for *${s.name}* – ${fmtD(x.date)}${x.subject ? ', ' + x.subject : ''}`,
    x.topic && `📘 Topic: ${x.topic}`, x.score && `⭐ Understanding: ${SCORE[x.score]} (${x.score}/5)`, x.homework && `📝 Homework: ${x.homework}`,
    x.hwDone && `Previous homework: ${{ done: 'done ✅', partial: 'partly done', not: 'not done' }[x.hwDone]}`, x.summary && `\n${x.summary}`,
    (() => { const a = S().attention.find(y => y.sessionId === x.id && y.share); return a ? `\n🔔 Please note: ${a.text}` : ''; })(),
    feature('parent') && `\nDaily & monthly progress: ${portalUrl()}`, `– ${tutor()}`].filter(Boolean).join('\n');
  const msgAbsent = (s, x) => `Dear ${s.parent || 'Parent'},\n${s.name} ${x.status === 'leave' ? 'was on leave for' : x.status === 'cancelled' ? 'had no class (cancelled) at' : 'did not attend'} the ${fmtT(x.time)} class on ${fmtD(x.date)}${x.subject ? ' (' + x.subject + ')' : ''}.${x.status === 'absent' ? '\nPlease let me know if we should reschedule.' : ''}\n– ${tutor()}`;
  const msgLogin = s => `Dear ${s.parent || 'Parent'},\nYou can follow ${s.name}'s classes, homework, tests and progress here:\n${portalUrl()}\nStudent code: *${s.code}*\nPIN: *${s.pin}*\n– ${tutor()}`;
  const msgMeet = s => `Dear ${s.parent || 'Parent'},\nOnline class link for ${s.name} (Google Meet):\n${s.meet}\nTimings: ${(s.slots || []).map(sl => `${DAYS[sl.day]} ${fmtT(sl.time)}`).join(', ')}\nPlease join 2 minutes early with notebook and pen.\n– ${tutor()}`;
  const msgLive = s => `Dear ${s.parent || 'Parent'},\nClass view link for ${s.name} – open it at class time on a phone or laptop and tap *Join class*:\n${Live.link(s)}\nPlease allow camera and microphone, and keep the screen open during the class.${s.meet ? `\nBackup (Google Meet): ${s.meet}` : ''}\n– ${tutor()}`;
  const msgDoc = (s, d) => `Dear ${s.parent || 'Parent'},\n${d.kind} for ${s.name}: *${d.title}*\n${d.url}\n– ${tutor()}`;
  const msgTest = (s, t) => `Dear ${s.parent || 'Parent'},\nAn online test is ready for ${s.name}: *${t.title}* (${t.timeMin} min${t.due ? ', due ' + fmtD(t.due) : ''}).\nOpen ${portalUrl()}${portalUrl().includes('?') ? '&' : '?'}c=${s.code}\nPIN: ${s.pin} → Tests → Start.\n– ${tutor()}`;

  function toastAction(msg, label, fn) {
    const t = $('toast'); t.innerHTML = `${esc(msg)} <button class="toast-btn">${esc(label)}</button>`; t.classList.add('show');
    t.querySelector('button').onclick = () => { t.classList.remove('show'); fn(); };
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 7000);
  }

  /* ============ STUDIO (notes & papers) ============ */
  let nKind = 'notes', nChap = null, nQuiz = null, nPreview = false;
  const studio = { sid: '', cls: '6', syl: 'CBSE', sub: 'Mathematics', level: 'average' };
  const chapKey = () => `${studio.cls}|${studio.syl}|${studio.sub}`;
  const contentFind = () => S().content.find(c => c.cls === studio.cls && c.syllabus === studio.syl && c.subject === studio.sub && c.chapter === nChap && c.kind === nKind && (c.level || 'average') === studio.level);

  function prepareFor(sid, sub, kind) {
    const s = stu(sid); studio.sid = sid; studio.cls = s.cls; studio.syl = s.syllabus; studio.sub = sub || (s.subjects || [])[0] || 'Mathematics'; studio.level = levelOf(s, studio.sub);
    nKind = kind || 'notes'; nChap = null; show('studio');
  }
  function renderStudio() {
    const s = studio.sid && stu(studio.sid);
    $('nFor').innerHTML = '<option value="">Any student (choose class)</option>' + S().students.filter(x => x.active !== false).map(x => `<option value="${x.id}">${esc(x.name)} – Class ${esc(x.cls)} ${esc(x.syllabus)}</option>`).join('');
    $('nFor').value = studio.sid || '';
    $('nClass').innerHTML = CLASSES.map(c => `<option>${c}</option>`).join(''); $('nClass').value = studio.cls; $('nSyl').value = studio.syl;
    $('nClass').disabled = $('nSyl').disabled = !!s;
    const subs = s ? (s.subjects || []) : SUBJECTS; if (!subs.includes(studio.sub)) studio.sub = subs[0];
    $('nSub').innerHTML = subs.map(x => `<option>${esc(x)}</option>`).join(''); $('nSub').value = studio.sub;
    if (s) studio.level = levelOf(s, studio.sub);
    $('nLevel').value = studio.level;
    document.querySelectorAll('#nKinds button').forEach(b => b.classList.toggle('active', b.dataset.kind === nKind));
    renderChapters(); loadContent();
  }
  function renderChapters() {
    const chaps = S().syllabus[chapKey()] || [];
    $('nChaps').innerHTML = chaps.length ? chaps.map(c => { const have = S().content.some(x => x.cls === studio.cls && x.syllabus === studio.syl && x.subject === studio.sub && x.chapter === c);
      return `<li class="${c === nChap ? 'active' : ''}" data-chap="${esc(c)}"><span>${esc(c)}</span>${have ? '<i class="dot" title="Has saved material"></i>' : ''}</li>`; }).join('')
      : `<li class="muted empty-chap">No chapters yet. Click <b>Edit list</b> to type them, or let AI suggest them.</li>`;
  }
  function loadContent() {
    const c = nChap ? contentFind() : null;
    $('nTitle').textContent = nChap ? `${nChap}` : 'Pick a chapter';
    $('nCrumb').textContent = `Class ${studio.cls} · ${studio.syl} · ${studio.sub} · ${KINDS[nKind]} · ${LEVELS[studio.level]} level` + (studio.sid ? ` · for ${stu(studio.sid).name}` : '');
    const isQuiz = nKind === 'quiz';
    nQuiz = isQuiz ? (c && c.quiz ? JSON.parse(JSON.stringify(c.quiz)) : null) : null;
    $('nBody').value = !isQuiz && c ? c.body : '';
    $('nBody').classList.toggle('hidden', isQuiz || nPreview); $('nPreviewBox').classList.toggle('hidden', isQuiz || !nPreview);
    $('nViewTabs').classList.toggle('hidden', isQuiz);
    $('nQuizBox').classList.toggle('hidden', !isQuiz); $('nMakeTest').classList.toggle('hidden', !isQuiz); $('nKeyPdf').classList.toggle('hidden', !isQuiz);
    if (isQuiz) drawQuiz(); if (nPreview) drawPreview();
    $('nSaved').textContent = c ? 'Saved ' + new Date(c.updated).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    $('nStatus').textContent = ''; $('studioEditor').classList.toggle('disabled', !nChap);
  }
  function drawPreview() { $('nPreviewBox').innerHTML = mdHtml($('nBody').value) || '<p class="muted">Nothing to preview yet.</p>'; }
  function mdHtml(md) {
    const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    return Docs.mdToBlocks(md).map(b => b.h1 ? `<h2>${inl(b.h1)}</h2>` : b.h2 ? `<h3>${inl(b.h2)}</h3>` : b.h3 ? `<h4>${inl(b.h3)}</h4>` : b.li != null ? `<div class="pli ${b.indent ? 'ind' : ''}"><span>${b.n ? b.n + '.' : '•'}</span><div>${inl(b.li)}</div></div>` : b.p != null ? `<p>${inl(b.p)}</p>` :
      b.table ? `<table class="ptable"><tr>${b.table.head.map(h => `<th>${inl(h)}</th>`).join('')}</tr>${b.table.rows.map(r => `<tr>${r.map(c => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</table>` : b.hr ? '<hr>' : '').join('');
  }

  function drawQuiz() {
    const box = $('nQuizBox');
    if (!nQuiz) { box.innerHTML = `<div class="empty">Generate a quiz with AI, or <button class="link" id="qNew">start an empty one</button>.</div>`; return; }
    const total = (nQuiz.questions || []).reduce((a, q) => a + (+q.marks || 0), 0);
    box.innerHTML = `<div class="quiz-head"><label>Title<input id="qTitle" value="${esc(nQuiz.title || '')}"></label><label>Instructions<input id="qIns" value="${esc(nQuiz.instructions || '')}"></label><div class="muted">${nQuiz.questions.length} questions · ${total} marks</div></div>` +
      nQuiz.questions.map((q, i) => `<div class="qcard" data-qi="${i}"><div class="qtop"><b>Q${i + 1}</b>
        <select data-f="type"><option value="mcq" ${q.type === 'mcq' ? 'selected' : ''}>Multiple choice</option><option value="short" ${q.type === 'short' ? 'selected' : ''}>Short answer</option><option value="long" ${q.type === 'long' ? 'selected' : ''}>Long answer</option></select>
        <label class="inline">Marks <input data-f="marks" type="number" min="0" step="0.5" value="${esc(q.marks ?? 1)}"></label><span class="grow"></span><button class="btn sm danger" data-qdel="${i}">Remove</button></div>
        <textarea data-f="q" rows="2">${esc(q.q)}</textarea>
        ${q.type === 'mcq' ? `<div class="opts">${(q.options || ['', '', '', '']).map((o, j) => `<label class="opt"><input type="radio" name="ans${i}" data-ans="${j}" ${String(q.answer) === String(o) && o !== '' ? 'checked' : ''} title="Correct answer"><input data-opt="${j}" value="${esc(o)}" placeholder="Option ${String.fromCharCode(65 + j)}"></label>`).join('')}</div>`
          : `<label>Model answer / key points<textarea data-f="answer" rows="2">${esc(q.answer || '')}</textarea></label>`}
      </div>`).join('') + `<button class="btn" id="qAdd">+ Add question</button>`;
  }
  $('nQuizBox').addEventListener('input', e => {
    const card = e.target.closest('[data-qi]');
    if (e.target.id === 'qTitle') nQuiz.title = e.target.value; if (e.target.id === 'qIns') nQuiz.instructions = e.target.value;
    if (!card) return; const q = nQuiz.questions[+card.dataset.qi];
    if (e.target.dataset.f) { q[e.target.dataset.f] = e.target.dataset.f === 'marks' ? +e.target.value : e.target.value; if (e.target.dataset.f === 'type') { if (q.type === 'mcq' && !q.options) q.options = ['', '', '', '']; drawQuiz(); } }
    if (e.target.dataset.opt != null) { const j = +e.target.dataset.opt, old = q.options[j]; q.options[j] = e.target.value; if (q.answer === old) q.answer = e.target.value; }
    if (e.target.dataset.ans != null) q.answer = q.options[+e.target.dataset.ans];
  });
  $('nQuizBox').addEventListener('change', e => { if (e.target.dataset.f === 'type') { const q = nQuiz.questions[+e.target.closest('[data-qi]').dataset.qi]; q.type = e.target.value; if (q.type === 'mcq' && !q.options) q.options = ['', '', '', '']; drawQuiz(); } });
  $('nQuizBox').addEventListener('click', e => {
    if (e.target.id === 'qNew') { nQuiz = { title: `${nChap} – Test`, instructions: 'Answer all questions.', questions: [] }; drawQuiz(); }
    if (e.target.id === 'qAdd') { nQuiz.questions.push({ type: 'mcq', q: '', options: ['', '', '', ''], answer: '', marks: 1 }); drawQuiz(); }
    if (e.target.dataset.qdel) { nQuiz.questions.splice(+e.target.dataset.qdel, 1); drawQuiz(); }
  });

  $('nFor').onchange = e => { if (e.target.value) prepareFor(e.target.value, null, nKind); else { studio.sid = ''; renderStudio(); } };
  $('nClass').onchange = e => { studio.cls = e.target.value; nChap = null; renderStudio(); };
  $('nSyl').onchange = e => { studio.syl = e.target.value; nChap = null; renderStudio(); };
  $('nSub').onchange = e => { studio.sub = e.target.value; nChap = null; const s = studio.sid && stu(studio.sid); if (s) studio.level = levelOf(s, studio.sub); renderStudio(); };
  $('nLevel').onchange = e => { studio.level = e.target.value; loadContent(); };
  $('nKinds').onclick = e => { const b = e.target.closest('button'); if (!b) return; nKind = b.dataset.kind; document.querySelectorAll('#nKinds button').forEach(x => x.classList.toggle('active', x === b)); loadContent(); };
  $('nChaps').onclick = e => { const li = e.target.closest('[data-chap]'); if (!li) return; nChap = li.dataset.chap; renderChapters(); loadContent(); };
  $('nViewTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; nPreview = b.dataset.pv === '1'; document.querySelectorAll('#nViewTabs button').forEach(x => x.classList.toggle('active', x === b)); loadContentView(); };
  function loadContentView() { $('nBody').classList.toggle('hidden', nPreview); $('nPreviewBox').classList.toggle('hidden', !nPreview); if (nPreview) drawPreview(); }
  $('nEditChaps').onclick = () => { $('nChapEdit').classList.toggle('hidden'); $('nChapText').value = (S().syllabus[chapKey()] || []).join('\n'); };
  $('nChapSave').onclick = () => { S().syllabus[chapKey()] = $('nChapText').value.split('\n').map(x => x.trim()).filter(Boolean); Store.save(); $('nChapEdit').classList.add('hidden'); renderChapters(); };
  $('nChapAI').onclick = async () => {
    $('nChapAI').disabled = true; $('nChapAI').textContent = 'Asking AI…';
    try { const out = await Store.call('chapters', { cls: studio.cls, syllabus: studio.syl, subject: studio.sub }); $('nChapText').value = out.chapters.join('\n'); toast('Check the list against the textbook, then Save.'); }
    catch (e) { toast(e.message, 4000); } finally { $('nChapAI').disabled = false; $('nChapAI').textContent = 'Suggest with AI'; }
  };
  $('nLoadBooks').onclick = loadBooks;
  async function loadBooks() {
    try { const out = await Store.call('books'); S().books = out.books; renderBooks(); toast(`${out.books.length} reference book(s) found in Drive.`); } catch (e) { toast(e.message, 4000); }
  }
  function renderBooks() {
    const v = $('nBook').value;
    $('nBook').innerHTML = '<option value="">Reference book: none</option>' + (S().books || []).map(b => `<option value="${b.id}">${esc(b.path)}</option>`).join('');
    $('nBook').value = v; ['qaBook'].forEach(id => { $(id).innerHTML = $('nBook').innerHTML; });
  }

  $('nGen').onclick = async () => {
    if (!nChap) return toast('Pick a chapter first.');
    const s = studio.sid && stu(studio.sid);
    $('nGen').disabled = true; $('nStatus').innerHTML = '<span class="spin"></span> Preparing ' + KINDS[nKind].toLowerCase() + ' at ' + LEVELS[studio.level] + ' level… (20–60 s)';
    try {
      const out = await Store.call('generate', { kind: nKind, cls: studio.cls, syllabus: studio.syl, subject: studio.sub, chapter: nChap, level: studio.level,
        extra: $('nExtra').value, bookId: $('nBook').value, student: s ? { name: s.name.split(' ')[0], remarks: s.remarks || '', attention: S().attention.filter(a => a.studentId === s.id && !a.resolved).map(a => a.text).slice(-5) } : null });
      if (nKind === 'quiz') { nQuiz = out.quiz; nQuiz.questions.forEach(q => { if (q.type === 'mcq' && q.options) q.options = q.options.map(String); }); drawQuiz(); }
      else { $('nBody').value = out.text; if (nPreview) drawPreview(); }
      $('nStatus').textContent = 'Draft ready – review, edit and Save.' + (out.usedBook ? ' Used the reference book.' : '');
    } catch (e) { $('nStatus').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    finally { $('nGen').disabled = false; }
  };
  $('nBody').oninput = () => { $('nSaved').textContent = 'Unsaved changes'; };
  $('nSave').onclick = saveContent;
  function saveContent() {
    if (!nChap) { toast('Pick a chapter first.'); return null; }
    let c = contentFind();
    const body = nKind === 'quiz' ? null : $('nBody').value;
    if (nKind === 'quiz' ? !(nQuiz && nQuiz.questions.length) : !body.trim()) { toast('Nothing to save yet.'); return null; }
    if (!c) { c = { id: Store.uid(), cls: studio.cls, syllabus: studio.syl, subject: studio.sub, chapter: nChap, kind: nKind, level: studio.level }; S().content.push(c); }
    if (nKind === 'quiz') c.quiz = JSON.parse(JSON.stringify(nQuiz)); else c.body = body;
    c.updated = Date.now(); Store.save(); renderChapters(); $('nSaved').textContent = 'Saved'; return c;
  }
  const docTitle = () => nKind === 'quiz' ? (nQuiz.title || `${nChap} – Test`) : `${nChap} – ${KINDS[nKind]}`;
  async function studioPdf(answerKey) {
    if (!nChap) { toast('Pick a chapter first.'); return null; }
    const s = studio.sid && stu(studio.sid);
    const info = [['Class', `${studio.cls} (${studio.syl})`], ['Subject', studio.sub]];
    if (s) info.push(['Student', s.name], ['Date', fmtD(today())]);
    if (nKind === 'quiz') {
      if (!nQuiz || !nQuiz.questions.length) { toast('No questions yet.'); return null; }
      const total = nQuiz.questions.reduce((a, q) => a + (+q.marks || 0), 0); info.push(['Total marks', total]); if (!s) info.push(['Name', '____________________']);
      return Docs.pdf({ title: docTitle() + (answerKey ? ' – Answer key' : ''), subtitle: nChap, info, blocks: Docs.quizBlocks(nQuiz, answerKey), headRight: `Class ${studio.cls} · ${studio.sub}` });
    }
    return Docs.pdf({ title: docTitle(), subtitle: `Class ${studio.cls} ${studio.syl} · ${studio.sub}`, info: s ? info.slice(2) : null, blocks: Docs.mdToBlocks($('nBody').value), headRight: `Class ${studio.cls} · ${studio.sub}` });
  }
  $('nPdf').onclick = async () => { const b = await studioPdf(false); if (b) Docs.download(b, Docs.safeName(docTitle()) + '.pdf'); };
  $('nKeyPdf').onclick = async () => { const b = await studioPdf(true); if (b) Docs.download(b, Docs.safeName(docTitle()) + '_answer_key.pdf'); };
  $('nToBoard').onclick = () => {
    if (!nChap) return toast('Pick a chapter first.');
    const text = nKind === 'quiz' ? (nQuiz ? nQuiz.questions.map((q, i) => `${i + 1}. ${q.q}` + (q.options ? '\n' + q.options.map((o, j) => `   ${String.fromCharCode(97 + j)}) ${o}`).join('\n') : '')).join('\n\n') : '') : $('nBody').value;
    if (!text.trim()) return toast('Nothing to show yet.');
    show('board'); Board.addTextPages(docTitle(), text); toast('Added to the board.');
  };

  /* send dialog */
  const sendDlg = $('sendDlg'); let sendCtx = null;
  $('nSend').onclick = async () => {
    if (!nChap) return toast('Pick a chapter first.');
    const blob = await studioPdf(false); if (!blob) return;
    openSend({ blob, name: Docs.safeName(docTitle()) + '.pdf', title: docTitle(), kind: KINDS[nKind], sid: studio.sid });
  };
  function openSend(ctx) {
    sendCtx = ctx;
    $('sendWhat').textContent = `${ctx.kind}: ${ctx.title}`;
    $('sendStudent').innerHTML = S().students.filter(s => s.active !== false).map(s => `<option value="${s.id}">${esc(s.name)} – Class ${esc(s.cls)}</option>`).join('');
    if (ctx.sid) $('sendStudent').value = ctx.sid;
    const upd = () => { const s = stu($('sendStudent').value); $('sendMsg').value = s ? `Dear ${s.parent || 'Parent'},\n${ctx.kind} for ${s.name}: *${ctx.title}*\n[link will be added]\n– ${tutor()}` : ''; };
    $('sendStudent').onchange = upd; upd(); sendDlg.showModal();
  }
  $('sendCancel').onclick = () => sendDlg.close();
  $('sendShare').onclick = async () => { await Docs.shareFile(sendCtx.blob, sendCtx.name, $('sendMsg').value.replace('[link will be added]\n', '')); };
  $('sendWa').onclick = async () => {
    const s = stu($('sendStudent').value); if (!s) return;
    $('sendWa').disabled = true; $('sendWa').textContent = 'Saving to Drive…';
    try {
      const d = await shareBlob(s, sendCtx.blob, sendCtx.name, sendCtx.title, sendCtx.kind, $('sendPortal').checked, $('sendMsg').value);
      if (d) sendDlg.close();
    } finally { $('sendWa').disabled = false; $('sendWa').textContent = 'Save & WhatsApp'; }
  };
  async function shareBlob(s, blob, name, title, kind, portal, msgTpl) {
    if (!Store.conn.url) { Docs.download(blob, name); toast('Not connected to Google Drive – the file was downloaded. Attach it in WhatsApp, or connect in Settings.', 5000); return null; }
    try {
      const up = await Docs.upload(blob, name, s.id);
      const d = { id: Store.uid(), studentId: s.id, date: today(), kind, title, url: up.url, fileId: up.id, portal };
      S().docs.push(d); Store.save();
      Docs.wa(s.parentPhone, msgTpl ? msgTpl.replace('[link will be added]', up.url) : msgDoc(s, d));
      if (profId === s.id && document.getElementById('view-student').classList.contains('active')) renderProfile();
      return d;
    } catch (e) { toast('Upload failed: ' + e.message, 5000); return null; }
  }

  /* assign online test */
  const asgDlg = $('asgDlg');
  $('nMakeTest').onclick = () => {
    if (!nQuiz || !nQuiz.questions.length) return toast('Add questions first.');
    if (nQuiz.questions.some(q => q.type === 'mcq' && !q.answer)) return toast('Mark the correct option for every multiple-choice question.', 3500);
    saveContent();
    $('asgTitle').value = nQuiz.title || `${nChap} – Test`;
    $('asgStudent').innerHTML = S().students.filter(s => s.active !== false).map(s => `<option value="${s.id}">${esc(s.name)} – Class ${esc(s.cls)}</option>`).join('');
    if (studio.sid) $('asgStudent').value = studio.sid;
    const due = new Date(); due.setDate(due.getDate() + 2); $('asgDue').value = ymd(due);
    asgDlg.showModal();
  };
  $('asgCancel').onclick = () => asgDlg.close();
  $('asgOk').onclick = () => {
    const s = stu($('asgStudent').value); if (!s) return;
    const t = { id: Store.uid(), studentId: s.id, title: $('asgTitle').value.trim() || nChap, subject: studio.sub, chapter: nChap, mode: 'online', date: today(),
      due: $('asgDue').value, timeMin: +$('asgTime').value || 30, showScore: $('asgShow').checked, quiz: JSON.parse(JSON.stringify(nQuiz)) };
    S().tests.push(t); Store.save(); asgDlg.close();
    if (!Store.conn.url) toast('Saved. The student can take it once the Google Sheet is connected (Settings).', 5000);
    Docs.wa(s.parentPhone, msgTest(s, t));
  };

  /* ============ TESTS ============ */
  function subFor(t) { return (Store.subs || []).filter(x => x.testId === t.id).sort((a, b) => b.at - a.at)[0]; }
  function testResult(t) {
    if (t.mode === 'paper') return t.got != null ? { got: +t.got, total: +t.total, state: 'Marked' } : null;
    const sub = subFor(t); if (!sub) return null;
    const qs = t.quiz.questions; const g = S().grades[sub.id] || {};
    let got = 0, total = 0, pending = 0;
    qs.forEach((q, i) => { total += +q.marks || 0;
      if (q.type === 'mcq') got += String(sub.answers[i] ?? '') === String(q.answer) ? (+q.marks || 0) : 0;
      else if (g.marks && g.marks[i] != null && g.marks[i] !== '') got += +g.marks[i]; else pending++; });
    return { got, total, pending, state: pending ? 'Needs marking' : 'Marked', sub };
  }
  function testTable(ts, withStudent) {
    if (!ts.length) return '<div class="empty">No tests yet. Prepare one in <b>Notes &amp; Papers → Quiz / Test</b>, or record marks from a paper test.</div>';
    return `<table><thead><tr><th>Date</th>${withStudent ? '<th>Student</th>' : ''}<th>Test</th><th>Type</th><th>Status</th><th>Score</th></tr></thead><tbody>` +
      ts.map(t => { const r = testResult(t), s = stu(t.studentId);
        const st = r ? r.state : t.mode === 'online' ? (t.due && t.due < today() ? 'Overdue' : 'Waiting for student') : '–';
        return `<tr class="click" data-test="${t.id}"><td>${fmtD(t.date)}</td>${withStudent ? `<td>${esc(s ? s.name : '?')}</td>` : ''}<td><b>${esc(t.title)}</b><div class="muted small">${esc(t.subject || '')}</div></td>
          <td>${t.mode === 'paper' ? 'Paper' : 'Online'}</td><td><span class="badge ${r && r.state === 'Marked' ? 'present' : st === 'Overdue' ? 'absent' : ''}">${st}</span></td>
          <td>${r ? `<b>${r.got}/${r.total}</b> <span class="muted small">(${r.total ? Math.round(r.got * 100 / r.total) : 0}%)</span>` : ''}</td></tr>`; }).join('') + '</tbody></table>';
  }
  function renderTests() { $('testList').innerHTML = testTable(S().tests.slice().sort((a, b) => b.date.localeCompare(a.date)), true); }
  $('testList').onclick = e => { const r = e.target.closest('[data-test]'); if (r) openGrade(r.dataset.test); };
  $('tRefresh').onclick = async () => { await refreshSubs(true); renderTests(); };
  async function refreshSubs(loud) { try { const out = await Store.call('subs'); Store.subs = out.subs; if (loud) toast('Results updated.'); } catch (e) { if (loud) toast(e.message, 4000); } }
  $('tPaper').onclick = () => openPaper();

  const genDlg = $('genDlg'), genForm = $('genForm');
  function openPaper(sid) {
    genForm.innerHTML = `<h2>Record paper test marks</h2><div class="form-grid">
      <label>Student<select name="sid">${S().students.map(s => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <label>Date<input type="date" name="date" value="${today()}"></label><label class="full">Test title<input name="title" required placeholder="e.g. Unit test – Fractions"></label>
      <label>Subject<input name="subject" list="subjList"></label><label>Marks obtained<input type="number" name="got" step="0.5" required></label><label>Out of<input type="number" name="total" step="0.5" required></label>
      <label class="full">Remark<input name="remark"></label></div>
      <div class="dlg-actions"><span class="grow"></span><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div>`;
    genForm.onsubmit = e => { e.preventDefault(); const f = genForm;
      S().tests.push({ id: Store.uid(), studentId: f.sid.value, mode: 'paper', date: f.date.value, title: f.title.value, subject: f.subject.value, got: +f.got.value, total: +f.total.value, remark: f.remark.value });
      Store.save(); genDlg.close(); refresh(); toast('Marks saved.'); };
    genDlg.showModal();
  }
  genForm.addEventListener('click', e => { if (e.target.dataset.close != null) genDlg.close(); });

  function openGrade(tid) {
    const t = S().tests.find(x => x.id === tid), s = stu(t.studentId);
    if (t.mode === 'paper') {
      genForm.innerHTML = `<h2>${esc(t.title)}</h2><p class="muted">${esc(s.name)} · ${fmtD(t.date)} · Paper test</p><div class="form-grid"><label>Marks obtained<input type="number" name="got" value="${t.got}" step="0.5"></label><label>Out of<input type="number" name="total" value="${t.total}" step="0.5"></label><label class="full">Remark<input name="remark" value="${esc(t.remark || '')}"></label></div>
        <div class="dlg-actions"><button type="button" class="btn danger" data-deltest>Delete</button><span class="grow"></span><button type="button" class="btn" data-watest>WhatsApp result</button><button class="btn primary">Save</button></div>`;
      genForm.onsubmit = e => { e.preventDefault(); t.got = +genForm.got.value; t.total = +genForm.total.value; t.remark = genForm.remark.value; Store.save(); genDlg.close(); refresh(); };
    } else {
      const r = testResult(t), sub = r && r.sub, g = sub ? (S().grades[sub.id] = S().grades[sub.id] || { marks: {} }) : null;
      genForm.innerHTML = `<h2>${esc(t.title)}</h2><p class="muted">${esc(s.name)} · assigned ${fmtD(t.date)}${t.due ? ' · due ' + fmtD(t.due) : ''} · ${t.timeMin} min</p>` +
        (sub ? `<p><b>Submitted</b> ${new Date(sub.at).toLocaleString('en-IN')} · time taken ${Math.round((sub.secs || 0) / 60)} min · Score so far <b>${r.got}/${r.total}</b>${r.pending ? ` · ${r.pending} answer(s) to mark` : ''}</p>` : '<p class="badge">Not submitted yet</p>') +
        `<div class="grade-list">${t.quiz.questions.map((q, i) => { const a = sub ? sub.answers[i] : null; const ok = q.type === 'mcq' && String(a ?? '') === String(q.answer);
          return `<div class="gq"><div><b>Q${i + 1}.</b> ${esc(q.q)} <span class="muted small">[${q.marks}]</span></div>
          ${sub ? `<div class="ga ${q.type === 'mcq' ? (ok ? 'ok' : 'no') : ''}">Answer: ${esc(a ?? '—') || '—'}</div>` : ''}
          <div class="muted small">Key: ${esc(q.answer || '')}</div>
          ${sub && q.type !== 'mcq' ? `<label class="inline">Marks <input type="number" step="0.5" min="0" max="${q.marks}" data-gm="${i}" value="${g.marks[i] ?? ''}"></label>` : ''}</div>`; }).join('')}</div>
        ${sub ? `<label>Remark for parent<input name="remark" value="${esc(g.remark || '')}"></label>` : ''}
        <div class="dlg-actions"><button type="button" class="btn danger" data-deltest>Delete</button><span class="grow"></span>
        <button type="button" class="btn" data-keypdf>Answer key PDF</button>${sub ? '<button type="button" class="btn" data-watest>WhatsApp result</button><button class="btn primary">Save marks</button>' : `<button type="button" class="btn" data-remind>Remind via WhatsApp</button><button type="button" class="btn" data-close>Close</button>`}</div>`;
      genForm.onsubmit = e => { e.preventDefault(); genForm.querySelectorAll('[data-gm]').forEach(i => g.marks[i.dataset.gm] = i.value === '' ? null : +i.value); g.remark = genForm.remark.value; Store.save(); genDlg.close(); refresh(); toast('Marks saved.'); };
    }
    genForm.onclick = async e => {
      if (e.target.dataset.close != null) genDlg.close();
      if (e.target.dataset.deltest != null && confirm('Delete this test?')) { S().tests = S().tests.filter(x => x !== t); Store.save(); genDlg.close(); refresh(); }
      if (e.target.dataset.remind != null) Docs.wa(s.parentPhone, msgTest(s, t));
      if (e.target.dataset.keypdf != null) { const b = await Docs.pdf({ title: t.title + ' – Answer key', info: [['Student', s.name], ['Subject', t.subject || '']], blocks: Docs.quizBlocks(t.quiz, true) }); Docs.download(b, Docs.safeName(t.title) + '_key.pdf'); }
      if (e.target.dataset.watest != null) { if (t.mode !== 'paper') genForm.querySelectorAll('[data-gm]').forEach(i => S().grades[testResult(t).sub.id].marks[i.dataset.gm] = i.value === '' ? null : +i.value);
        const r2 = testResult(t); Docs.wa(s.parentPhone, `Dear ${s.parent || 'Parent'},\nTest result for ${s.name}: *${t.title}*\nScore: *${r2.got}/${r2.total}* (${r2.total ? Math.round(r2.got * 100 / r2.total) : 0}%)${(t.remark || (S().grades[r2.sub && r2.sub.id] || {}).remark) ? '\n' + (t.remark || S().grades[r2.sub.id].remark) : ''}\n– ${tutor()}`); }
    };
    genDlg.showModal();
  }

  /* ============ REPORT CARD ============ */
  function reportRange() {
    if ($('repKind').value === 'week') { const d = parseD($('repWeek').value || today()); const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); return { from: ymd(mon), to: ymd(sun), label: `Week ${fmtD(ymd(mon))} – ${fmtD(ymd(sun))}` }; }
    const ym = $('repMonth').value || today().slice(0, 7); const [y, m] = ym.split('-').map(Number); return { from: `${ym}-01`, to: ymd(new Date(y, m, 0)), label: new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) };
  }
  function reportData(s) {
    const r = reportRange(); const xs = S().sessions.filter(x => x.studentId === s.id && x.date >= r.from && x.date <= r.to).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const held = xs.filter(x => x.status !== 'cancelled'), pres = held.filter(x => x.status === 'present');
    const sc = pres.filter(x => x.score), avg = sc.length ? sc.reduce((a, x) => a + +x.score, 0) / sc.length : null;
    const hw = xs.filter(x => x.hwDone), hwPct = hw.length ? Math.round(hw.filter(x => x.hwDone === 'done').length * 100 / hw.length) : null;
    const tests = S().tests.filter(t => t.studentId === s.id && t.date >= r.from && t.date <= r.to).map(t => ({ t, r: testResult(t) })).filter(x => x.r);
    const att = S().attention.filter(a => a.studentId === s.id && a.share && a.date >= r.from && a.date <= r.to);
    return { r, xs, held, pres, avg, hwPct, tests, att };
  }
  async function reportCard(s, send) {
    const D = reportData(s), remarks = $('repRemarks').value.trim();
    const blocks = [{ h2: 'Summary' }, { table: { head: ['Classes held', 'Attended', 'Attendance', 'Avg understanding', 'Homework done'], rows: [[D.held.length, D.pres.length, D.held.length ? Math.round(D.pres.length * 100 / D.held.length) + '%' : '–', D.avg ? `${D.avg.toFixed(1)}/5 (${SCORE[Math.round(D.avg)]})` : '–', D.hwPct == null ? '–' : D.hwPct + '%']] } }];
    if (D.tests.length) blocks.push({ h2: 'Tests' }, { table: { head: ['Date', 'Test', 'Subject', 'Score', '%'], widths: [.16, .38, .18, .14, .14], rows: D.tests.map(({ t, r }) => [fmtD(t.date), t.title, t.subject || '', `${r.got}/${r.total}`, r.total ? Math.round(r.got * 100 / r.total) + '%' : '']) } });
    if (D.xs.length) blocks.push({ h2: 'Classes' }, { table: { head: ['Date', 'Subject', 'Topic', 'Understanding'], widths: [.16, .18, .44, .22], rows: D.xs.map(x => [fmtD(x.date), x.subject || '', x.status === 'present' ? (x.topic || '') : STATUS[x.status], x.score ? SCORE[x.score] : '']) } });
    if (D.att.length) blocks.push({ h2: 'Points to note' }, ...D.att.map(a => ({ li: a.text })));
    if (remarks) blocks.push({ h2: "Tutor's remarks" }, ...Docs.mdToBlocks(remarks));
    const title = `Progress report – ${D.r.label}`;
    const blob = await Docs.pdf({ title, info: [['Student', s.name], ['Class', `${s.cls} (${s.syllabus})`], ['Subjects', (s.subjects || []).join(', ')], ['Period', D.r.label]], blocks, signature: tutor() });
    const name = Docs.safeName(`${s.name}_report_${D.r.label}`) + '.pdf';
    if (!send) return Docs.download(blob, name);
    await shareBlob(s, blob, name, title, 'Report card', true, null);
  }
  async function reportAI(s) {
    const D = reportData(s); $('repMsg').innerHTML = '<span class="spin"></span> Drafting…';
    try {
      const out = await Store.call('remarks', { student: { name: s.name.split(' ')[0], cls: s.cls, syllabus: s.syllabus, levels: s.levels }, period: D.r.label,
        classes: D.xs.map(x => ({ d: x.date, sub: x.subject, st: x.status, topic: x.topic, score: x.score, hw: x.hwDone, sum: x.summary })),
        tests: D.tests.map(({ t, r }) => ({ title: t.title, got: r.got, total: r.total })), notes: S().attention.filter(a => a.studentId === s.id && a.date >= D.r.from).map(a => a.text) });
      $('repRemarks').value = out.text; $('repMsg').textContent = 'Edit as you like before sending.';
    } catch (e) { $('repMsg').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  }

  /* ============ QUICK ANSWER (Ctrl+K) ============ */
  const qa = $('qaPanel'); let qaSubject = '';
  function updateQaContext() {
    if (typeof chan !== 'undefined' && chan && !QA_ONLY && current) chan.postMessage({ type: 'current', id: current, subject: qaSubject });
    const sel = $('qaStudent'); const s = current && stu(current);
    sel.innerHTML = '<option value="">No student selected</option>' + S().students.filter(x => x.active !== false).map(x => `<option value="${x.id}">${esc(x.name)} – Class ${esc(x.cls)} ${esc(x.syllabus)}</option>`).join('');
    sel.value = s ? s.id : '';
    const subs = s ? (s.subjects || []) : SUBJECTS;
    $('qaSubject').innerHTML = subs.map(x => `<option>${esc(x)}</option>`).join(''); if (qaSubject && subs.includes(qaSubject)) $('qaSubject').value = qaSubject;
  }
  function openQa() { updateQaContext(); qa.classList.add('open'); setTimeout(() => $('qaInput').focus(), 50); qaSearch(); }
  function closeQa() { qa.classList.remove('open'); }
  $('qaFab').onclick = () => qa.classList.contains('open') ? closeQa() : openQa();
  $('qaClose').onclick = closeQa;
  $('qaStudent').onchange = e => { current = e.target.value || null; updateQaContext(); };
  $('qaSubject').onchange = e => qaSubject = e.target.value;
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && feature('quick')) { e.preventDefault(); qa.classList.contains('open') ? closeQa() : openQa(); }
    if (e.key === 'Escape' && qa.classList.contains('open')) closeQa();
  });
  let qaT; $('qaInput').oninput = () => { clearTimeout(qaT); qaT = setTimeout(qaSearch, 150); };
  $('qaInput').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); qaAsk(); } };
  function qaSearch() {
    const q = $('qaInput').value.trim().toLowerCase(); const box = $('qaResults');
    if (q.length < 2) { box.innerHTML = '<p class="muted small">Type a word or the student\'s question. Matching points from your saved notes appear here instantly; press <b>Enter</b> to ask AI.</p>'; return; }
    const terms = q.split(/\s+/).filter(t => t.length > 1);
    const s = current && stu(current); const hits = [];
    S().content.forEach(c => {
      const text = c.kind === 'quiz' ? (c.quiz.questions || []).map(x => `${x.q} — ${x.answer}`).join('\n') : c.body || '';
      text.split('\n').filter(l => l.trim()).forEach((line, i, arr) => {
        const l = line.toLowerCase(); let sc = terms.reduce((a, t) => a + (l.includes(t) ? 1 : 0), 0); if (!sc) return;
        if (s && c.cls === s.cls) sc += 0.5; if (c.subject === $('qaSubject').value) sc += 0.5;
        const ctx = /^#/.test(line) ? [line, arr[i + 1] || '', arr[i + 2] || ''].join('\n') : line;
        hits.push({ sc, c, ctx });
      });
    });
    hits.sort((a, b) => b.sc - a.sc);
    const hl = t => esc(t.replace(/^#+\s*|^[-*•]\s*/gm, '').replace(/\*\*/g, '')).replace(new RegExp('(' + terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi'), '<mark>$1</mark>').replace(/\n/g, '<br>');
    box.innerHTML = (hits.length ? `<div class="qa-sec">From your notes</div>` + hits.slice(0, 8).map(h => `<div class="qa-hit"><div>${hl(h.ctx)}</div><div class="muted small">Class ${esc(h.c.cls)} · ${esc(h.c.subject)} · ${esc(h.c.chapter)} · ${KINDS[h.c.kind]}</div>
      <button class="btn sm" data-qaboard="${esc(h.ctx)}">Show on board</button></div>`).join('') : '<p class="muted small">No match in saved notes.</p>') +
      `<button class="btn primary qa-ask" id="qaAskBtn">✨ Ask AI: “${esc($('qaInput').value.trim())}”</button><div id="qaAi"></div>`;
  }
  async function qaAsk() {
    const q = $('qaInput').value.trim(); if (!q) return;
    if (!$('qaAi')) qaSearch();
    const s = current && stu(current), sub = $('qaSubject').value;
    $('qaAi').innerHTML = '<p class="muted small"><span class="spin"></span> Thinking…</p>';
    try {
      const out = await Store.call('ask', { q, cls: s ? s.cls : '', syllabus: s ? s.syllabus : '', subject: sub, level: s ? levelOf(s, sub) : 'average', bookId: $('qaBook').value });
      $('qaAi').innerHTML = `<div class="qa-ai"><div class="qa-sec">AI answer${s ? ` for ${esc(s.name.split(' ')[0])} (${LEVELS[levelOf(s, sub)]})` : ''}</div><div class="qa-ans">${mdHtml(out.text)}</div>
        <div class="row-gap"><button class="btn sm primary" id="qaToBoard">Show on board</button><button class="btn sm" id="qaCopy">Copy</button><button class="btn sm" id="qaKeep">Save to notes</button></div></div>`;
      $('qaToBoard').onclick = () => toBoard(q, out.text);
      $('qaCopy').onclick = () => { navigator.clipboard.writeText(out.text); toast('Copied.'); };
      $('qaKeep').onclick = () => { S().content.push({ id: Store.uid(), cls: s ? s.cls : '', syllabus: s ? s.syllabus : '', subject: sub, chapter: 'Quick answers', kind: 'notes', level: 'average', body: `# ${q}\n${out.text}`, updated: Date.now() }); Store.save(); toast('Saved – it will show up in future searches.'); };
    } catch (e) { $('qaAi').innerHTML = `<p class="err small">${esc(e.message)}</p>`; }
  }
  $('qaResults').addEventListener('click', e => {
    if (e.target.id === 'qaAskBtn') return qaAsk();
    if (e.target.dataset.qaboard) toBoard($('qaInput').value.trim() || 'Answer', e.target.dataset.qaboard);
  });

  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('tuition-desk') : null;
  const QA_ONLY = new URLSearchParams(location.search).get('qa') === '1';
  function toBoard(title, text) {
    if (QA_ONLY && chan) { chan.postMessage({ type: 'board', title, text }); toast('Sent to the whiteboard.'); return; }
    show('board'); Board.addTextPages(title, text); closeQa(); toast('Added to the board.');
  }
  if (chan && !QA_ONLY) chan.onmessage = e => { if (e.data && e.data.type === 'board') { show('board'); Board.addTextPages(e.data.title, e.data.text); toast('Answer added to the board.'); } };
  if (chan && QA_ONLY) chan.onmessage = e => { if (e.data && e.data.type === 'current') { current = e.data.id; if (e.data.subject) qaSubject = e.data.subject; updateQaContext(); } };
  $('qaPop').onclick = () => { window.open(location.href.replace(/[?#].*$/, '') + '?qa=1', 'td-qa', 'width=460,height=760'); closeQa(); };

  /* ============ BOARD owners ============ */
  function renderBoardOwners() {
    const sel = $('boardOwner'), cur = Board.owner;
    sel.innerHTML = '<option value="general">General board</option>' + S().students.filter(s => s.active !== false).map(s => `<option value="${s.id}">Board: ${esc(s.name)}</option>`).join('');
    sel.value = cur;
    if (!Live.isOn()) { $('liveStudent').innerHTML = '<option value="">Choose student…</option>' + S().students.filter(s => s.active !== false).map(s => `<option value="${s.id}">${esc(s.name)} – Class ${esc(s.cls)}</option>`).join(''); const o = stu(cur) || stu(current); if (o) $('liveStudent').value = o.id; }
  }
  $('boardOwner').onchange = e => { const s = stu(e.target.value); Board.open(e.target.value, s ? s.name : 'General board'); if (s) { current = s.id; } };

  /* ============ SETTINGS ============ */
  function renderSettings() {
    const st = S().settings;
    $('sTutor').value = st.tutor || ''; $('sPhone').value = st.phone || ''; $('sCc').value = st.cc || '91'; $('sMeetAcct').value = st.meetAccount || 'mayakrishnadas@gmail.com';
    renderFeatures(); const tn = st.turn || {}; $('sTurnUrl').value = tn.url || ''; $('sTurnUser').value = tn.user || ''; $('sTurnPass').value = tn.pass || '';
    $('sUrl').value = Store.conn.url || ''; $('sKey').value = Store.conn.key || ''; $('sPortal').value = portalUrl();
  }
  $('sSaveTutor').onclick = () => { Object.assign(S().settings, { tutor: $('sTutor').value.trim(), phone: $('sPhone').value.trim(), cc: $('sCc').value.trim() || '91', meetAccount: $('sMeetAcct').value.trim() || 'mayakrishnadas@gmail.com' }); Store.save(); toast('Saved.'); };
  $('sSaveTurn').onclick = () => { S().settings.turn = { url: $('sTurnUrl').value.trim(), user: $('sTurnUser').value.trim(), pass: $('sTurnPass').value.trim() }; Store.save(); toast('Saved. Used from the next live class.'); };
  $('sLogout').onclick = () => { if (Live.isOn()) return toast('End the live class first.'); localStorage.removeItem('td.auth'); sessionStorage.removeItem('td.auth'); location.reload(); };
  $('sSaveSync').onclick = async () => {
    Store.setConn({ url: $('sUrl').value.trim(), key: $('sKey').value.trim() });
    $('sSyncMsg').textContent = 'Connecting…';
    try { await Store.call('ping'); $('sSyncMsg').innerHTML = '<span class="ok">Connected. Your data now saves to the Google Sheet.</span>'; await Store.pull(); await Store.push(); refreshSubs(); }
    catch (e) { $('sSyncMsg').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('sTest').onclick = async () => { try { const o = await Store.call('ping'); $('sSyncMsg').innerHTML = `<span class="ok">OK – ${esc(o.account || '')}${o.ai ? ' · AI ready' : ' · AI key missing'}</span>`; } catch (e) { $('sSyncMsg').innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
  $('sCopyPortal').onclick = () => { navigator.clipboard.writeText(portalUrl()); toast('Copied.'); };
  $('sExport').onclick = () => { const b = new Blob([JSON.stringify(S(), null, 1)], { type: 'application/json' }); Docs.download(b, `tuition-desk-backup-${today()}.json`); };
  $('sImport').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (!confirm('Replace all current data with this backup?')) return; Store.replace(d); ensure(); show('today'); toast('Backup restored.'); } catch (err) { toast('Not a valid backup file.'); } }; r.readAsText(f); e.target.value = ''; };

  async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('td:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }

  /* ============ boot ============ */
  async function boot() {
    $('subjList').innerHTML = SUBJECTS.map(x => `<option value="${x}">`).join('');
    await Board.init(); Live.init();
    await Store.init(); ensure(); applyFeatures();
    Store.onRemote(() => { ensure(); applyFeatures(); refresh(); });
    if (Store.conn.url && feature('tests')) refreshSubs();
    renderBooks();
    if (QA_ONLY) { document.body.classList.add('qa-only'); document.title = 'Quick answer · Tuition Desk'; openQa(); return; }
    let v = 'today'; try { v = sessionStorage.getItem('td.view') || 'today'; } catch (e) {}
    show(v === 'student' ? 'students' : v);
    setInterval(() => { if (document.visibilityState === 'visible' && Store.conn.url) { Store.pull(); refreshSubs(); } }, 120000);
  }
  async function loginHash(u, p) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('td-login:' + u.trim().toLowerCase() + ':' + p)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  async function lockThenBoot() {
    const want = window.TD_LOGIN && window.TD_LOGIN.hash;
    if (window.TD_DEMO || !want) return boot();
    if (localStorage.getItem('td.auth') === want || sessionStorage.getItem('td.auth') === want) return boot();
    $('lock').classList.remove('hidden'); $('lockUser').focus();
    let fails = 0;
    const tryIt = async () => {
      if (fails >= 5) { $('lockErr').textContent = 'Too many tries. Wait a minute.'; return; }
      if (await loginHash($('lockUser').value, $('lockPin').value) === want) {
        ($('lockKeep').checked ? localStorage : sessionStorage).setItem('td.auth', want);
        $('lock').classList.add('hidden'); boot();
      } else {
        fails++; $('lockErr').textContent = 'Wrong user name or password'; $('lockPin').value = ''; $('lockPin').focus();
        if (fails >= 5) setTimeout(() => { fails = 0; $('lockErr').textContent = ''; }, 60000);
      }
    };
    $('lockBtn').onclick = tryIt; [$('lockUser'), $('lockPin')].forEach(i => i.onkeydown = e => { if (e.key === 'Enter') tryIt(); });
  }
  lockThenBoot();
})();
