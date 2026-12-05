// Synthesized UI sounds and a soft lobby pad, so the repo ships without audio files.
window.REN = window.REN || {};

REN.audio = (() => {
  let ctx, master, music, sfx;
  let chordIndex = 0;
  const chords = [[130.8, 196, 329.6], [110, 164.8, 261.6], [87.3, 174.6, 220], [98, 196, 293.7]];

  function init() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (ctx) { ctx.resume(); return; }
    ctx = new AudioContext();
    master = ctx.createGain();
    music = ctx.createGain();
    sfx = ctx.createGain();
    music.connect(master);
    sfx.connect(master);
    master.connect(ctx.destination);
    applyVolumes();
    playChord();
    setInterval(playChord, 5000);
  }

  function tone(freq, start, length, type, volume, out, attack = 0.01) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }

  function playChord() {
    if (ctx.state !== "running" || document.hidden) return;
    chords[chordIndex++ % chords.length].forEach(f => tone(f, ctx.currentTime, 6, "sine", 0.12, music, 1.5));
  }

  function applyVolumes() {
    if (!ctx) return;
    const s = REN.store.data.settings;
    master.gain.value = s.master / 100;
    music.gain.value = s.music / 100;
    sfx.gain.value = s.sfx / 100;
  }

  function play(name) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (name === "hover") tone(900, t, 0.04, "sine", 0.05, sfx);
    if (name === "click") tone(520, t, 0.08, "triangle", 0.2, sfx);
    if (name === "start") [262, 392, 523].forEach((f, i) => tone(f, t + i * 0.07, 0.4, "triangle", 0.2, sfx));
  }

  return { init, play, applyVolumes };
})();
