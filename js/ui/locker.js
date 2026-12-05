// Locker: every skin, owned ones can be equipped.
window.REN = window.REN || {};

REN.lockerUI = (() => {
  const { $, el, attempt, skinCard } = REN.ui;

  function render() {
    const profile = REN.accounts.profile;
    const skins = [...REN.game.skins].sort((a, b) => profile.owned.includes(b.id) - profile.owned.includes(a.id));
    $("locker-count").textContent = `${profile.owned.length} / ${REN.game.skins.length} owned`;
    $("locker-grid").replaceChildren(...skins.map(skin => {
      const owned = profile.owned.includes(skin.id);
      const equipped = profile.equipped === skin.id;
      const status = el("small", "", equipped ? "Equipped" : owned ? "Owned" : "In the shop");
      const card = skinCard(skin, status, () => {
        if (!owned) return REN.menu.show("shop");
        if (!equipped) attempt(() => REN.accounts.equip(skin.id));
      });
      card.classList.toggle("is-selected", equipped);
      card.classList.toggle("is-locked", !owned);
      return card;
    }));
    const current = REN.getSkin(profile.equipped);
    $("locker-name").textContent = current.name;
    $("locker-rarity").textContent = current.rarity;
    $("locker-rarity").className = "rarity rarity--" + current.rarity;
  }

  function init() {
    REN.bus.on("profile", render);
    render();
  }

  return { init };
})();
