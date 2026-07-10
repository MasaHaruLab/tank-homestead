// shell2.mjs — homestead shell: input (camera-relative → world dirs), orbit camera,
// fixed 60Hz step, DOM HUD, #ff=N headless hook (forces a real render, sets __READY__).
import { makeState2, step2, SPEC2, playerTank2 } from './core2.mjs';
import { makeView3, render3, resize3, viewEvents3 } from './render3.mjs';
import { makeSfx2, sfxInit2, sfxMute2, sfxEvents2, sfxBgm2 } from './audio2.mjs';

const canvas = document.getElementById('game');
const hud = document.getElementById('hud');
const state = makeState2({ seed: 20260710 });
const sfx = makeSfx2();
const view = makeView3(canvas);

// ---- input ----
const keys = {};
let paused = false; // shell-only: pausing = not stepping; core stays untouched
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.key] = true;
  sfxInit2(sfx);
  if (e.key === 'm' || e.key === 'M') sfxMute2(sfx, !sfx.muted);
  if ((e.key === 'p' || e.key === 'P') && ['day', 'dusk', 'night'].includes(state.phase)) paused = !paused;
});
addEventListener('keyup', e => { keys[e.key] = false; });

// camera-relative arrows → world dir 0..3 (quantized by camera yaw; core never sees yaw)
function worldDir() {
  let base = -1;
  if (keys.ArrowUp) base = 0; else if (keys.ArrowRight) base = 1;
  else if (keys.ArrowDown) base = 2; else if (keys.ArrowLeft) base = 3;
  if (base < 0) return -1;
  const quad = Math.round(view.cam.yaw / (Math.PI / 2));
  return (base - quad % 4 + 8) % 4;
}
function readInputs() {
  return [{
    d: worldDir(),
    f: !!keys[' '],
    e: !!keys.e || !!keys.E,
    b: !!keys.b || !!keys.B,
    sel: keys['1'] ? 1 : keys['2'] ? 2 : 0,
    start: !!keys.Enter,
  }];
}

// ---- orbit camera: drag to rotate, wheel to zoom, Q/E nudge yaw ----
let dragging = false, lx = 0, ly = 0;
canvas.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; sfxInit2(sfx); });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', e => {
  if (!dragging) return;
  view.cam.yaw -= (e.clientX - lx) * 0.008;
  view.cam.pitch = Math.min(1.22, Math.max(0.44, view.cam.pitch + (e.clientY - ly) * 0.006));
  lx = e.clientX; ly = e.clientY;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  view.cam.dist = Math.min(24, Math.max(8, view.cam.dist + e.deltaY * 0.02));
}, { passive: false });

function camNudge() {
  if (keys.q || keys.Q) view.cam.yaw += 0.03;
  if (keys.r || keys.R) view.cam.yaw -= 0.03;
}

// ---- HUD (DOM, Chinese-facing) ----
const PHASE_TXT = { title: '', day: '☀️ 白天 · 建设', dusk: '🌇 黄昏 · 敌人快来了!', night: '🌙 夜晚 · 保卫家园!', over: '💔 家没了…', tally: '🌸 结算' };
function drawHud() {
  const p = state.phase;
  let top = '';
  if (p !== 'title') {
    top = `<div class="chip">${PHASE_TXT[p]}</div><div class="chip">第 ${state.wave + 1} 天</div>` +
      `<div class="chip">🔩 材料 ${state.scrap}</div><div class="chip">🌱 种子 ${state.seeds}</div>` +
      `<div class="chip">❤️ 房芯 ${state.coreHp}/${SPEC2.CORE_HP}</div>` +
      (state.buildMode ? `<div class="chip" style="background:rgba(160,90,20,0.8)">🔨 建造中:${state.buildSel === 2 ? '砖墙(费3)' : '木墙(费1)'} · 空格放置 · 1/2 换材料</div>` : '');
  }
  let center = '';
  if (p === 'title') center = `<div class="big">坦克大战 · 家园版</div><div class="sub">白天种花盖房撸猫,夜晚保卫家园<br>Enter 开始 · 拖拽转镜头 · 滚轮缩放</div>`;
  if (p === 'over') center = `<div class="big">家没了…</div>`;
  if (p === 'tally') center = `<div class="big">第 ${state.stats.waves} 夜后陷落</div><div class="sub">开花 ${state.stats.blooms} 朵 · 撸猫 ${state.stats.pets} 次<br>Enter 再来一次</div>`;
  if (paused) center = `<div class="big">⏸ 已暂停</div><div class="sub">P 继续 · 暂停时也能拖镜头看家园</div>`;
  hud.innerHTML = `<div id="top">${top}</div><div id="center">${center}</div>` +
    `<div id="hint">${state.buildMode ? '空格 放置 · 1 木 / 2 砖 · B 退出建造' : '方向键 开车 · 空格 开炮 · B 建造 · E 种花/撸猫 · 碾草丛=割草 · Q/R 转镜头 · P 暂停 · M 静音 · 拖拽/滚轮 镜头'}</div>`;
}

// ---- resize ----
function fit() { resize3(view, innerWidth, innerHeight); }
addEventListener('resize', fit); fit();

// ---- headless hooks: #ff=N fixed-step + forced render + READY flag; #autostart ----
const auto = /autostart/.test(location.hash);
function autoInput(fr) { return auto && fr === 20 ? [{ start: true }] : [{}]; }
if (/paused/.test(location.hash)) paused = true; // headless check of the pause overlay
const ffm = location.hash.match(/ff=(\d+)/);
if (ffm) {
  const n = Math.min(+ffm[1], 36000);
  for (let i = 0; i < n; i++) {
    const events = step2(state, autoInput(state.frame + 1));
    if (i > n - 60) viewEvents3(view, events); // last second's FX show in the forced frame
  }
}
render3(state, view); drawHud();
window.__READY__ = 1;

// ---- main loop: fixed 60Hz with accumulator ----
const STEP = 1000 / 60, CATCHUP_CAP = 5;
let last = performance.now(), acc = 0;
function loop(now) {
  if (paused) { // freeze the sim (and BGM scheduling); camera stays live
    last = now; acc = 0;
    camNudge(); render3(state, view); drawHud();
    requestAnimationFrame(loop);
    return;
  }
  acc = Math.min(acc + (now - last), STEP * CATCHUP_CAP); last = now;
  while (acc >= STEP) {
    const inputs = auto && state.frame + 1 === 20 ? [{ start: true }] : readInputs();
    const events = step2(state, inputs);
    sfxEvents2(sfx, events);
    viewEvents3(view, events);
    acc -= STEP;
  }
  sfxBgm2(sfx, state);
  camNudge();
  render3(state, view);
  drawHud();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
