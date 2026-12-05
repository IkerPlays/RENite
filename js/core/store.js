// Local save: settings, key bindings and the offline guest profile.
window.REN = window.REN || {};

REN.store = (() => {
  const KEY = "renite.save.v2";

  function defaults() {
    return {
      mode: "solo",
      settings: { master: 70, music: 30, sfx: 70, quality: "medium", fpsLimit: "60", showFps: false },
      keys: Object.fromEntries(REN.game.controls.map(c => [c.id, c.key])),
      guest: {
        username: "Player" + Math.floor(1000 + Math.random() * 9000),
        coins: REN.game.guestCoins,
        xp: 0,
        stats: { matches: 0, wins: 0, kills: 0 },
        equipped: "ren",
        owned: REN.game.skins.filter(s => s.starter).map(s => s.id)
      }
    };
  }

  function load() {
    const base = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved) {
        // Starter skins added in later versions are granted to existing guests.
        if (saved.guest) saved.guest.owned = [...new Set([...base.guest.owned, ...(saved.guest.owned || [])])];
        // Ctrl + W closes the tab, so the old default for crouch moves to C.
        if (saved.keys && saved.keys.crouch === "ControlLeft") saved.keys.crouch = "KeyC";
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
