/* ===== Menú principal ===== */
window.REN = window.REN || {};

REN.menu = (function () {
  const $ = id => document.getElementById(id);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const data = () => REN.storage.data;
  let matchTimer, matchTimeout, waitingKey = null, resetArmed = false;

  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ---------- Pestañas ---------- */
  function showTab(name) {
    cancelKeyCapture();
    $$(".tab").forEach(t => t.classList.toggle("is-active", t.dataset.tab === name));
    $$(".panel").forEach(p => p.classList.toggle("is-active", p.dataset.panel === name));
    REN.lobby.setView(name);
  }

  /* ---------- Perfil ---------- */
  function renderProfile() {
    $("profile-name").textContent = data().name;
    $("profile-level").textContent = data().level;
    $("profile-xp").style.width = Math.max(4, data().xp % 100) + "%";
  }

  /* ---------- Modos ---------- */
  function currentMode() {
    return REN.config.modes.find(m => m.id === data().mode) || REN.config.modes[0];
  }

  function renderModes() {
    const m = currentMode();
    $("mode-name").textContent = m.name;
    $("mode-desc").textContent = m.desc;
    $("modes").replaceChildren(...REN.config.modes.map(mode => {
      const b = el("button", "mode" + (mode.id === m.id ? " is-selected" : ""));
      b.append(el("span", "mode__name", mode.name), el("span", "mode__desc", mode.desc));
      b.onclick = () => {
        data().mode = mode.id;
        REN.storage.save();
        renderModes();
        $("mode-modal").hidden = true;
      };
      return b;
    }));
  }

  /* ---------- Taquilla ---------- */
  function renderSkins() {
    $("skins").replaceChildren(...REN.config.skins.map(s => {
      const b = el("button", "skin" + (s.id === data().skin ? " is-selected" : ""));
      const sw = el("span", "skin__swatch");
      sw.style.background = `linear-gradient(145deg, ${s.body} 0 55%, ${s.accent} 55% 70%, ${s.legs} 70%)`;
      b.append(sw, el("span", "", s.name));
      b.setAttribute("aria-pressed", s.id === data().skin);
      b.onclick = () => {
        data().skin = s.id;
        REN.storage.save();
        REN.lobby.refreshHero();
        renderSkins();
      };
      return b;
    }));
  }

  /* ---------- Novedades ---------- */
  function renderNews() {
    const first = REN.config.news[0];
    $("devcard-tag").textContent = first.tag;
    $("devcard-title").textContent = first.title;
    $("devcard-text").textContent = first.text;
    $("news").replaceChildren(...REN.config.news.map(n => {
      const a = el("article");
      const ul = el("ul");
      n.points.forEach(p => ul.append(el("li", "", p)));
      a.append(el("small", "", n.tag), el("h4", "", n.title), ul);
      return a;
    }));
  }

  /* ---------- Controles ---------- */
  function keyLabel(code) {
    const names = {
      Space: "Espacio", ControlLeft: "Ctrl izq", ControlRight: "Ctrl der",
      ShiftLeft: "Shift izq", ShiftRight: "Shift der", AltLeft: "Alt", Tab: "Tab",
      ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→"
    };
    return names[code] || code.replace(/^Key|^Digit/, "");
  }

  function renderKeys() {
    $("keys").replaceChildren(...REN.config.controls.map(c => {
      const row = el("div", "key");
      const b = el("button", "btn" + (waitingKey === c.id ? " is-waiting" : ""),
        waitingKey === c.id ? "..." : keyLabel(data().keys[c.id]));
      b.onclick = () => { waitingKey = c.id; renderKeys(); };
      row.append(el("span", "", c.name), b);
      return row;
    }));
  }

  function cancelKeyCapture() {
    if (!waitingKey) return;
    waitingKey = null;
    renderKeys();
  }

  function onKey(e) {
    if (waitingKey) {
      e.preventDefault();
      if (e.code !== "Escape") {
        const keys = data().keys;
        // Si la tecla ya estaba en uso, se intercambian
        const other = Object.keys(keys).find(id => keys[id] === e.code && id !== waitingKey);
        if (other) keys[other] = keys[waitingKey];
        keys[waitingKey] = e.code;
        REN.storage.save();
      }
      waitingKey = null;
      renderKeys();
      return;
    }
    if (e.code === "Escape") {
      if (!$("match-modal").hidden) stopMatch();
      else if (!$("mode-modal").hidden) $("mode-modal").hidden = true;
      else showTab("play");
    }
  }

  /* ---------- Ajustes ---------- */
  function renderSettings() {
    $("set-name").value = data().name;
    $$("[data-setting]").forEach(input => {
      const value = data().settings[input.dataset.setting];
      if (input.type === "checkbox") input.checked = value;
      else input.value = value;
      if (input.type === "range") input.nextElementSibling.textContent = value;
    });
    $("fps").hidden = !data().settings.showFps;
  }

  function bindSettings() {
    $("set-name").addEventListener("input", e => {
      data().name = e.target.value.trim() || "Jugador";
      REN.storage.save();
      renderProfile();
    });
    $$("[data-setting]").forEach(input => {
      input.addEventListener(input.type === "range" ? "input" : "change", () => {
        const key = input.dataset.setting;
        data().settings[key] =
          input.type === "checkbox" ? input.checked :
          input.type === "range" ? Number(input.value) : input.value;
        REN.storage.save();
        renderSettings();
        REN.audio.applyVolumes();
        if (key === "quality") REN.lobby.applyQuality();
      });
    });
    $("fullscreen-btn").onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    };
    // Doble pulsación para confirmar el borrado
    $("reset-btn").onclick = e => {
      const btn = e.currentTarget;
      if (!resetArmed) {
        resetArmed = true;
        btn.textContent = "Pulsa otra vez para confirmar";
        setTimeout(() => { resetArmed = false; btn.textContent = "Restablecer todo"; }, 3000);
        return;
      }
      resetArmed = false;
      btn.textContent = "Restablecer todo";
      REN.storage.reset();
      renderAll();
      REN.audio.applyVolumes();
      REN.lobby.applyQuality();
      REN.lobby.refreshHero();
    };
  }

  /* ---------- Buscar partida (todavía sin servidor) ---------- */
  function startMatch() {
    REN.audio.play("start");
    let seconds = 0;
    $("match-modal").hidden = false;
    $("spinner").hidden = false;
    $("match-time").hidden = false;
    $("match-time").textContent = "0:00";
    $("match-title").textContent = "Buscando partida...";
    $("match-text").textContent = "Modo " + currentMode().name;
    $("match-cancel").textContent = "Cancelar";
    matchTimer = setInterval(() => {
      seconds++;
      $("match-time").textContent = "0:" + String(seconds).padStart(2, "0");
    }, 1000);
    matchTimeout = setTimeout(() => {
      clearInterval(matchTimer);
      $("spinner").hidden = true;
      $("match-time").hidden = true;
      $("match-title").textContent = "¡La isla está en obras!";
      $("match-text").textContent = "El primer mapa jugable llega en el Devlog #2.";
      $("match-cancel").textContent = "Volver al lobby";
    }, 4000);
  }

  function stopMatch() {
    clearInterval(matchTimer);
    clearTimeout(matchTimeout);
    $("match-modal").hidden = true;
  }

  function renderAll() {
    renderProfile();
    renderModes();
    renderSkins();
    renderNews();
    renderKeys();
    renderSettings();
  }

  function init() {
    renderAll();
    bindSettings();
    $$(".tab").forEach(t => { t.onclick = () => showTab(t.dataset.tab); });
    $$("[data-goto]").forEach(b => { b.onclick = () => showTab(b.dataset.goto); });
    $$("[data-close]").forEach(b => { b.onclick = () => { b.closest(".modal").hidden = true; }; });
    $("profile-btn").onclick = () => { showTab("settings"); $("set-name").focus(); };
    $("mode-btn").onclick = () => { $("mode-modal").hidden = false; };
    $("play-btn").onclick = startMatch;
    $("match-cancel").onclick = stopMatch;
    $("version").textContent = `v${REN.config.version} · ${REN.config.stage}`;
    $("year").textContent = new Date().getFullYear();
    window.addEventListener("keydown", onKey);

    document.addEventListener("click", e => {
      if (e.target.closest("button")) REN.audio.play("click");
    });
    document.addEventListener("pointerover", e => {
      const b = e.target.closest("button");
      if (b && e.pointerType === "mouse" && !b.contains(e.relatedTarget)) REN.audio.play("hover");
    });
  }

  function show() {
    $("menu").hidden = false;
    showTab("play");
  }

  return { init, show };
})();
