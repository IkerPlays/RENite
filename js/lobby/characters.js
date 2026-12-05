// Character factory shared by the lobby and matches.
// KayKit models (CC0) plus original RENite characters built on the same rig.
window.REN = window.REN || {};

REN.characters = (() => {
  // Weapons and props bundled inside the character files.
  const PROPS = /sword|shield|axe|wand|staff|spellbook|knife|crossbow|throwable|mug/i;
  const cache = new Map();
  const textures = new Map();
  let loader;

  const color = hex => new THREE.Color(hex).convertSRGBToLinear();
  const mat = (hex, extra) => new THREE.MeshStandardMaterial({ color: color(hex), roughness: 0.65, ...extra });
  const glow = hex => mat(hex, { emissive: color(hex), emissiveIntensity: 0.75 });

  function load(path) {
    loader = loader || new THREE.GLTFLoader();
    if (!cache.has(path)) {
      const request = new Promise((resolve, reject) => loader.load(path, resolve, undefined,
        () => reject(new Error("Could not load " + path))));
      request.catch(() => cache.delete(path));
      cache.set(path, request);
    }
    return cache.get(path);
  }

  function part(parent, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cylinder = (a, b, h, s = 16) => new THREE.CylinderGeometry(a, b, h, s);
  const ball = r => new THREE.SphereGeometry(r, 20, 16);
  const cone = (r, h, s = 4) => new THREE.ConeGeometry(r, h, s);

  function roundedBox(w, h, d, r) {
    const geometry = new THREE.BoxGeometry(w, h, d, 8, 8, 8);
    const position = geometry.attributes.position;
    const inner = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    const v = new THREE.Vector3(), core = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      core.copy(v).clamp(inner.clone().negate(), inner);
      v.sub(core).normalize().multiplyScalar(r).add(core);
      position.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  // Repaints the palette texture of a model: change(h, s, l) returns a new [h, s, l] or null.
  function repaint(model, key, change) {
    model.traverse(node => {
      if (!node.isMesh || !node.material.map) return;
      const id = key + node.material.map.uuid;
      if (!textures.has(id)) {
        const image = node.material.map.image;
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const g = canvas.getContext("2d");
        g.drawImage(image, 0, 0);
        const data = g.getImageData(0, 0, canvas.width, canvas.height);
        const c = new THREE.Color(), hsl = {};
        for (let i = 0; i < data.data.length; i += 4) {
          c.setRGB(data.data[i] / 255, data.data[i + 1] / 255, data.data[i + 2] / 255).getHSL(hsl);
          const next = change(hsl.h * 360, hsl.s, hsl.l);
          if (!next) continue;
          c.setHSL(next[0] / 360, next[1], next[2]);
          data.data.set([c.r * 255, c.g * 255, c.b * 255], i);
        }
        g.putImageData(data, 0, 0);
        const texture = new THREE.CanvasTexture(canvas);
        texture.flipY = false;
        texture.encoding = THREE.sRGBEncoding;
        textures.set(id, texture);
      }
      node.material = node.material.clone();
      node.material.map = textures.get(id);
    });
  }

  const tint = (node, key, change) => node && repaint(node, key, change);
  const hide = (model, ...names) => names.forEach(n => { const o = model.getObjectByName(n); if (o) o.visible = false; });

  const CUSTOM = {
    // Mascot: orange suit, lime visor, headset and jetpack.
    ren: {
      base: "rogue",
      build(model) {
        repaint(model, "ren", (h, s, l) => (h > 90 && h < 200 && s > 0.25 ? [20, 0.98, Math.min(0.9, l * 1.55)] : null));
        hide(model, "Rogue_Cape");
        const head = model.getObjectByName("head");
        tint(model.getObjectByName("Rogue_Head"), "ren-hair", (h, s, l) => (h < 34 && s > 0.2 && l < 0.5 ? [228, 0.5, l * 0.75] : null));
        const dark = mat("#17213f"), lime = glow("#b8ff2e"), orange = mat("#ff6a2b");
        const visor = part(head, new THREE.CylinderGeometry(0.575, 0.575, 0.23, 32, 1, true, -0.95, 1.9),
          mat("#b8ff2e", { emissive: color("#b8ff2e"), emissiveIntensity: 0.5, transparent: true, opacity: 0.82, side: THREE.DoubleSide }), 0, 0.47, 0.03);
        visor.castShadow = false;
        part(head, new THREE.TorusGeometry(0.6, 0.055, 10, 32, Math.PI), dark, 0, 0.5, -0.06).scale.y = 0.88;
        [-1, 1].forEach(side => {
          part(head, cylinder(0.19, 0.19, 0.14, 24), orange, side * 0.6, 0.46, -0.04).rotation.z = Math.PI / 2;
          part(head, cylinder(0.09, 0.09, 0.17, 20), lime, side * 0.61, 0.46, -0.04).rotation.z = Math.PI / 2;
        });
        const chest = model.getObjectByName("chest");
        part(chest, roundedBox(0.5, 0.52, 0.26, 0.08), dark, 0, 0.14, -0.42);
        [-1, 1].forEach(side => {
          part(chest, cylinder(0.12, 0.14, 0.6), orange, side * 0.3, 0.14, -0.46);
          part(chest, cylinder(0.1, 0.06, 0.14), lime, side * 0.3, -0.22, -0.46);
        });
      }
    },
    // Fox scout: violet outfit, ears and a big tail.
    kit: {
      base: "rogue",
      build(model) {
        repaint(model, "kit", (h, s, l) => {
          if (h > 90 && h < 200 && s > 0.25) return [268, 0.55, l * 1.05];
          if (h > 8 && h < 35 && l < 0.55 && s > 0.3) return [24, 0.9, l * 1.15];
          return null;
        });
        hide(model, "Rogue_Cape");
        const head = model.getObjectByName("head");
        const fur = mat("#f2842c"), cream = mat("#fff0d8"), tip = mat("#3a2218");
        [-1, 1].forEach(side => {
          const ear = new THREE.Group();
          ear.position.set(side * 0.31, 0.87, 0);
          ear.rotation.z = -side * 0.35;
          head.add(ear);
          part(ear, cone(0.2, 0.42), fur, 0, 0.14, 0).rotation.y = Math.PI / 4;
          part(ear, cone(0.11, 0.24), cream, 0, 0.1, 0.07).rotation.y = Math.PI / 4;
          part(ear, cone(0.07, 0.13), tip, 0, 0.35, 0).rotation.y = Math.PI / 4;
        });
        const hips = model.getObjectByName("hips");
        const tail = new THREE.Group();
        tail.position.set(0, 0.05, -0.24);
        tail.rotation.x = 0.55;
        hips.add(tail);
        [[0.13, 0.12], [0.2, 0.32], [0.23, 0.55], [0.19, 0.76]].forEach(([r, y]) =>
          part(tail, ball(r), fur, 0, 0, -y).scale.z = 1.35);
        part(tail, ball(0.13), cream, 0, 0, -0.96).scale.z = 1.6;
      }
    },
    // Robot: new head with a screen face, blue armor and light strips.
    volt: {
      base: "knight",
      build(model) {
        repaint(model, "volt", (h, s, l) => {
          if ((h < 15 || h > 340) && s > 0.4) return [188, 0.95, l * 1.1];
          if (h > 12 && h < 45 && s > 0.2) return [225, 0.3, l * 0.55];
          if (s < 0.25) return [220, 0.28, l * 0.82];
          return null;
        });
        hide(model, "Knight_Helmet", "Knight_Cape", "Knight_Head");
        const head = model.getObjectByName("head");
        const shell = mat("#e9f1ff", { roughness: 0.35 }), dark = mat("#0a1028", { roughness: 0.2 }), cyan = glow("#35e6ff");
        part(head, roundedBox(1.02, 0.84, 0.86, 0.24), shell, 0, 0.5, 0);
        part(head, roundedBox(0.8, 0.52, 0.1, 0.05), dark, 0, 0.49, 0.41);
        [-0.18, 0.18].forEach(x => part(head, roundedBox(0.14, 0.2, 0.04, 0.019), cyan, x, 0.53, 0.465));
        part(head, box(0.22, 0.04, 0.03), cyan, 0, 0.34, 0.465);
        [-1, 1].forEach(side => {
          part(head, cylinder(0.17, 0.17, 0.12, 24), dark, side * 0.54, 0.5, 0).rotation.z = Math.PI / 2;
          part(head, cylinder(0.07, 0.07, 0.15, 20), cyan, side * 0.55, 0.5, 0).rotation.z = Math.PI / 2;
        });
        part(head, cylinder(0.025, 0.025, 0.28, 8), dark, 0.22, 1.04, 0);
        part(head, ball(0.085), cyan, 0.22, 1.21, 0);
        part(model.getObjectByName("chest"), cylinder(0.15, 0.15, 0.08, 6), cyan, -0.14, 0.1, 0.42).rotation.x = Math.PI / 2;
      }
    }
  };

  const fileFor = id => `assets/models/characters/${CUSTOM[id] ? CUSTOM[id].base : id}.glb`;

  // The cloned body parts each get their own copy of the same skeleton. Sharing one
  // saves the CPU from computing and uploading identical bones several times per frame.
  function shareSkeletons(model) {
    const found = [];
    const same = (a, b) => a.bones.length === b.bones.length && a.bones.every((bone, i) => bone === b.bones[i] &&
      a.boneInverses[i].elements.every((v, k) => Math.abs(v - b.boneInverses[i].elements[k]) < 1e-5));
    model.traverse(node => {
      if (!node.isSkinnedMesh) return;
      const match = found.find(skeleton => same(skeleton, node.skeleton));
      if (match) node.skeleton = match;
      else found.push(node.skeleton);
    });
  }

  async function create(skinId) {
    const gltf = await load(fileFor(skinId));
    const model = THREE.SkeletonUtils.clone(gltf.scene);
    model.traverse(node => {
      if (PROPS.test(node.name)) node.visible = false;
      if (node.isMesh) { node.castShadow = true; node.frustumCulled = false; }
    });
    if (CUSTOM[skinId]) CUSTOM[skinId].build(model);
    shareSkeletons(model);

    const mixer = new THREE.AnimationMixer(model);
    const clip = name => mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name));
    let current = clip("Idle");
    let currentName = "Idle";
    current.play();

    // Cross-fades between looping animations.
    function play(name, fade = 0.18) {
      if (name === currentName) return;
      const next = clip(name);
      next.reset().setLoop(THREE.LoopRepeat).play();
      current.crossFadeTo(next, fade, false);
      current = next;
      currentName = name;
    }

    function cheer() {
      const action = clip("Cheer");
      const idle = clip("Idle");
      if (currentName !== "Idle") return;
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

    return { skinId, model, mixer, play, cheer };
  }

  return { create, load, color, fileFor };
})();
