// audio2.mjs — homestead chiptune synth. No assets; AudioContext starts on first gesture.
// Day = pastoral loop, night = battle march (v1 lineage), cat = sliding sine meow.

export function makeSfx2() {
  return { ctx: null, master: null, muted: false, bgm: null };
}

export function sfxInit2(sfx) {
  if (sfx.ctx) { if (sfx.ctx.state === 'suspended') sfx.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  sfx.ctx = new AC();
  sfx.master = sfx.ctx.createGain();
  sfx.master.gain.value = 0.5;
  sfx.master.connect(sfx.ctx.destination);
}

export function sfxMute2(sfx, muted) {
  sfx.muted = muted;
  if (sfx.master) sfx.master.gain.value = muted ? 0 : 0.5;
}

function tone(sfx, { type = 'square', f0 = 440, f1 = null, t = 0.1, vol = 0.2, delay = 0 }) {
  const c = sfx.ctx, at = c.currentTime + delay;
  const o = c.createOscillator(), gn = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, at);
  if (f1 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), at + t);
  gn.gain.setValueAtTime(vol, at);
  gn.gain.exponentialRampToValueAtTime(0.001, at + t);
  o.connect(gn); gn.connect(sfx.master);
  o.start(at); o.stop(at + t + 0.02);
}

function hiss(sfx, { t = 0.2, f = 1000, vol = 0.25, sweepTo = null, delay = 0 }) {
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

function meow(sfx) { // two-segment sine slide with vibrato feel
  tone(sfx, { type: 'sine', f0: 620, f1: 980, t: 0.16, vol: 0.22 });
  tone(sfx, { type: 'sine', f0: 980, f1: 540, t: 0.28, vol: 0.2, delay: 0.15 });
}

export function sfxEvents2(sfx, events) {
  if (!sfx.ctx || sfx.muted) return;
  for (const e of events) {
    switch (e.t) {
      case 'fire': if (e.p) tone(sfx, { f0: 950, f1: 300, t: 0.06, vol: 0.14 }); break;
      case 'boomB':
        hiss(sfx, { t: 0.4, f: 1300, sweepTo: 90, vol: 0.32 });
        tone(sfx, { type: 'sine', f0: 90, f1: 40, t: 0.35, vol: 0.28 });
        break;
      case 'chip': hiss(sfx, { t: 0.06, f: 2500, vol: 0.13 }); break;
      case 'bdestroy': hiss(sfx, { t: 0.18, f: 1400, sweepTo: 300, vol: 0.2 }); break;
      case 'thud': tone(sfx, { f0: 220, f1: 140, t: 0.05, vol: 0.1 }); break;
      case 'ding': tone(sfx, { f0: 1500, f1: 1200, t: 0.05, vol: 0.12 }); break;
      case 'cancel': tone(sfx, { f0: 800, f1: 500, t: 0.05, vol: 0.1 }); break;
      case 'place': tone(sfx, { f0: 300, f1: 180, t: 0.09, vol: 0.2 }); hiss(sfx, { t: 0.05, f: 3000, vol: 0.08, delay: 0.02 }); break;
      case 'deny': tone(sfx, { f0: 180, f1: 150, t: 0.12, vol: 0.15 }); break;
      case 'mow': hiss(sfx, { t: 0.1, f: 4500, sweepTo: 1500, vol: 0.14 }); if (e.seed) tone(sfx, { f0: 1200, f1: 1800, t: 0.08, vol: 0.12, delay: 0.06 }); break;
      case 'plant': [520, 660].forEach((f, i) => tone(sfx, { f0: f, t: 0.07, vol: 0.13, delay: i * 0.06 })); break;
      case 'bloom': [660, 880, 1100, 1320].forEach((f, i) => tone(sfx, { f0: f, t: 0.09, vol: 0.15, delay: i * 0.07 })); break;
      case 'pet': meow(sfx); [880, 1100].forEach((f, i) => tone(sfx, { f0: f, t: 0.06, vol: 0.08, delay: 0.4 + i * 0.06 })); break;
      case 'espawn': tone(sfx, { f0: 200, f1: 320, t: 0.12, vol: 0.1 }); break;
      case 'kill': tone(sfx, { f0: 500, f1: 900, t: 0.1, vol: 0.14 }); break;
      case 'corehit':
        tone(sfx, { f0: 700, f1: 400, t: 0.2, vol: 0.28 });
        tone(sfx, { f0: 700, f1: 400, t: 0.2, vol: 0.24, delay: 0.22 });
        break;
      case 'baseDie':
        hiss(sfx, { t: 0.8, f: 1600, sweepTo: 60, vol: 0.4 });
        tone(sfx, { type: 'sine', f0: 70, f1: 30, t: 0.8, vol: 0.35 });
        break;
      case 'playerDie': hiss(sfx, { t: 0.3, f: 800, sweepTo: 100, vol: 0.28 }); break;
      case 'daystart': [392, 523, 659, 784].forEach((f, i) => tone(sfx, { f0: f, t: 0.12, vol: 0.16, delay: i * 0.11 })); break;
      case 'retreat': [784, 659, 523].forEach((f, i) => tone(sfx, { f0: f, t: 0.1, vol: 0.13, delay: i * 0.09 })); break;
      case 'phase':
        if (e.phase === 'dusk') [523, 494, 466].forEach((f, i) => tone(sfx, { f0: f, t: 0.16, vol: 0.16, delay: i * 0.15 }));
        if (e.phase === 'night') tone(sfx, { f0: 110, f1: 55, t: 0.6, vol: 0.22 });
        break;
    }
  }
}

// ---- dual BGM ----
const SPB2 = 60 / 150 / 2; // night march: 150bpm 8ths
const NIGHT_BASS = [
  110, 110, 110, 110, 98, 98, 98, 98,
  87.3, 87.3, 87.3, 87.3, 82.4, 82.4, 82.4, 82.4,
  110, 110, 110, 110, 98, 98, 98, 98,
  87.3, 87.3, 82.4, 82.4, 110, 110, 110, 110,
];
const NIGHT_LEAD = [
  440, 0, 523, 587, 659, 0, 523, 0,
  440, 0, 523, 0, 494, 0, 440, 0,
  349, 0, 440, 523, 587, 0, 523, 0,
  659, 587, 523, 494, 440, 0, 0, 0,
];
const SPB_DAY = 60 / 88;   // day pastoral: 88bpm quarters
const DAY_BASS = [131, 98, 110, 87.3];                 // C G A F
const DAY_LEAD = [                                     // gentle pentatonic, 0 = rest
  330, 392, 440, 0, 523, 440, 392, 0,
  330, 392, 440, 523, 587, 0, 523, 0,
];

export function sfxBgm2(sfx, state) {
  const playing = state.phase === 'day' || state.phase === 'dusk' || state.phase === 'night';
  if (!sfx.ctx || sfx.muted || !playing) { if (sfx.bgm) sfx.bgm.next = 0; return; }
  if (!sfx.bgm) sfx.bgm = { next: 0, step: 0, mode: '' };
  const night = state.phase === 'night';
  const mode = night ? 'n' : 'd';
  const b = sfx.bgm, now = sfx.ctx.currentTime;
  if (b.mode !== mode) { b.mode = mode; b.step = 0; b.next = now + 0.1; }
  if (b.next < now) b.next = now + 0.05;
  const spb = night ? SPB2 : SPB_DAY / 2; // day scheduled in 8ths too (rests via 0)
  while (b.next < now + 0.25) {
    if (night) {
      const i = b.step % NIGHT_BASS.length;
      tone(sfx, { type: 'triangle', f0: NIGHT_BASS[i], t: spb * 0.9, vol: 0.16, delay: b.next - now });
      if (NIGHT_LEAD[i]) tone(sfx, { f0: NIGHT_LEAD[i], t: spb * 0.7, vol: 0.05, delay: b.next - now });
      if (i % 2 === 0) hiss(sfx, { t: 0.03, f: 6000, vol: 0.03, delay: b.next - now });
    } else {
      const i = b.step % (DAY_LEAD.length * 2);
      if (i % 4 === 0) tone(sfx, { type: 'triangle', f0: DAY_BASS[(i >> 2) % DAY_BASS.length], t: spb * 3.5, vol: 0.1, delay: b.next - now });
      const li = b.step % DAY_LEAD.length;
      if (b.step % 2 === 0 && DAY_LEAD[li]) tone(sfx, { type: 'triangle', f0: DAY_LEAD[li], t: spb * 1.6, vol: 0.07, delay: b.next - now });
    }
    b.next += spb; b.step++;
  }
}
