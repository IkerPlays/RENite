/* ===== Arranque del juego ===== */
(async function () {
  const canvas = document.getElementById("scene");

  await REN.loading.run([
    { text: "Cargando perfil...", run: () => REN.menu.init() },
    {
      text: "Cargando fuentes...",
      // Máximo 3 s: si no hay internet, el juego sigue
      run: () => Promise.race([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        new Promise(r => setTimeout(r, 3000))
      ])
    },
    { text: "Construyendo la isla...", run: () => REN.lobby.init(canvas) },
    { text: "Preparando el lobby...", run: () => new Promise(r => requestAnimationFrame(() => r())) }
  ]);

  await REN.loading.waitForPlayer();
  REN.audio.init();
  REN.audio.play("start");
  REN.menu.show();
  REN.loading.hide();

  // Contador de FPS
  let last = 0;
  setInterval(() => {
    const frames = REN.lobby.frames;
    document.getElementById("fps").textContent = (frames - last) * 2 + " FPS";
    last = frames;
  }, 500);
})();
