// Boot sequence.
(async () => {
  const { $ } = REN.ui;

  if (location.protocol === "file:") {
    REN.loading.fail("Browsers block 3D models on local files. Upload the game to Netlify or GitHub Pages, or run: python -m http.server");
    return;
  }

  REN.menu.init();
  REN.settingsUI.init();
  REN.accountUI.init();
  REN.lobbyUI.init();
  REN.lockerUI.init();
  REN.shopUI.init();
  REN.socialUI.init();
  REN.progressUI.init();
  REN.match.init();

  let sceneReady = true;
  const problems = await REN.loading.run([
    {
      name: "Lobby", timeout: 40000,
      run: async () => {
        try {
          await REN.scene.init($("scene"));
          await REN.scene.setPlayer(REN.accounts.profile.equipped);
        } catch (err) { sceneReady = false; throw err; }
      }
    },
    { name: "Accounts", run: () => REN.accounts.init() },
    { name: "Live server", run: async () => { await REN.live.init(); await REN.lobbyUI.loadNews(); await REN.shopUI.load(); } },
    { name: "Realtime", run: () => REN.realtime.init() }
  ]);

  if (!sceneReady) {
    REN.loading.fail(problems.join(". ") + ". Reload to try again.");
    return;
  }

  await REN.loading.waitForContinue();
  REN.audio.init();
  REN.audio.play("start");
  $("menu").hidden = false;
  REN.menu.show("play");
  REN.loading.hide();
  problems.forEach(REN.ui.toast);

  let last = REN.scene.frames;
  setInterval(() => {
    $("fps").textContent = (REN.scene.frames - last) * 2 + " FPS";
    last = REN.scene.frames;
  }, 500);
})();
