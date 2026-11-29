/* Tuition Desk – data layer.
   Data lives in this browser (localStorage) and, once connected, in the
   Google Sheet of the Apps Script web app (mayakrishnadas@gmail.com). */
const Store = (() => {
  const LS_DATA = window.TD_DEMO ? 'td.demo.data.v1' : 'td.data.v1';
  const LS_CONN = window.TD_DEMO ? 'td.demo.conn.v1' : 'td.conn.v1';
  const blank = () => ({
    students: [], sessions: [], syllabus: {}, notes: {},
    settings: { tutor: '', cc: '91' }, updatedAt: 0
  });

  let state = blank();
  let conn = { url: '', key: '' };
  let pushTimer = null;
  const listeners = [];

  function setBadge(cls, text) {
    const el = document.getElementById('syncState');
    if (!el) return;
    el.className = 'sync ' + (cls || '');
    el.textContent = window.TD_DEMO ? 'Practice' : text;
  }

  function loadLocal() {
    try { const d = JSON.parse(localStorage.getItem(LS_DATA)); if (d) state = Object.assign(blank(), d); } catch (e) {}
    try { const c = JSON.parse(localStorage.getItem(LS_CONN)); if (c) conn = c; } catch (e) {}
    if (!conn.url && window.TD_BACKEND) conn.url = window.TD_BACKEND;
    if (window.TD_DEMO) conn = { url: 'demo', key: 'demo' };
  }
  function writeLocal() {
    try { localStorage.setItem(LS_DATA, JSON.stringify(state)); }
    catch (e) { toast('Browser storage is full – connect the Google Sheet or download a backup.'); }
  }

  async function call(action, payload = {}) {
    if (window.TD_DEMO && window.DemoAPI) return DemoAPI.call(action, payload);
    if (!conn.url) throw new Error('Google Sheet is not connected (Settings).');
    const res = await fetch(conn.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // simple request: no CORS preflight
      body: JSON.stringify(Object.assign({ action, key: conn.key }, payload))
    });
    let out; try { out = await res.json(); } catch (e) { throw new Error('The Apps Script did not answer properly – check the Web App URL and that it is deployed for "Anyone".'); }
    if (!out.ok) throw new Error(out.error || 'Request failed');
    return out;
  }

  async function pull() {
    if (!conn.url) { setBadge('', 'Local only'); return; }
    setBadge('busy', 'Syncing…');
    try {
      const out = await call('load');
      if (out.data && (out.data.updatedAt || 0) > (state.updatedAt || 0)) {
        state = Object.assign(blank(), out.data);
        writeLocal();
        listeners.forEach(f => f());
      } else if ((state.updatedAt || 0) > ((out.data && out.data.updatedAt) || 0)) {
        await push();
      }
      setBadge('ok', 'Synced');
    } catch (e) { setBadge('bad', 'Offline'); console.warn(e); }
  }

  async function push() {
    if (!conn.url) return;
    setBadge('busy', 'Saving…');
    try { await call('save', { data: state }); setBadge('ok', 'Saved to Sheet'); }
    catch (e) { setBadge('bad', 'Not saved'); console.warn(e); }
  }

  function save() {
    state.updatedAt = Date.now();
    writeLocal();
    if (conn.url) { setBadge('busy', 'Saving…'); clearTimeout(pushTimer); pushTimer = setTimeout(push, 1500); }
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  return {
    get s() { return state; },
    get conn() { return conn; },
    setConn(c) { conn = c; localStorage.setItem(LS_CONN, JSON.stringify(c)); },
    init() { loadLocal(); setBadge('', conn.url ? 'Connecting…' : 'Local only'); return pull(); },
    onRemote(f) { listeners.push(f); },
    replace(d) { state = Object.assign(blank(), d); save(); },
    save, pull, push, call, uid
  };
})();

function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
}
