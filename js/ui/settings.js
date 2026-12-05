// Settings: profile, audio, video and key bindings.
window.REN = window.REN || {};

REN.settingsUI = (() => {
  const { $, $$, el, button, toast } = REN.ui;
  let waiting = null;
  let confirmReset = false;

  const KEY_NAMES = {
    Space: "Space", ControlLeft: "L Ctrl", ControlRight: "R Ctrl", ShiftLeft: "L Shift", ShiftRight: "R Shift",
    AltLeft: "L Alt", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right"
  };

  function render() {
    const { settings } = REN.store.data;
    $$("[data-setting]").forEach(input => {
      const value = settings[input.dataset.setting];
      if (input.type === "checkbox") input.checked = value;
      else input.value = value;
      if (input.type === "range") input.nextElementSibling.textContent = value;
    });
    $("fps").hidden = !settings.showFps;
    const profile = REN.accounts.profile;
    $("set-name").value = profile.username;
    $("set-name").disabled = !profile.guest;
    renderKeys();
  }

  function renderKeys() {
    $("keys").replaceChildren(...REN.game.controls.map(c => {
      const code = REN.store.data.keys[c.id];
      const row = el("div", "key");
      const b = button("btn btn--small", waiting === c.id ? "Press a key" : KEY_NAMES[code] || code.replace(/^Key|^Digit/, ""),
        () => { waiting = c.id; renderKeys(); });
      b.classList.toggle("is-waiting", waiting === c.id);
      row.append(el("span", "", c.name), b);
      return row;
    }));
  }

  // Returns true when the key press was used to rebind a control.
  function captureKey(e) {
    if (!waiting) return false;
    e.preventDefault();
    if (e.code !== "Escape") {
      const { keys } = REN.store.data;
      const clash = Object.keys(keys).find(id => keys[id] === e.code && id !== waiting);
      if (clash) keys[clash] = keys[waiting];
      keys[waiting] = e.code;
      REN.store.save();
    }
    waiting = null;
    renderKeys();
    return true;
  }

  function cancelCapture() {
    if (!waiting) return;
    waiting = null;
    renderKeys();
  }

  function init() {
    $$("[data-setting]").forEach(input => {
      input.addEventListener(input.type === "range" ? "input" : "change", () => {
        const key = input.dataset.setting;
        REN.store.data.settings[key] = input.type === "checkbox" ? input.checked
          : input.type === "range" ? Number(input.value) : input.value;
        REN.store.save();
        render();
        REN.audio.applyVolumes();
        if (key === "quality") REN.scene.applyQuality();
      });
    });
    $("set-name").addEventListener("change", e => {
      const name = e.target.value.trim();
      if (name.length < 3) { toast("Names need at least 3 characters"); return render(); }
      REN.accounts.rename(name);
      REN.realtime.syncMe();
    });
    $("fullscreen-btn").addEventListener("click", () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else toast("Fullscreen is not available on this device");
    });
    $("reset-btn").addEventListener("click", () => {
      if (!confirmReset) {
        confirmReset = true;
        $("reset-btn").textContent = "Click again to confirm";
        setTimeout(() => { confirmReset = false; $("reset-btn").textContent = "Reset local data"; }, 3000);
        return;
      }
      REN.store.reset();
      location.reload();
    });
    REN.bus.on("profile", render);
    render();
  }

  return { init, captureKey, cancelCapture };
})();
