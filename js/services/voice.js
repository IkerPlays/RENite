// Peer-to-peer voice (WebRTC mesh) between room members. Firebase only carries the signaling.
// STUN only: players behind very strict networks would also need a TURN server.
window.REN = window.REN || {};

REN.voice = (() => {
  const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
  const peers = new Map();
  let stream = null;
  let muted = false;
  let queue = Promise.resolve();

  async function enable() {
    if (!REN.realtime.snapshot().id) throw new Error("Join a party to use voice chat");
    if (!navigator.mediaDevices) throw new Error("Voice chat needs HTTPS or localhost");
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    muted = false;
    await REN.realtime.update({ voice: true });
    sync(REN.realtime.snapshot());
    REN.bus.emit("voice");
  }

  function disable() {
    if (!stream) return;
    stream.getTracks().forEach(t => t.stop());
    stream = null;
    Array.from(peers.keys()).forEach(drop);
    REN.realtime.update({ voice: false });
    REN.bus.emit("voice");
  }

  function toggleMute() {
    if (!stream) return;
    muted = !muted;
    stream.getAudioTracks().forEach(t => { t.enabled = !muted; });
    REN.bus.emit("voice");
  }

  function createPeer(id) {
    drop(id);
    const pc = new RTCPeerConnection(ICE);
    const audio = new Audio();
    audio.autoplay = true;
    const peer = { pc, audio, pending: [] };
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
    pc.onicecandidate = e => { if (e.candidate) REN.realtime.sendSignal(id, "ice", e.candidate.toJSON()); };
    peers.set(id, peer);
    return peer;
  }

  function drop(id) {
    const peer = peers.get(id);
    if (!peer) return;
    peer.pc.close();
    peer.audio.srcObject = null;
    peers.delete(id);
  }

  async function call(id) {
    const { pc } = createPeer(id);
    await pc.setLocalDescription(await pc.createOffer());
    REN.realtime.sendSignal(id, "offer", pc.localDescription.toJSON());
  }

  // Keeps one connection per member with voice on. The lower uid starts the call.
  function sync(room) {
    if (!room.id) return disable();
    if (!stream) return;
    const wanted = new Set(room.members.filter(m => m.voice && !m.self).map(m => m.id));
    Array.from(peers.keys()).filter(id => !wanted.has(id)).forEach(drop);
    wanted.forEach(id => {
      if (!peers.has(id) && room.uid < id) call(id).catch(console.warn);
    });
  }

  async function onSignal({ from, type, data }) {
    if (!stream) return;
    const payload = JSON.parse(data);
    let peer = peers.get(from);
    if (type === "offer") {
      const early = peer ? peer.pending : [];
      peer = createPeer(from);
      peer.pending = early;
      await peer.pc.setRemoteDescription(payload);
      await peer.pc.setLocalDescription(await peer.pc.createAnswer());
      REN.realtime.sendSignal(from, "answer", peer.pc.localDescription.toJSON());
    } else if (!peer) {
      return;
    } else if (type === "answer") {
      await peer.pc.setRemoteDescription(payload);
    } else if (type === "ice") {
      if (!peer.pc.remoteDescription) { peer.pending.push(payload); return; }
      await peer.pc.addIceCandidate(payload);
    }
    if (peer.pc.remoteDescription) {
      for (const candidate of peer.pending.splice(0)) await peer.pc.addIceCandidate(candidate);
    }
  }

  REN.bus.on("room", sync);
  REN.bus.on("signal", signal => { queue = queue.then(() => onSignal(signal)).catch(console.warn); });

  return { enable, disable, toggleMute, get on() { return !!stream; }, get muted() { return muted; } };
})();
