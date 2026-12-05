// Match balance: weapons, storm, XP and bot names.
window.REN = window.REN || {};

REN.rules = {
  lobbySize: 16,
  queueSeconds: 8,
  island: 95, // walkable radius

  weapons: {
    pickaxe: { name: "Pickaxe", damage: 25, rate: 0.55, range: 3.2, melee: true, color: "#b9c3d6" },
    blaster: { name: "Blaster", damage: 18, rate: 0.32, range: 70, mag: 14, reload: 1.3, spread: 0.018, pellets: 1, color: "#3fd5ff" },
    rifle:   { name: "Rifle",   damage: 17, rate: 0.14, range: 100, mag: 30, reload: 2.0, spread: 0.026, pellets: 1, color: "#ffb020" },
    scatter: { name: "Scatter", damage: 11, rate: 0.85, range: 28, mag: 6,  reload: 2.2, spread: 0.075, pellets: 8, color: "#ff4d5e" },
    longshot:{ name: "Longshot",damage: 75, rate: 1.35, range: 160, mag: 4, reload: 2.5, spread: 0.002, pellets: 1, color: "#c46bff" }
  },

  wall: { cost: 10, hp: 150, width: 4, height: 3.2, depth: 0.4 },
  startWood: 30,

  // Seconds waiting, seconds shrinking, radius at the end, damage per second outside.
  storm: [
    { wait: 70, shrink: 35, radius: 55, dps: 1 },
    { wait: 30, shrink: 30, radius: 30, dps: 3 },
    { wait: 25, shrink: 25, radius: 13, dps: 5 },
    { wait: 20, shrink: 30, radius: 0,  dps: 9 }
  ],

  botNames: ["Pixel", "Mango", "Zed", "Nova", "Taco", "Vex", "Luna", "Brick", "Echo", "Fizz", "Rook", "Juno",
    "Blaze", "Kiwi", "Orbit", "Sage", "Dash", "Mochi", "Onyx", "Pip", "Raven", "Turbo", "Wren", "Yuki"],

  reward(r) {
    const place = r.teams > 1 ? (r.teams - r.placement) / (r.teams - 1) : 1;
    const xp = Math.round(60 + r.kills * 90 + Math.min(r.damage, 3000) * 0.25 + Math.min(r.seconds, 600) * 0.6 +
      place * 250 + (r.placement === 1 ? 300 : 0));
    const coins = 15 + r.kills * 12 + Math.round(place * 40) + (r.placement === 1 ? 100 : 0);
    return { xp, coins };
  },

  // Level n needs 500 + 100 * (n - 1) XP to reach the next one.
  level(xp) {
    let level = 1, need = 500;
    while (xp >= need) { xp -= need; level++; need += 100; }
    return { level, into: xp, need };
  }
};
