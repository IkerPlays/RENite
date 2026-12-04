/* ===== Pantalla de carga ===== */
window.REN = window.REN || {};

REN.loading = (function () {
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let tipTimer;

  function startTips() {
    const tips = REN.config.tips;
    let i = Math.floor(Math.random() * tips.length);
    const show = () => { $("tip-text").textContent = tips[i++ % tips.length]; };
    show();
    tipTimer = setInterval(show, 3200);
  }

  function progress(value, text) {
    $("bar-fill").style.width = value + "%";
    $("loading-percent").textContent = Math.round(value) + "%";
    document.querySelector(".bar").setAttribute("aria-valuenow", Math.round(value));
    if (text) $("loading-status").textContent = text;
  }

  /* tasks: [{ text, run }] - cada tarea es una carga real */
  async function run(tasks) {
    startTips();
    for (let i = 0; i < tasks.length; i++) {
      progress((i / tasks.length) * 100, tasks[i].text);
      await wait(450); // tiempo mínimo para poder leerlo
      try {
        await tasks[i].run();
      } catch (err) {
        console.warn("RENite:", err);
        $("loading-status").textContent = "Aviso: " + err.message;
        await wait(1500);
      }
    }
    progress(100, "¡Listo!");
  }

  /* Espera a que el jugador toque o pulse una tecla */
  function waitForPlayer() {
    return new Promise(resolve => {
      const btn = $("enter-btn");
      btn.hidden = false;
      btn.focus({ preventScroll: true });
      const go = e => {
        // No bloquear F5, F12 ni atajos del navegador
        if (e.type === "keydown" && (/^F\d+$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey)) return;
        e.preventDefault();
        window.removeEventListener("keydown", go);
        $("loading").removeEventListener("click", go);
        clearInterval(tipTimer);
        resolve();
      };
      window.addEventListener("keydown", go);
      $("loading").addEventListener("click", go);
    });
  }

  function hide() {
    const el = $("loading");
    el.classList.add("is-leaving");
    setTimeout(() => { el.hidden = true; }, 750);
  }

  return { run, waitForPlayer, hide };
})();
