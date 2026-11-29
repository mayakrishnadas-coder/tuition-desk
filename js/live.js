/* Tuition Desk – live class (tutor side).
   The tutor's browser sends ONE video stream to the student's view window:
   whiteboard / tutor camera / tutor screen, switched with a toggle, drawn on
   a 1280×720 canvas. Audio = tutor mic + any video played on the board.
   Connection: WebRTC peer-to-peer, PeerJS cloud signalling.
   Watchdog: watches the student's camera (face present / facing screen) and
   the student's page focus, and raises an alarm. */
const Live = (() => {
  const $ = id => document.getElementById(id);
  const CW = 1280, CH = 720;
  let peer = null, room = '', stu = null, dataConn = null, call = null;
  let out = null, comp = null, cx = null, mode = 'board', pip = false;
  let cam = null, screen = null, actx = null, dest = null, micGain = null, ticker = null;
  const camVid = mkVideo(), scrVid = mkVideo();
  let onEnd = null, started = 0, studentIn = false, retryTimer = null;
  let anMe = null, anStu = null, meterT = null, stuMicOn = true, stuMicLocked = false, hearOn = true;

  function mkVideo() { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; return v; }
  function ice() {
    const t = (Store.s.settings || {}).turn || {};
    const servers = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
    if (t.url) servers.push({ urls: t.url, username: t.user || '', credential: t.pass || '' });
    return { config: { iceServers: servers }, debug: 0 };
  }
  const roomOf = s => 'tdroom-' + s.room;
  function link(s) {
    const base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'class.html';
    return `${base}?r=${encodeURIComponent(s.room)}&n=${encodeURIComponent(s.name.split(' ')[0])}${s.meet ? '&m=' + encodeURIComponent(s.meet) : ''}&u=${Math.floor(Date.now() / 3600000).toString(36)}`;
  }
  const isOn = () => !!peer;

  /* ---------- start / stop ---------- */
  async function start(s, opts = {}) {
    if (peer) await stop(true);
    if (typeof Peer === 'undefined') { toast('Live class could not load (check internet). Use Google Meet for now.', 5000); return false; }
    try { if (App.feature('watchdog') && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
    stu = s; onEnd = opts.onEnd; room = roomOf(s); started = Date.now(); studentIn = false;
    actx = new (window.AudioContext || window.webkitAudioContext)(); try { actx.resume(); } catch (e) {}
    try { cam = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { width: 640, height: 360 } }); }
    catch (e) { try { cam = await navigator.mediaDevices.getUserMedia({ audio: true }); toast('Camera not available – the student will see the board only.', 4000); } catch (e2) { cam = null; toast('Microphone blocked – allow it in the address bar so the student can hear you.', 6000); } }
    if (cam && cam.getVideoTracks().length) { camVid.srcObject = new MediaStream(cam.getVideoTracks()); camVid.play().catch(() => {}); }
    dest = actx.createMediaStreamDestination(); micGain = actx.createGain();
    micGain.gain.value = (+$('liveMicVol').value || 100) / 100;
    if (cam && cam.getAudioTracks().length) actx.createMediaStreamSource(new MediaStream(cam.getAudioTracks())).connect(micGain).connect(dest);
    anMe = actx.createAnalyser(); anMe.fftSize = 512; micGain.connect(anMe);
    clearInterval(meterT); meterT = setInterval(meters, 150);
    comp = document.createElement('canvas'); comp.width = CW; comp.height = CH; cx = comp.getContext('2d');
    out = comp.captureStream(20); dest.stream.getAudioTracks().forEach(t => out.addTrack(t));
    // a worker timer keeps frames flowing even if this tab is in the background
    const w = new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' });
    ticker = new Worker(URL.createObjectURL(w)); ticker.onmessage = draw;
    setMode('board', true);
    connect();
    ui(true); status('wait', 'Waiting for ' + s.name.split(' ')[0] + ' to join…');
    Watch.reset();
    return true;
  }

  function connect() {
    peer = new Peer(room, ice());
    peer.on('open', () => status(studentIn ? 'on' : 'wait', studentIn ? 'Connected' : 'Waiting for ' + stu.name.split(' ')[0] + ' to join…'));
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { status('bad', 'This class is already open in another tab/computer.'); return; }
      if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed') { status('bad', 'Connection to the class server lost – retrying…'); clearTimeout(retryTimer); retryTimer = setTimeout(() => { if (peer && peer.disconnected) peer.reconnect(); }, 3000); return; }
      console.warn('peer error', e.type, e);
    });
    peer.on('disconnected', () => { if (peer && !peer.destroyed) { clearTimeout(retryTimer); retryTimer = setTimeout(() => peer && !peer.destroyed && peer.reconnect(), 2000); } });
    peer.on('connection', c => {
      if (dataConn && dataConn !== c) try { dataConn.close(); } catch (e) {}
      dataConn = c;
      c.on('open', () => { send({ t: 'hello', tutor: (Store.s.settings || {}).tutor || 'Tutor', mode, meet: stu.meet || '' }); const y = Board.ytNow(); if (y) send({ t: 'yt', v: y, at: Date.now() }); });
      c.on('data', onData);
      c.on('close', () => { if (dataConn === c) dataConn = null; });
    });
    peer.on('call', c => {
      if (call && call !== c) try { call.close(); } catch (e) {}
      call = c; c.answer(out);
      c.on('stream', st => studentJoined(st));
      c.on('close', () => { if (call === c) studentLeft(); });
      c.on('error', () => { if (call === c) studentLeft(); });
      watchIce(c);
    });
  }
  function watchIce(c) {
    const pc = c.peerConnection; if (!pc) return;
    pc.addEventListener('iceconnectionstatechange', () => {
      if (call !== c) return;
      if (pc.iceConnectionState === 'failed') { status('bad', 'Could not connect directly to the student\'s network. Ask them to use Wi-Fi, or switch to Google Meet.'); }
      if (pc.iceConnectionState === 'disconnected') status('wait', 'Connection unstable…');
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') status('on', stu.name.split(' ')[0] + ' is watching');
    });
  }

  async function stop(silent) {
    clearTimeout(retryTimer);
    const summary = Watch.summary(started);
    try { send({ t: 'end' }); } catch (e) {}
    await new Promise(r => setTimeout(r, 150));
    try { call && call.close(); } catch (e) {} try { dataConn && dataConn.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {}
    peer = call = dataConn = null;
    [cam, screen].forEach(s => s && s.getTracks().forEach(t => t.stop())); cam = screen = null;
    if (out) out.getTracks().forEach(t => t.stop());
    ticker && ticker.terminate(); ticker = null; clearInterval(meterT); anMe = anStu = null; try { actx && actx.close(); } catch (e) {} actx = null;
    $('liveStudentVid').srcObject = null; $('liveStudentBox').classList.add('hidden');
    Watch.stop(); ui(false);
    if (!silent && onEnd) onEnd(summary, stu);
    return summary;
  }

  /* ---------- student stream ---------- */
  function studentJoined(st) {
    studentIn = true;
    const v = $('liveStudentVid'); v.srcObject = st; v.muted = false; v.play().then(soundUi).catch(() => { v.muted = true; v.play(); soundUi(); });
    $('liveStudentBox').classList.remove('hidden'); $('liveStudentName').textContent = stu.name.split(' ')[0];
    v.volume = (+$('liveStuVol').value || 0) / 100; v.muted = v.muted || !hearOn;
    try { if (st.getAudioTracks().length) { anStu = actx.createAnalyser(); anStu.fftSize = 512; actx.createMediaStreamSource(new MediaStream(st.getAudioTracks())).connect(anStu); } } catch (e) { anStu = null; }
    if (stuMicLocked) send({ t: 'mic', on: false, lock: true });
    status('on', stu.name.split(' ')[0] + ' is watching');
    Watch.start(v, st);
    beep(660, 0.12, 2);
  }
  function studentLeft() {
    studentIn = false; status('wait', stu.name.split(' ')[0] + ' left. Waiting to re-join…');
    $('liveStudentBox').classList.add('hidden'); Watch.pause('left');
  }
  /* sound: browsers start audio only after a click on the page */
  function soundUi() {
    const v = $('liveStudentVid'), b = $('liveSound'); if (!b) return;
    const off = (studentIn && v.muted && hearOn) || (actx && actx.state === 'suspended');
    b.classList.toggle('hidden', !off);
    b.textContent = actx && actx.state === 'suspended' ? '🔇 Click here to turn on sound' : '🔇 Click to hear ' + (stu ? stu.name.split(' ')[0] : 'student');
  }
  function wakeSound() {
    if (!peer) return;
    if (actx && actx.state === 'suspended') actx.resume().then(soundUi).catch(() => {});
    const v = $('liveStudentVid'); if (studentIn && v.muted && hearOn) { v.muted = false; v.play().catch(() => {}); }
    soundUi();
  }
  function level(an) {
    if (!an) return 0; const b = new Uint8Array(an.fftSize); an.getByteTimeDomainData(b);
    let p = 0; for (const x of b) p = Math.max(p, Math.abs(x - 128)); return Math.min(1, p / 70);
  }
  function meters() { const a = $('lvMe'), b = $('lvStu'); if (a) a.style.width = (level(anMe) * 100) + '%'; if (b) b.style.width = (studentIn ? level(anStu) * 100 : 0) + '%'; }
  function audioUi() {
    const n = stu ? stu.name.split(' ')[0] : 'Student';
    document.querySelectorAll('.stuN').forEach(e => e.textContent = n);
    const me = micGain && micGain.gain.value > 0;
    $('liveMic').textContent = me ? '🎤 My mic: On' : '🔇 My mic: Off'; $('liveMic').classList.toggle('off', !me);
    $('liveHear').innerHTML = (hearOn ? '🔊 ' : '🔈 ') + `<span class="stuN">${n}</span>: ` + (hearOn ? 'On' : 'Muted'); $('liveHear').classList.toggle('off', !hearOn);
    $('liveStuMic').textContent = (stuMicOn ? '🎙 ' : '🚫 ') + n + "'s mic: " + (stuMicOn ? 'On' : 'Off'); $('liveStuMic').classList.toggle('off', !stuMicOn);
  }
  function onData(m) {
    if (!m || !m.t) return;
    if (m.t === 'micstate') { stuMicOn = !!m.on; audioUi(); }
    if (m.t === 'vis') Watch.signal('hidden', !!m.hidden);
    if (m.t === 'focus') Watch.signal('blur', !m.on);
    if (m.t === 'cam') Watch.signal('camoff', !m.on);
    if (m.t === 'demo-sig' && window.TD_DEMO) Watch.signal(m.k, !!m.v);
    if (m.t === 'hand') { beep(990, 0.15, 2); if (!stuMicOn) toastAction('✋ ' + stu.name.split(' ')[0] + ' wants to speak.', 'Turn on her mic', () => $('liveStuMic').click()); else toast('✋ ' + stu.name.split(' ')[0] + ' raised a hand', 5000); }
  }
  function send(m) { if (dataConn && dataConn.open) dataConn.send(m); }

  /* ---------- modes & drawing ---------- */
  async function setMode(m, quiet, thisTab) {
    if (m === 'camera' && !(cam && cam.getVideoTracks().length)) { toast('No camera found.'); return; }
    if (m === 'screen' && !screen) {
      try {
        screen = await navigator.mediaDevices.getDisplayMedia(Object.assign({ video: { frameRate: 15 }, audio: true, selfBrowserSurface: 'include', systemAudio: 'include' }, thisTab ? { preferCurrentTab: true } : {}));
      } catch (e) { toast('Screen sharing was cancelled.'); return; }
      scrVid.srcObject = screen; scrVid.play().catch(() => {});
      if (screen.getAudioTracks().length && actx) actx.createMediaStreamSource(new MediaStream(screen.getAudioTracks())).connect(dest);
      screen.getVideoTracks()[0].addEventListener('ended', () => { screen = null; if (mode === 'screen') setMode('board'); });
      if (!screen.getAudioTracks().length) toast('Sharing without sound. To include video sound, stop and share again with “Also share tab audio” ticked.', 7000);
    }
    if (m !== 'screen' && screen && !quiet) { screen.getTracks().forEach(t => t.stop()); screen = null; }
    mode = m;
    document.querySelectorAll('#liveModes button').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    send({ t: 'mode', mode });
  }
  function cover(el, x, y, w, h, contain) {
    const vw = el.videoWidth || el.width, vh = el.videoHeight || el.height; if (!vw || !vh) return;
    const s = contain ? Math.min(w / vw, h / vh) : Math.max(w / vw, h / vh), dw = vw * s, dh = vh * s;
    cx.save(); cx.beginPath(); cx.rect(x, y, w, h); cx.clip(); cx.drawImage(el, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); cx.restore();
  }
  function label(t) { cx.fillStyle = '#fff'; cx.font = '600 34px Inter, sans-serif'; cx.textAlign = 'center'; cx.fillText(t, CW / 2, CH / 2); cx.textAlign = 'left'; }
  function draw() {
    if (!cx) return;
    cx.fillStyle = '#111'; cx.fillRect(0, 0, CW, CH);
    if (mode === 'board') {
      const L = Board.layers();
      cx.drawImage(L.bg, 0, 0, CW, CH); cx.drawImage(L.ink, 0, 0, CW, CH); cx.drawImage(L.tmp, 0, 0, CW, CH);
      if (L.media && !$('mediaBox').classList.contains('hidden')) {
        const x = CW * 0.04, y = CH * 0.04, w = CW * 0.92, h = CH * 0.92;
        cx.fillStyle = '#000'; cx.fillRect(x, y, w, h);
        if (L.media.kind === 'video') cover(L.media.el, x, y, w, h, true);
        else { cx.fillStyle = '#fff'; cx.font = '500 30px Inter, sans-serif'; cx.textAlign = 'center'; cx.fillText('▶ Video playing', CW / 2, CH / 2 - 20); cx.font = '400 24px Inter, sans-serif'; cx.fillText('If the video does not appear, close this page and open the class link again', CW / 2, CH / 2 + 26); cx.textAlign = 'left'; }
      }
      if (L.laser && L.laser.on) { const px = L.laser.x * CW / L.W, py = L.laser.y * CH / L.H; cx.beginPath(); cx.arc(px, py, 10, 0, 7); cx.fillStyle = 'rgba(239,68,68,.95)'; cx.shadowColor = 'rgba(239,68,68,.8)'; cx.shadowBlur = 18; cx.fill(); cx.shadowBlur = 0; }
    } else if (mode === 'camera') {
      if (camVid.videoWidth) cover(camVid, 0, 0, CW, CH, false); else label('Camera starting…');
    } else if (mode === 'screen') {
      if (scrVid.videoWidth) cover(scrVid, 0, 0, CW, CH, true); else label('Screen starting…');
    }
    if (pip && mode !== 'camera' && camVid.videoWidth) {
      const w = 256, h = 144, x = CW - w - 18, y = CH - h - 18;
      cx.fillStyle = '#fff'; cx.fillRect(x - 3, y - 3, w + 6, h + 6); cover(camVid, x, y, w, h, false);
    }
  }

  /* ---------- UI ---------- */
  function ui(on) {
    $('liveIdle').classList.toggle('hidden', on); $('liveOn').classList.toggle('hidden', !on);
    document.body.classList.toggle('is-live', on);
    if (on) { $('liveLinkTxt').textContent = link(stu); $('livePip').checked = pip; hearOn = true; stuMicOn = true; stuMicLocked = false; $('liveStuVol').value = 100; audioUi(); }
  }
  function status(kind, text) { const el = $('liveStatus'); el.className = 'live-pill ' + kind; el.textContent = text; }

  function wire() {
    $('liveModes').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.mode); };
    $('livePip').onchange = e => pip = e.target.checked;
    $('liveMic').onclick = () => { if (!micGain) return; const off = micGain.gain.value > 0; micGain.gain.value = off ? 0 : Math.max(0.1, (+$('liveMicVol').value || 100) / 100); if (!off && +$('liveMicVol').value === 0) $('liveMicVol').value = 100, micGain.gain.value = 1; audioUi(); };
    $('liveMicVol').oninput = e => { if (!micGain) return; micGain.gain.value = +e.target.value / 100; audioUi(); };
    $('liveHear').onclick = () => { hearOn = !hearOn; const v = $('liveStudentVid'); v.muted = !hearOn; if (hearOn) v.play().catch(() => {}); audioUi(); };
    $('liveStuVol').oninput = e => { const v = $('liveStudentVid'); v.volume = +e.target.value / 100; if (+e.target.value > 0 && !hearOn) { hearOn = true; v.muted = false; } audioUi(); };
    $('liveStuMic').onclick = () => { stuMicOn = !stuMicOn; stuMicLocked = !stuMicOn; send({ t: 'mic', on: stuMicOn, lock: stuMicLocked }); audioUi(); toast(stuMicOn ? 'Student can talk now.' : 'Student\'s microphone turned off. They can press ✋ to ask to speak.'); };
    $('liveCopy').onclick = () => { navigator.clipboard.writeText(link(stu)); toast('Student link copied.'); };
    $('liveStudentVid').onclick = wakeSound;
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, wakeSound, true));
    setInterval(() => { if (peer) soundUi(); }, 2000);
    document.addEventListener('board-yt', e => { send({ t: 'yt', v: e.detail, at: Date.now() }); });
    document.addEventListener('board-media', e => {
      const m = e.detail; if (!actx || !m) return;
      if (m.kind === 'video') { try { const src = actx.createMediaElementSource(m.el); src.connect(dest); src.connect(actx.destination); m.el.muted = false; } catch (err) {} }
      if (m.kind === 'youtube' && studentIn) toast('🎬 ' + stu.name.split(' ')[0] + ' sees only the video on her screen. Play / pause / skip here – her video follows.', 6000);
    });
  }
  /* YouTube can't be sent directly – guide the tutor to share this tab with audio */
  function ytGuide() {
    let d = $('ytGuide');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'ytGuide'; d.className = 'dlg small';
      d.innerHTML = `<form method="dialog"><h2>Show this YouTube video to the student</h2>
        <p class="muted small" style="margin:0">YouTube videos can't go straight to the student's screen. Share this tab instead – it takes 5 seconds:</p>
        <ol class="yt-steps">
          <li>Press <b>Share screen now</b> below.</li>
          <li>Chrome asks what to share – choose <b>this tab (Tuition Desk)</b>.</li>
          <li><b>Tick “Also share tab audio”</b> so the student hears the video.</li>
          <li>Press <b>Share</b>, then play the video.</li>
          <li>When finished, close the video (✕) and press <b>🧑‍🏫 Whiteboard</b>.</li>
        </ol>
        <div class="dlg-actions"><button type="button" class="btn" data-yt="no">Not now</button><span class="grow"></span><button type="button" class="btn primary" data-yt="go">🖥 Share screen now</button></div></form>`;
      document.body.appendChild(d);
      d.addEventListener('click', e => { const b = e.target.closest('[data-yt]'); if (!b) return; d.close(); if (b.dataset.yt === 'go') setMode('screen', false, true); });
    }
    if (!d.open) d.showModal();
  }
  function toastAction(msg, label, fn) {
    const t = $('toast'); t.innerHTML = ''; t.append(msg + ' '); const b = document.createElement('button'); b.className = 'toast-btn'; b.textContent = label; b.onclick = () => { t.classList.remove('show'); fn(); }; t.append(b);
    t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 8000);
  }

  /* ---------- alarm sound ---------- */
  function beep(freq = 880, dur = 0.18, times = 3) {
    try {
      const a = actx && actx.state !== 'closed' ? actx : new (window.AudioContext || window.webkitAudioContext)();
      for (let i = 0; i < times; i++) {
        const o = a.createOscillator(), g = a.createGain(); o.frequency.value = freq; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, a.currentTime + i * (dur + 0.12)); g.gain.exponentialRampToValueAtTime(0.4, a.currentTime + i * (dur + 0.12) + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + i * (dur + 0.12) + dur);
        o.connect(g).connect(a.destination); o.start(a.currentTime + i * (dur + 0.12)); o.stop(a.currentTime + i * (dur + 0.12) + dur + 0.05);
      }
    } catch (e) {}
  }

  /* =========== WATCHDOG =========== */
  const Watch = (() => {
    const RULES = { hidden: { after: 5, msg: 'left the class screen (switched to another app or tab)' }, blur: { after: 15, msg: 'is working in another window' },
      noface: { after: 10, msg: 'is not in front of the camera' }, away: { after: 12, msg: 'keeps looking away from the screen' }, camoff: { after: 10, msg: 'has the camera off' } };
    let since = {}, active = {}, events = [], timer = null, det = null, detTried = false, vid = null, enabled = true, lastBeep = 0, distracted = 0, watched = 0, lastTick = 0;
    function reset() { since = {}; active = {}; events = []; distracted = 0; watched = 0; hideBanner(); pill(); }
    function on() { return enabled && App.feature('watchdog'); }
    function start(v, st) {
      vid = v; lastTick = Date.now(); clearInterval(timer); timer = setInterval(tick, 800);
      const vt = st.getVideoTracks()[0]; signal('camoff', !vt || vt.readyState !== 'live');
      if (vt) { vt.addEventListener('mute', () => signal('camoff', true)); vt.addEventListener('unmute', () => signal('camoff', false)); vt.addEventListener('ended', () => signal('camoff', true)); }
      if (on() && !window.TD_DEMO) loadDetector();
      pill();
    }
    function pause() { clearInterval(timer); timer = null; since = {}; hideBanner(); pill(); }
    function stop() { pause(); vid = null; }
    function signal(k, v) { if (v) { if (!since[k]) since[k] = Date.now(); } else { delete since[k]; } }
    async function loadDetector() {
      if (det || detTried) return; detTried = true;
      try {
        if ('FaceDetector' in window) { const fd = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 2 }); await fd.detect(document.createElement('canvas')); det = { kind: 'native', fd }; return; }
      } catch (e) {}
      try {
        const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
        const m = await import(V + '/vision_bundle.mjs');
        const files = await m.FilesetResolver.forVisionTasks(V + '/wasm');
        const fd = await m.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite' }, runningMode: 'VIDEO', minDetectionConfidence: 0.5 });
        det = { kind: 'mp', fd };
      } catch (e) { console.warn('face detector unavailable', e); det = null; pill(); }
    }
    async function look() {
      if (!det || !vid || !vid.videoWidth) return;
      if (since.camoff) { delete since.noface; delete since.away; return; }
      try {
        let faces = [];
        if (det.kind === 'native') faces = (await det.fd.detect(vid)).map(f => ({ kp: (f.landmarks || []).reduce((o, l) => (o[l.type] = l.locations[0], o), {}), box: f.boundingBox }));
        else faces = det.fd.detectForVideo(vid, performance.now()).detections.map(d => ({ mp: d.keypoints }));
        if (!faces.length) { signal('noface', true); delete since.away; return; }
        signal('noface', false);
        const f = faces[0]; let off = 0;
        if (f.mp && f.mp.length >= 3) { const [re, le, nose] = f.mp; const mid = (re.x + le.x) / 2, eyeW = Math.abs(le.x - re.x) || 0.01; off = Math.abs(nose.x - mid) / eyeW; const vOff = (nose.y - (re.y + le.y) / 2) / eyeW; if (vOff > 1.1 || vOff < 0.15) off = Math.max(off, 0.7); }
        else if (f.kp && f.kp.eye && f.kp.nose) { off = 0; }
        signal('away', off > 0.45);
      } catch (e) {}
    }
    async function tick() {
      const now = Date.now(); const dt = (now - lastTick) / 1000; lastTick = now;
      if (!on()) { hideBanner(); pill(); return; }
      await look();
      watched += dt;
      const hits = Object.keys(since).filter(k => RULES[k] && (now - since[k]) / 1000 >= RULES[k].after);
      if (hits.length) distracted += dt;
      hits.forEach(k => { if (!active[k]) { active[k] = since[k]; events.push({ k, at: since[k] }); } });
      Object.keys(active).forEach(k => { if (!hits.includes(k)) { const e = events.slice().reverse().find(x => x.k === k && !x.end); if (e) e.end = now; delete active[k]; } });
      if (hits.length) {
        const k = hits[0], secs = Math.round((now - since[k]) / 1000);
        showBanner(`⚠ ${stu.name.split(' ')[0]} ${RULES[k].msg} (${secs}s)`);
        if (now - lastBeep > 20000) { lastBeep = now; beep(); try { navigator.vibrate && navigator.vibrate(300); } catch (e) {} if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('Attention alert', { body: `${stu.name.split(' ')[0]} ${RULES[k].msg}` }); }
      } else { hideBanner(); lastBeep = 0; }
      pill(hits.length ? 'bad' : Object.keys(since).length ? 'warn' : 'ok');
    }
    function pill(state) {
      const el = $('liveWatch'); if (!el) return;
      if (!App.feature('watchdog')) { el.classList.add('hidden'); return; }
      el.classList.remove('hidden');
      if (!enabled) { el.className = 'live-pill'; el.textContent = '👁 Watchdog paused'; return; }
      if (!vid) { el.className = 'live-pill'; el.textContent = '👁 Watchdog: waiting for student'; return; }
      const pct = watched > 30 ? Math.round(100 - distracted * 100 / watched) : null;
      el.className = 'live-pill ' + (state === 'bad' ? 'bad' : state === 'warn' ? 'wait' : 'on');
      el.textContent = `👁 ${state === 'bad' ? 'Not attentive' : 'Attentive'}${pct != null ? ' · ' + pct + '%' : ''}${detTried && !det ? ' (screen only)' : ''}${window.TD_DEMO ? ' (practice)' : ''}`;
    }
    function showBanner(t) { const b = $('liveAlarm'); b.querySelector('span').textContent = t; b.classList.remove('hidden'); }
    function hideBanner() { const b = $('liveAlarm'); if (b) b.classList.add('hidden'); }
    function toggle() { enabled = !enabled; if (!enabled) { since = {}; hideBanner(); } else if (vid && !window.TD_DEMO) loadDetector(); pill(); }
    function summary(t0) {
      const mins = Math.round((Date.now() - t0) / 60000);
      return { minutes: mins, attention: watched > 30 ? Math.round(100 - distracted * 100 / watched) : null, alerts: events.length,
        events: events.map(e => ({ what: RULES[e.k].msg, at: new Date(e.at).toTimeString().slice(0, 5), secs: Math.round(((e.end || Date.now()) - e.at) / 1000) })) };
    }
    return { reset, start, pause, stop, signal, toggle, summary };
  })();

  function init() {
    wire();
    $('liveWatch').onclick = () => Watch.toggle();
    $('liveAlarmOk').onclick = () => $('liveAlarm').classList.add('hidden');
  }
  async function stats() {
    const pc = call && call.peerConnection; if (!pc) return { call: false };
    const out = { ice: pc.iceConnectionState, senders: pc.getSenders().map(x => x.track && (x.track.kind + ':' + x.track.readyState + ':' + x.track.enabled)), transceivers: pc.getTransceivers().map(t => t.mid + ':' + t.direction + '/' + t.currentDirection) };
    (await pc.getStats()).forEach(r => { if (r.type === 'outbound-rtp') out['out_' + r.kind] = { bytes: r.bytesSent, packets: r.packetsSent }; if (r.type === 'inbound-rtp') out['in_' + r.kind] = { bytes: r.bytesReceived, packets: r.packetsReceived }; });
    return out;
  }
  return { stats, init, start, stop, setMode, link, isOn, get student() { return stu; }, audioState: () => ({ me: level(anMe), stu: level(anStu), ctx: actx && actx.state, studentMuted: $('liveStudentVid').muted, mic: !!(cam && cam.getAudioTracks().length), micOn: micGain ? micGain.gain.value > 0 : null }) };
})();
