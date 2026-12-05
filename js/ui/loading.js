// Loading screen: key art, logo and a Continue button once everything is ready.
window.REN = window.REN || {};

REN.loading = (() => {
  const { $ } = REN.ui;

  // Runs every task; a failed one is reported but never blocks the game.
  async function run(tasks) {
    const problems = [];
    await Promise.all(tasks.map(async task => {
      const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error(task.name + " timed out")), task.timeout || 10000));
      try { await Promise.race([task.run(), timeout]); }
      catch (err) { console.warn(task.name, err); problems.push(err.message); }
    }));
    return problems;
  }

  function waitForContinue() {
    $("loading-busy").hidden = true;
    const btn = $("continue-btn");
    btn.hidden = false;
    btn.focus({ preventScroll: true });
    return new Promise(resolve => btn.addEventListener("click", resolve, { once: true }));
  }

  function fail(message) {
    $("loading-busy").hidden = true;
    $("loading-error").textContent = message;
    $("loading-error").hidden = false;
  }

  function hide() {
    $("loading").classList.add("is-leaving");
    setTimeout(() => { $("loading").hidden = true; }, 500);
  }

  return { run, waitForContinue, fail, hide };
})();
