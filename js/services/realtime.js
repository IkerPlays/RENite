// Firebase Realtime Database: LiveOps config, lobby rooms, text chat and voice signaling.
// A "room" is a party (party_CODE) or, later, a match (match_ID).
window.REN = window.REN || {};

REN.realtime = (() => {
  let db = null;
  let uid = null;
  let room = null;
  let listeners = [];
  let members = {};

  async function init() {
    const config = REN.keys.firebase;
    if (!config.apiKey || !config.databaseURL) return;
    if (!window.firebase) throw new Error("Firebase library failed to load");
    firebase.initializeApp(config);
    const credential = await firebase.auth().signInAnonymously().catch(err => {
      // Both codes mean the project does not allow anonymous players yet.
      if (/admin-restricted-operation|operation-not-allowed/.test(err.code)) {
        console.warn("Enable Anonymous sign-in: Firebase console > Authentication > Sign-in method.");
        throw new Error("Online party features are unavailable right now");
      }
      throw err;
    });
    uid = credential.user.uid;
    db = firebase.database();
    db.ref("liveops").on("value",
      snap => REN.bus.emit("liveops", snap.val() || {}),
      err => console.warn("LiveOps:", err.message));
  }

  function listen(ref, event, fn) {
    ref.on(event, fn, err => console.warn("Room:", err.message));
    listeners.push(() => ref.off(event, fn));
  }

  function me() {
    const p = REN.accounts.profile;
    return { name: p.username.slice(0, 20), skin: p.equipped };
  }

  function requireDb() {
    if (!db) throw new Error("Party features need Firebase to be configured");
  }

  async function join(roomId, { mustExist = false } = {}) {
    requireDb();
    await leave();
    const base = db.ref("rooms/" + roomId);
    const current = (await base.child("members").get()).val() || {};
    const count = Object.keys(current).length;
    if (mustExist && !count) throw new Error("Party not found");
    if (count >= REN.game.maxParty && !current[uid]) throw new Error("That party is full");

    const mine = base.child("members/" + uid);
    await mine.onDisconnect().remove();
    await base.child("signals/" + uid).onDisconnect().remove();
    await mine.set({ ...me(), voice: false, joinedAt: firebase.database.ServerValue.TIMESTAMP });
    room = { id: roomId, base };

    listen(base.child("members"), "value", snap => {
      members = snap.val() || {};
      REN.bus.emit("room", snapshot());
    });
    listen(base.child("chat").limitToLast(40), "child_added", snap => REN.bus.emit("chat", snap.val()));
    const senders = new Set();
    listen(base.child("signals/" + uid), "child_added", inbox => {
      const from = inbox.key;
      const ref = inbox.ref;
      // An inbox disappears once emptied and comes back later: subscribe only once.
      if (senders.has(from)) return;
      senders.add(from);
      const handle = snap => {
        REN.bus.emit("signal", { from, ...snap.val() });
        snap.ref.remove();
      };
      listen(ref, "child_added", handle);
    });
    REN.bus.emit("room", snapshot());
  }

  async function leave() {
    if (!room) return;
    const { base } = room;
    room = null;
    listeners.forEach(off => off());
    listeners = [];
    members = {};
    REN.bus.emit("room", snapshot());
    await Promise.all([base.child("members/" + uid).remove(), base.child("signals/" + uid).remove()]);
  }

  function snapshot() {
    const list = Object.entries(members)
      .map(([id, m]) => ({ id, ...m, self: id === uid }))
      .sort((a, b) => a.joinedAt - b.joinedAt);
    return { id: room ? room.id : null, uid, members: list };
  }

  function update(patch) {
    if (room) return room.base.child("members/" + uid).update(patch);
  }

  // Keeps the name and skin other players see up to date.
  function syncMe() { return update(me()); }

  async function sendChat(text) {
    if (!room) throw new Error("Join a party to chat");
    await room.base.child("chat").push({
      uid, name: me().name, text: text.slice(0, 200), at: firebase.database.ServerValue.TIMESTAMP
    });
  }

  function sendSignal(to, type, data) {
    if (room) return room.base.child(`signals/${to}/${uid}`).push({ type, data: JSON.stringify(data) });
  }

  return {
    init, join, leave, update, syncMe, sendChat, sendSignal, snapshot,
    get enabled() { return !!db; },
    get uid() { return uid; }
  };
})();
