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
    if (ctx.state !== "running" || document.hidden || (REN.match && REN.match.current)) return;
    chords[chordIndex++ % chords.length].forEach(f => tone(f, ctx.currentTime, 6, "sine", 0.12, music, 1.5));
  }

  function applyVolumes() {
    if (!ctx) return;
    const s = REN.store.data.settings;
    master.gain.value = s.master / 100;
    music.gain.value = s.music / 100;
    sfx.gain.value = s.sfx / 100;
  }

  let noiseBuffer;
  function noise(start, length, volume, cutoff) {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      noiseBuffer.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
    }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noiseBuffer;
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(sfx);
    source.start(start);
    source.stop(start + length);
  }

  function play(name, level = 1) {
    if (!ctx || level <= 0) return;
    const t = ctx.currentTime;
    if (name === "shot") noise(t, 0.12, 0.35 * level, 2600);
    if (name === "boom") noise(t, 0.35, 0.6 * level, 1100);
    if (name === "hit") tone(1300, t, 0.06, "square", 0.08, sfx);
    if (name === "chop") noise(t, 0.09, 0.3, 700);
    if (name === "kill") [660, 990].forEach((f, i) => tone(f, t + i * 0.09, 0.25, "triangle", 0.25, sfx));
    if (name === "chest") [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.06, 0.3, "sine", 0.18, sfx));
    if (name === "win") [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.13, 0.7, "triangle", 0.22, sfx));
    if (name === "hover") tone(900, t, 0.04, "sine", 0.05, sfx);
    if (name === "click") tone(520, t, 0.08, "triangle", 0.2, sfx);
    if (name === "start") [262, 392, 523].forEach((f, i) => tone(f, t + i * 0.07, 0.4, "triangle", 0.2, sfx));
  }

  return { init, play, applyVolumes };
})();
