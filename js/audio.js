/* ===== Sonido: música y efectos sintetizados (sin archivos de audio) ===== */
window.REN = window.REN || {};

REN.audio = (function () {
  let ctx, master, music, sfx, timer;
  let step = 0;
  let nextTime = 0;

  // Progresión original del lobby (frecuencias en Hz)
  const chords = [
    [220.0, 261.6, 329.6],
    [174.6, 220.0, 261.6],
    [261.6, 329.6, 392.0],
    [196.0, 246.9, 293.7]
  ];
  const melody = [0, 1, 2, 1, 2, 0, 1, 2];
  const STEP = 0.28;

  function init() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    music = ctx.createGain();
    sfx = ctx.createGain();
    music.connect(master);
    sfx.connect(master);
    master.connect(ctx.destination);
    applyVolumes();
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 100);

    document.addEventListener("visibilitychange", () => {
      document.hidden ? ctx.suspend() : ctx.resume();
    });
  }

  function tone(freq, start, dur, type, vol, out, slideTo) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function schedule() {
    if (ctx.state !== "running") return;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.4) {
      const chord = chords[Math.floor(step / 8) % chords.length];
      const i = step % 8;
      if (i === 0) chord.forEach(f => tone(f, nextTime, STEP * 8, "sine", 0.09, music));
      if (i % 4 === 0) tone(chord[0] / 2, nextTime, STEP * 3, "triangle", 0.22, music);
      tone(chord[melody[i]] * 2, nextTime, STEP * 0.9, "triangle", 0.06, music);
      nextTime += STEP;
      step++;
    }
  }

  function applyVolumes() {
    if (!ctx) return;
    const s = REN.storage.data.settings;
    master.gain.value = s.master / 100;
    music.gain.value = s.music / 100;
    sfx.gain.value = s.sfx / 100;
  }

  function play(name) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (name === "hover") tone(620, t, 0.05, "square", 0.03, sfx);
    if (name === "click") tone(420, t, 0.1, "square", 0.1, sfx, 840);
    if (name === "start") {
      [392, 523, 659, 784].forEach((f, i) => tone(f, t + i * 0.08, 0.3, "sawtooth", 0.09, sfx));
    }
  }

  return { init, play, applyVolumes };
})();
