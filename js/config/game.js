// Static game data. LiveOps can override modes and events at runtime.
window.REN = window.REN || {};

REN.game = {
  version: "0.3.0",
  maxParty: 4,
  guestCoins: 1500,

  skins: [
    // Original RENite characters (custom parts and colors built on the KayKit rig)
    { id: "ren",       name: "Ren",          rarity: "legendary", price: 0,    starter: true },
    { id: "kit",       name: "Kit",          rarity: "epic",      price: 900 },
    { id: "volt",      name: "Volt",         rarity: "legendary", price: 1800 },
    { id: "knight",    name: "Sir Ren",     rarity: "common",    price: 0,    starter: true },
    { id: "rogue",     name: "Scout",       rarity: "common",    price: 0,    starter: true },
    { id: "barbarian", name: "Brute",       rarity: "common",    price: 0,    starter: true },
    { id: "hooded",    name: "Prowler",     rarity: "rare",      price: 500 },
    { id: "mage",      name: "Hexa",        rarity: "rare",      price: 600 },
    { id: "minion",    name: "Rattles",     rarity: "rare",      price: 500 },
    { id: "cutthroat", name: "Cutthroat",   rarity: "epic",      price: 900 },
    { id: "bonemage",  name: "Bonecaller",  rarity: "epic",      price: 1000 },
    { id: "warden",    name: "Grave Warden", rarity: "legendary", price: 1500 }
  ],

  modes: [
    { id: "solo",     name: "Solo",     info: "Every player for themselves", enabled: true },
    { id: "duo",      name: "Duos",     info: "Teams of two",                enabled: true },
    { id: "squad",    name: "Squads",   info: "Teams of four",               enabled: true },
    { id: "creative", name: "Creative", info: "Build your own island",       enabled: false }
  ],

  defaultNews: [
    { id: "welcome", tag: "News", title: "Welcome to RENite", body: "Pick a skin, set up your party and get ready to drop." }
  ],

  controls: [
    { id: "forward",  name: "Move forward", key: "KeyW" },
    { id: "back",     name: "Move back",    key: "KeyS" },
    { id: "left",     name: "Move left",    key: "KeyA" },
    { id: "right",    name: "Move right",   key: "KeyD" },
    { id: "jump",     name: "Jump",         key: "Space" },
    { id: "crouch",   name: "Crouch",       key: "KeyC" },
    { id: "reload",   name: "Reload",       key: "KeyR" },
    { id: "build",    name: "Build",        key: "KeyQ" },
    { id: "interact", name: "Interact",     key: "KeyE" }
  ]
};

REN.getSkin = id => REN.game.skins.find(s => s.id === id) || REN.game.skins.find(s => s.id === "knight");
