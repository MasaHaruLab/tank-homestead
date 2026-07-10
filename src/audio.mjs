// audio.mjs — Web Audio chiptune synth. No assets. AudioContext starts on first user gesture.

export function makeSfx() {
  return { ctx: null, master: null, muted: false, engine: null, engineGain: null, bgmOn: true, bgm: null };
}

export function sfxInit(sfx) { // call from a user-gesture handler
  if (sfx.ctx) { if (sfx.ctx.state === 'suspended') sfx.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  sfx.ctx = new AC();
  sfx.master = sfx.ctx.createGain();
  sfx.master.gain.value = 0.5;
  sfx.master.connect(sfx.ctx.destination);
  // engine hum: soft square, pitch follows movement
  sfx.engine = sfx.ctx.createOscillator();
  sfx.engine.type = 'square';
  sfx.engine.frequency.value = 55;
  sfx.engineGain = sfx.ctx.createGain();
  sfx.engineGain.gain.value = 0;
  sfx.engine.connect(sfx.engineGain); sfx.engineGain.connect(sfx.master);
  sfx.engine.start();
}

export function sfxMute(sfx, muted) {
  sfx.muted = muted;
  if (sfx.master) sfx.master.gain.value = muted ? 0 : 0.5;
}

function beep(sfx, { type = 'square', f0 = 440, f1 = null, t = 0.1, vol = 0.2, delay = 0 }) {
  const c = sfx.ctx, at = c.currentTime + delay;
  const o = c.createOscillator(), gn = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, at);
  if (f1 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), at + t);
  gn.gain.setValueAtTime(vol, at);
  gn.gain.exponentialRampToValueAtTime(0.001, at + t);
  o.connect(gn); gn.connect(sfx.master);
  o.start(at); o.stop(at + t + 0.02);
}

function noise(sfx, { t = 0.2, f = 1000, vol = 0.25, sweepTo = null, delay = 0 }) {
  const c = sfx.ctx, at = c.currentTime + delay;
  const len = Math.ceil(c.sampleRate * t);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const flt = c.createBiquadFilter(); flt.type = 'lowpass';
  flt.frequency.setValueAtTime(f, at);
  if (sweepTo) flt.frequency.exponentialRampToValueAtTime(sweepTo, at + t);
  const gn = c.createGain();
  gn.gain.setValueAtTime(vol, at);
  gn.gain.exponentialRampToValueAtTime(0.001, at + t);
  src.connect(flt); flt.connect(gn); gn.connect(sfx.master);
  src.start(at); src.stop(at + t);
}

const FANFARE = [ // stage-start jingle, square lead (approx of the classic mood, not a rip)
  [392, 0.00, 0.12], [523, 0.12, 0.12], [659, 0.24, 0.12], [784, 0.36, 0.18],
  [659, 0.56, 0.10], [784, 0.66, 0.28], [1046, 0.96, 0.34],
];
const GAMEOVER_STING = [[523, 0, 0.16], [494, 0.18, 0.16], [440, 0.36, 0.16], [392, 0.54, 0.4]];

export function sfxEvents(sfx, events) {
  if (!sfx.ctx || sfx.muted) return;
  for (const e of events) {
    switch (e.t) {
      case 'fire': if (e.p) beep(sfx, { f0: 990, f1: 300, t: 0.06, vol: 0.15 }); break;
      case 'boomS': if (!e.quiet) noise(sfx, { t: 0.15, f: 900, sweepTo: 200, vol: 0.2 }); break;
      case 'boomB':
        noise(sfx, { t: 0.45, f: 1400, sweepTo: 90, vol: 0.35 });
        beep(sfx, { type: 'sine', f0: 90, f1: 40, t: 0.4, vol: 0.3 });
        break;
      case 'brick': noise(sfx, { t: 0.06, f: 2500, vol: 0.15 }); break;
      case 'steel': beep(sfx, { f0: 1500, f1: 1200, t: 0.04, vol: 0.12 }); break;
      case 'pspawn': [660, 880, 1100].forEach((f, i) => beep(sfx, { f0: f, t: 0.07, vol: 0.15, delay: i * 0.07 })); break;
      case 'ptake': [880, 660, 880, 1320].forEach((f, i) => beep(sfx, { f0: f, t: 0.08, vol: 0.18, delay: i * 0.08 })); break;
      case 'stagestart': for (const [f, at, t] of FANFARE) beep(sfx, { f0: f, t, vol: 0.18, delay: at }); break;
      case 'over': for (const [f, at, t] of GAMEOVER_STING) beep(sfx, { f0: f, t, vol: 0.2, delay: at }); break;
      case 'hiscore': [523, 659, 784, 1046, 1318].forEach((f, i) => beep(sfx, { f0: f, t: 0.09, vol: 0.18, delay: i * 0.09 })); break;
      case 'pause': beep(sfx, { f0: 1046, f1: 523, t: 0.12, vol: 0.15 }); break;
      case 'unpause': beep(sfx, { f0: 523, f1: 1046, t: 0.12, vol: 0.15 }); break;
      case 'playerDie': noise(sfx, { t: 0.3, f: 800, sweepTo: 100, vol: 0.3 }); break;
      case 'baseDie':
        noise(sfx, { t: 0.8, f: 1600, sweepTo: 60, vol: 0.4 });
        beep(sfx, { type: 'sine', f0: 70, f1: 30, t: 0.8, vol: 0.35 });
        break;
    }
  }
}

export function sfxEngine(sfx, state) {
  if (!sfx.ctx || !sfx.engineGain) return;
  const playing = state.phase === 'play' && !sfx.muted;
  const moving = playing && state.tanks.some(t => t.player >= 0 && t.moving);
  sfx.engineGain.gain.setTargetAtTime(playing ? 0.025 : 0, sfx.ctx.currentTime, 0.05);
  sfx.engine.frequency.setTargetAtTime(moving ? 75 : 52, sfx.ctx.currentTime, 0.05);
}

// ---- BGM: NES-style driving loop (triangle bass + square lead + noise hats) ----
// Scheduled ahead of ctx.currentTime from the shell each frame; no assets.
const BGM_SPB = 60 / 150 / 2;            // 150bpm, 8th notes
const BGM_BASS = [                        // A-minor march, 4 bars x 8
  110, 110, 110, 110, 98, 98, 98, 98,
  87.3, 87.3, 87.3, 87.3, 82.4, 82.4, 82.4, 82.4,
  110, 110, 110, 110, 98, 98, 98, 98,
  87.3, 87.3, 82.4, 82.4, 110, 110, 110, 110,
];
const BGM_LEAD = [                        // 0 = rest
  440, 0, 523, 587, 659, 0, 523, 0,
  440, 0, 523, 0, 494, 0, 440, 0,
  349, 0, 440, 523, 587, 0, 523, 0,
  659, 587, 523, 494, 440, 0, 0, 0,
];
export function sfxBgm(sfx, state) {
  if (!sfx.ctx || sfx.muted || !sfx.bgmOn || state.phase !== 'play') { if (sfx.bgm) sfx.bgm.next = 0; return; }
  if (!sfx.bgm) sfx.bgm = { next: 0, step: 0 };
  const b = sfx.bgm, now = sfx.ctx.currentTime;
  if (b.next < now) { b.next = now + 0.05; }
  while (b.next < now + 0.2) {
    const i = b.step % BGM_BASS.length;
    beep(sfx, { type: 'triangle', f0: BGM_BASS[i], t: BGM_SPB * 0.9, vol: 0.16, delay: b.next - now });
    if (BGM_LEAD[i]) beep(sfx, { f0: BGM_LEAD[i], t: BGM_SPB * 0.7, vol: 0.055, delay: b.next - now });
    if (i % 2 === 0) noise(sfx, { t: 0.03, f: 6000, vol: 0.03, delay: b.next - now });
    b.next += BGM_SPB; b.step++;
  }
}
