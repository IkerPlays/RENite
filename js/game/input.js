// Keyboard, mouse (pointer lock) and touch controls during a match.
window.REN = window.REN || {};

REN.input = (() => {
  const { $ } = REN.ui;
  const held = new Set();
  const pressed = new Set();
  const state = { lookX: 0, lookY: 0, fire: false, aim: false, stick: { x: 0, y: 0 } };
  let cleanup = [];
  let handlers = {};
  const touch = () => window.matchMedia("(pointer: coarse)").matches;

  function on(target, type, fn, options) {
    target.addEventListener(type, fn, options);
    cleanup.push(() => target.removeEventListener(type, fn, options));
  }

  function lock() {
    const canvas = $("scene");
    if (!touch() && canvas.requestPointerLock) {
      const request = canvas.requestPointerLock();
      if (request && request.catch) request.catch(() => {});
    }
  }

  function attach(callbacks) {
    detach();
    handlers = callbacks;
    const canvas = $("scene");

    on(window, "keydown", e => {
      if (e.target.tagName === "INPUT") return;
      if (e.code === "Escape") return handlers.pause();
      if (e.code === "Enter") { e.preventDefault(); return handlers.chat(); }
      const keys = REN.store.data.keys;
      if (e.code === "Space" || Object.values(keys).includes(e.code)) e.preventDefault();
      if (!e.repeat) pressed.add(e.code);
      held.add(e.code);
    });
    on(window, "keyup", e => held.delete(e.code));
    on(window, "blur", () => { held.clear(); state.fire = state.aim = false; });
    on(canvas, "mousedown", e => {
      if (touch()) return;
      if (!document.pointerLockElement) lock();
      if (e.button === 0) { state.fire = true; pressed.add("Fire"); }
      if (e.button === 2) state.aim = true;
    });
    on(window, "mouseup", e => { if (e.button === 0) state.fire = false; if (e.button === 2) state.aim = false; });
    on(window, "contextmenu", e => e.preventDefault());
    on(window, "mousemove", e => {
      // Without pointer lock (blocked by the browser) dragging also turns the camera.
      if (document.pointerLockElement || (!touch() && e.buttons)) { state.lookX += e.movementX; state.lookY += e.movementY; }
    });
    on(window, "wheel", e => pressed.add(e.deltaY > 0 ? "WheelDown" : "WheelUp"), { passive: true });
    let wasLocked = false;
    on(document, "pointerlockchange", () => {
      if (document.pointerLockElement) wasLocked = true;
      else if (wasLocked) { wasLocked = false; state.fire = state.aim = false; handlers.unlock(); }
    });

    /* Touch: left thumb moves, right side looks, buttons do the rest. */
    let stickId = null, lookId = null, origin = null, last = null;
    const pad = $("stick"), knob = $("stick-knob"), zone = $("touch");
    on(zone, "pointerdown", e => {
      if (e.target.closest("button")) return;
      zone.setPointerCapture(e.pointerId);
      if (e.clientX < window.innerWidth * 0.45 && stickId === null) {
        stickId = e.pointerId;
        origin = { x: e.clientX, y: e.clientY };
        pad.style.left = e.clientX + "px";
        pad.style.top = e.clientY + "px";
        pad.hidden = false;
      } else if (lookId === null) { lookId = e.pointerId; last = { x: e.clientX, y: e.clientY }; }
    });
    on(zone, "pointermove", e => {
      if (e.pointerId === stickId) {
        let x = (e.clientX - origin.x) / 50, y = (e.clientY - origin.y) / 50;
        const len = Math.hypot(x, y);
        if (len > 1) { x /= len; y /= len; }
        state.stick = { x, y };
        knob.style.transform = `translate(${x * 40}px, ${y * 40}px)`;
      } else if (e.pointerId === lookId) {
        state.lookX += (e.clientX - last.x) * 2.2;
        state.lookY += (e.clientY - last.y) * 2.2;
        last = { x: e.clientX, y: e.clientY };
      }
    });
    const release = e => {
      if (e.pointerId === stickId) { stickId = null; state.stick = { x: 0, y: 0 }; pad.hidden = true; knob.style.transform = ""; }
      if (e.pointerId === lookId) lookId = null;
    };
    on(zone, "pointerup", release);
    on(zone, "pointercancel", release);
    document.querySelectorAll("[data-touch]").forEach(b => {
      const name = b.dataset.touch;
      // The pause menu opens on click, otherwise the same tap would land on it.
      if (name === "pause") return on(b, "click", () => handlers.pause());
      on(b, "pointerdown", e => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        if (name === "fire") { state.fire = true; pressed.add("Fire"); lookId = null; }
        else pressed.add("touch:" + name);
      });
      if (name === "fire") {
        let prev = null;
        // Dragging on the fire button also aims.
        on(b, "pointermove", e => {
          if (!state.fire) return;
          if (prev) { state.lookX += (e.clientX - prev.x) * 2.2; state.lookY += (e.clientY - prev.y) * 2.2; }
          prev = { x: e.clientX, y: e.clientY };
        });
        const stop = () => { state.fire = false; prev = null; };
        on(b, "pointerup", stop);
        on(b, "pointercancel", stop);
      }
    });
  }

  function detach() {
    cleanup.forEach(off => off());
    cleanup = [];
    held.clear();
    pressed.clear();
    Object.assign(state, { lookX: 0, lookY: 0, fire: false, aim: false, stick: { x: 0, y: 0 } });
    if (document.pointerLockElement) document.exitPointerLock();
  }

  const key = id => REN.store.data.keys[id];

  return {
    attach, detach, lock, state,
    held: id => held.has(key(id)),
    pressed: id => pressed.has(key(id)) || pressed.has("touch:" + id),
    raw: code => pressed.has(code),
    endFrame() { pressed.clear(); state.lookX = state.lookY = 0; },
    get touch() { return touch(); }
  };
})();
