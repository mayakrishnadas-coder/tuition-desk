/* Tuition Desk – student view window */
(() => {
  const $ = id => document.getElementById(id);
  const P = new URLSearchParams(location.search);
  const room = 'tdroom-' + (P.get('r') || ''), name = P.get('n') || '', meet = P.get('m') || '';
  const toast = (m, ms = 3000) => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); };
  let peer, conn, call, mine, wake, gotStream = false, tries = 0, timer, ended = false, micLocked = false;
  const MODES = { board: 'Whiteboard', camera: 'Tutor', screen: 'Tutor\'s screen' };

  if (name) $('jTitle').textContent = `Hi ${name}!`;
  if (meet) { $('jMeet').href = meet; $('cMeet').href = meet; }
  if (!P.get('r')) { $('jErr').textContent = 'This link is incomplete. Please ask your tutor for the class link.'; $('jBtn').disabled = true; }

  function ice() { return { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }].concat(window.TD_TURN ? [window.TD_TURN] : []) } }; }

  /* ---------- practice mode: cartoon student + simulator controls ---------- */
  const SIM = { away: false, noface: false, cam: true };
  function cartoonStream() {
    const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); let t = 0;
    setInterval(() => {
      t++; x.fillStyle = '#cfe7f5'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#8b5e3c'; x.fillRect(0, 190, 320, 50);
      if (!SIM.cam) { x.fillStyle = '#000'; x.fillRect(0, 0, 320, 240); return; }
      if (SIM.noface) { x.fillStyle = '#6b7280'; x.fillRect(110, 120, 100, 70); x.font = '600 16px sans-serif'; x.fillStyle = '#334155'; x.fillText('(empty chair)', 108, 110); return; }
      const dx = SIM.away ? 45 : 0;
      x.fillStyle = '#2563eb'; x.fillRect(95, 165, 130, 75);
      x.fillStyle = '#f2c29b'; x.beginPath(); x.arc(160 + dx * 0.3, 115, 52, 0, 7); x.fill();
      x.fillStyle = '#1f2937'; x.beginPath(); x.arc(160 + dx * 0.3, 92, 54, Math.PI, 0); x.fill();
      const blink = t % 60 < 3; x.fillStyle = '#111';
      [-18, 18].forEach(o => { blink ? x.fillRect(148 + o + dx, 112, 16, 3) : (x.beginPath(), x.arc(156 + o + dx, 113, 5, 0, 7), x.fill()); });
      x.strokeStyle = '#7c2d12'; x.lineWidth = 3; x.beginPath(); x.arc(160 + dx, 132, 12, 0.2, Math.PI - 0.2); x.stroke();
    }, 80);
    const s = c.captureStream(12);
    try { const a = new AudioContext(); s.addTrack(a.createMediaStreamDestination().stream.getAudioTracks()[0]); } catch (e) {}
    return s;
  }
  window.addEventListener('message', e => {
    if (!window.TD_DEMO || e.origin !== location.origin || !e.data || !e.data.sim) return;
    const m = e.data;
    if (m.sim === 'join' && !$('join').classList.contains('hidden')) $('jBtn').click();
    if (m.sim === 'hidden') { send({ t: 'vis', hidden: m.v }); $('room').classList.toggle('sim-away', !!m.v); }
    if (m.sim === 'cam') { SIM.cam = m.v; send({ t: 'cam', on: m.v }); }
    if (m.sim === 'noface') { SIM.noface = m.v; send({ t: 'demo-sig', k: 'noface', v: m.v }); }
    if (m.sim === 'away') { SIM.away = m.v; send({ t: 'demo-sig', k: 'away', v: m.v }); }
    if (m.sim === 'hand') $('cHand').click();
    if (m.sim === 'normal') { Object.assign(SIM, { away: false, noface: false, cam: true }); $('room').classList.remove('sim-away'); send({ t: 'vis', hidden: false }); send({ t: 'cam', on: true }); send({ t: 'demo-sig', k: 'noface', v: false }); send({ t: 'demo-sig', k: 'away', v: false }); }
  });

  async function myStream() {
    if (window.TD_DEMO) return cartoonStream();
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
      if (m.t === 'yt') ytSync(m.v, m.at);
      if (m.t === 'mic') { micLocked = !!m.lock; setMic(m.on); toast(m.on ? '🎤 Your tutor turned on your microphone' : '🔇 Your tutor turned off your microphone. Press ✋ to ask to speak.', 4000); }
      if (m.t === 'end') { ended = true; wait('The class has ended. Thank you!'); $('cMeet').classList.add('hidden'); try { call.close(); } catch (e) {} }
    });
    call = peer.call(room, mine);
    if (!call) return;
    call.on('stream', s => { gotStream = true; tries = 0; const v = $('tv'); v.srcObject = s; v.muted = !!window.TD_DEMO; v.play().then(() => $('cSound').classList.add('hidden')).catch(() => { v.muted = true; v.play(); $('cSound').classList.remove('hidden'); }); $('cWait').classList.add('hidden'); });
    call.on('close', () => { if (!ended) { wait('Reconnecting…'); clearTimeout(timer); timer = setTimeout(dial, 3000); } });
    const pc = call.peerConnection;
    if (pc) pc.addEventListener('iceconnectionstatechange', () => {
      if (pc.iceConnectionState === 'failed') { wait('Could not connect on this network. Try Wi-Fi, or join on Google Meet.'); showMeet(); clearTimeout(timer); timer = setTimeout(dial, 8000); }
      if (pc.iceConnectionState === 'disconnected') wait('Connection is weak – reconnecting…');
      if (pc.iceConnectionState === 'connected' && gotStream) $('cWait').classList.add('hidden');
    });
    clearTimeout(timer); timer = setTimeout(() => { if (!gotStream && !ended) { tries++; if (tries > 2) showMeet(); dial(); } }, 15000);
  }

  /* the tutor's YouTube video plays here directly, in sync with the tutor */
  let ytP = null, yp = null, ytId = null, ytPend = null;
  function ytApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    return ytP || (ytP = new Promise(res => { window.onYouTubeIframeAPIReady = () => res(window.YT); const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc); }));
  }
  function ytSync(v, at) {
    const box = $('ytBox');
    if (!v || !v.id) { ytId = null; try { yp && yp.destroy(); } catch (e) {} yp = null; box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.classList.remove('hidden');
    const lag = Math.max(0, (Date.now() - (at || Date.now())) / 1000);
    const target = (v.time || 0) + (v.state === 1 ? lag : 0);
    if (v.id !== ytId || !yp) {
      ytId = v.id; box.innerHTML = '<div id="ytStu"></div><button id="ytTap" class="c-sound hidden">▶ Tap to play the video</button>';
      $('ytTap').onclick = () => { if (yp) { yp.unMute(); yp.playVideo(); } $('ytTap').classList.add('hidden'); };
      ytPend = { v, target };
      ytApi().then(YT => {
        yp = new YT.Player('ytStu', { videoId: v.id, playerVars: { autoplay: 1, controls: 0, disablekb: 1, rel: 0, modestbranding: 1, playsinline: 1, start: Math.floor(target), fs: 0 },
          events: { onReady: () => { if (window.TD_DEMO) yp.mute(); const p = ytPend; ytPend = null; if (p) apply(p.v, p.target); setTimeout(() => { if (yp && yp.getPlayerState && yp.getPlayerState() !== 1 && p && p.v.state === 1) $('ytTap').classList.remove('hidden'); }, 2500); } } });
      });
      return;
    }
    if (!yp || !yp.getPlayerState) { ytPend = { v, target }; return; }
    apply(v, target);
  }
  function apply(v, target) {
    try {
      if (v.rate && yp.getPlaybackRate() !== v.rate) yp.setPlaybackRate(v.rate);
      if (Math.abs(yp.getCurrentTime() - target) > 1.5) yp.seekTo(target, true);
      if (v.state === 1 && yp.getPlayerState() !== 1) yp.playVideo();
      if ((v.state === 2 || v.state === 0) && yp.getPlayerState() === 1) yp.pauseVideo();
    } catch (e) {}
  }
  function wait(t) { $('cWaitTxt').textContent = t; $('cWait').classList.remove('hidden'); }
  function showMeet() { if ($('cMeet').getAttribute('href')) { $('cMeet').classList.remove('hidden'); $('jMeet').classList.remove('hidden'); } }
  function setMode(m) { $('cMode').textContent = MODES[m] || 'Class'; }
  function send(m) { if (conn && conn.open) conn.send(m); }
  function sendState() {
    send({ t: 'vis', hidden: document.hidden });
    const vt = mine && mine.getVideoTracks()[0]; send({ t: 'cam', on: !!(vt && vt.enabled && vt.readyState === 'live') });
    const at = mine && mine.getAudioTracks()[0]; send({ t: 'micstate', on: !!(at && at.enabled) });
  }

  /* attention signals for the tutor's watchdog */
  document.addEventListener('visibilitychange', () => { send({ t: 'vis', hidden: document.hidden }); if (!document.hidden && (!wake || wake.released)) navigator.wakeLock && navigator.wakeLock.request('screen').then(w => wake = w).catch(() => {}); });
  window.addEventListener('blur', () => send({ t: 'focus', on: false }));
  window.addEventListener('focus', () => send({ t: 'focus', on: true }));
  window.addEventListener('pagehide', () => send({ t: 'vis', hidden: true }));

  function setMic(on) { const a = mine && mine.getAudioTracks()[0]; if (!a) return; a.enabled = on; $('cMic').textContent = on ? '🎤' : '🔇'; $('cMic').classList.toggle('off', !on); send({ t: 'micstate', on }); }
  $('cMic').onclick = () => { const a = mine && mine.getAudioTracks()[0]; if (!a) return; if (micLocked && !a.enabled) { toast('Your tutor has turned off your microphone. Press ✋ to ask to speak.'); return; } setMic(!a.enabled); };
  $('cHand').onclick = () => { send({ t: 'hand' }); toast('Your tutor has been notified ✋'); };
  $('cFull').onclick = () => { const r = $('room'); document.fullscreenElement ? document.exitFullscreen() : (r.requestFullscreen ? r.requestFullscreen() : $('tv').webkitEnterFullscreen && $('tv').webkitEnterFullscreen()); };
  function unmute() { if (yp && yp.isMuted && yp.isMuted() && !window.TD_DEMO) { try { yp.unMute(); } catch (e) {} } if (window.TD_DEMO) return; const v = $('tv'); if (v.muted && v.srcObject) { v.muted = false; v.play().catch(() => {}); } $('cSound').classList.toggle('hidden', !v.muted); }
  $('cSound').onclick = unmute;
  ['pointerdown', 'touchstart', 'keydown'].forEach(ev => document.addEventListener(ev, unmute, true));
  let hideBar; $('room').addEventListener('pointermove', () => { $('cBar').classList.remove('faded'); clearTimeout(hideBar); hideBar = setTimeout(() => $('cBar').classList.add('faded'), 4000); });
})();
