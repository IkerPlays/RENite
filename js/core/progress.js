// Level badge in the lobby.
window.REN = window.REN || {};

REN.progressUI = (() => {
  const { $ } = REN.ui;

  function init() {
    REN.bus.on("profile", profile => {
      const { level, into, need } = REN.rules.level(profile.xp || 0);
      $("level").textContent = level;
      $("level-fill").style.width = (into / need * 100) + "%";
      $("level-text").textContent = `${into} / ${need} XP`;
    });
  }

  return { init };
})();
