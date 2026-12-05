// Local save: settings, key bindings and the offline guest profile.
window.REN = window.REN || {};

REN.store = (() => {
  const KEY = "renite.save.v2";

  function defaults() {
    return {
      mode: "solo",
      settings: { master: 70, music: 30, sfx: 70, quality: "medium", showFps: false },
      keys: Object.fromEntries(REN.game.controls.map(c => [c.id, c.key])),
      guest: {
        username: "Player" + Math.floor(1000 + Math.random() * 9000),
        coins: REN.game.guestCoins,
        equipped: "knight",
        owned: REN.game.skins.filter(s => s.starter).map(s => s.id)
      }
    };
  }

  function load() {
    const base = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved) {
        return {
          ...base, ...saved,
          settings: { ...base.settings, ...saved.settings },
          keys: { ...base.keys, ...saved.keys },
          guest: { ...base.guest, ...saved.guest }
        };
      }
    } catch (e) { /* storage blocked or corrupted: start fresh */ }
    return base;
  }

  const api = {
    data: load(),
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(api.data)); } catch (e) { /* ignore */ }
    },
    reset() {
      api.data = defaults();
      api.save();
    }
  };
  api.save();
  return api;
})();
