// Everything drawn over the island: bars, weapons, minimap, feed and messages.
window.REN = window.REN || {};

REN.hud = (() => {
  const { $, el } = REN.ui;
  let cache = {};
  let announceTimer;

  // Only touches the DOM when a value changes.
  function set(id, value, apply) {
    if (cache[id] === value) return;
    cache[id] = value;
    apply($(id), value);
  }
  const text = (id, value) => set(id, value, (node, v) => { node.textContent = v; });
  const width = (id, value) => set(id, Math.round(value), (node, v) => { node.style.width = v + "%"; });

  function reset() {
    cache = {};
    ["feed-kills", "match-log", "damage-numbers", "team-tags"].forEach(id => $(id).replaceChildren());
    $("announce").textContent = "";
    $("match-chat").hidden = true;
  }

  function weapons(me) {
    const signature = me.weapons.join() + me.slot;
    set("weapons", signature, node => {
      node.replaceChildren(...me.weapons.map((kind, i) => {
        const b = el("button", "weapon" + (i === me.slot ? " is-active" : ""));
        b.type = "button";
        b.style.setProperty("--tint", REN.rules.weapons[kind].color);
        b.append(el("small", "", String(i + 1)), el("span", "", REN.rules.weapons[kind].name));
        b.addEventListener("pointerdown", e => { e.stopPropagation(); me.equip(i); });
        return b;
      }));
    });
  }

  function update(match) {
    const me = match.view;
    text("hp-text", Math.ceil(me.hp));
    text("shield-text", Math.ceil(me.shield));
    width("hp-fill", me.hp);
    width("shield-fill", me.shield);
    weapons(me);
    const def = REN.rules.weapons[me.weapon];
    text("ammo", def.melee ? "" : me.reloading > 0 ? "Reloading" : `${me.ammo[me.weapon]} / ${def.mag}`);
    text("wood", me.wood);
    text("alive", match.fighters.filter(f => f.alive).length);
    text("kills", match.self.kills);
    const s = match.storm;
    const t = Math.ceil(s.timeLeft);
    text("storm-time", s.done ? "Final circle" : (s.shrinking ? "Storm closing " : "Storm in ") + Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"));
    set("storm-warning", match.inStorm, (node, v) => { node.hidden = !v; });
  }

  function minimap(match) {
    const canvas = $("minimap");
    const g = canvas.getContext("2d");
    const size = canvas.width, scale = size / (REN.rules.island * 2.15);
    const px = x => size / 2 - x * scale, pz = z => size / 2 - z * scale;
    const circle = (x, z, r) => { g.beginPath(); g.arc(px(x), pz(z), Math.max(0, r * scale), 0, Math.PI * 2); };
    g.fillStyle = "#1f7fd0";
    g.fillRect(0, 0, size, size);
    g.fillStyle = "#5cae41";
    circle(0, 0, REN.rules.island + 4);
    g.fill();
    g.fillStyle = "#c9a977";
    match.world.places.forEach(p => { circle(p.x, p.z, 15); g.fill(); });
    g.fillStyle = "#46506e";
    match.world.obstacles.forEach(o => {
      if (o.type === "box") g.fillRect(px(o.maxX), pz(o.maxZ), (o.maxX - o.minX) * scale, (o.maxZ - o.minZ) * scale);
    });
    // Purple outside the current storm circle.
    g.fillStyle = "rgba(130, 40, 210, .55)";
    g.beginPath();
    g.rect(0, 0, size, size);
    g.arc(px(match.storm.x), pz(match.storm.z), Math.max(0, match.storm.r * scale), 0, Math.PI * 2, true);
    g.fill();
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    circle(match.storm.next.x, match.storm.next.z, match.storm.next.r);
    g.stroke();
    g.font = "600 11px sans-serif";
    g.textAlign = "center";
    g.fillStyle = "#fff";
    match.world.places.forEach(p => g.fillText(p.name, px(p.x), pz(p.z) - 6));
    match.fighters.forEach(f => {
      if (!f.alive || f === match.view || f.team !== match.self.team) return;
      g.fillStyle = "#3fd5ff";
      circle(f.pos.x, f.pos.z, 3);
      g.fill();
    });
    const me = match.view;
    g.save();
    g.translate(px(me.pos.x), pz(me.pos.z));
    g.rotate(-me.yaw);
    g.fillStyle = "#ffe53b";
    g.strokeStyle = "#000";
    g.beginPath();
    g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(-5, 6); g.closePath();
    g.fill(); g.stroke();
    g.restore();
  }

  function killFeed(textLine, mine) {
    const row = el("p", mine ? "is-mine" : "", textLine);
    $("feed-kills").append(row);
    while ($("feed-kills").children.length > 4) $("feed-kills").firstChild.remove();
    setTimeout(() => row.remove(), 6000);
  }

  function announce(message, seconds = 3) {
    $("announce").textContent = message;
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => { $("announce").textContent = ""; }, seconds * 1000);
  }

  function prompt(message) {
    set("prompt", message || "", (node, v) => { node.textContent = v; node.hidden = !v; });
  }

  function flash(id, className) {
    const node = $(id);
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
  }

  function damageNumber(x, y, amount, head) {
    const node = el("b", head ? "is-head" : "", String(Math.round(amount)));
    node.style.left = x + "px";
    node.style.top = y + "px";
    $("damage-numbers").append(node);
    setTimeout(() => node.remove(), 800);
  }

  function chat(name, message) {
    const row = el("p");
    row.append(el("strong", "", name), document.createTextNode(" " + message));
    $("match-log").append(row);
    while ($("match-log").children.length > 5) $("match-log").firstChild.remove();
    setTimeout(() => row.remove(), 12000);
  }

  return {
    reset, update, minimap, killFeed, announce, prompt, chat, damageNumber,
    hit: head => flash("hitmarker", head ? "is-head" : "is-hit"),
    hurt: () => flash("vignette", "is-hurt")
  };
})();
