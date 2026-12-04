/* ===== Guardado local (ajustes y perfil) ===== */
window.REN = window.REN || {};

REN.storage = (function () {
  const KEY = "renite.save.v1";

  function defaults() {
    const keys = {};
    REN.config.controls.forEach(c => { keys[c.id] = c.key; });
    return {
      name: "Jugador",
      level: 1,
      xp: 0,
      skin: "ren",
      mode: "solo",
      settings: { master: 70, music: 45, sfx: 70, quality: "medium", showFps: false },
      keys: keys
    };
  }

  function load() {
    const base = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && typeof saved === "object") {
        return Object.assign(base, saved, {
          settings: Object.assign(base.settings, saved.settings),
          keys: Object.assign(base.keys, saved.keys)
        });
      }
    } catch (e) { /* sin guardado o navegador privado */ }
    return base;
  }

  const api = {
    data: load(),
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(api.data)); } catch (e) { /* ignorar */ }
    },
    reset() {
      api.data = defaults();
      api.save();
    }
  };
  return api;
})();
