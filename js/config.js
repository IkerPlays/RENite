/* ===== Configuración general de RENite =====
   Aquí cambias textos, modos, aspectos y novedades sin tocar el resto. */
window.REN = window.REN || {};

REN.config = {
  version: "0.1.0",
  stage: "Pre-Alpha",

  tips: [
    "RENite es open source: puedes leer, copiar y mejorar su código.",
    "Todos los aspectos son gratis. Aquí no se compra la victoria.",
    "Arrastra tu personaje en el lobby para girarlo.",
    "Puedes cambiar los controles desde Ajustes.",
    "¿Va lento? Baja la calidad gráfica en Ajustes."
  ],

  modes: [
    { id: "solo",     name: "Solo",      desc: "Tú contra todos. El último en pie gana." },
    { id: "duo",      name: "Dúos",      desc: "Equipos de 2 jugadores." },
    { id: "squad",    name: "Escuadrón", desc: "Equipos de 4 jugadores." },
    { id: "creative", name: "Creativo",  desc: "Construye tu propia isla." }
  ],

  skins: [
    { id: "ren",    name: "Ren",    body: "#ff5a3c", legs: "#232a46", skin: "#f2b48a", accent: "#c6ff3a", extra: "visor" },
    { id: "nova",   name: "Nova",   body: "#8b5cf6", legs: "#2b1d55", skin: "#c98a65", accent: "#5ee7ff", extra: "antenna" },
    { id: "kai",    name: "Kai",    body: "#13b5a6", legs: "#14343b", skin: "#8d5a3b", accent: "#ffd23f", extra: "cap" },
    { id: "blaze",  name: "Blaze",  body: "#2a2a33", legs: "#17171d", skin: "#f4c7a1", accent: "#ff7a1a", extra: "horns" },
    { id: "frost",  name: "Frost",  body: "#e8f1ff", legs: "#5a7bb5", skin: "#e7b595", accent: "#39c2ff", extra: "visor" },
    { id: "robo",   name: "R-0B0",  body: "#8a93a8", legs: "#4a5266", skin: "#b9c2d6", accent: "#ff3b6b", extra: "antenna" }
  ],

  news: [
    {
      tag: "Devlog #1",
      title: "Nace RENite",
      text: "Pantalla de carga, lobby en 3D y menú completo. Esto acaba de empezar.",
      points: [
        "Lobby 3D con isla flotante y personaje que puedes girar",
        "6 aspectos gratis en la taquilla",
        "Controles personalizables y 3 niveles de calidad",
        "Música y efectos generados en directo",
        "Funciona en PC y móvil, sin instalar nada"
      ]
    },
    {
      tag: "Próximamente",
      title: "Devlog #2: la isla",
      text: "Primer mapa jugable.",
      points: ["Movimiento, salto y cámara en tercera persona", "Primer terreno explorable"]
    }
  ],

  controls: [
    { id: "forward", name: "Avanzar",    key: "KeyW" },
    { id: "back",    name: "Retroceder", key: "KeyS" },
    { id: "left",    name: "Izquierda",  key: "KeyA" },
    { id: "right",   name: "Derecha",    key: "KeyD" },
    { id: "jump",    name: "Saltar",     key: "Space" },
    { id: "crouch",  name: "Agacharse",  key: "ControlLeft" },
    { id: "build",   name: "Construir",  key: "KeyQ" },
    { id: "interact",name: "Interactuar",key: "KeyE" }
  ]
};
