// Matchmaking: finds other players through the live server and fills the rest of the island with bots.
window.REN = window.REN || {};

REN.matchmaker = (() => {
  const teamSize = mode => ({ duo: 2, squad: 4 }[mode] || 1);
  const randomId = () => Math.random().toString(36).slice(2, 10);
  const myId = "p_" + randomId();
  let cancelCurrent = null;

  function me() {
    const p = REN.accounts.profile;
    const room = REN.realtime.snapshot().id;
    return { id: myId, name: p.username.slice(0, 20), skin: p.equipped, party: room || myId };
  }

  // Players of a party share teams; empty places and the remaining teams are bots.
  function roster(humans, mode) {
    const size = teamSize(mode);
    const parties = new Map();
    humans.slice(0, REN.rules.lobbySize).forEach(h => {
      if (!parties.has(h.party)) parties.set(h.party, []);
      parties.get(h.party).push(h);
    });
    const names = [...REN.rules.botNames].sort(() => Math.random() - 0.5);
    const skins = REN.game.skins.map(s => s.id).sort(() => Math.random() - 0.5);
    const list = [];
    let team = 0, bots = 0;
    const bot = () => {
      list.push({ id: "bot" + bots, name: names[bots % names.length], skin: skins[bots % skins.length], team, kind: "bot" });
      bots++;
    };
    for (const members of parties.values()) {
      for (let i = 0; i < members.length; i += size) {
        const group = members.slice(i, i + size);
        group.forEach(h => list.push({ id: h.id, name: h.name, skin: h.skin, team, kind: "human" }));
        for (let k = group.length; k < size; k++) bot();
        team++;
      }
    }
    while (list.length + size <= REN.rules.lobbySize) {
      for (let k = 0; k < size; k++) bot();
      team++;
    }
    return list;
  }

  function setup(humans, mode) {
    return { id: randomId(), seed: Math.floor(Math.random() * 1e9), mode, roster: roster(humans, mode) };
  }

  // Resolves with a match setup, or null when the search is cancelled.
  function find(mode, onStatus) {
    cancel();
    return new Promise(resolve => {
      let queue = null, timer = null, seconds = 0, players = [];
      const started = Date.now();
      const done = result => {
        clearInterval(timer);
        const q = queue;
        queue = null;
        // Give the start message time to leave before closing the channel.
        if (q) setTimeout(q.leave, 600);
        cancelCurrent = null;
        resolve(result && { ...result, selfId: myId, online: result.roster.filter(r => r.kind === "human").length > 1 });
      };
      cancelCurrent = () => done(null);
      const offline = () => done(setup([me()], mode));

      if (REN.live.enabled) {
        try {
          queue = REN.live.channel("queue:" + mode, {
            key: myId,
            meta: { ...me(), since: started },
            onPeers: list => { players = list; },
            onError: offline,
            onMessage: (type, data) => {
              if (type === "start" && data && Array.isArray(data.roster) && data.roster.some(r => r.id === myId)) done(data);
            }
          });
        } catch (err) { console.warn(err); }
      }

      timer = setInterval(() => {
        seconds++;
        onStatus(seconds, Math.max(1, players.length));
        if (!queue) { if (seconds >= 3) offline(); return; }
        const waiting = [...players].sort((a, b) => a.since - b.since || a.id.localeCompare(b.id));
        const leader = waiting.length && waiting[0].id === myId;
        const full = waiting.length >= REN.rules.lobbySize;
        if (leader && (seconds >= REN.rules.queueSeconds || full)) {
          const result = setup(waiting, mode);
          queue.send("start", result);
          done(result);
        } else if (seconds >= REN.rules.queueSeconds * 3) offline();
      }, 1000);
    });
  }

  function cancel() { if (cancelCurrent) cancelCurrent(); }

  return { find, cancel };
})();
