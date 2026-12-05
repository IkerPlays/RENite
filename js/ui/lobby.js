// Play screen: mode, matchmaking, event banner, news and party.
window.REN = window.REN || {};

REN.lobbyUI = (() => {
  const { $, el, button, toast, attempt, openModal, closeModal } = REN.ui;
  let liveops = {};
  let room = { id: null, members: [] };
  let newsItems = [];
  let newsIndex = 0;
  let matchTimer = null;
  let tags = [];

  // Game modes merged with whatever LiveOps says right now.
  function modes() {
    return REN.game.modes.map(m => ({ ...m, ...((liveops.modes || {})[m.id] || {}) }));
  }

  function selectedMode() {
    const list = modes();
    return list.find(m => m.id === REN.store.data.mode && m.enabled) || list.find(m => m.enabled) || null;
  }

  function renderModes() {
    const current = selectedMode();
    $("mode-name").textContent = current ? current.name : "Unavailable";
    $("mode-info").textContent = current ? current.info : "No modes are open right now";
    $("modes").replaceChildren(...modes().map(m => {
      const b = button(`mode-tile mode-tile--${m.id}` + (current && m.id === current.id ? " is-selected" : ""), undefined, () => {
        REN.store.data.mode = m.id;
        REN.store.save();
        renderModes();
        closeModal("mode-modal");
      });
      b.disabled = !m.enabled;
      b.append(el("span", "mode-tile__name", m.name), el("span", "mode-tile__info", m.enabled ? m.info : "Coming soon"));
      return b;
    }));
    renderPlayButton();
  }

  function renderPlayButton() {
    const down = liveops.maintenance && liveops.maintenance.active;
    $("play-btn").disabled = down || !selectedMode();
    $("maintenance").hidden = !down;
    $("maintenance").textContent = down ? liveops.maintenance.message || "Servers are under maintenance" : "";
  }

  function renderEvent() {
    const event = liveops.event;
    const visible = !!(event && event.active && (!event.endsAt || event.endsAt > Date.now()));
    $("event").hidden = !visible;
    if (!visible) return;
    $("event-title").textContent = event.title || "Event";
    $("event-text").textContent = event.subtitle || "";
    $("event-time").textContent = event.endsAt ? "Ends in " + duration(event.endsAt - Date.now()) : "";
  }

  function duration(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return d ? `${d}d ${h}h` : `${h}h ${m}m`;
  }

  async function loadNews() {
    newsItems = await REN.live.news();
    newsIndex = 0;
    renderNews();
  }

  function renderNews() {
    const item = newsItems[newsIndex % newsItems.length];
    $("news").hidden = !item;
    if (!item) return;
    $("news-tag").textContent = item.tag;
    $("news-title").textContent = item.title;
    $("news-body").textContent = item.body;
    $("news-dots").replaceChildren(...(newsItems.length > 1 ? newsItems : []).map((_, i) =>
      el("i", i === newsIndex % newsItems.length ? "is-active" : "")));
  }

  /* Party */

  function newCode() {
    const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => letters[n % letters.length]).join("");
  }

  function renderParty() {
    const inParty = !!room.id;
    $("menu").classList.toggle("in-party", inParty);
    $("party-out").hidden = inParty;
    $("party-in").hidden = !inParty;
    $("party-code").textContent = inParty ? room.id.replace("party_", "") : "";
    $("party-members").replaceChildren(...room.members.map(m => {
      const row = el("li");
      row.append(el("span", "", m.name + (m.self ? " (you)" : "")), el("small", "", m.voice ? "Voice on" : ""));
      return row;
    }));
    $("party-count").textContent = inParty ? `Party ${room.members.length}/${REN.game.maxParty}` : "Party";
    renderSquad();
  }

  function renderSquad() {
    const others = room.members.filter(m => !m.self).slice(0, 3);
    REN.scene.setSquad(others.map(m => m.skin));
    const slots = [1, 2].concat(others.length > 2 ? [3] : []);
    $("slots").replaceChildren();
    tags = slots.map(index => {
      const friend = others[index - 1];
      const node = friend
        ? el("div", "nametag", friend.name)
        : button("invite", "+", () => openModal("party-modal"));
      if (!friend) node.setAttribute("aria-label", "Invite a friend");
      $("slots").append(node);
      return { node, index, height: friend ? 3.15 : 1.3 };
    });
    const self = el("div", "nametag nametag--self", REN.accounts.profile.username);
    $("slots").append(self);
    tags.push({ node: self, index: 0, height: 3.15 });
  }

  function placeTags() {
    tags.forEach(t => {
      const p = REN.scene.project(t.index, t.height);
      t.node.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    });
  }

  /* Matchmaking */

  let partyChannel = null;
  let partyId = null;
  let searching = false;

  // Party members hear each other press Play through the live server.
  function syncPartyChannel() {
    if (room.id === partyId) return;
    if (partyChannel) partyChannel.leave();
    partyChannel = null;
    partyId = room.id;
    if (!partyId || !REN.live.enabled) return;
    partyChannel = REN.live.channel("party:" + partyId, {
      key: REN.realtime.uid,
      onMessage: (type, data) => {
        if (type !== "play" || searching || REN.match.current) return;
        if (!REN.game.modes.some(m => m.id === data.mode)) return;
        REN.store.data.mode = data.mode;
        renderModes();
        REN.menu.show("play");
        search();
      }
    });
  }

  function play() {
    const mode = selectedMode();
    if (!mode || searching) return;
    if (partyChannel) partyChannel.send("play", { mode: mode.id });
    search();
  }

  async function search() {
    const mode = selectedMode();
    if (!mode) return;
    searching = true;
    REN.audio.play("start");
    $("matchmaking").hidden = false;
    $("playbox").classList.add("is-searching");
    $("mm-title").textContent = "Searching";
    $("mm-time").textContent = "0:00";
    const setup = await REN.matchmaker.find(mode.id, (seconds, players) => {
      $("mm-time").textContent = "0:" + String(seconds).padStart(2, "0") + (players > 1 ? `  ·  ${players} players` : "");
    });
    stopMatchmaking();
    if (setup) await attempt(() => REN.match.start(setup));
  }

  function stopMatchmaking() {
    searching = false;
    $("matchmaking").hidden = true;
    $("playbox").classList.remove("is-searching");
  }

  function init() {
    $("mode-btn").addEventListener("click", () => openModal("mode-modal"));
    $("play-btn").addEventListener("click", play);
    $("mm-cancel").addEventListener("click", REN.matchmaker.cancel);
    $("party-btn").addEventListener("click", () => openModal("party-modal"));
    $("party-create").addEventListener("click", () => attempt(() => REN.realtime.join("party_" + newCode())));
    $("party-join").addEventListener("submit", e => {
      e.preventDefault();
      const code = $("party-input").value.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) return toast("Party codes have 6 characters");
      attempt(() => REN.realtime.join("party_" + code, { mustExist: true }));
    });
    $("party-leave").addEventListener("click", () => attempt(REN.realtime.leave));
    $("party-copy").addEventListener("click", () => attempt(async () => {
      await navigator.clipboard.writeText($("party-code").textContent);
      toast("Code copied");
    }));

    REN.bus.on("liveops", data => { liveops = data; renderModes(); renderEvent(); });
    REN.bus.on("room", data => { room = data; renderParty(); syncPartyChannel(); });
    REN.bus.on("news", () => attempt(loadNews));
    REN.bus.on("frame", placeTags);
    REN.bus.on("profile", renderSquad);

    setInterval(() => { newsIndex++; renderNews(); }, 7000);
    setInterval(renderEvent, 30000);
    renderModes();
    renderEvent();
    renderParty();
  }

  return { init, loadNews, play };
})();
