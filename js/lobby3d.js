/* ===== Lobby 3D: isla flotante + personaje (Three.js r128) ===== */
window.REN = window.REN || {};

REN.lobby = (function () {
  let renderer, scene, camera, clock, hero, island, shards, ring, sun;
  let canvas, targetRot = 0.25, dragging = false, lastX = 0;
  let view = "play";
  let ready = false;
  const parts = {};
  const camTarget = { x: 0, y: 2.1, z: 9, look: 1.5, offset: 0 };
  let offset = 0;

  const mat = (color, extra) =>
    new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, flatShading: true }, extra));

  function mesh(geo, material, x, y, z, parent) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 8);
  const ball = (r, s) => new THREE.SphereGeometry(r, s || 12, s || 10);

  function buildSky() {
    const c = document.createElement("canvas");
    c.width = 2; c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#0d0b2e");
    grad.addColorStop(0.45, "#46246f");
    grad.addColorStop(0.72, "#c74f6a");
    grad.addColorStop(1, "#ffad5c");
    g.fillStyle = grad;
    g.fillRect(0, 0, 2, 256);
    scene.background = new THREE.CanvasTexture(c);
    scene.fog = new THREE.Fog("#a14a70", 18, 55);
  }

  function buildIsland() {
    island = new THREE.Group();
    scene.add(island);
    mesh(cyl(3.4, 3.1, 0.5, 11), mat("#4da653"), 0, -0.25, 0, island);
    mesh(cyl(3.1, 2.4, 0.7, 11), mat("#8a5a3c"), 0, -0.85, 0, island);
    mesh(new THREE.ConeGeometry(2.4, 3, 9), mat("#5b3b33"), 0, -2.7, 0, island).rotation.x = Math.PI;
    // Plataforma del héroe
    mesh(cyl(1.05, 1.2, 0.16, 24), mat("#2a3152"), 0, 0.08, 0, island);
    const glow = mesh(new THREE.TorusGeometry(1.08, 0.035, 8, 48),
      new THREE.MeshBasicMaterial({ color: "#c6ff3a" }), 0, 0.17, 0, island);
    glow.rotation.x = Math.PI / 2;

    [[-2.4, -1.1, 1], [2.2, -1.7, 1.25], [-1.2, -2.4, 0.8], [2.7, 0.4, 0.65]].forEach(p => {
      const tree = new THREE.Group();
      tree.position.set(p[0], 0, p[1]);
      tree.scale.setScalar(p[2]);
      island.add(tree);
      mesh(cyl(0.1, 0.15, 0.7), mat("#7a4a2e"), 0, 0.35, 0, tree);
      mesh(new THREE.ConeGeometry(0.65, 0.9, 7), mat("#2f9e6a"), 0, 1.0, 0, tree);
      mesh(new THREE.ConeGeometry(0.48, 0.75, 7), mat("#3fb877"), 0, 1.5, 0, tree);
    });
    [[1.8, 1.7, 0.28], [-2.2, 1.4, 0.36], [0.4, -2.8, 0.3]].forEach(p => {
      mesh(new THREE.DodecahedronGeometry(p[2]), mat("#9aa0b5"), p[0], p[2] * 0.6, p[1], island);
    });
    // Cofre
    const chest = new THREE.Group();
    chest.position.set(-1.9, 0, 0.35);
    chest.rotation.y = 0.5;
    island.add(chest);
    mesh(box(0.7, 0.38, 0.45), mat("#6b3fbf"), 0, 0.2, 0, chest);
    mesh(box(0.74, 0.16, 0.49), mat("#8b5cf6"), 0, 0.47, 0, chest);
    mesh(box(0.12, 0.2, 0.05), mat("#ffd23f", { emissive: "#a67800" }), 0, 0.37, 0.25, chest);
  }

  function buildFar() {
    shards = new THREE.Group();
    scene.add(shards);
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const a = (i / 14) * Math.PI * 2;
      const r = 14 + Math.random() * 14;
      g.position.set(Math.cos(a) * r, -3 + Math.random() * 9, -Math.abs(Math.sin(a) * r) - 5);
      const s = 0.4 + Math.random() * 1.2;
      mesh(cyl(s, s * 0.8, s * 0.35, 7), mat("#4f9c66"), 0, 0, 0, g);
      mesh(new THREE.ConeGeometry(s * 0.8, s * 1.4, 7), mat("#53354a"), 0, -s * 0.85, 0, g).rotation.x = Math.PI;
      g.userData = { y: g.position.y, phase: Math.random() * 6 };
      shards.add(g);
    }
    // Anillo de tormenta
    ring = mesh(new THREE.TorusGeometry(19, 0.22, 8, 90),
      new THREE.MeshBasicMaterial({ color: "#c58bff", transparent: true, opacity: 0.55 }), 0, 5, -22, scene);
    ring.rotation.x = 1.25;
    // Estrellas
    const pts = [];
    for (let i = 0; i < 350; i++) {
      pts.push((Math.random() - 0.5) * 80, 4 + Math.random() * 28, -20 - Math.random() * 18);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: "#ffffff", size: 0.12, fog: false })));
  }

  function buildHero() {
    if (hero) {
      island.remove(hero);
      hero.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    const s = REN.config.skins.find(k => k.id === REN.storage.data.skin) || REN.config.skins[0];
    const body = mat(s.body), legs = mat(s.legs), skin = mat(s.skin);
    const accent = mat(s.accent, { emissive: s.accent, emissiveIntensity: 0.15 });
    const dark = mat("#171a2a");

    hero = new THREE.Group();
    hero.position.y = 0.16;
    island.add(hero);

    [-0.2, 0.2].forEach(x => {
      mesh(cyl(0.15, 0.13, 0.72), legs, x, 0.53, 0, hero);
      mesh(box(0.28, 0.2, 0.44), dark, x, 0.1, 0.06, hero);
    });

    const torso = new THREE.Group();
    torso.position.y = 0.88;
    hero.add(torso);
    parts.torso = torso;
    mesh(cyl(0.43, 0.3, 0.82), body, 0, 0.42, 0, torso);
    mesh(cyl(0.32, 0.32, 0.12), dark, 0, 0.05, 0, torso);
    mesh(box(0.16, 0.16, 0.08), accent, 0, 0.5, 0.39, torso);
    mesh(box(0.46, 0.52, 0.24), legs, 0, 0.45, -0.45, torso); // mochila

    parts.arms = [-1, 1].map(side => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.49, 0.72, 0);
      arm.rotation.z = side * 0.14;
      torso.add(arm);
      mesh(ball(0.16), body, 0, 0, 0, arm);
      mesh(cyl(0.12, 0.1, 0.62), body, 0, -0.33, 0, arm);
      mesh(ball(0.13), skin, 0, -0.7, 0, arm);
      return arm;
    });

    const head = new THREE.Group();
    head.position.y = 1.18;
    torso.add(head);
    parts.head = head;
    mesh(ball(0.37, 16), skin, 0, 0, 0, head);
    mesh(new THREE.SphereGeometry(0.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), legs, 0, 0.04, -0.02, head);
    [-0.13, 0.13].forEach(x => mesh(ball(0.05, 8), dark, x, 0, 0.345, head));

    if (s.extra === "visor") mesh(box(0.58, 0.15, 0.1), accent, 0, 0.02, 0.37, head);
    if (s.extra === "antenna") {
      mesh(cyl(0.02, 0.02, 0.3), dark, 0, 0.52, 0, head);
      mesh(ball(0.08), accent, 0, 0.7, 0, head);
    }
    if (s.extra === "cap") {
      mesh(cyl(0.4, 0.41, 0.16, 14), accent, 0, 0.27, 0, head);
      mesh(box(0.42, 0.05, 0.3), accent, 0, 0.22, 0.42, head);
    }
    if (s.extra === "horns") {
      [-1, 1].forEach(d => {
        mesh(new THREE.ConeGeometry(0.09, 0.34, 8), accent, d * 0.24, 0.43, 0, head).rotation.z = -d * 0.45;
      });
    }
  }

  function applyQuality() {
    if (!renderer) return;
    const q = REN.storage.data.settings.quality;
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(q === "low" ? Math.min(dpr, 0.75) : q === "medium" ? Math.min(dpr, 1.4) : Math.min(dpr, 2));
    renderer.shadowMap.enabled = q !== "low";
    sun.castShadow = q !== "low";
    const size = q === "high" ? 2048 : 1024;
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    resize();
  }

  function resize() {
    if (!renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    setView(view);
  }

  // Mueve la cámara según la pestaña para no tapar al personaje
  function setView(name) {
    view = name;
    const w = window.innerWidth, h = window.innerHeight;
    const portrait = w < h;
    camTarget.z = portrait ? 11.5 : 8.6;
    camTarget.y = 2.5;
    camTarget.look = portrait ? 1.3 : 1.35;
    camTarget.offset = 0;
    if (name !== "play") {
      if (portrait) {
        camTarget.z = 14;
        camTarget.look = -0.9;
      } else {
        camTarget.offset = -0.24; // desplaza el personaje a la derecha
        camTarget.z = 7.8;
      }
    }
  }

  function bindDrag() {
    canvas.addEventListener("pointerdown", e => {
      dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", e => {
      if (!dragging) return;
      targetRot += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    });
    ["pointerup", "pointercancel"].forEach(n => canvas.addEventListener(n, () => { dragging = false; }));
  }

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const k = 1 - Math.pow(0.002, dt);

    island.position.y = Math.sin(t * 0.8) * 0.09;
    hero.rotation.y += (targetRot - hero.rotation.y) * k;
    parts.torso.position.y = 0.88 + Math.sin(t * 2.2) * 0.018;
    parts.head.rotation.y = Math.sin(t * 0.6) * 0.22;
    parts.arms[0].rotation.x = Math.sin(t * 2.2) * 0.07;
    parts.arms[1].rotation.x = -Math.sin(t * 2.2) * 0.07;
    shards.children.forEach(g => { g.position.y = g.userData.y + Math.sin(t * 0.5 + g.userData.phase) * 0.35; });
    ring.rotation.z = t * 0.04;

    camera.position.y += (camTarget.y - camera.position.y) * k;
    camera.position.z += (camTarget.z - camera.position.z) * k;
    camera.position.x = Math.sin(t * 0.18) * 0.25;
    camera.lookAt(0, camTarget.look, 0);
    offset += (camTarget.offset - offset) * k;
    const w = window.innerWidth, h = window.innerHeight;
    camera.setViewOffset(w, h, offset * w, 0, w, h);

    renderer.render(scene, camera);
    REN.lobby.frames++;
  }

  function init(el) {
    if (!window.THREE) throw new Error("No se pudo cargar Three.js (revisa tu conexión)");
    canvas = el;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 4, 14);
    clock = new THREE.Clock();

    scene.add(new THREE.HemisphereLight("#cdd6ff", "#6a3a55", 0.55));
    sun = new THREE.DirectionalLight("#ffe0bd", 0.8);
    sun.position.set(4, 8, 6);
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
    sun.shadow.bias = -0.001;
    scene.add(sun);
    const rim = new THREE.DirectionalLight("#9a6bff", 0.65);
    rim.position.set(-6, 3, -5);
    scene.add(rim);

    const fill = new THREE.DirectionalLight("#fff1e6", 0.3);
    fill.position.set(0, 2, 8);
    scene.add(fill);

    buildSky();
    buildIsland();
    buildFar();
    buildHero();
    applyQuality();
    bindDrag();
    window.addEventListener("resize", resize);
    ready = true;
    loop();
  }

  return {
    init,
    frames: 0,
    setView: n => { if (ready) setView(n); else view = n; },
    refreshHero: () => { if (ready) buildHero(); },
    applyQuality: () => { if (ready) applyQuality(); }
  };
})();
