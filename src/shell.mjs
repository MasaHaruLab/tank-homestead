// shell.mjs — browser shell: loop, input, scaling, touch, persistence, juice.
// Time-warp (hitstop) lives HERE, never inside core.step.
import { makeState, step, SPEC } from './core.mjs';
import { LEVELS } from './levels.mjs';
import { makeView, render, viewEvents } from './render.mjs';
import { makeSfx, sfxInit, sfxMute, sfxEvents, sfxEngine, sfxBgm } from './audio.mjs';

const canvas = document.getElementById('game');
function store(k, v) { // localStorage can throw on some file:// setups
  try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; }
}
const state = makeState({
  stages: LEVELS,
  hiScore: Number(store('bc.hiScore')) || 20000,
});
const view = makeView();
const sfx = makeSfx();
const JUICE = { hitstop: true, shake: true }; // 可开关手感;默认开

// ---- input ----
const keys = {};
const KEYMAP = {
  ArrowUp: ['p1', 'u'], ArrowDown: ['p1', 'd'], ArrowLeft: ['p1', 'l'], ArrowRight: ['p1', 'r'], ' ': ['p1', 'f'],
  w: ['p2', 'u'], s: ['p2', 'd'], a: ['p2', 'l'], d: ['p2', 'r'], j: ['p2', 'f'],
  W: ['p2', 'u'], S: ['p2', 'd'], A: ['p2', 'l'], D: ['p2', 'r'], J: ['p2', 'f'],
  Enter: ['sys', 'start'],
};
let startRequest = false;
let autoStart = location.hash.includes('autostart') ? 20 : 0; // headless-QA hook: auto-press start
window.addEventListener('keydown', e => {
  if (KEYMAP[e.key]) { e.preventDefault(); keys[e.key] = true; sfxInit(sfx); }
  if (e.key === 'm' || e.key === 'M') sfxMute(sfx, !sfx.muted);
  if (e.key === 'b' || e.key === 'B') sfx.bgmOn = !sfx.bgmOn;
  if (e.key === 'f' || e.key === 'F') view.showFps = !view.showFps;
});
window.addEventListener('keyup', e => { if (KEYMAP[e.key]) { e.preventDefault(); keys[e.key] = false; } });

const touch = { u: false, d: false, l: false, r: false, f: false, start: false };
function inputs() {
  const p1 = { u: false, d: false, l: false, r: false, f: false, start: false }, p2 = { ...p1 };
  for (const [k, [who, act]] of Object.entries(KEYMAP)) {
    if (!keys[k]) continue;
    if (who === 'p1') p1[act] = true;
    else if (who === 'p2') p2[act] = true;
    else p1.start = true;
  }
  for (const a of ['u', 'd', 'l', 'r', 'f']) p1[a] = p1[a] || touch[a];
  p1.start = p1.start || touch.start || startRequest;
  return [p1, p2];
}

// ---- scaling (integer, pixelated) ----
function fit() {
  const k = Math.max(1, Math.floor(Math.min(innerWidth / 256, (innerHeight - controlsHeight()) / 224)));
  canvas.style.width = 256 * k + 'px';
  canvas.style.height = 224 * k + 'px';
}
function controlsHeight() { return document.getElementById('touch').classList.contains('on') ? 150 : 0; }
window.addEventListener('resize', fit);

// ---- touch D-pad (4-quadrant, 1P only) ----
function setupTouch() {
  const el = document.getElementById('touch');
  if (!matchMedia('(pointer: coarse)').matches) return;
  el.classList.add('on');
  const dpad = document.getElementById('dpad');
  const setDir = (dx, dy) => {
    touch.u = touch.d = touch.l = touch.r = false;
    if (Math.abs(dx) > Math.abs(dy)) { if (dx > 0) touch.r = true; else touch.l = true; }
    else if (dy !== 0) { if (dy > 0) touch.d = true; else touch.u = true; }
  };
  const onPad = e => {
    e.preventDefault(); sfxInit(sfx);
    const r = dpad.getBoundingClientRect();
    const t = e.touches[0] || e;
    setDir(t.clientX - (r.left + r.width / 2), t.clientY - (r.top + r.height / 2));
  };
  dpad.addEventListener('touchstart', onPad, { passive: false });
  dpad.addEventListener('touchmove', onPad, { passive: false });
  for (const evName of ['touchend', 'touchcancel'])
    dpad.addEventListener(evName, e => { e.preventDefault(); touch.u = touch.d = touch.l = touch.r = false; }, { passive: false });
  const bind = (id, key) => {
    const b = document.getElementById(id);
    b.addEventListener('touchstart', e => { e.preventDefault(); sfxInit(sfx); touch[key] = true; }, { passive: false });
    for (const evName of ['touchend', 'touchcancel'])
      b.addEventListener(evName, e => { e.preventDefault(); touch[key] = false; }, { passive: false });
  };
  bind('fire', 'f'); bind('startbtn', 'start');
}

// ---- shell defenses ----
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'play') startRequest = true; // consumed by next step
});

// ---- main loop: fixed 60Hz with accumulator, catch-up cap, hitstop ----
const DT = 1000 / 60, CATCHUP_CAP = 5;
let last = performance.now(), acc = 0, hitstop = 0;
const frameTimes = [];
function loop(now) {
  requestAnimationFrame(loop);
  const elapsed = now - last; last = now;
  frameTimes.push(elapsed);
  if (frameTimes.length >= 60) {
    const sorted = [...frameTimes].sort((a, b) => a - b);
    view.fps = 'P95 ' + sorted[Math.floor(sorted.length * 0.95)].toFixed(1);
    frameTimes.length = 0;
  }
  acc = Math.min(acc + elapsed, DT * CATCHUP_CAP);
  while (acc >= DT) {
    acc -= DT;
    if (hitstop > 0) { hitstop--; continue; } // time-warp in shell only
    if (autoStart > 0 && --autoStart === 0) startRequest = true;
    const ev = step(state, inputs());
    startRequest = false;
    if (ev.length) {
      viewEvents(view, ev);
      sfxEvents(sfx, ev);
      if (!JUICE.shake) view.shake = 0;
      for (const e of ev) {
        if (e.t === 'kill' && JUICE.hitstop) hitstop = Math.max(hitstop, 2);
        if (e.t === 'baseDie' && JUICE.hitstop) hitstop = Math.max(hitstop, 8);
        if (e.t === 'hiscore') store('bc.hiScore', String(e.v));
      }
    }
  }
  sfxEngine(sfx, state);
  sfxBgm(sfx, state);
  render(state, canvas, view);
}
// headless self-verify hook: #ff=N advances the sim N fixed steps synchronously
// (rAF throttles in hidden/headless tabs — wall-clock stepping is a fake-green trap)
const ffMatch = location.hash.match(/ff=(\d+)/);
if (ffMatch) {
  for (let i = 0, n = Math.min(+ffMatch[1], 36000); i < n; i++) {
    if (i === 20) startRequest = true;
    const ev = step(state, inputs());
    startRequest = false;
    viewEvents(view, ev);
  }
}
setupTouch();
fit();
requestAnimationFrame(loop);
