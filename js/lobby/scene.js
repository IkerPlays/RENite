// 3D lobby: landscape, player and squad. Uses CC0 KayKit models (see CREDITS.md).
window.REN = window.REN || {};

REN.scene = (() => {
  // Weapons and props bundled inside the character files, hidden in the lobby.
  const PROPS = /sword|shield|axe|wand|staff|spellbook|knife|crossbow|throwable|mug/i;
  const WIDE_SLOTS = [{ x: -2.5, z: -0.9 }, { x: 2.5, z: -0.9 }, { x: 4.7, z: -2.2 }];
  const TALL_SLOTS = [{ x: -1.55, z: -2 }, { x: 1.55, z: -2 }, { x: -0.95, z: -4.6 }];
  const slotAt = index => {
    if (!index) return { x: 0, z: 0 };
    return (window.innerWidth < window.innerHeight ? TALL_SLOTS : WIDE_SLOTS)[index - 1];
  };

  function place(actor, index) {
    const slot = slotAt(index);
    actor.model.position.set(slot.x, index ? 0.02 : 0.12, slot.z);
    actor.model.rotation.y = index ? -slot.x * 0.08 : rotation;
  }

  let renderer, scene, camera, clock, canvas, sun, loader;
  const cache = new Map();
  const actors = []; // 0 = local player, 1..3 = squad slots
  const tokens = [];
  let view = "play";
  let squadSize = 0;
  let rotation = 0;
  let offset = 0;
  const target = { y: 2.5, z: 10.5, look: 1.55, offset: 0 };
  const clouds = [];

  const color = hex => new THREE.Color(hex).convertSRGBToLinear();
  const flat = (hex, extra) => new THREE.MeshStandardMaterial({ color: color(hex), roughness: 0.9, ...extra });

  function load(path) {
    if (!cache.has(path)) {
      const request = new Promise((resolve, reject) => loader.load(path, resolve, undefined,
        () => reject(new Error("Could not load " + path))));
      request.catch(() => cache.delete(path));
      cache.set(path, request);
    }
    return cache.get(path);
  }

  const loadSkin = id => load(`assets/models/characters/${id}.glb`);

  async function createActor(skinId) {
    const gltf = await loadSkin(skinId);
    const model = THREE.SkeletonUtils.clone(gltf.scene);
    model.traverse(node => {
      if (PROPS.test(node.name)) node.visible = false;
      if (node.isMesh) { node.castShadow = true; node.frustumCulled = false; }
    });
    const mixer = new THREE.AnimationMixer(model);
    const clip = name => mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name));
    const idle = clip("Idle");
    idle.play();
    return {
      skinId, model, mixer,
      cheer() {
        const action = clip("Cheer");
        action.reset().setLoop(THREE.LoopOnce).play();
        idle.crossFadeTo(action, 0.2, false);
        const done = e => {
          if (e.action !== action) return;
          mixer.removeEventListener("finished", done);
          idle.reset().play();
          action.crossFadeTo(idle, 0.3, false);
        };
        mixer.addEventListener("finished", done);
      }
    };
  }

  function removeActor(index) {
    const actor = actors[index];
    if (!actor) return;
    actor.mixer.stopAllAction();
    scene.remove(actor.model);
    actors[index] = null;
  }

  async function setActor(index, skinId, celebrate) {
    const token = (tokens[index] || 0) + 1;
    tokens[index] = token;
    if (!skinId) return removeActor(index);
    if (actors[index] && actors[index].skinId === skinId) return;
    const actor = await createActor(skinId);
    if (tokens[index] !== token) return; // a newer request replaced this one
    removeActor(index);
    place(actor, index);
    actors[index] = actor;
    scene.add(actor.model);
    if (celebrate) actor.cheer();
  }

  function setPlayer(skinId) {
    return setActor(0, REN.getSkin(skinId).id, !!actors[0]);
  }

  function setSquad(skinIds) {
    squadSize = skinIds.length;
    setView(view);
    WIDE_SLOTS.forEach((_, i) => {
      setActor(i + 1, skinIds[i] ? REN.getSkin(skinIds[i]).id : null).catch(console.warn);
    });
  }

  function skyTexture() {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 512;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#0b4fb3");
    grad.addColorStop(0.4, "#2f9be8");
    grad.addColorStop(0.68, "#a9e4ff");
    grad.addColorStop(1, "#e8f8ff");
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 512);
    const texture = new THREE.CanvasTexture(c);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  async function addProp(name, x, y, z, scale, turn = 0) {
    const gltf = await load(`assets/models/world/${name}.glb`);
    const prop = gltf.scene.clone(true);
    prop.position.set(x, y, z);
    prop.scale.setScalar(scale);
    prop.rotation.y = turn;
    prop.traverse(n => { if (n.isMesh) { n.castShadow = Math.abs(x) < 12 && z > -12; n.receiveShadow = true; } });
    scene.add(prop);
    return prop;
  }

  async function buildWorld() {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(130, 64), flat("#58a83e"));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.12, 40), flat("#39496b"));
    pad.position.y = 0.06;
    pad.receiveShadow = true;
    scene.add(pad);

    const props = [
      ["mountain_A_grass_trees", -24, -0.3, -50, 5.5, 0.4],
      ["mountain_B_grass_trees", 23, -0.3, -52, 6, 2.2],
      ["mountain_A_grass_trees", 3, -1.2, -70, 6, 4],
      ["mountain_B_grass_trees", -48, -0.5, -45, 6, 1],
      ["mountain_A_grass_trees", 48, -0.5, -45, 6, 3],
      ["hills_A_trees", -13, -0.2, -30, 3, 1],
      ["hills_A_trees", 15, -0.2, -31, 3.2, 3],
      ["trees_A_large", -11, 0, -13, 2.1, 0.3],
      ["trees_B_large", 11, 0, -14, 2.2, 1.7],
      ["tree_single_A", -7.4, 0, -7, 2.5, 0],
      ["tree_single_B", 7.6, 0, -6.5, 2.4, 2],
      ["tree_single_B", -13, 0, -7, 2.8, 1],
      ["tree_single_A", 13, 0, -8, 3, 4],
      ["tree_single_A", -5, 0, -19, 2.4, 2],
      ["tree_single_B", 5.5, 0, -22, 2.6, 5],
      ["rock_single_A", -4.4, 0, 0.2, 2.8, 1],
      ["rock_single_A", 5, 0, -2, 2.2, 3]
    ];
    await Promise.all(props.map(p => addProp(...p)));

    const spots = [[-22, 16, -62, 2.6], [10, 19, -66, 3.2], [30, 14, -58, 2.2], [-4, 22, -75, 2.8]];
    for (const [x, y, z, s] of spots) clouds.push(await addProp("cloud_big", x, y, z, s));
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    actors.forEach((a, i) => a && place(a, i));
    setView(view);
  }

  // Each screen frames the character so panels do not cover it.
  function setView(name) {
    view = name;
    if (!renderer) return;
    const portrait = window.innerWidth < window.innerHeight;
    target.z = portrait ? 13.5 : 10.5;
    target.y = 2.7;
    target.look = 1.55;
    target.offset = 0;
    if (portrait && name === "play" && squadSize) {
      target.z = 19;
      target.look = 1.7;
    }
    if (name === "locker") {
      if (portrait) { target.z = 15; target.look = -0.9; }
      else { target.offset = -0.22; target.z = 8.6; }
    }
  }

  function applyQuality() {
    if (!renderer) return;
    const q = REN.store.data.settings.quality;
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(Math.min(dpr, q === "low" ? 0.75 : q === "medium" ? 1.4 : 2));
    sun.castShadow = q !== "low";
    const size = q === "high" ? 2048 : 1024;
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    resize();
  }

  function bindDrag() {
    let lastX = null;
    canvas.addEventListener("pointerdown", e => { lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", e => {
      if (lastX === null) return;
      rotation += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    });
    ["pointerup", "pointercancel"].forEach(n => canvas.addEventListener(n, () => { lastX = null; }));
  }

  // Screen position of a squad slot (index 1..3), used to place name tags and invite buttons.
  function project(index, height) {
    const slot = slotAt(index);
    const v = new THREE.Vector3(slot.x, height, slot.z).project(camera);
    return { x: (v.x + 1) / 2 * window.innerWidth, y: (1 - v.y) / 2 * window.innerHeight };
  }

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const k = 1 - Math.pow(0.003, dt);
    actors.forEach(a => a && a.mixer.update(dt));
    if (actors[0]) actors[0].model.rotation.y += (rotation - actors[0].model.rotation.y) * k;
    clouds.forEach(c => { c.position.x += dt * 0.35; if (c.position.x > 45) c.position.x = -45; });

    camera.position.y += (target.y - camera.position.y) * k;
    camera.position.z += (target.z - camera.position.z) * k;
    camera.lookAt(0, target.look, 0);
    offset += (target.offset - offset) * k;
    const w = window.innerWidth, h = window.innerHeight;
    camera.setViewOffset(w, h, offset * w, 0, w, h);
    renderer.render(scene, camera);
    api.frames++;
    REN.bus.emit("frame");
  }

  async function init(element) {
    if (!window.THREE || !THREE.GLTFLoader) throw new Error("3D library failed to load. Check your connection.");
    canvas = element;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    scene.background = skyTexture();
    scene.fog = new THREE.Fog(color("#bfe6fb"), 30, 115);
    camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    camera.position.set(0, 3.5, 15);
    clock = new THREE.Clock();
    loader = new THREE.GLTFLoader();

    scene.add(new THREE.HemisphereLight(color("#cfeaff"), color("#6b8f4e"), 0.8));
    sun = new THREE.DirectionalLight(color("#fff3dc"), 1.05);
    sun.position.set(5, 9, 7);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(color("#7fc4ff"), 0.7);
    rim.position.set(-6, 4, -6);
    scene.add(rim);

    bindDrag();
    window.addEventListener("resize", resize);
    applyQuality();
    frame();
    await buildWorld();
  }

  const api = { init, loadSkin, setPlayer, setSquad, setView, applyQuality, project, frames: 0 };
  return api;
})();
