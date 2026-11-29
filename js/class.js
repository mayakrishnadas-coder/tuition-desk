/* Tuition Desk – student view window */
(() => {
  const $ = id => document.getElementById(id);
  const P = new URLSearchParams(location.search);
  const room = 'tdroom-' + (P.get('r') || ''), name = P.get('n') || '', meet = P.get('m') || '';
  const toast = (m, ms = 3000) => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); };
  let peer, conn, call, mine, wake, gotStream = false, tries = 0, timer, ended = false;
  const MODES = { board: 'Whiteboard', camera: 'Tutor', screen: 'Tutor\'s screen' };

  if (name) $('jTitle').textContent = `Hi ${name}!`;
  if (meet) { $('jMeet').href = meet; $('cMeet').href = meet; }
  if (!P.get('r')) { $('jErr').textContent = 'This link is incomplete. Please ask your tutor for the class link.'; $('jBtn').disabled = true; }

  function ice() { return { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }].concat(window.TD_TURN ? [window.TD_TURN] : []) } }; }

  async function myStream() {
    try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }); }
    catch (e) {
      toast('Camera is blocked – please allow camera so your tutor can see you.', 5000);
      try { return await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e2) {}
    }
    // nothing allowed: send a silent, blank stream so the class still connects
    const c = document.createElement('canvas'); c.width = 16; c.height = 16; const s = c.captureStream(1);
    try { const a = new AudioContext(); const d = a.createMediaStreamDestination(); s.addTrack(d.stream.getAudioTracks()[0]); } catch (e) {}
    s.getVideoTracks().forEach(t => t.enabled = false);
    return s;
  }

  $('jBtn').onclick = async () => {
    if (typeof Peer === 'undefined') { $('jErr').textContent = 'Could not load the class. Check your internet and try again.'; showMeet(); return; }
    $('jBtn').disabled = true; $('jBtn').textContent = 'Starting…';
    mine = await myStream();
    $('me').srcObject = mine; if (!mine.getVideoTracks().some(t => t.enabled)) $('me').classList.add('hidden');
    $('join').classList.add('hidden'); $('room').classList.remove('hidden');
    try { wake = await navigator.wakeLock.request('screen'); } catch (e) {}
    start();
  };

  function start() {
    peer = new Peer(undefined, ice());
    peer.on('open', dial);
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') { wait('Waiting for your tutor to start the class…'); clearTimeout(timer); timer = setTimeout(dial, 4000); if (++tries > 8) showMeet(); return; }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { wait('Internet connection problem – retrying…'); setTimeout(() => peer && peer.disconnected && peer.reconnect(), 3000); return; }
      console.warn(e);
    });
    peer.on('disconnected', () => { if (!ended) setTimeout(() => peer && !peer.destroyed && peer.reconnect(), 2000); });
  }

  function dial() {
    if (ended) return;
    try { conn && conn.close(); } catch (e) {} try { call && call.close(); } catch (e) {}
    gotStream = false;
    conn = peer.connect(room, { reliable: true });
    conn.on('open', () => { conn.send({ t: 'hi', name }); sendState(); });
    conn.on('data', m => {
      if (m.t === 'hello') { if (m.meet) { $('cMeet').href = m.meet; $('jMeet').href = m.meet; } setMode(m.mode); }
      if (m.t === 'mode') setMode(m.mode);
      if (m.t === 'end') { ended = true; wait('The class has ended. Thank you!'); $('cMeet').classList.add('hidden'); try { call.close(); } catch (e) {} }
    });
    call = peer.call(room, mine);
    if (!call) return;
    call.on('stream', s => { gotStream = true; tries = 0; const v = $('tv'); v.srcObject = s; v.muted = false; v.play().then(() => $('cSound').classList.add('hidden')).catch(() => { v.muted = true; v.play(); $('cSound').classList.remove('hidden'); toast('Tap 🔈 to hear your tutor'); }); $('cWait').classList.add('hidden'); });
    call.on('close', () => { if (!ended) { wait('Reconnecting…'); clearTimeout(timer); timer = setTimeout(dial, 3000); } });
    const pc = call.peerConnection;
    if (pc) pc.addEventListener('iceconnectionstatechange', () => {
      if (pc.iceConnectionState === 'failed') { wait('Could not connect on this network. Try Wi-Fi, or join on Google Meet.'); showMeet(); clearTimeout(timer); timer = setTimeout(dial, 8000); }
      if (pc.iceConnectionState === 'disconnected') wait('Connection is weak – reconnecting…');
      if (pc.iceConnectionState === 'connected' && gotStream) $('cWait').classList.add('hidden');
    });
    clearTimeout(timer); timer = setTimeout(() => { if (!gotStream && !ended) { tries++; if (tries > 2) showMeet(); dial(); } }, 15000);
  }

  function wait(t) { $('cWaitTxt').textContent = t; $('cWait').classList.remove('hidden'); }
  function showMeet() { if ($('cMeet').getAttribute('href')) { $('cMeet').classList.remove('hidden'); $('jMeet').classList.remove('hidden'); } }
  function setMode(m) { $('cMode').textContent = MODES[m] || 'Class'; }
  function send(m) { if (conn && conn.open) conn.send(m); }
  function sendState() {
    send({ t: 'vis', hidden: document.hidden });
    const vt = mine && mine.getVideoTracks()[0]; send({ t: 'cam', on: !!(vt && vt.enabled && vt.readyState === 'live') });
  }

  /* attention signals for the tutor's watchdog */
  document.addEventListener('visibilitychange', () => { send({ t: 'vis', hidden: document.hidden }); if (!document.hidden && (!wake || wake.released)) navigator.wakeLock && navigator.wakeLock.request('screen').then(w => wake = w).catch(() => {}); });
  window.addEventListener('blur', () => send({ t: 'focus', on: false }));
  window.addEventListener('focus', () => send({ t: 'focus', on: true }));
  window.addEventListener('pagehide', () => send({ t: 'vis', hidden: true }));

  $('cMic').onclick = () => { const a = mine && mine.getAudioTracks()[0]; if (!a) return; a.enabled = !a.enabled; $('cMic').textContent = a.enabled ? '🎤' : '🔇'; $('cMic').classList.toggle('off', !a.enabled); };
  $('cHand').onclick = () => { send({ t: 'hand' }); toast('Your tutor has been notified ✋'); };
  $('cFull').onclick = () => { const r = $('room'); document.fullscreenElement ? document.exitFullscreen() : (r.requestFullscreen ? r.requestFullscreen() : $('tv').webkitEnterFullscreen && $('tv').webkitEnterFullscreen()); };
  $('cSound').onclick = () => { const v = $('tv'); v.muted = false; v.play(); $('cSound').classList.add('hidden'); };
  let hideBar; $('room').addEventListener('pointermove', () => { $('cBar').classList.remove('faded'); clearTimeout(hideBar); hideBar = setTimeout(() => $('cBar').classList.add('faded'), 4000); });
})();
