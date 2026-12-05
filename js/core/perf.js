// Performance budget: frame rate limits, render resolution and quality presets.
window.REN = window.REN || {};

REN.perf = (() => {
  const PRESETS = {
    low:    { ratio: 0.75, pixels: 0.9e6, antialias: false, shadows: false, shadowSize: 512,  shadowEvery: 4 },
    medium: { ratio: 1,    pixels: 2.1e6, antialias: true,  shadows: true,  shadowSize: 1024, shadowEvery: 2 },
    high:   { ratio: 1.5,  pixels: 3.7e6, antialias: true,  shadows: true,  shadowSize: 2048, shadowEvery: 1 }
  };
  const preset = () => PRESETS[REN.store.data.settings.quality] || PRESETS.medium;

  // Chosen frame rate limit. 0 means no limit.
  const limit = () => Number(REN.store.data.settings.fpsLimit) || 0;

  // Returns a function that says whether this animation frame should be drawn.
  function limiter() {
    let next = 0;
    return (now, fps) => {
      if (!fps) return true;
      const step = 1000 / fps;
      if (now < next - 2) return false;
      next = next + step < now ? now + step : next + step;
      return true;
    };
  }

  // Dynamic resolution: lowered while the device cannot keep up, restored when it can.
  let scale = 1, frames = 0, since = 0, good = 0;

  // Call once per drawn frame. Returns true when the resolution should be applied again.
  function adapt(now, fps) {
    if (!since || now - since > 4000) { since = now; frames = 0; return false; }
    frames++;
    if (now - since < 2000) return false;
    const reached = frames * 1000 / (now - since);
    since = now;
    frames = 0;
    const target = fps || 60;
    const before = scale;
    if (reached < target * 0.75) { scale = Math.max(0.65, scale - 0.1); good = 0; }
    else if (reached > target * 0.92 && ++good >= 4) { scale = Math.min(1, scale + 0.1); good = 0; }
    return scale !== before;
  }

  function resetScale() { scale = 1; since = 0; good = 0; }

  // Capped by the preset, so large and high density screens do not melt the GPU.
  function pixelRatio() {
    const p = preset();
    const area = Math.max(1, window.innerWidth * window.innerHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, p.ratio, Math.sqrt(p.pixels / area));
    return Math.max(0.5, ratio * scale);
  }

  return { preset, limit, limiter, adapt, resetScale, pixelRatio, frames: 0 };
})();
