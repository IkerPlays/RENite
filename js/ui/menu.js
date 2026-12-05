// Top bar, tabs and global input.
window.REN = window.REN || {};

REN.menu = (() => {
  const { $, $$, attempt, coins } = REN.ui;

  function show(tab) {
    REN.settingsUI.cancelCapture();
    $$(".tab").forEach(t => t.classList.toggle("is-active", t.dataset.tab === tab));
    $$(".screen").forEach(s => s.classList.toggle("is-active", s.dataset.screen === tab));
    $("menu").dataset.view = tab;
    REN.scene.setView(tab);
    if (tab === "shop") attempt(REN.shopUI.load);
    if (tab === "friends") attempt(REN.socialUI.loadFriends);
  }

  function renderProfile(profile) {
    $("profile-name").textContent = profile.username;
    $("profile-state").textContent = profile.guest ? "Guest" : "Online";
    $("profile-img").src = `assets/img/skins/${REN.getSkin(profile.equipped).id}.png`;
    $("balance").replaceChildren(coins(profile.coins));
    attempt(() => REN.scene.setPlayer(profile.equipped));
    REN.realtime.syncMe();
  }

  function onKey(e) {
    if (REN.match.current) return;
    if (REN.settingsUI.captureKey(e)) return;
    if (e.code !== "Escape") return;
    const open = $$(".modal").find(m => !m.hidden);
    if (open) open.hidden = true;
    else if (!$("chat").hidden) $("chat").hidden = true;
    else show("play");
  }

  function init() {
    $$(".tab").forEach(t => t.addEventListener("click", () => show(t.dataset.tab)));
    $$("[data-close]").forEach(b => b.addEventListener("click", () => { b.closest(".modal").hidden = true; }));
    $$(".modal:not(#pause)").forEach(m => m.addEventListener("click", e => { if (e.target === m) m.hidden = true; }));
    $("version").textContent = "v" + REN.game.version;
    window.addEventListener("keydown", onKey);

    document.addEventListener("click", e => { if (e.target.closest("button")) REN.audio.play("click"); });
    document.addEventListener("pointerover", e => {
      const b = e.target.closest("button");
      if (b && e.pointerType === "mouse" && !b.contains(e.relatedTarget)) REN.audio.play("hover");
    });

    REN.bus.on("profile", renderProfile);
  }

  return { init, show };
})();
