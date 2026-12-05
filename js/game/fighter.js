// One combatant (you, a bot or another player): model, animations, movement and inventory.
window.REN = window.REN || {};

REN.fighter = (() => {
  const RADIUS = 0.55;
  const ARMS = /^(upperarm|lowerarm|wrist|handslot|hand)\.?[lr]\b/;

  function makeGun(kind) {
    const def = REN.rules.weapons[kind];
    const { color } = REN.characters;
    const group = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: color("#222c45"), roughness: 0.6 });
    const accent = new THREE.MeshStandardMaterial({ color: color(def.color), roughness: 0.5, emissive: color(def.color), emissiveIntensity: 0.25 });
    const box = (w, h, d, m, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      group.add(mesh);
    };
    if (def.melee) {
      box(0.09, 1.1, 0.09, dark, 0, 0.25, 0);
      box(0.12, 0.16, 0.8, accent, 0, 0.8, 0);
    } else {
      const long = { blaster: 0.55, rifle: 1.0, scatter: 0.85, longshot: 1.35 }[kind];
      box(0.18, long, 0.22, accent, 0, long / 2 - 0.1, 0);
      box(0.1, 0.22, 0.1, dark, 0, long + 0.05, 0);
      box(0.12, 0.14, 0.34, dark, 0, 0.02, -0.2);
      if (kind === "longshot") box(0.1, 0.4, 0.1, dark, 0, 0.45, 0.18);
    }
    return group;
  }

  // Every holder shares the same geometry and materials.
  const guns = new Map();
  function gun(kind) {
    if (!guns.has(kind)) guns.set(kind, makeGun(kind));
    return guns.get(kind).clone();
  }

  // Splits two clips so the legs can run while the arms hold a weapon.
  function filtered(clip, name, keepArms) {
    const tracks = clip.tracks.filter(t => ARMS.test(t.name) === keepArms);
    return new THREE.AnimationClip(name, clip.duration, tracks);
  }

  async function create(info) {
    const actor = await REN.characters.create(info.skin);
    const gltf = await REN.characters.load(REN.characters.fileFor(info.skin));
    const { model } = actor;
    const mixer = actor.mixer;
    mixer.stopAllAction();
    const find = n => THREE.AnimationClip.findByName(gltf.animations, n);
    const lower = {}, upper = {};
    ["Idle", "Running_A", "Walking_Backwards", "Jump_Idle"].forEach(n => {
      lower[n] = mixer.clipAction(filtered(find(n), n + ":legs", false));
      upper[n] = mixer.clipAction(filtered(find(n), n + ":arms", true));
    });
    upper.aim = mixer.clipAction(filtered(find("2H_Ranged_Aiming"), "aim:arms", true));
    upper.chop = mixer.clipAction(filtered(find("1H_Melee_Attack_Chop"), "chop:arms", true));
    upper.chop.setLoop(THREE.LoopOnce);
    const death = mixer.clipAction(find("Death_A"));
    death.setLoop(THREE.LoopOnce);
    death.clampWhenFinished = true;
    const cheer = mixer.clipAction(find("Cheer"));

    const hand = model.getObjectByName("handslotr") || model.getObjectByName("handslot.r");
    let held = null, legs = null, arms = null, chopTime = 0;
    let pending = 0, skipped = Math.floor(Math.random() * 8), casting = true;
    const meshes = [];
    model.traverse(n => { if (n.isMesh && n.castShadow) meshes.push(n); });

    function fade(current, next) {
      if (current === next) return next;
      next.reset().play();
      if (current) current.crossFadeTo(next, 0.15, false);
      return next;
    }

    const f = {
      ...info,
      model,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      yaw: 0, pitch: 0, grounded: false, gliding: true,
      hp: 100, shield: 0, alive: true,
      kills: 0, damage: 0, wood: REN.rules.startWood,
      weapons: ["pickaxe", "blaster"], ammo: { blaster: 14 }, slot: 1,
      cooldown: 0, reloading: 0, anim: "Idle", celebrating: false,
      detail: 1, // animate every Nth frame

      shadow(value) {
        if (value === casting) return;
        casting = value;
        meshes.forEach(n => { n.castShadow = value; });
      },

      get weapon() { return f.weapons[f.slot]; },

      equip(slot) {
        if (!f.weapons[slot] || slot === f.slot) return;
        f.slot = slot;
        f.reloading = 0;
        f.cooldown = Math.max(f.cooldown, 0.25);
      },

      // New guns fill a free slot, or replace the one in hand.
      give(kind) {
        const def = REN.rules.weapons[kind];
        f.ammo[kind] = def.mag;
        if (f.weapons.includes(kind)) return;
        if (f.weapons.length < 4) { f.weapons.push(kind); f.slot = f.weapons.length - 1; }
        else { const i = f.slot || 1; f.weapons[i] = kind; f.slot = i; }
        f.reloading = 0;
      },

      reload() {
        const def = REN.rules.weapons[f.weapon];
        if (def.melee || f.reloading > 0 || f.ammo[f.weapon] >= def.mag) return;
        f.reloading = def.reload;
      },

      swing() { chopTime = 0.55; upper.chop.reset().play(); if (arms) arms.crossFadeTo(upper.chop, 0.08, false); arms = upper.chop; },

      // Physics for locally simulated fighters. wish is a world space direction.
      step(world, dt, wish, speed, jump) {
        if (!f.alive) return;
        if (f.gliding) speed *= 1.7;
        const k = 1 - Math.pow(f.grounded ? 0.00002 : 0.02, dt);
        f.vel.x += (wish.x * speed - f.vel.x) * k;
        f.vel.z += (wish.z * speed - f.vel.z) * k;
        if (jump && f.grounded) { f.vel.y = 9.5; f.grounded = false; }
        f.vel.y -= 26 * dt;
        if (f.gliding) f.vel.y = Math.max(f.vel.y, -9);
        f.pos.addScaledVector(f.vel, dt);
        const ground = REN.world.collide(world, f.pos, RADIUS);
        if (f.pos.y <= ground) { f.pos.y = ground; f.vel.y = 0; f.grounded = true; f.gliding = false; }
        else f.grounded = false;
        const moving = Math.hypot(f.vel.x, f.vel.z) > 1.2;
        const backwards = moving && f.vel.x * Math.sin(f.yaw) + f.vel.z * Math.cos(f.yaw) < -1;
        f.anim = !f.grounded ? "Jump_Idle" : backwards ? "Walking_Backwards" : moving ? "Running_A" : "Idle";
      },

      update(dt) {
        f.cooldown -= dt;
        if (f.reloading > 0) {
          f.reloading -= dt;
          if (f.reloading <= 0) f.ammo[f.weapon] = REN.rules.weapons[f.weapon].mag;
        }
        if (f.alive && !f.celebrating) {
          if (held !== f.weapon && hand) {
            if (f.gun) hand.remove(f.gun);
            f.gun = gun(f.weapon);
            hand.add(f.gun);
            held = f.weapon;
          }
          legs = fade(legs, lower[f.anim]);
          chopTime -= dt;
          if (chopTime <= 0) arms = fade(arms, f.weapon === "pickaxe" ? upper[f.anim] : upper.aim);
        }
        model.position.copy(f.pos);
        if (f.alive) {
          let diff = f.yaw - model.rotation.y;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          model.rotation.y += diff * Math.min(1, dt * 18);
        }
        pending += dt;
        if (++skipped >= f.detail) { mixer.update(pending); pending = 0; skipped = 0; }
      },

      die() {
        if (!f.alive) return;
        f.alive = false;
        f.hp = 0;
        mixer.stopAllAction();
        death.reset().play();
        if (f.gun) f.gun.visible = false;
      },

      cheer() {
        f.celebrating = true;
        mixer.stopAllAction();
        cheer.reset().play();
      },

      // Shield soaks damage first. Storm damage ignores it.
      hurt(amount, direct) {
        if (!f.alive) return;
        const soaked = direct ? 0 : Math.min(f.shield, amount);
        f.shield -= soaked;
        f.hp = Math.max(0, f.hp - (amount - soaked));
      }
    };
    return f;
  }

  return { create, RADIUS, HEIGHT: 2.35 };
})();
