// The island: terrain, villages, forests, loot chests and everything that blocks movement or bullets.
window.REN = window.REN || {};

REN.world = (() => {
  // Small seeded random generator so every player builds the same island.
  function random(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const VILLAGES = [
    { name: "Castle Cliffs", buildings: ["castle", "tower_A", "home_A", "barracks"] },
    { name: "Market Square", buildings: ["market", "tavern", "home_A", "home_B", "well"] },
    { name: "Sawmill Woods", buildings: ["lumbermill", "home_B", "home_A", "watermill"] },
    { name: "Chapel Hill", buildings: ["church", "home_A", "home_B", "well"] },
    { name: "Forge Town", buildings: ["blacksmith", "tower_A", "windmill", "home_B"] }
  ];
  // Footprint of each building in world units.
  const SIZE = { castle: 15, tower_A: 5, barracks: 9, market: 8, tavern: 8, home_A: 5.5, home_B: 6.5, well: 2.6,
    lumbermill: 8, watermill: 7.5, church: 7.5, blacksmith: 8, windmill: 6.5 };

  async function create(seed) {
    const rand = random(seed);
    const { color, load } = REN.characters;
    const group = new THREE.Group();
    const obstacles = [];
    const chests = [];
    const places = [];
    const flat = (hex, extra) => new THREE.MeshLambertMaterial({ color: color(hex), ...extra });
    const R = REN.rules.island;
    const scenery = REN.batch.create();

    const disc = (radius, hex, y, inner = 0) => {
      const shape = inner ? new THREE.RingGeometry(inner, radius, 72) : new THREE.CircleGeometry(radius, 72);
      const mesh = new THREE.Mesh(shape, flat(hex));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = y;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    // Rings, so the GPU does not shade water and sand hidden under the grass.
    disc(600, "#1f7fd0", -0.35, R + 5);
    disc(R + 7, "#e8d391", -0.05, R - 1);
    disc(R + 1, "#5cae41", 0);

    const names = new Set(Object.keys(SIZE).concat(["tree_single_A", "tree_single_B", "rock_single_A",
      "mountain_A_grass_trees", "mountain_B_grass_trees", "cloud_big"]));
    const models = {};
    await Promise.all([...names].map(async n => { models[n] = (await load(`assets/models/world/${n}.glb`)).scene; }));

    function put(name, x, z, scale, turn, y = 0, cast = true) {
      const mesh = models[name].clone(true);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(scale);
      mesh.rotation.y = turn;
      scenery.add(mesh, cast);
      return mesh;
    }

    const free = (x, z, r) => obstacles.every(o => o.type === "box"
      ? x + r < o.minX || x - r > o.maxX || z + r < o.minZ || z - r > o.maxZ
      : Math.hypot(x - o.x, z - o.z) > r + o.r);

    function building(name, x, z) {
      const turn = Math.floor(rand() * 4) * Math.PI / 2;
      const raw = new THREE.Box3().setFromObject(models[name]);
      const size = raw.getSize(new THREE.Vector3());
      const scale = SIZE[name] / Math.max(size.x, size.z);
      const mesh = put(name, x, z, scale, turn);
      const box = new THREE.Box3().setFromObject(mesh);
      // Slightly tighter than the visual bounds, so roofs overhang.
      obstacles.push({ type: "box", minX: box.min.x + 0.35, maxX: box.max.x - 0.35, minZ: box.min.z + 0.35, maxZ: box.max.z - 0.35, h: box.max.y * 0.92 });
    }

    const wood = flat("#a0632c"), gold = flat("#fff3b0");
    const lidShape = new THREE.BoxGeometry(1.16, 0.28, 0.8);
    const lids = {
      closed: flat("#ffc531", { emissive: color("#ffae00"), emissiveIntensity: 0.55 }),
      open: flat("#ffc531")
    };
    const bodyShape = new THREE.BoxGeometry(1.1, 0.6, 0.75), lockShape = new THREE.BoxGeometry(0.18, 0.24, 0.1);

    function chest(x, z) {
      const turn = rand() * Math.PI * 2;
      const base = new THREE.Group();
      const body = new THREE.Mesh(bodyShape, wood);
      body.position.y = 0.3;
      const lock = new THREE.Mesh(lockShape, gold);
      lock.position.set(0, 0.55, 0.42);
      base.add(body, lock);
      const mesh = new THREE.Group();
      const lid = new THREE.Mesh(lidShape, lids.closed);
      lid.position.y = 0.74;
      lid.castShadow = true;
      mesh.add(lid);
      [base, mesh].forEach(g => { g.position.set(x, 0, z); g.rotation.y = turn; });
      scenery.add(base);
      group.add(mesh);
      chests.push({ x, z, mesh, lid, open: false, roll: rand() });
    }

    function spot(cx, cz, spread, r) {
      for (let i = 0; i < 40; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * spread;
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (Math.hypot(x, z) < R - 3 && free(x, z, r)) return { x, z };
      }
      return null;
    }

    const base = rand() * Math.PI * 2;
    VILLAGES.forEach((village, i) => {
      const a = base + i / (VILLAGES.length - 1) * Math.PI * 2;
      const d = i === VILLAGES.length - 1 ? 0 : 55 + rand() * 12;
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      places.push({ name: village.name, x: cx, z: cz });
      disc(17, "#b99a6b", 0.01 + i * 0.001).position.set(cx, 0.012 + i * 0.001, cz);
      village.buildings.forEach((name, k) => {
        const turn = k / village.buildings.length * Math.PI * 2 + rand() * 0.4;
        const ring = k === 0 && name === "castle" ? 0 : 11;
        building(name, cx + Math.cos(turn) * ring + (rand() - 0.5) * 2, cz + Math.sin(turn) * ring + (rand() - 0.5) * 2);
      });
      for (let k = 0; k < 5; k++) { const p = spot(cx, cz, 17, 1.3); if (p) chest(p.x, p.z); }
    });
    for (let k = 0; k < 14; k++) { const p = spot(0, 0, R - 8, 2); if (p) chest(p.x, p.z); }

    const nearVillage = (x, z) => places.some(p => Math.hypot(x - p.x, z - p.z) < 18);
    for (let k = 0; k < 170; k++) {
      const p = spot(0, 0, R - 2, 1.6);
      if (!p || nearVillage(p.x, p.z)) continue;
      const s = 3.8 + rand() * 1.8;
      put(rand() < 0.5 ? "tree_single_A" : "tree_single_B", p.x, p.z, s, rand() * 6);
      obstacles.push({ type: "cyl", x: p.x, z: p.z, r: 0.55, h: s * 1.15, tree: true });
    }
    for (let k = 0; k < 35; k++) {
      const p = spot(0, 0, R - 4, 2);
      if (!p) continue;
      const s = 6 + rand() * 7;
      put("rock_single_A", p.x, p.z, s, rand() * 6);
      obstacles.push({ type: "cyl", x: p.x, z: p.z, r: s * 0.13, h: s * 0.07, rock: true });
    }

    // Scenery far out at sea.
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2 + rand() * 0.3, d = R + 55 + rand() * 40;
      put(k % 2 ? "mountain_A_grass_trees" : "mountain_B_grass_trees", Math.cos(a) * d, Math.sin(a) * d, 9 + rand() * 7, rand() * 6, -1, false);
    }
    for (let k = 0; k < 12; k++) {
      put("cloud_big", (rand() - 0.5) * 260, (rand() - 0.5) * 260, 2.5 + rand() * 2, rand(), 38 + rand() * 14, false);
    }

    scenery.build(group);
    return { group, obstacles, chests, places, lids, rand };
  }

  /* Geometry queries */

  // Pushes a circle out of every obstacle. Returns the height of the ground under it.
  function collide(world, pos, radius) {
    let ground = 0;
    for (const o of world.obstacles) {
      if (o.type === "box") {
        const nx = Math.max(o.minX, Math.min(pos.x, o.maxX)), nz = Math.max(o.minZ, Math.min(pos.z, o.maxZ));
        let dx = pos.x - nx, dz = pos.z - nz;
        const d = Math.hypot(dx, dz);
        if (d >= radius) continue;
        if (pos.y >= o.h - 0.4) { ground = Math.max(ground, o.h); continue; }
        if (d > 0.0001) {
          pos.x = nx + dx / d * radius;
          pos.z = nz + dz / d * radius;
        } else {
          const sides = [pos.x - o.minX, o.maxX - pos.x, pos.z - o.minZ, o.maxZ - pos.z];
          const i = sides.indexOf(Math.min(...sides));
          if (i === 0) pos.x = o.minX - radius;
          if (i === 1) pos.x = o.maxX + radius;
          if (i === 2) pos.z = o.minZ - radius;
          if (i === 3) pos.z = o.maxZ + radius;
        }
      } else {
        const dx = pos.x - o.x, dz = pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + radius;
        if (d >= min || d < 0.0001) continue;
        if (pos.y >= o.h - 0.4) { ground = Math.max(ground, o.h); continue; }
        pos.x = o.x + dx / d * min;
        pos.z = o.z + dz / d * min;
      }
    }
    const edge = Math.hypot(pos.x, pos.z);
    const limit = REN.rules.island + 4;
    if (edge > limit) { pos.x *= limit / edge; pos.z *= limit / edge; }
    return ground;
  }

  // Distance along a ray (origin o, unit direction d) to an obstacle, or Infinity.
  function rayHit(ob, o, d) {
    if (ob.type === "box") {
      let near = 0, far = Infinity;
      for (const [p, v, lo, hi] of [[o.x, d.x, ob.minX, ob.maxX], [o.y, d.y, -1, ob.h], [o.z, d.z, ob.minZ, ob.maxZ]]) {
        if (Math.abs(v) < 1e-8) { if (p < lo || p > hi) return Infinity; continue; }
        const a = (lo - p) / v, b = (hi - p) / v;
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
        if (near > far) return Infinity;
      }
      return near;
    }
    return rayCylinder(o, d, ob.x, 0, ob.z, ob.r, ob.h);
  }

  function rayCylinder(o, d, x, y, z, r, h) {
    const px = o.x - x, pz = o.z - z;
    const a = d.x * d.x + d.z * d.z;
    if (a < 1e-8) return Infinity;
    const b = 2 * (px * d.x + pz * d.z), c = px * px + pz * pz - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return Infinity;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0) return Infinity;
    const hy = o.y + d.y * t;
    return hy >= y && hy <= y + h ? t : Infinity;
  }

  // First thing a ray hits among the ground and the obstacles.
  function raycast(world, o, d, max) {
    let best = max, hit = null;
    if (d.y < -1e-4) { const t = -o.y / d.y; if (t > 0 && t < best) best = t; }
    for (const ob of world.obstacles) {
      const t = rayHit(ob, o, d);
      if (t < best) { best = t; hit = ob; }
    }
    return { distance: best, obstacle: hit };
  }

  return { create, collide, raycast, rayCylinder, random };
})();
