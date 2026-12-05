// Item shop: rotates every day at 00:00 UTC.
window.REN = window.REN || {};

REN.shopUI = (() => {
  const { $, el, attempt, coins, skinCard, openModal, closeModal, toast } = REN.ui;
  let shop = { items: [], endsAt: 0 };
  let selected = null;
  let loading = false;

  async function load() {
    if (loading) return;
    loading = true;
    try { shop = await REN.live.shop(); }
    finally { loading = false; render(); }
  }

  function render() {
    const owned = REN.accounts.profile.owned;
    $("shop-grid").replaceChildren(...shop.items.map(item => {
      const skin = REN.getSkin(item.skinId);
      const footer = owned.includes(skin.id) ? el("small", "", "Owned") : coins(item.price);
      const card = skinCard({ ...skin, id: item.skinId }, footer, () => open(item));
      if (item.featured) card.classList.add("card--featured");
      return card;
    }));
    $("shop-empty").hidden = shop.items.length > 0;
  }

  function open(item) {
    selected = item;
    const skin = REN.getSkin(item.skinId);
    const owned = REN.accounts.profile.owned.includes(item.skinId);
    $("buy-img").src = `assets/img/skins/${skin.id}.png`;
    $("buy-name").textContent = skin.name;
    $("buy-rarity").textContent = skin.rarity;
    $("buy-rarity").className = "rarity rarity--" + skin.rarity;
    $("buy-price").replaceChildren(coins(item.price));
    $("buy-btn").textContent = owned ? "Equip" : "Buy";
    $("buy-btn").disabled = false;
    openModal("buy-modal");
  }

  async function confirm() {
    const btn = $("buy-btn");
    btn.disabled = true;
    await attempt(async () => {
      if (REN.accounts.profile.owned.includes(selected.skinId)) {
        await REN.accounts.equip(selected.skinId);
      } else {
        await REN.accounts.buy(selected.skinId, selected.price);
        await REN.accounts.equip(selected.skinId);
        toast("New skin unlocked");
      }
      closeModal("buy-modal");
    });
    btn.disabled = false;
  }

  function tick() {
    if (!shop.endsAt) return;
    const s = Math.max(0, Math.floor((shop.endsAt - Date.now()) / 1000));
    $("shop-timer").textContent = [s / 3600, s % 3600 / 60, s % 60]
      .map(n => String(Math.floor(n)).padStart(2, "0")).join(":");
    if (s === 0) attempt(load);
  }

  function init() {
    $("buy-btn").addEventListener("click", confirm);
    REN.bus.on("profile", render);
    setInterval(tick, 1000);
    render();
  }

  return { init, load: async () => { await load(); tick(); } };
})();
