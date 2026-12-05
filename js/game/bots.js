// Bot brain. Only the host of a match runs it.
window.REN = window.REN || {};

REN.bots = (() => {
  const brains = new WeakMap();
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), eye = new THREE.Vector3();

  function brain(bot) {
    if (!brains.has(bot)) brains.set(bot, {
      skill: 0.35 + Math.random() * 0.5, think: Math.random(), target: null, seen: 0, goal: null,
      strafe: 1, strafeTime: 0, avoid: 0, avoidTime: 0, last: new THREE.Vector3(), stuck: 0, jump: false
    });
    return brains.get(bot);
  }

  function visible(match, a, b) {
    eye.copy(a.pos).y += 1.8;
    tmp.copy(b.pos).y += 1.4;
    dir.subVectors(tmp, eye);
    const distance = dir.length();
    dir.normalize();
    return REN.world.raycast(match.world, eye, dir, distance).distance >= distance - 0.3;
  }

  function decide(match, bot, b) {
    // Look for the closest enemy in sight.
    // They notice less during the first minute, while everyone is still gearing up.
    let best = null, bestD = bot.weapon === "pickaxe" ? 10 : match.time < 60 ? 15 : 34;
    for (const other of match.fighters) {
      if (!other.alive || other.team === bot.team || other.gliding) continue;
      const d = bot.pos.distanceTo(other.pos);
      // Early on, bots mostly leave each other alone unless they bump into one another.
      if (other.kind === "bot" && other !== b.target && match.time < 60 && d > 8) continue;
      if (d < bestD && (other === b.target || visible(match, bot, other))) { best = other; bestD = d; }
    }
    if (best && !visible(match, bot, best)) best = null;
    if (best !== b.target) { b.target = best; b.seen = 0; }

    const storm = match.storm;
    const outside = Math.hypot(bot.pos.x - storm.next.x, bot.pos.z - storm.next.z) > storm.next.r * 0.85;
    if (outside && (storm.shrinking || storm.timeLeft < 20)) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * storm.next.r * 0.5;
      if (!b.goal || b.goal.kind !== "storm") b.goal = { x: storm.next.x + Math.cos(a) * r, z: storm.next.z + Math.sin(a) * r, kind: "storm" };
      return;
    }
    // Team mates stay close to the first human of their team.
    const leader = match.fighters.find(f => f.team === bot.team && f.kind !== "bot" && f.alive);
    if (leader && bot.pos.distanceTo(leader.pos) > 14) {
      b.goal = { x: leader.pos.x, z: leader.pos.z, kind: "follow" };
      return;
    }
    const arrived = b.goal && Math.hypot(b.goal.x - bot.pos.x, b.goal.z - bot.pos.z) < 2.2;
    if (b.goal && !arrived && !(b.goal.chest && b.goal.chest.open)) return;
    let chest = null, near = bot.weapons.length < 3 ? 70 : 30;
    for (const c of match.world.chests) {
      const d = Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z);
      if (!c.open && d < near) { chest = c; near = d; }
    }
    if (chest) b.goal = { x: chest.x, z: chest.z, chest, kind: "loot" };
    else {
      const a = Math.random() * Math.PI * 2, r = Math.random() * Math.max(4, storm.r * 0.7);
      b.goal = { x: storm.x + Math.cos(a) * r, z: storm.z + Math.sin(a) * r, kind: "roam" };
    }
  }

  const wish = new THREE.Vector3();

  function update(match, bot, dt) {
    if (!bot.alive) return;
    const b = brain(bot);
    b.think -= dt;
    if (b.think <= 0) { b.think = 0.35 + Math.random() * 0.2; decide(match, bot, b); }
    wish.set(0, 0, 0);
    let speed = 7;

    // Best gun for the distance.
    const target = b.target && b.target.alive ? b.target : null;
    if (target) {
      const d = bot.pos.distanceTo(target.pos);
      const order = d < 9 ? ["scatter", "rifle", "blaster", "longshot"] : d > 35 ? ["longshot", "rifle", "blaster", "scatter"] : ["rifle", "blaster", "scatter", "longshot"];
      const pick = order.find(w => bot.weapons.includes(w));
      if (pick) bot.equip(bot.weapons.indexOf(pick));
    }

    if (target) {
      b.seen += dt;
      const dx = target.pos.x - bot.pos.x, dz = target.pos.z - bot.pos.z, d = Math.hypot(dx, dz) || 1;
      bot.yaw = Math.atan2(dx, dz);
      b.strafeTime -= dt;
      if (b.strafeTime <= 0) { b.strafeTime = 0.6 + Math.random(); b.strafe = Math.random() < 0.5 ? -1 : 1; b.jump = Math.random() < 0.18; }
      const ideal = bot.weapon === "scatter" ? 6 : bot.weapon === "pickaxe" ? 1.8 : 16;
      const push = d > ideal + 4 ? 1 : d < ideal - 4 ? -0.8 : 0;
      wish.set(dx / d * push + dz / d * b.strafe * 0.7, 0, dz / d * push - dx / d * b.strafe * 0.7).normalize();
      speed = 4.8;
      const reaction = 1.3 - b.skill * 0.7;
      if (b.seen > reaction) {
        const def = REN.rules.weapons[bot.weapon];
        if (d < def.range && bot.cooldown <= 0 && bot.reloading <= 0) {
          eye.copy(bot.pos).y += 1.7;
          tmp.copy(target.pos).y += 1.2;
          const error = (1.15 - b.skill) * (0.045 + Math.min(d, 40) * 0.0004);
          dir.subVectors(tmp, eye).normalize();
          dir.x += (Math.random() - 0.5) * error * 2;
          dir.y += (Math.random() - 0.5) * error;
          dir.z += (Math.random() - 0.5) * error * 2;
          dir.normalize();
          match.attack(bot, eye, dir);
          // Bots hold fire a little between shots.
          bot.cooldown += (1 - b.skill) * 0.35;
        }
      }
    } else if (b.goal) {
      const dx = b.goal.x - bot.pos.x, dz = b.goal.z - bot.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.6) wish.set(dx / d, 0, dz / d);
      if (b.goal.chest && !b.goal.chest.open && d < 2.4 && !bot.gliding) match.openChest(bot, b.goal.chest);
      if (wish.lengthSq()) bot.yaw = Math.atan2(wish.x, wish.z);
      if (bot.reloading <= 0 && bot.weapon !== "pickaxe" && bot.ammo[bot.weapon] < 6) bot.reload();
    }

    // Walk around whatever blocks the way.
    b.stuck += dt;
    if (b.stuck > 0.5) {
      if (wish.lengthSq() && b.last.distanceTo(bot.pos) < 0.9 && !bot.gliding) {
        b.avoid = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 0.7);
        b.avoidTime = 0.8;
        b.jump = true;
        if (Math.random() < 0.12) b.goal = null;
      }
      b.last.copy(bot.pos);
      b.stuck = 0;
    }
    if (b.avoidTime > 0) { b.avoidTime -= dt; wish.applyAxisAngle(THREE.Object3D.DefaultUp, b.avoid); }
    bot.step(match.world, dt, wish, speed, b.jump);
    b.jump = false;
  }

  return { update };
})();
