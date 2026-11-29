/**
 * Tuition Desk – Google Apps Script backend
 * Runs as mayakrishnadas@gmail.com. Stores data in this Google Sheet,
 * files in Google Drive, creates Google Meet classes in Google Calendar,
 * serves the parent portal, and calls Gemini for notes / tests / answers.
 *
 * Setup: see SETUP.md in the GitHub repo. Run setup() once, then deploy as a Web App.
 */

const BOOKS_FOLDER = 'Tuition Reference Books';
const SHARED_FOLDER = 'Tuition Desk Shared';
const DEFAULT_MODEL = 'gemini-3.6-flash';

/* ---------------- one-time setup ---------------- */
function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SECRET_KEY')) p.setProperty('SECRET_KEY', Utilities.getUuid().replace(/-/g, '').slice(0, 24));
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  p.setProperty('SHEET_ID', ss.getId());
  ['_data', 'Students', 'Classes', 'Tests', 'Submissions'].forEach(n => { if (!ss.getSheetByName(n)) ss.insertSheet(n); });
  const sub = ss.getSheetByName('Submissions');
  if (sub.getLastRow() === 0) sub.appendRow(['id', 'testId', 'studentId', 'submittedAt', 'seconds', 'answers (json)']);
  const def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  folderByName(BOOKS_FOLDER); folderByName(SHARED_FOLDER);
  CalendarApp.getDefaultCalendar(); // triggers Calendar permission
  Logger.log('================================================');
  Logger.log('SECRET KEY (paste into Tuition Desk → Settings):  ' + p.getProperty('SECRET_KEY'));
  Logger.log('AI key set: ' + (p.getProperty('GEMINI_API_KEY') ? 'yes' : 'NO – add GEMINI_API_KEY in Project Settings → Script properties'));
  Logger.log('================================================');
}

/* ---------------- web app entry ---------------- */
function doGet() {
  return ContentService.createTextOutput('Tuition Desk backend is running.');
}

function doPost(e) {
  let req = {};
  try {
    req = JSON.parse(e.postData.contents || '{}');
    const tutorOnly = ['ping', 'load', 'save', 'subs', 'upload', 'books', 'generate', 'chapters', 'ask', 'remarks', 'createMeet'];
    if (tutorOnly.indexOf(req.action) >= 0) {
      const key = PropertiesService.getScriptProperties().getProperty('SECRET_KEY');
      if (!key || req.key !== key) return out({ ok: false, error: 'Wrong secret key. Check Settings.' });
    }
    const fn = {
      ping: () => ({ account: Session.getEffectiveUser().getEmail(), ai: !!aiKey() }),
      load: () => ({ data: loadData(), subs: listSubs() }),
      save: () => { saveData(req.data); return {}; },
      subs: () => ({ subs: listSubs() }),
      upload: () => upload(req),
      books: () => ({ books: listBooks() }),
      generate: () => generate(req),
      chapters: () => chapters(req),
      ask: () => ask(req),
      remarks: () => remarks(req),
      createMeet: () => createMeet(req),
      portal: () => portal(req),
      submit: () => submitTest(req)
    }[req.action];
    if (!fn) return out({ ok: false, error: 'Unknown action' });
    const res = fn();
    res.ok = true;
    return out(res);
  } catch (err) {
    console.error(err);
    return out({ ok: false, error: String(err && err.message || err) });
  }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------------- storage ---------------- */
function ss() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet(name) { const s = ss(); return s.getSheetByName(name) || s.insertSheet(name); }

function loadData() {
  const sh = sheet('_data'); const n = sh.getLastRow();
  if (!n) return null;
  const txt = sh.getRange(1, 1, n, 1).getValues().map(r => r[0]).join('');
  return txt ? JSON.parse(txt) : null;
}

function saveData(data) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const txt = JSON.stringify(data || {});
    const chunks = []; for (let i = 0; i < txt.length; i += 45000) chunks.push([txt.slice(i, i + 45000)]);
    const sh = sheet('_data'); sh.clearContents();
    if (chunks.length) sh.getRange(1, 1, chunks.length, 1).setValues(chunks);
    writeReadable(data || {});
  } finally { lock.releaseLock(); }
}

/* human-readable copies (for viewing in the Sheet; the app reads _data) */
function writeReadable(d) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const stu = {}; (d.students || []).forEach(s => stu[s.id] = s);
  const S = [['Name', 'Class', 'Syllabus', 'School', 'Subjects', 'Levels', 'Timings', 'Parent', 'Parent WhatsApp', 'Meet link', 'Fee', 'Code', 'PIN', 'Active']];
  (d.students || []).forEach(s => S.push([s.name, s.cls, s.syllabus, s.school || '', (s.subjects || []).join(', '),
    Object.keys(s.levels || {}).map(k => k + ': ' + s.levels[k]).join(', '), (s.slots || []).map(x => days[x.day] + ' ' + x.time).join(', '),
    s.parent || '', s.parentPhone || '', s.meet || '', s.fee || '', s.code || '', s.pin || '', s.active === false ? 'No' : 'Yes']));
  put('Students', S);
  const C = [['Date', 'Time', 'Student', 'Subject', 'Status', 'Topic', 'Homework', 'Understanding (1-5)', 'Prev. homework', 'Summary']];
  (d.sessions || []).slice().sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
    .forEach(x => C.push([x.date, x.time, (stu[x.studentId] || {}).name || '', x.subject || '', x.status, x.topic || '', x.homework || '', x.score || '', x.hwDone || '', x.summary || '']));
  put('Classes', C);
  const T = [['Date', 'Student', 'Title', 'Subject', 'Type', 'Marks', 'Out of']];
  (d.tests || []).forEach(t => T.push([t.date, (stu[t.studentId] || {}).name || '', t.title, t.subject || '', t.mode, t.mode === 'paper' ? t.got : '', t.mode === 'paper' ? t.total : '']));
  put('Tests', T);
}
function put(name, rows) {
  const sh = sheet(name); sh.clearContents();
  if (rows.length) { sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows.map(r => r.map(v => v == null ? '' : v))); sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold'); sh.setFrozenRows(1); }
}

function listSubs() {
  const sh = sheet('Submissions'); const n = sh.getLastRow(); if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 6).getValues().map(r => ({ id: String(r[0]), testId: String(r[1]), studentId: String(r[2]), at: Number(r[3]), secs: Number(r[4]), answers: JSON.parse(r[5] || '[]') }));
}

/* ---------------- Drive ---------------- */
function folderByName(name, parent) {
  const it = parent ? parent.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : (parent ? parent.createFolder(name) : DriveApp.createFolder(name));
}

function upload(req) {
  const d = loadData() || {}; const s = (d.students || []).find(x => x.id === req.studentId);
  const root = folderByName(SHARED_FOLDER);
  const folder = folderByName(s ? (s.name + ' (' + (s.code || s.id) + ')') : 'General', root);
  const blob = Utilities.newBlob(Utilities.base64Decode(req.b64), req.mime || 'application/pdf', req.name || 'document.pdf');
  const f = folder.createFile(blob);
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { url: f.getUrl(), id: f.getId() };
}

function listBooks() {
  const root = folderByName(BOOKS_FOLDER); const outList = [];
  (function walk(folder, path) {
    const files = folder.getFiles();
    while (files.hasNext()) { const f = files.next(); if (f.getMimeType() === 'application/pdf') outList.push({ id: f.getId(), path: path + f.getName(), size: f.getSize() }); }
    const subs = folder.getFolders();
    while (subs.hasNext()) { const sf = subs.next(); walk(sf, path + sf.getName() + ' / '); }
  })(root, '');
  return outList.sort((a, b) => a.path.localeCompare(b.path));
}

/* ---------------- Google Meet via Calendar ---------------- */
function createMeet(req) {
  const days = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const slots = (req.slots || []).filter(s => s.time);
  const first = slots[0] || { day: new Date().getDay(), time: '17:00', dur: 60 };
  const byday = [...new Set(slots.map(s => days[s.day]))];
  // first occurrence on/after start date
  const st = req.start ? new Date(req.start + 'T00:00:00') : new Date();
  const wanted = slots.length ? slots.map(s => Number(s.day)) : [st.getDay()];
  for (let i = 0; i < 7 && wanted.indexOf(st.getDay()) < 0; i++) st.setDate(st.getDate() + 1);
  const dayStr = Utilities.formatDate(st, 'Asia/Kolkata', 'yyyy-MM-dd');
  const [h, m] = first.time.split(':').map(Number); const end = h * 60 + m + (Number(first.dur) || 60);
  const p2 = n => ('0' + n).slice(-2);
  const ev = {
    summary: req.title || 'Tuition class',
    description: 'Online tuition class. Join with the Google Meet link.',
    start: { dateTime: dayStr + 'T' + p2(h) + ':' + p2(m) + ':00', timeZone: 'Asia/Kolkata' },
    end: { dateTime: dayStr + 'T' + p2(Math.floor(end / 60) % 24) + ':' + p2(end % 60) + ':00', timeZone: 'Asia/Kolkata' },
    recurrence: byday.length ? ['RRULE:FREQ=WEEKLY;BYDAY=' + byday.join(',')] : undefined,
    attendees: (req.guests || []).filter(Boolean).map(e => ({ email: e })),
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }] }
  };
  let res = null;
  if (req.eventId) {
    try { const old = Calendar.Events.get('primary', req.eventId); if (old && old.hangoutLink && old.status !== 'cancelled') res = Calendar.Events.patch(ev, 'primary', req.eventId, { conferenceDataVersion: 1 }); } catch (e) {}
  }
  if (!res) {
    ev.conferenceData = { createRequest: { requestId: Utilities.getUuid(), conferenceSolutionKey: { type: 'hangoutsMeet' } } };
    res = Calendar.Events.insert(ev, 'primary', { conferenceDataVersion: 1, sendUpdates: ev.attendees.length ? 'all' : 'none' });
  }
  let link = res.hangoutLink;
  for (let i = 0; !link && i < 5; i++) { Utilities.sleep(1500); link = Calendar.Events.get('primary', res.id).hangoutLink; }
  if (!link) throw new Error('Calendar did not return a Meet link. Try again.');
  return { meet: link, eventId: res.id };
}

/* ---------------- parent / student portal ---------------- */
function auth(req) {
  const code = String(req.code || '').trim().toUpperCase(), pin = String(req.pin || '').trim();
  const cache = CacheService.getScriptCache(), k = 'fail_' + code;
  const fails = Number(cache.get(k) || 0);
  if (fails >= 8) throw new Error('Too many wrong attempts. Try again after 15 minutes.');
  const d = loadData() || {};
  const s = (d.students || []).find(x => String(x.code || '').toUpperCase() === code && String(x.pin) === pin);
  if (!s) { cache.put(k, String(fails + 1), 900); throw new Error('Student code or PIN is wrong.'); }
  return { d, s };
}

function scoreOf(t, sub, grades) {
  let got = 0, total = 0, pending = 0; const g = (grades || {})[sub.id] || {};
  t.quiz.questions.forEach((q, i) => {
    total += Number(q.marks) || 0;
    if (q.type === 'mcq') { if (String(sub.answers[i] == null ? '' : sub.answers[i]) === String(q.answer)) got += Number(q.marks) || 0; }
    else if (g.marks && g.marks[i] != null && g.marks[i] !== '') got += Number(g.marks[i]); else pending++;
  });
  return { got, total, pending, remark: g.remark || '' };
}

function portal(req) {
  const { d, s } = auth(req);
  const subs = listSubs().filter(x => x.studentId === s.id);
  const shareAtt = (d.attention || []).filter(a => a.studentId === s.id && a.share);
  const st = d.settings || {};
  return {
    tutor: { name: st.tutor || 'Tutor', phone: st.phone || '' },
    student: { name: s.name, cls: s.cls, syllabus: s.syllabus, school: s.school || '', subjects: s.subjects || [], meet: s.meet || '', slots: s.slots || [], parent: s.parent || '' },
    sessions: (d.sessions || []).filter(x => x.studentId === s.id).map(x => {
      const a = shareAtt.find(y => y.sessionId === x.id);
      return { date: x.date, time: x.time, dur: x.dur, subject: x.subject || '', status: x.status, topic: x.topic || '', homework: x.homework || '', score: x.score || '', hwDone: x.hwDone || '', summary: x.summary || '', note: a ? a.text : '' };
    }),
    notes: shareAtt.filter(a => !a.sessionId).map(a => ({ date: a.date, text: a.text })),
    docs: (d.docs || []).filter(x => x.studentId === s.id && x.portal).map(x => ({ date: x.date, kind: x.kind, title: x.title, url: x.url })),
    tests: (d.tests || []).filter(t => t.studentId === s.id).map(t => {
      if (t.mode === 'paper') return { id: t.id, mode: 'paper', title: t.title, subject: t.subject || '', date: t.date, got: t.got, total: t.total, remark: t.remark || '' };
      const sub = subs.filter(x => x.testId === t.id).sort((a, b) => b.at - a.at)[0];
      const base = { id: t.id, mode: 'online', title: t.title, subject: t.subject || '', date: t.date, due: t.due || '', timeMin: t.timeMin };
      if (!sub) { base.status = 'pending'; base.questions = t.quiz.questions.map(q => ({ type: q.type, q: q.q, options: q.type === 'mcq' ? q.options : null, marks: q.marks })); base.instructions = t.quiz.instructions || ''; return base; }
      const sc = scoreOf(t, sub, d.grades); base.status = sc.pending ? 'marking' : 'done'; base.submittedAt = sub.at;
      if (!sc.pending || t.showScore) { base.got = sc.got; base.total = sc.total; base.pending = sc.pending; base.remark = sc.remark; }
      return base;
    })
  };
}

function submitTest(req) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const { d, s } = auth(req);
    const t = (d.tests || []).find(x => x.id === req.testId && x.studentId === s.id && x.mode === 'online');
    if (!t) throw new Error('Test not found.');
    if (listSubs().some(x => x.testId === t.id)) throw new Error('This test has already been submitted.');
    const answers = (req.answers || []).slice(0, t.quiz.questions.length).map(a => a == null ? '' : String(a).slice(0, 4000));
    const sub = { id: Utilities.getUuid().slice(0, 12), testId: t.id, studentId: s.id, at: Date.now(), secs: Number(req.secs) || 0, answers };
    sheet('Submissions').appendRow([sub.id, sub.testId, sub.studentId, sub.at, sub.secs, JSON.stringify(answers)]);
    const sc = scoreOf(t, sub, d.grades);
    let mcqGot = 0, mcqTotal = 0;
    t.quiz.questions.forEach((q, i) => { if (q.type === 'mcq') { mcqTotal += Number(q.marks) || 0; if (String(answers[i]) === String(q.answer)) mcqGot += Number(q.marks) || 0; } });
    return t.showScore ? { got: sc.got, total: sc.total, pending: sc.pending, mcqGot, mcqTotal } : { submitted: true };
  } finally { lock.releaseLock(); }
}

/* ---------------- AI (Gemini) ---------------- */
function aiKey() { return PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY'); }
function aiModel() { return PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL') || DEFAULT_MODEL; }

function gemini(parts, asJson) {
  const key = aiKey(); if (!key) throw new Error('AI key missing: add GEMINI_API_KEY in Apps Script → Project Settings → Script properties.');
  const body = { contents: [{ role: 'user', parts: parts }] };
  if (asJson) body.generationConfig = { responseMimeType: 'application/json' };
  const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + aiModel() + ':generateContent', {
    method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true
  });
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200) throw new Error('AI error: ' + ((j.error && j.error.message) || r.getResponseCode()));
  const c = (j.candidates || [])[0];
  const txt = c && c.content && (c.content.parts || []).map(p => p.text || '').join('');
  if (!txt) throw new Error('AI returned no text' + (c && c.finishReason ? ' (' + c.finishReason + ')' : '') + '. Try again.');
  return asJson ? JSON.parse(txt.replace(/^```json\s*|```\s*$/g, '')) : txt.replace(/^```(markdown)?\s*|```\s*$/g, '').trim();
}

/* Upload a Drive PDF to the Gemini Files API once; cached ~40 h */
function bookPart(bookId) {
  if (!bookId) return null;
  const f = DriveApp.getFileById(bookId);
  const cache = CacheService.getScriptCache(), ck = 'gf_' + bookId + '_' + f.getLastUpdated().getTime();
  let uri = cache.get(ck);
  if (!uri) {
    const blob = f.getBlob(), bytes = blob.getBytes(), key = aiKey();
    const start = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/upload/v1beta/files', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': key, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(bytes.length), 'X-Goog-Upload-Header-Content-Type': 'application/pdf' },
      payload: JSON.stringify({ file: { display_name: f.getName().slice(0, 100) } })
    });
    const h = start.getAllHeaders(); const upUrl = h['x-goog-upload-url'] || h['X-Goog-Upload-URL'];
    if (!upUrl) throw new Error('Could not upload the reference book to AI (' + start.getResponseCode() + ').');
    const fin = UrlFetchApp.fetch(upUrl, { method: 'post', muteHttpExceptions: true, contentType: 'application/pdf',
      headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, payload: bytes });
    const fj = JSON.parse(fin.getContentText() || '{}');
    if (!fj.file || !fj.file.uri) throw new Error('Reference book upload failed.');
    uri = fj.file.uri;
    for (let i = 0; i < 10 && fj.file.state === 'PROCESSING'; i++) {
      Utilities.sleep(2000);
      const st = JSON.parse(UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + fj.file.name, { headers: { 'x-goog-api-key': key }, muteHttpExceptions: true }).getContentText());
      fj.file.state = st.state;
    }
    cache.put(ck, uri, 40 * 3600);
  }
  return { file_data: { mime_type: 'application/pdf', file_uri: uri } };
}

const LEVEL = {
  support: 'The student NEEDS EXTRA SUPPORT: use very simple words and short sentences, explain step by step, give 2–3 fully worked examples, start with easy questions and build up slowly, add memory tips, and keep an encouraging tone. Avoid tricky or lengthy questions.',
  average: 'The student is AVERAGE: clear explanations with examples, mostly easy-to-moderate questions with a few slightly harder ones.',
  good: 'The student is GOOD: concise explanations, moderate questions with several application-based and reasoning questions.',
  advanced: 'The student is ADVANCED: brief recap only, then challenging application and HOTS (higher-order thinking) questions, a few Olympiad-style problems, and extension beyond the textbook.'
};
function langRule(subject) {
  return /malayalam|hindi|sanskrit|arabic/i.test(subject || '') ? 'Write the content in ' + subject.replace(/\s*[IV]+$/, '') + ' (the subject\'s own language and script).' : 'Write in simple Indian-school English.';
}
const FORMAT = 'Format: plain Markdown only – "# " title, "## " section headings, "- " bullets, "1. " numbered items, **bold** for key words, simple | tables | if useful. No code blocks, no images, no LaTeX: write maths in plain text (e.g. 3/4, x², √2, ×, ÷).';

function context(req) {
  const st = req.student;
  let c = 'Class ' + req.cls + ', ' + req.syllabus + ' syllabus (' + (req.syllabus === 'CBSE' ? 'NCERT textbooks' : 'Kerala SCERT textbooks') + '), subject: ' + req.subject + ', chapter: "' + req.chapter + '".\n' + (LEVEL[req.level] || LEVEL.average) + '\n' + langRule(req.subject);
  if (st && (st.remarks || (st.attention || []).length)) c += '\nThis is for one student. Tutor notes about the student: ' + [st.remarks].concat(st.attention || []).filter(Boolean).join('; ') + '. Address these where relevant.';
  return c;
}

function generate(req) {
  const book = bookPart(req.bookId);
  const bookRule = book ? '\nUse the attached reference book. Find this chapter in it and base the content on it, keeping its terms, definitions and style of examples.' : '';
  const extra = req.extra ? '\nTutor\'s extra instruction: ' + req.extra : '';
  const tasks = {
    notes: 'Prepare KEY NOTES for this chapter for a one-to-one tuition student. Sections: ## Key ideas, ## Important terms (term – meaning), ## Rules / formulas (if any), ## Worked examples, ## Common mistakes, ## Quick check (5 short questions, answers at the end).',
    exercise: 'Prepare a PRACTICE EXERCISE set. Sections: ## Section A – Warm-up, ## Section B – Practice, ## Section C – Challenge (size each section to suit the level), numbered questions, then ## Answers.',
    homework: 'Prepare HOMEWORK that takes about 30–40 minutes: short instructions, 6–10 numbered questions suited to the level, then ## Answers (for tutor).',
    revision: 'Prepare a ONE-PAGE REVISION SHEET: the most important points as compact bullets, key formulas or rules, 2–3 memory tricks, and 5 rapid-fire questions with answers.'
  };
  if (req.kind === 'quiz') {
    const prompt = 'Prepare a TEST on this chapter.\n' + context(req) + bookRule + extra +
      '\nUnless the tutor says otherwise: about 10 multiple-choice questions (1 mark each, 4 options, exactly one correct), 4 short-answer questions (2 marks), and 1–2 long-answer questions (4–5 marks); adjust difficulty to the level.' +
      '\nReturn JSON only: {"title": string, "instructions": string, "questions": [{"type": "mcq"|"short"|"long", "q": string, "options": [4 strings] (mcq only), "answer": string (for mcq: exactly the text of the correct option; otherwise model answer / key points), "marks": number}]}. Plain text in strings, no markdown.';
    const parts = [{ text: prompt }]; if (book) parts.unshift(book);
    const quiz = gemini(parts, true);
    if (!quiz.questions || !quiz.questions.length) throw new Error('AI did not return questions. Try again.');
    return { quiz: quiz, usedBook: !!book };
  }
  const prompt = (tasks[req.kind] || tasks.notes) + '\n' + context(req) + bookRule + extra + '\n' + FORMAT;
  const parts = [{ text: prompt }]; if (book) parts.unshift(book);
  return { text: gemini(parts, false), usedBook: !!book };
}

function chapters(req) {
  const j = gemini([{ text: 'List the chapters, in textbook order, of the current ' + (req.syllabus === 'CBSE' ? 'NCERT' : 'Kerala SCERT') + ' textbook for Class ' + req.cls + ' ' + req.subject + ' (' + req.syllabus + ' syllabus). Use the chapter names as printed. Return JSON only: {"chapters": [string]}.' }], true);
  return { chapters: j.chapters || [] };
}

function ask(req) {
  const book = bookPart(req.bookId);
  const who = req.cls ? 'a Class ' + req.cls + ' ' + req.syllabus + ' student' : 'a school student';
  const prompt = 'A student asked this during a live one-to-one ' + (req.subject || '') + ' tuition class: "' + req.q + '"\n' +
    'Give the tutor a clear answer to explain to ' + who + '. ' + (LEVEL[req.level] || LEVEL.average) + '\n' +
    'Keep it short (80–160 words): the direct answer first, then a simple explanation, one example, and one quick check question. ' + langRule(req.subject) + (book ? ' Use the attached reference book where relevant.' : '') + '\n' + FORMAT.replace('"# " title, ', '');
  const parts = [{ text: prompt }]; if (book) parts.unshift(book);
  return { text: gemini(parts, false) };
}

function remarks(req) {
  const prompt = 'Write a tutor\'s remarks for a ' + req.period + ' progress report to parents of ' + req.student.name + ' (Class ' + req.student.cls + ', ' + req.student.syllabus + ').\n' +
    'Data – classes: ' + JSON.stringify(req.classes) + '\nTests: ' + JSON.stringify(req.tests) + '\nTutor notes: ' + JSON.stringify(req.notes) + '\n' +
    'Write 120–180 words, warm and specific, using only the data given: overall progress, 2–3 strengths, 2–3 areas to improve with concrete advice, and one line on how parents can help at home. ' +
    'Use "- " bullets for strengths and areas to improve; no headings. Plain text otherwise.';
  return { text: gemini([{ text: prompt }], false) };
}
