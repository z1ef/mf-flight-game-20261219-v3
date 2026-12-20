// Procedural WebAudio: wind rush that follows airspeed, a variometer that
// beeps faster in lift (like a real glider vario), a ring chime and a soft
// finish arpeggio. No audio files, no network — oscillators and noise only.

export function createAudio() {
  let ctx = null;
  let windGain = null;
  let varioOsc = null;
  let varioGain = null;
  let lastBeep = 0;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    // Wind: filtered noise, gain follows speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(filter).connect(windGain).connect(ctx.destination);
    noise.start();
    // Vario: a sine whose beep rate tracks climb.
    varioOsc = ctx.createOscillator();
    varioOsc.type = 'sine';
    varioOsc.frequency.value = 660;
    varioGain = ctx.createGain();
    varioGain.gain.value = 0;
    varioOsc.connect(varioGain).connect(ctx.destination);
    varioOsc.start();
    return true;
  }

  function beep(freq, dur, gain, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    update(speed, vy, time, playing) {
      if (!ctx) return;
      windGain.gain.value = playing ? Math.min(0.16, 0.02 + speed * 0.0022) : 0;
      if (playing && vy > 0.6 && time - lastBeep > Math.max(0.14, 0.55 - vy * 0.06)) {
        lastBeep = time;
        varioOsc.frequency.value = 600 + vy * 70;
        varioGain.gain.setValueAtTime(0.05, ctx.currentTime);
        varioGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.09);
      }
    },
    ring() {
      beep(880, 0.16, 0.12);
      beep(1318, 0.22, 0.1, 0.07);
    },
    nearMiss() {
      beep(220, 0.2, 0.1);
    },
    finish() {
      [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.3, 0.11, i * 0.1));
    },
    crash() {
      beep(110, 0.5, 0.16);
      beep(73, 0.6, 0.12, 0.08);
    },
  };
}
