/* Practice mode only: in-browser stand-in for PeerJS (tutor and simulated student talk through BroadcastChannel + real WebRTC on the same computer). */
(function(){
class Em{constructor(){this._h={}}on(e,f){(this._h[e]=this._h[e]||[]).push(f);return this}emit(e,...a){(this._h[e]||[]).forEach(f=>f(...a))}}
const bc=new BroadcastChannel('peerstub'); const peers={};
bc.onmessage=e=>{const m=e.data; const p=peers[m.to]; if(p) p._recv(m);};
const post=m=>bc.postMessage(m);
let n=0; const rnd=()=>'p'+Math.random().toString(36).slice(2,8);
class DataConnection extends Em{constructor(peer,remote,cid){super();this.peer=peer;this.remote=remote;this.cid=cid;this.open=false}
 send(d){post({to:this.remote,from:this.peer.id,kind:'dc-data',cid:this.cid,data:d})}
 close(){if(!this.open)return;this.open=false;post({to:this.remote,from:this.peer.id,kind:'dc-close',cid:this.cid});this.emit('close')}}
class MediaConnection extends Em{constructor(peer,remote,cid){super();this.peer=peer;this.remote=remote;this.cid=cid;
 this.peerConnection=new RTCPeerConnection({iceServers:[]}); this._got=false;
 this.peerConnection.onicecandidate=e=>{if(e.candidate)post({to:remote,from:peer.id,kind:'ice',cid,cand:e.candidate.toJSON()})};
 this.peerConnection.ontrack=e=>{if(!this._got){this._got=true;setTimeout(()=>this.emit('stream',e.streams[0]),200)}};}
 async answer(stream){const pc=this.peerConnection;stream.getTracks().forEach(t=>pc.addTrack(t,stream));await pc.setRemoteDescription(this._offer);const a=await pc.createAnswer();await pc.setLocalDescription(a);post({to:this.remote,from:this.peer.id,kind:'call-answer',cid:this.cid,sdp:pc.localDescription.toJSON()})}
 close(){try{this.peerConnection.close()}catch(e){} post({to:this.remote,from:this.peer.id,kind:'call-close',cid:this.cid}); this.emit('close')}}
class Peer extends Em{constructor(id,opts){super();this.id=id||rnd();this.destroyed=false;this.disconnected=false;this.conns={};
 if(peers[this.id]){setTimeout(()=>this.emit('error',{type:'unavailable-id'}),10);return}
 peers[this.id]=this; post({kind:'announce'}); setTimeout(()=>this.emit('open',this.id),30)}
 _check(remote){return new Promise(r=>{let done=false;const fin=v=>{if(!done){done=true;r(v)}};this._pong=this._pong||{};(this._pong[remote]=this._pong[remote]||[]).push(fin);post({to:remote,from:this.id,kind:'ping'});setTimeout(()=>fin(false),400)})}
 connect(remote){const cid='d'+(++n)+rnd();const c=new DataConnection(this,remote,cid);this.conns[cid]=c;
  this._check(remote).then(ok=>{if(!ok){this.emit('error',{type:'peer-unavailable'});return}post({to:remote,from:this.id,kind:'dc-open',cid})});return c}
 call(remote,stream){const cid='m'+(++n)+rnd();const mc=new MediaConnection(this,remote,cid);this.conns[cid]=mc;
  this._check(remote).then(async ok=>{if(!ok)return;const pc=mc.peerConnection;stream.getTracks().forEach(t=>pc.addTrack(t,stream));const o=await pc.createOffer();await pc.setLocalDescription(o);post({to:remote,from:this.id,kind:'call-offer',cid,sdp:pc.localDescription.toJSON()})});return mc}
 async _recv(m){const c=this.conns[m.cid];
  if(m.kind==='ping')return post({to:m.from,from:this.id,kind:'pong'});
  if(m.kind==='pong'){const rs=(this._pong&&this._pong[m.from])||[];delete this._pong[m.from];rs.forEach(f=>f(true));return}
  if(m.kind==='dc-open'){const d=new DataConnection(this,m.from,m.cid);this.conns[m.cid]=d;this.emit('connection',d);setTimeout(()=>{d.open=true;d.emit('open');post({to:m.from,from:this.id,kind:'dc-ack',cid:m.cid})},20);return}
  if(m.kind==='dc-ack'&&c){c.open=true;c.emit('open');return}
  if(m.kind==='dc-data'&&c){c.emit('data',m.data);return}
  if(m.kind==='dc-close'&&c){c.open=false;c.emit('close');return}
  if(m.kind==='call-offer'){const mc=new MediaConnection(this,m.from,m.cid);mc._offer=m.sdp;this.conns[m.cid]=mc;this.emit('call',mc);return}
  if(m.kind==='call-answer'&&c){await c.peerConnection.setRemoteDescription(m.sdp);return}
  if(m.kind==='ice'&&c){try{await c.peerConnection.addIceCandidate(m.cand)}catch(e){}return}
  if(m.kind==='call-close'&&c){try{c.peerConnection.close()}catch(e){}c.emit('close')}}
 reconnect(){} destroy(){this.destroyed=true;delete peers[this.id];Object.values(this.conns).forEach(c=>{try{c.close()}catch(e){}})}}
window.Peer=Peer;
})();
