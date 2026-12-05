// Small DOM helpers and a tiny event bus shared by every screen.
window.REN = window.REN || {};

REN.ui = (() => {
  const $ = id => document.getElementById(id);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, text, onClick) {
    const b = el("button", className, text);
    b.type = "button";
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }

  function toast(message) {
    const t = el("div", "toast", message);
    $("toasts").append(t);
    setTimeout(() => t.remove(), 3500);
  }

  // Runs an async action and shows its error as a toast.
  async function attempt(action) {
    try { return await action(); }
    catch (err) { console.warn(err); toast(err.message || "Something went wrong"); }
  }

  function openModal(id) { $(id).hidden = false; }
  function closeModal(id) { $(id).hidden = true; }

  function coins(amount) {
    const wrap = el("span", "coins");
    wrap.append(el("i", "coins__icon"), el("span", "", amount.toLocaleString("en-US")));
    return wrap;
  }

  function skinCard(skin, footer, onClick) {
    const card = button("card card--" + skin.rarity, undefined, onClick);
    const img = el("img", "card__img");
    img.src = `assets/img/skins/${skin.id}.png`;
    img.alt = "";
    img.draggable = false;
    const label = el("span", "card__label");
    label.append(el("span", "card__name", skin.name), footer);
    card.append(img, label);
    return card;
  }

  return { $, $$, el, button, toast, attempt, openModal, closeModal, coins, skinCard };
})();

REN.bus = (() => {
  const handlers = {};
  return {
    on(name, fn) { (handlers[name] = handlers[name] || []).push(fn); },
    emit(name, data) { (handlers[name] || []).forEach(fn => fn(data)); }
  };
})();
