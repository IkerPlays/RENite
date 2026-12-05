// A match: simulation, combat, storm, building, camera and synchronisation.
// One player (the host) simulates the bots; everyone simulates their own character.
window.REN = window.REN || {};

REN.match = (() => {
  const { $, attempt, toast } = REN.ui;
  const ANIMS = ["Idle", "Running_A", "Walking_Backwards", "Jump_Idle"];
  let m = null; // current match

  const v3 = () => new THREE.Vector3();
  const finite = (...n) => n.every(Number.isFinite);

  /* Storm: the same for everyone because it only depends on the seed and the clock. */

  function stormCircles(seed) {
    const rand = REN.world.random(seed ^ 0x5eed);
    const circles = [{ x: 0, z: 0, r: REN.rules.island + 20 }];
    REN.rules.storm.forEach(phase => {
      const prev = circles[circles.length - 1];
      const room = Math.max(0, Math.min(prev.r, REN.rules.island - 10) - phase.radius) * 0.75;
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * room;
      circles.push({ x: prev.x + Math.cos(a) * d, z: prev.z + Math.sin(a) * d, r: phase.radius });
    });
    return circles;
  }

  function stormAt(circles, time) {
    let t = time;
    for (let i = 0; i < REN.rules.storm.length; i++) {
      const phase = REN.rules.storm[i], from = circles[i], to = circles[i + 1];
      if (t < phase.wait) return { ...from, next: to, shrinking: false, timeLeft: phase.wait - t, dps: i ? REN.rules.storm[i - 1].dps : 1 };
      t -= phase.wait;
      if (t < phase.shrink) {
        const k = t / phase.shrink;
        return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, r: from.r + (to.r - from.r) * k,
          next: to, shrinking: true, timeLeft: phase.shrink - t, dps: phase.dps };
      }
      t -= phase.shrink;
    }
    const last = circles[circles.length - 1];
    return { ...last, next: last, shrinking: false, done: true, timeLeft: 0, dps: REN.rules.storm[REN.rules.storm.length - 1].dps };
  }

  /* Ownership */

  function hostId() {
    const humans = m.fighters.filter(f => f.kind !== "bot");
    const host = humans.find(f => f === m.self || m.peers.has(f.id));
    return host ? host.id : m.self.id;
  }
  const owns = f => f === m.self || (f.kind === "bot" && hostId() === m.self.id);
  const byId = id => m.fighters.find(f => f.id === id);
  const send = (type, data) => { if (m.net) m.net.send(type, data); };

  /* Combat */

  function tracer(from, to, color) {
    const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true }));
    m.scene.add(line);
    m.effects.push({ node: line, life: 0.09, max: 0.09 });
  }

  function spark(at, color) {
    const mesh = new THREE.Mesh(m.sparkGeometry, new THREE.MeshBasicMaterial({ color, transparent: true }));
    mesh.position.copy(at);
    m.scene.add(mesh);
    m.effects.push({ node: mesh, life: 0.18, max: 0.18 });
  }

  function volume(pos) { return Math.max(0, 1 - pos.distanceTo(m.view.pos) / 60); }

  // Closest thing along a ray: an enemy of the shooter, an obstacle or the ground.
  function trace(shooter, origin, dir, range) {
    const result = REN.world.raycast(m.world, origin, dir, range);
    let { distance, obstacle } = result, target = null;
    for (const f of m.fighters) {
      if (f === shooter || !f.alive || f.team === shooter.team) continue;
      const t = REN.world.rayCylinder(origin, dir, f.pos.x, f.pos.y, f.pos.z, 0.65, REN.fighter.HEIGHT);
      if (t < distance) { distance = t; target = f; obstacle = null; }
    }
    return { distance, target, obstacle, point: v3().copy(origin).addScaledVector(dir, distance) };
  }

  function attack(shooter, origin, dir) {
    const kind = shooter.weapon, def = REN.rules.weapons[kind];
    if (!shooter.alive || shooter.cooldown > 0 || shooter.reloading > 0 || shooter.gliding) return;
    if (!def.melee && shooter.ammo[kind] <= 0) { shooter.reload(); return; }
    shooter.cooldown = def.rate;

    if (def.melee) {
      shooter.swing();
      const hit = trace(shooter, origin, dir, def.range);
      if (hit.target) deliver(shooter, hit.target, def.damage, false, hit.point);
      else if (hit.obstacle) {
        const o = hit.obstacle;
        if (o.wall) damageWall(o.wall, def.damage * 2, true);
        else if (o.tree || o.rock) {
          shooter.wood = Math.min(300, shooter.wood + 8);
          if (shooter === m.self) REN.audio.play("chop");
          spark(hit.point, "#e8b56a");
        }
      }
      send("swing", { id: shooter.id });
      return;
    }

    shooter.ammo[kind]--;
    const muzzle = v3().copy(shooter.pos);
    muzzle.y += 1.35;
    muzzle.x += Math.sin(shooter.yaw) * 0.9;
    muzzle.z += Math.cos(shooter.yaw) * 0.9;
    const totals = new Map(), ends = [];
    const aiming = shooter === m.self && REN.input.state.aim;
    const spread = def.spread * (aiming && def.pellets === 1 ? 0.4 : 1);
    for (let i = 0; i < def.pellets; i++) {
      const d = v3().copy(dir);
      d.x += (Math.random() - 0.5) * spread * 2;
      d.y += (Math.random() - 0.5) * spread * 2;
      d.z += (Math.random() - 0.5) * spread * 2;
      d.normalize();
      const hit = trace(shooter, origin, d, def.range);
      tracer(muzzle, hit.point, def.color);
      if (i < 3) ends.push([+hit.point.x.toFixed(1), +hit.point.y.toFixed(1), +hit.point.z.toFixed(1)]);
      if (hit.target) {
        const head = hit.point.y > hit.target.pos.y + 1.55;
        const entry = totals.get(hit.target) || { damage: 0, head: false, point: hit.point };
        entry.damage += def.damage * (head ? 1.5 : 1);
        entry.head = entry.head || head;
        totals.set(hit.target, entry);
      } else if (hit.obstacle) {
        spark(hit.point, "#ffffff");
        if (hit.obstacle.wall) damageWall(hit.obstacle.wall, def.damage, true);
      }
    }
    // Bots hit softer than people, and softer still among themselves, so matches last.
    totals.forEach((e, target) => {
      const scale = shooter.kind !== "bot" ? 1 : target.kind === "bot" ? 0.25 : 0.55;
      deliver(shooter, target, e.damage * scale, e.head, e.point);
    });
    if (shooter.ammo[kind] <= 0) shooter.reload();
    REN.audio.play(kind === "scatter" || kind === "longshot" ? "boom" : "shot", volume(shooter.pos));
    send("shot", { id: shooter.id, w: kind, ends });
  }

  function deliver(by, target, amount, head, point) {
    const dealt = Math.min(amount, target.hp + target.shield);
    by.damage += dealt;
    if (by === m.self) {
      REN.hud.hit(head);
      REN.audio.play("hit");
      const p = v3().copy(point).project(m.camera);
      if (p.z < 1) REN.hud.damageNumber((p.x + 1) / 2 * window.innerWidth, (1 - p.y) / 2 * window.innerHeight, dealt, head);
    }
    if (owns(target)) apply(target, amount, by);
    else send("hit", { by: by.id, target: target.id, amount });
  }

  function apply(target, amount, by, direct) {
    if (!target.alive || m.over) return;
    target.hurt(amount, direct);
    if (target === m.view && !direct) { REN.hud.hurt(); }
    if (target.hp <= 0) {
      send("die", { id: target.id, by: by ? by.id : null });
      eliminate(target, by);
    }
  }

  function eliminate(target, by) {
    if (!target.alive) return;
    target.die();
    const mine = target === m.self || by === m.self;
    REN.hud.killFeed(by ? `${by.name} eliminated ${target.name}` : `${target.name} was lost to the storm`, mine);
    if (by) {
      by.kills++;
      if (owns(by) && by.alive) {
        // A kill refills ammo and gives back some health.
        by.hp = Math.min(100, by.hp + 25);
        by.shield = Math.min(100, by.shield + 15);
        by.wood = Math.min(300, by.wood + 20);
      }
      if (by === m.self) { REN.audio.play("kill"); REN.hud.announce("Eliminated " + target.name, 2); }
    }
    const teams = new Set(m.fighters.filter(f => f.alive).map(f => f.team));
    const myTeamAlive = teams.has(m.self.team);
    if (!myTeamAlive) finish(teams.size + 1);
    else if (teams.size === 1) finish(1);
    else if (target === m.self || target === m.view) {
      const mate = m.fighters.find(f => f.alive && f.team === m.self.team);
      if (mate) { m.view = mate; REN.hud.announce("Spectating " + mate.name, 4); }
    }
  }

  /* Chests and building */

  function openChest(f, chest) {
    if (chest.open) return;
    markChest(chest);
    send("chest", { i: m.world.chests.indexOf(chest) });
    const roll = chest.roll;
    const weapon = roll < 0.4 ? "rifle" : roll < 0.7 ? "scatter" : roll < 0.85 ? "longshot" : "rifle";
    f.give(weapon);
    const bonus = Math.floor(roll * 1000) % 2;
    if (bonus) f.shield = Math.min(100, f.shield + 50);
    else { f.hp = Math.min(100, f.hp + 40); f.shield = Math.min(100, f.shield + 25); }
    f.wood = Math.min(300, f.wood + 30);
    if (f === m.self) {
      REN.audio.play("chest");
      REN.hud.announce(`${REN.rules.weapons[weapon].name}  +  ${bonus ? "shield" : "medkit"}  +  wood`, 2.5);
    }
  }

  function markChest(chest) {
    chest.open = true;
    chest.lid.position.set(0, 0.86, -0.42);
    chest.lid.rotation.x = -1.2;
    chest.lid.material = m.world.lids.open;
  }

  // Where a new wall would go: a few steps ahead, snapped to a grid and to the nearest axis.
  function wallSpot(f) {
    const alongX = Math.abs(Math.sin(f.yaw)) > Math.abs(Math.cos(f.yaw));
    const x = Math.round((f.pos.x + Math.sin(f.yaw) * 2.6) * 2) / 2;
    const z = Math.round((f.pos.z + Math.cos(f.yaw) * 2.6) * 2) / 2;
    return { x, z, alongX };
  }

  function addWall(id, x, z, alongX) {
    if (m.walls.has(id) || m.walls.size > 150) return;
    const { width, height, depth, hp } = REN.rules.wall;
    const w = alongX ? depth : width, d = alongX ? width : depth;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), m.wallMaterial.clone());
    mesh.position.set(x, height / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), m.edgeMaterial);
    mesh.add(edges);
    m.scene.add(mesh);
    const obstacle = { type: "box", minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h: height, wall: id };
    m.world.obstacles.push(obstacle);
    m.walls.set(id, { mesh, obstacle, hp });
  }

  function damageWall(id, amount, broadcast) {
    const wall = m.walls.get(id);
    if (!wall) return;
    wall.hp -= amount;
    wall.mesh.material.opacity = 0.55 + 0.45 * Math.max(0, wall.hp / REN.rules.wall.hp);
    if (wall.hp <= 0) {
      m.scene.remove(wall.mesh);
      m.world.obstacles.splice(m.world.obstacles.indexOf(wall.obstacle), 1);
      m.walls.delete(id);
    }
    if (broadcast) send("wallhit", { id, amount });
  }

  function build() {
    const me = m.self;
    if (me.wood < REN.rules.wall.cost) return REN.hud.announce("Not enough wood. Hit trees with the pickaxe.", 2);
    const spot = wallSpot(me);
    const id = `${me.id}:${++m.wallCount}`;
    me.wood -= REN.rules.wall.cost;
    addWall(id, spot.x, spot.z, spot.alongX);
    REN.audio.play("chop");
    send("wall", { id, x: spot.x, z: spot.z, alongX: spot.alongX });
  }

  /* Network */

  function receive(type, data) {
    if (!m || !data) return;
    const f = data.id !== undefined ? byId(data.id) : null;
    if (type === "s" && Array.isArray(data)) return data.forEach(applyState);
    if (type === "hit") {
      const target = byId(data.target), by = byId(data.by);
      if (target && by && owns(target) && finite(data.amount)) apply(target, Math.max(0, Math.min(150, data.amount)), by);
    } else if (type === "die" && f && !owns(f)) eliminate(f, byId(data.by) || null);
    else if (type === "shot" && f && Array.isArray(data.ends)) {
      const def = REN.rules.weapons[data.w];
      if (!def) return;
      const from = v3().copy(f.pos); from.y += 1.35;
      data.ends.slice(0, 3).forEach(e => { if (finite(...e)) tracer(from, new THREE.Vector3(...e), def.color); });
      REN.audio.play("shot", volume(f.pos));
    } else if (type === "swing" && f) f.swing();
    else if (type === "chest") { const c = m.world.chests[data.i]; if (c && !c.open) markChest(c); }
    else if (type === "wall" && typeof data.id === "string" && finite(data.x, data.z)) addWall(data.id, data.x, data.z, !!data.alongX);
    else if (type === "wallhit" && finite(data.amount)) damageWall(data.id, data.amount);
    else if (type === "chat" && f && typeof data.text === "string") REN.hud.chat(f.name, data.text.slice(0, 120));
  }

  function packState(f) {
    return [f.id, +f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2), +f.yaw.toFixed(2),
      ANIMS.indexOf(f.anim), f.weapon, Math.ceil(f.hp), Math.ceil(f.shield), f.gliding ? 1 : 0];
  }

  function applyState(s) {
    if (!Array.isArray(s)) return;
    const [id, x, y, z, yaw, anim, weapon, hp, shield, gliding] = s;
    const f = byId(id);
    if (!f || owns(f) || !f.alive || !finite(x, y, z, yaw, hp, shield)) return;
    if (!f.goal) { f.goal = v3(); f.pos.set(x, y, z); }
    f.goal.set(x, y, z);
    f.yaw = yaw;
    f.anim = ANIMS[anim] || "Idle";
    if (REN.rules.weapons[weapon]) { f.weapons = [weapon]; f.slot = 0; f.ammo[weapon] = REN.rules.weapons[weapon].mag || 0; }
    f.hp = hp;
    f.shield = shield;
    f.gliding = !!gliding;
  }

  /* Player */

  function controlSelf(dt) {
    const me = m.self, input = REN.input, state = input.state;
    m.yaw -= state.lookX * 0.0024;
    m.pitch = Math.max(-1.2, Math.min(0.9, m.pitch - state.lookY * 0.0022));
    if (!me.alive || m.over) return;
    me.yaw = m.yaw;
    me.pitch = m.pitch;
    let fwd = (input.held("forward") ? 1 : 0) - (input.held("back") ? 1 : 0) - state.stick.y;
    let side = (input.held("right") ? 1 : 0) - (input.held("left") ? 1 : 0) + state.stick.x;
    const wish = m.wish.set(Math.sin(m.yaw) * fwd - Math.cos(m.yaw) * side, 0, Math.cos(m.yaw) * fwd + Math.sin(m.yaw) * side);
    if (wish.lengthSq() > 1) wish.normalize();
    const speed = input.held("crouch") ? 3.4 : state.aim ? 4.6 : 7.6;
    me.step(m.world, dt, wish, speed, input.pressed("jump") || input.held("jump"));

    for (let i = 0; i < 4; i++) if (input.raw("Digit" + (i + 1))) me.equip(i);
    const wheel = input.raw("WheelDown") ? 1 : input.raw("WheelUp") ? -1 : input.pressed("swap") ? 1 : 0;
    if (wheel) me.equip((me.slot + wheel + me.weapons.length) % me.weapons.length);
    if (input.pressed("reload")) me.reload();
    if (input.pressed("build")) {
      if (input.touch) build();
      else { m.building = !m.building; if (m.building) REN.hud.announce("Build mode: click to place a wall", 2); }
    }

    const chest = m.world.chests.find(c => !c.open && Math.hypot(c.x - me.pos.x, c.z - me.pos.z) < 2.4 && me.pos.y < 1.5);
    REN.hud.prompt(me.gliding ? "Steer your landing" : chest ? (input.touch ? "Tap Use to open the chest" : "Press E to open the chest") : "");
    if (chest && input.pressed("interact")) openChest(me, chest);

    m.ghost.visible = m.building;
    if (m.building) {
      const spot = wallSpot(me);
      m.ghost.position.set(spot.x, REN.rules.wall.height / 2, spot.z);
      m.ghost.rotation.y = spot.alongX ? Math.PI / 2 : 0;
      if (input.raw("Fire")) build();
    } else if (state.fire) {
      // Shoot at whatever is under the crosshair.
      const aimDir = v3();
      m.camera.getWorldDirection(aimDir);
      const start = v3().copy(m.camera.position).addScaledVector(aimDir, m.camera.position.distanceTo(me.pos) * 0.9);
      const range = REN.rules.weapons[me.weapon].melee ? 6 : 150;
      const point = trace(me, start, aimDir, range).point;
      const eye = v3().copy(me.pos); eye.y += 1.7;
      attack(me, eye, point.sub(eye).normalize());
    }
  }

  function placeCamera(dt) {
    const f = m.view;
    if (f !== m.self) { m.yaw += Math.atan2(Math.sin(f.yaw - m.yaw), Math.cos(f.yaw - m.yaw)) * Math.min(1, dt * 4); m.pitch = -0.15; }
    const aiming = REN.input.state.aim && f === m.self && f.alive;
    const scoped = aiming && f.weapon === "longshot";
    const portrait = window.innerWidth < window.innerHeight;
    const wanted = !f.alive ? 9 : aiming ? 3.2 : f.gliding ? 8.5 : portrait ? 7.5 : 5.8;
    m.distance += (wanted - m.distance) * Math.min(1, dt * 10);
    const fov = scoped ? 22 : aiming ? 48 : portrait ? 74 : 62;
    const forward = v3().set(Math.sin(m.yaw) * Math.cos(m.pitch), Math.sin(m.pitch), Math.cos(m.yaw) * Math.cos(m.pitch));
    const pivot = v3().copy(f.pos);
    pivot.y += 2.45;
    pivot.x -= Math.cos(m.yaw) * 0.95;
    pivot.z += Math.sin(m.yaw) * 0.95;
    const back = v3().copy(forward).negate();
    const blocked = REN.world.raycast(m.world, pivot, back, m.distance).distance;
    m.camera.position.copy(pivot).addScaledVector(back, Math.max(0.6, blocked - 0.25));
    m.camera.position.y = Math.max(0.35, m.camera.position.y);
    m.camera.lookAt(v3().copy(m.camera.position).add(forward));
    const aspect = window.innerWidth / window.innerHeight;
    if (Math.abs(m.camera.fov - fov) > 0.05 || m.camera.aspect !== aspect) {
      m.camera.fov += (fov - m.camera.fov) * Math.min(1, dt * 12);
      m.camera.aspect = aspect;
      m.camera.updateProjectionMatrix();
    }
    m.sun.position.set(f.pos.x + 18, 34, f.pos.z + 12);
    m.sun.target.position.copy(f.pos);
  }

  /* Loop */

  function tick(dt) {
    m.time += dt;
    m.storm = stormAt(m.circles, m.time);
    m.stormWall.position.set(m.storm.x, 0, m.storm.z);
    m.stormWall.scale.set(Math.max(0.01, m.storm.r), 1, Math.max(0.01, m.storm.r));

    controlSelf(dt);
    m.stormTick += dt;
    const damageNow = m.stormTick >= 1;
    if (damageNow) m.stormTick = 0;
    const outside = f => Math.hypot(f.pos.x - m.storm.x, f.pos.z - m.storm.z) > m.storm.r;

    for (const f of m.fighters) {
      if (owns(f)) {
        if (f.kind === "bot" && !m.over) REN.bots.update(m, f, dt);
        if (f === m.self && (m.over || !f.alive) && f.alive) f.step(m.world, dt, m.wish.set(0, 0, 0), 0, false);
        if (damageNow && f.alive && outside(f)) apply(f, m.storm.dps, null, true);
      } else if (f.goal && f.alive) f.pos.lerp(f.goal, Math.min(1, dt * 12));
      f.update(dt);
    }
    m.inStorm = outside(m.view);

    if (m.net) {
      m.netTick += dt;
      if (m.netTick >= 0.1) {
        m.netTick = 0;
        const mine = m.fighters.filter(f => f.alive && owns(f)).map(packState);
        if (mine.length && m.peers.size > 1) send("s", mine);
      }
      // Players who disconnected are removed by the host.
      if (m.time > 12 && damageNow && hostId() === m.self.id) {
        m.fighters.filter(f => f.kind !== "bot" && f !== m.self && f.alive && !m.peers.has(f.id))
          .forEach(f => { send("die", { id: f.id, by: null }); eliminate(f, null); });
      }
    }

    for (let i = m.effects.length - 1; i >= 0; i--) {
      const e = m.effects[i];
      e.life -= dt;
      e.node.material.opacity = Math.max(0, e.life / e.max);
      if (e.life <= 0) {
        m.scene.remove(e.node);
        e.node.material.dispose();
        if (e.node.geometry !== m.sparkGeometry) e.node.geometry.dispose();
        m.effects.splice(i, 1);
      }
    }
    m.world.lids.closed.emissiveIntensity = 0.4 + Math.sin(m.time * 4) * 0.25;

    placeCamera(dt);
    cull();
    placeTags();
    REN.hud.update(m);
    m.mapTick -= dt;
    if (m.mapTick <= 0) { m.mapTick = 0.15; REN.hud.minimap(m); }
    REN.input.endFrame();
  }

  const frustum = new THREE.Frustum(), screen = new THREE.Matrix4(), bounds = new THREE.Sphere(new THREE.Vector3(), 3.5);

  // Fighters outside the view are not drawn, and distant ones animate less often.
  function cull() {
    m.camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(screen.multiplyMatrices(m.camera.projectionMatrix, m.camera.matrixWorldInverse));
    for (const f of m.fighters) {
      bounds.center.copy(f.pos).y += 1.2;
      const distance = f.pos.distanceTo(m.camera.position);
      const seen = f === m.view || frustum.intersectsSphere(bounds);
      f.model.visible = seen && distance < 170;
      f.detail = !f.model.visible ? 8 : distance > 70 ? 4 : distance > 35 ? 2 : 1;
      f.shadow(distance < 30);
    }
  }

  function placeTags() {
    m.tags.forEach(({ fighter, node }) => {
      const p = v3().copy(fighter.pos);
      p.y += 3.1;
      p.project(m.camera);
      const show = fighter.alive && fighter !== m.view && p.z < 1;
      node.hidden = !show;
      if (show) node.style.transform = `translate(${(p.x + 1) / 2 * window.innerWidth}px, ${(1 - p.y) / 2 * window.innerHeight}px) translate(-50%, -100%)`;
    });
  }

  // Bots can wait; real people connected to the same match cannot.
  function othersPlaying() {
    return !!m.net && m.fighters.some(f => f.kind !== "bot" && f !== m.self && (m.peers.has(f.id) || m.time < 10));
  }

  function loop(now = performance.now()) {
    if (!m) return;
    m.frame = requestAnimationFrame(loop);
    // Pausing stops the world unless other people are playing in it.
    const frozen = m.paused && !othersPlaying();
    if (m.paused) $("pause-note").textContent = frozen ? "The match is paused." : "Other players are in this match, so it keeps running.";
    // Menus and unfocused windows do not need a full frame rate.
    let fps = REN.perf.limit();
    if (frozen) fps = 5;
    else if (m.paused || !$("results").hidden || !document.hasFocus()) fps = 20;
    if (!m.due(now, fps)) return;
    let dt = Math.min(m.clock.getDelta(), 0.1);
    // Long frames are split so nobody walks through walls on slow devices.
    if (!frozen) while (dt > 0.001 && m) { const step = Math.min(dt, 0.034); tick(step); dt -= step; }
    if (m) draw(now, fps);
  }

  function draw(now, fps) {
    const renderer = REN.scene.renderer;
    // Resizing clears the canvas, so it has to happen before drawing.
    if ((fps >= 30 || !fps) && REN.perf.adapt(now, fps)) REN.scene.resize();
    if (m.drawn++ % REN.perf.preset().shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    renderer.render(m.scene, m.camera);
    REN.perf.frames++;
  }

  // Frees the GPU memory of a finished match.
  function dispose(match) {
    match.scene.traverse(node => {
      if (node.geometry) node.geometry.dispose();
      if (node.skeleton && node.skeleton.dispose) node.skeleton.dispose();
    });
    if (match.sun.shadow.map) match.sun.shadow.map.dispose();
  }

  /* Start and end */

  // Hands the browser a frame, so the page does not freeze while a match loads.
  const breathe = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));

  async function start(setup) {
    if (m) leave();
    $("menu").hidden = true;
    $("matchload").hidden = false;
    try {
      const scene = new THREE.Scene();
      const { color } = REN.characters;
      scene.background = color("#8fd3ff");
      scene.fog = new THREE.Fog(color("#bfe6fb"), 60, 230);
      scene.add(new THREE.HemisphereLight(color("#d6edff"), color("#6b8f4e"), 0.85));
      const sun = new THREE.DirectionalLight(color("#fff3dc"), 1.0);
      const quality = REN.perf.preset();
      sun.castShadow = quality.shadows;
      sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
      Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 90 });
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
      scene.add(sun, sun.target);

      await breathe();
      const world = await REN.world.create(setup.seed);
      scene.add(world.group);
      await breathe();

      const stormWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60, 72, 1, true),
        new THREE.MeshBasicMaterial({ color: color("#8b2be2"), transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      scene.add(stormWall);

      const fighters = await Promise.all(setup.roster.map(info => REN.fighter.create({
        id: String(info.id), name: String(info.name).slice(0, 20), skin: REN.getSkin(info.skin).id,
        team: info.team, kind: info.kind === "bot" ? "bot" : "human"
      })));
      const self = fighters.find(f => f.id === setup.selfId);
      // Everyone drops from the sky. Team mates start together.
      const rand = REN.world.random(setup.seed ^ 0xd409);
      const drops = new Map();
      // Teams are spread around the island so nobody is shot the moment they land.
      const teams = new Set(fighters.map(f => f.team)).size;
      const turn = rand() * Math.PI * 2;
      fighters.forEach((f, i) => {
        if (!drops.has(f.team)) {
          const a = turn + drops.size / teams * Math.PI * 2;
          const d = drops.size % 3 === 2 ? 28 + rand() * 12 : 58 + rand() * 24;
          drops.set(f.team, { x: Math.cos(a) * d, z: Math.sin(a) * d, n: 0 });
        }
        const drop = drops.get(f.team);
        f.pos.set(drop.x + drop.n * 2.2, 26 + (i % 5), drop.z);
        drop.n++;
        f.yaw = Math.atan2(-f.pos.x, -f.pos.z);
        f.model.rotation.y = f.yaw;
        scene.add(f.model);
      });

      const wallMaterial = new THREE.MeshStandardMaterial({ color: color("#c98f4e"), roughness: 0.9, transparent: true });
      const ghost = new THREE.Mesh(new THREE.BoxGeometry(REN.rules.wall.width, REN.rules.wall.height, REN.rules.wall.depth),
        new THREE.MeshBasicMaterial({ color: "#3fd5ff", transparent: true, opacity: 0.35, depthWrite: false }));
      ghost.visible = false;
      scene.add(ghost);

      REN.hud.reset();
      m = {
        setup, scene, world, fighters, self, view: self, sun, stormWall, ghost, wallMaterial,
        edgeMaterial: new THREE.LineBasicMaterial({ color: "#5a3a1c" }),
        sparkGeometry: new THREE.SphereGeometry(0.14, 6, 5),
        camera: new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 600),
        clock: new THREE.Clock(), time: 0, yaw: self.yaw, pitch: -0.3, distance: 8, wish: v3(),
        circles: stormCircles(setup.seed), storm: null, stormTick: 0, netTick: 0, mapTick: 0,
        due: REN.perf.limiter(), drawn: 0, effects: [], walls: new Map(), wallCount: 0, peers: new Set([self.id]), net: null,
        building: false, paused: false, over: false, attack, openChest, tags: []
      };
      m.storm = stormAt(m.circles, 0);
      m.tags = fighters.filter(f => f !== self && f.team === self.team).map(f => {
        const node = REN.ui.el("div", "nametag", f.name);
        $("team-tags").append(node);
        return { fighter: f, node };
      });

      if (setup.online && REN.live.enabled) {
        const current = m;
        m.net = REN.live.channel("match:" + setup.id, {
          key: self.id, meta: { name: self.name },
          onMessage: receive,
          onPeers: list => { current.peers = new Set([self.id, ...list.map(p => p.id)]); }
        });
      }

      await breathe();
      // Without this, shaders compile during the first seconds of play and the game stutters.
      m.camera.position.set(self.pos.x, self.pos.y + 4, self.pos.z - 8);
      m.camera.lookAt(self.pos);
      REN.scene.renderer.compile(scene, m.camera);
      REN.scene.pause();
      REN.perf.resetScale();
      REN.scene.resize();
      $("matchload").hidden = true;
      $("hud").hidden = false;
      $("pause").hidden = true;
      $("results").hidden = true;
      $("touch").hidden = !REN.input.touch;
      REN.input.attach({ pause: () => pause(!m.paused), unlock: () => { if (!m.over && $("match-chat").hidden) pause(true); }, chat: openChat });
      REN.input.lock();
      REN.hud.announce(setup.mode === "solo" ? "Last one standing wins" : "Last team standing wins", 4);
      loop();
    } catch (err) {
      leave();
      throw err;
    }
  }

  function pause(value) {
    if (!m || m.over) return;
    m.paused = value;
    $("pause").hidden = !value;
    if (value) { if (document.pointerLockElement) document.exitPointerLock(); }
    else {
      REN.input.endFrame(); // forget what was pressed while the menu was open
      REN.input.lock();
    }
  }

  function openChat() {
    const form = $("match-chat");
    form.hidden = false;
    $("match-input").value = "";
    $("match-input").focus();
  }

  function closeChat() {
    $("match-chat").hidden = true;
    $("match-input").blur();
    if (m && !m.over) REN.input.lock();
  }

  async function finish(placement) {
    if (m.over) return;
    m.over = true;
    m.building = false;
    m.ghost.visible = false;
    const won = placement === 1;
    if (won) {
      m.fighters.filter(f => f.alive && f.team === m.self.team).forEach(f => f.cheer());
      REN.audio.play("win");
    }
    const result = {
      placement, teams: new Set(m.fighters.map(f => f.team)).size,
      kills: m.self.kills, damage: Math.round(m.self.damage), seconds: Math.round(m.time)
    };
    const current = m;
    const before = REN.accounts.profile.xp || 0;
    let reward = null, problem = "";
    try { reward = await REN.accounts.recordMatch(result); }
    catch (err) { console.warn(err); problem = "Progress could not be saved: " + err.message; }
    setTimeout(() => {
      if (m !== current) return;
      if (document.pointerLockElement) document.exitPointerLock();
      REN.hud.prompt("");
      $("pause").hidden = true;
      $("touch").hidden = true;
      $("results").hidden = false;
      $("result-title").textContent = won ? "Victory" : "#" + placement;
      $("results").classList.toggle("is-win", won);
      $("result-sub").textContent = won ? "Last one standing" : `of ${result.teams} ${m.setup.mode === "solo" ? "players" : "teams"}`;
      $("result-kills").textContent = result.kills;
      $("result-damage").textContent = result.damage;
      $("result-time").textContent = Math.floor(result.seconds / 60) + ":" + String(result.seconds % 60).padStart(2, "0");
      $("result-reward").textContent = reward ? `+${reward.xp} XP    +${reward.coins} coins` : problem;
      const level = REN.rules.level(before + (reward ? reward.xp : 0));
      const up = level.level > REN.rules.level(before).level;
      $("result-level").textContent = (up ? "Level up! " : "") + "Level " + level.level;
      $("result-fill").style.width = "0%";
      requestAnimationFrame(() => requestAnimationFrame(() => { $("result-fill").style.width = level.into / level.need * 100 + "%"; }));
    }, won ? 3200 : 1800);
  }

  function leave() {
    if (m) {
      cancelAnimationFrame(m.frame);
      if (m.net) {
        if (m.self.alive && !m.over) m.net.send("die", { id: m.self.id, by: null });
        const net = m.net;
        setTimeout(net.leave, 300);
      }
      dispose(m);
      m = null;
      REN.perf.resetScale();
    }
    REN.input.detach();
    ["hud", "pause", "results", "matchload", "touch"].forEach(id => { $(id).hidden = true; });
    $("menu").hidden = false;
    REN.scene.resume();
    REN.menu.show("play");
  }

  function init() {
    $("resume-btn").addEventListener("click", () => pause(false));
    $("quit-btn").addEventListener("click", leave);
    $("lobby-btn").addEventListener("click", leave);
    $("again-btn").addEventListener("click", () => { leave(); REN.lobbyUI.play(); });
    $("match-chat").addEventListener("submit", e => {
      e.preventDefault();
      const text = $("match-input").value.trim().slice(0, 120);
      if (text && m) { REN.hud.chat(m.self.name, text); send("chat", { id: m.self.id, text }); }
      closeChat();
    });
    $("match-input").addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); closeChat(); } });
  }

  return { init, start, leave, get current() { return m; } };
})();
