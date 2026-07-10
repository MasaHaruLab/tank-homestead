// render.mjs — draws state + view-side animations to a 256×224 canvas. Never writes state.
import { SPEC, T, g, playerTank } from './core.mjs';
import { makeSprites, drawText } from './sprites.mjs';

const PF_X = 16, PF_Y = 8; // playfield offset on screen

export function makeView() {
  return { sprites: makeSprites(), anims: [], popups: [], shake: 0, fps: null, showFps: false };
}

// feed core events into render-side (non-authoritative) animations
export function viewEvents(view, events) {
  for (const e of events) {
    if (e.t === 'boomS') view.anims.push({ kind: 'boomS', x: e.x, y: e.y, t: 0 });
    else if (e.t === 'boomB') { view.anims.push({ kind: 'boomB', x: e.x, y: e.y, t: 0 }); view.shake = 3; }
    else if (e.t === 'score') view.popups.push({ v: e.v, x: e.x ?? 104, y: e.y ?? 100, t: 0 });
  }
}

export function render(state, canvas, view) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const S = view.sprites;
  // frame borders (gray) + black field
  ctx.fillStyle = '#636363'; ctx.fillRect(0, 0, 256, 224);

  if (state.phase === 'title') { drawTitle(state, ctx, view); drawFps(ctx, view); return; }
  if (state.phase === 'tally') { drawTally(state, ctx); drawFps(ctx, view); return; }

  let ox = PF_X, oy = PF_Y;
  if (view.shake > 0) { ox += (view.shake % 2 ? 1 : -1) * 1; view.shake--; }
  ctx.fillStyle = '#000000'; ctx.fillRect(ox, oy, SPEC.FIELD, SPEC.FIELD);
  ctx.save(); ctx.translate(ox, oy);
  ctx.beginPath(); ctx.rect(0, 0, SPEC.FIELD, SPEC.FIELD); ctx.clip();

  const f2 = Math.floor(state.frame / 8) % 2; // slow 2-frame ticker (water, shield…)
  // terrain below tanks (everything except trees)
  for (let gy = 0; gy < 26; gy++) for (let gx = 0; gx < 26; gx++) {
    const t = g(state, gx, gy);
    if (!t || t === T.TREES) continue;
    const img = t === T.BRICK ? S.brick : t === T.STEEL ? S.steel : t === T.WATER ? S.water[f2] : S.ice;
    ctx.drawImage(img, gx * 8, gy * 8);
  }
  // eagle
  ctx.drawImage(state.baseAlive ? S.eagle : S.eagleDead, 96, 192);
  // powerup (blinking)
  if (state.powerup && f2) ctx.drawImage(S.powerup[state.powerup.kind], state.powerup.x, state.powerup.y);
  // tanks
  for (const tk of state.tanks) {
    const x = Math.round(tk.x), y = Math.round(tk.y);
    if (tk.spawnT > 0) { ctx.drawImage(S.star[Math.floor(tk.spawnT / 8) % 4], x, y); continue; }
    const tf = tk.moving ? Math.floor(state.frame / 4) % 2 : 0;
    let key;
    if (tk.player === 0) key = 'p1';
    else if (tk.player === 1) key = 'p2';
    else if (tk.flash && f2) key = 'flash';
    else if (tk.enemy === 3 && tk.hp < 4 && state.frame % 8 < 4) key = 'armorHit';
    else key = 'e' + tk.enemy;
    ctx.drawImage(S.tank[key][tk.dir][tf], x, y);
    if (tk.shieldT > 0) ctx.drawImage(S.shield[f2], x, y);
  }
  // bullets
  ctx.fillStyle = '#e8e8e8';
  for (const b of state.bullets) ctx.fillRect(Math.round(b.x), Math.round(b.y), 4, 4);
  // trees above tanks
  for (let gy = 0; gy < 26; gy++) for (let gx = 0; gx < 26; gx++) {
    if (g(state, gx, gy) === T.TREES) ctx.drawImage(S.trees, gx * 8, gy * 8);
  }
  // shovel expiry warning blink
  if (state.shovelT > 0 && state.shovelT < 180 && f2) {
    ctx.fillStyle = 'rgba(181,49,32,0.35)'; ctx.fillRect(88, 184, 32, 32);
  }
  // render-side animations
  for (const a of view.anims) {
    a.t++;
    const frames = a.kind === 'boomS' ? S.boomS : S.boomB;
    const idx = Math.floor(a.t / 4);
    if (idx >= frames.length) { a.dead = true; continue; }
    const img = frames[idx];
    ctx.drawImage(img, Math.round(a.x - img.width / 2), Math.round(a.y - img.height / 2));
  }
  view.anims = view.anims.filter(a => !a.dead);
  for (const p of view.popups) {
    p.t++; if (p.t > 40) { p.dead = true; continue; }
    drawText(ctx, String(p.v), p.x - 8, p.y - 4 - p.t / 4, '#ffffff');
  }
  view.popups = view.popups.filter(p => !p.dead);
  ctx.restore();

  drawHud(state, ctx, S);

  // phase overlays
  if (state.phase === 'intro') drawCurtain(state, ctx);
  if (state.phase === 'pause' && f2) drawText(ctx, 'PAUSE', PF_X + 89, PF_Y + 100, '#b53120', 1);
  if (state.phase === 'over' || (state.gameOver && state.phase === 'play')) {
    const p = Math.min(1, state.phaseT / (SPEC.OVER_T * 0.6));
    const y = PF_Y + SPEC.FIELD - p * (SPEC.FIELD / 2 + 8);
    drawText(ctx, 'GAME', PF_X + 76, y, '#b53120', 2);
    drawText(ctx, 'OVER', PF_X + 76 + 56, y, '#b53120', 2);
  }
  drawFps(ctx, view);
}

function drawCurtain(state, ctx) {
  const t = state.phaseT;
  const open = t > SPEC.INTRO_T - 30 ? (t - (SPEC.INTRO_T - 30)) / 30 : 0; // last 30f: curtain opens
  const h = (112) * (1 - open);
  ctx.fillStyle = '#636363';
  ctx.fillRect(0, 0, 256, h); ctx.fillRect(0, 224 - h, 256, h);
  if (open === 0) drawText(ctx, `STAGE ${state.stageIdx + 1}`, 104, 108, '#000000');
}

function drawHud(state, ctx, S) {
  // right sidebar
  ctx.fillStyle = '#636363'; ctx.fillRect(224, 0, 32, 224);
  // remaining enemies (2 per row)
  const remaining = state.spawnQueue.length;
  for (let i = 0; i < remaining && i < 20; i++) {
    ctx.drawImage(S.enemyIcon, 232 + (i % 2) * 9, 12 + Math.floor(i / 2) * 9);
  }
  // players
  for (let p = 0; p < state.players; p++) {
    const y = 128 + p * 26;
    drawText(ctx, `${p + 1}P`, 231, y, '#000000');
    ctx.drawImage(S.tank[p === 0 ? 'p1' : 'p2'][0][0], 229, y + 8, 8, 8);
    drawText(ctx, String(Math.max(0, state.lives[p])), 240, y + 9, '#000000');
  }
  // stage number
  drawText(ctx, 'ST', 233, 190, '#000000');
  drawText(ctx, String(state.stageIdx + 1 + state.stageLoop * 10), 236, 200, '#000000');
  // score strip (top border, original shows on tally; we show live small)
  drawText(ctx, `${state.score[0] + state.score[1]}`.padStart(7, '0'), 4, 225 - 9, '#000000');
  drawText(ctx, `HI-${state.hiScore}`, 180, 225 - 9, '#000000');
}

function drawTitle(state, ctx, view) {
  ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 256, 224);
  drawText(ctx, `HI- ${state.hiScore}`, 88, 16, '#e8e8e8');
  // big logo, brick-red with shadow
  drawText(ctx, 'BATTLE', 24, 48, '#701000', 3);
  drawText(ctx, 'BATTLE', 22, 46, '#b53120', 3);
  drawText(ctx, 'CITY', 60, 78, '#701000', 3);
  drawText(ctx, 'CITY', 58, 76, '#b53120', 3);
  drawText(ctx, '1 PLAYER', 96, 140, '#e8e8e8');
  drawText(ctx, '2 PLAYERS', 96, 156, '#e8e8e8');
  const cy = 138 + state.menuIdx * 16;
  ctx.drawImage(view.sprites.tank.p1[1][Math.floor(state.frame / 4) % 2], 76, cy - 4);
  drawText(ctx, 'FC 1985 TRIBUTE - FABLE 2026', 44, 204, '#636363');
}

function drawTally(state, ctx) {
  ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 256, 224);
  drawText(ctx, `HI- ${state.hiScore}`, 80, 12, '#b53120');
  drawText(ctx, `STAGE ${state.stageIdx + 1}`, 96, 28, '#e8e8e8');
  const names = ['BASIC', 'FAST', 'POWER', 'ARMOR'];
  for (let p = 0; p < state.players; p++) {
    const x = p === 0 ? 24 : 140;
    drawText(ctx, `${p + 1}P SCORE`, x, 48, '#b53120');
    drawText(ctx, String(state.score[p]), x + 24, 60, '#e7cf72');
    let total = 0;
    for (let e = 0; e < 4; e++) {
      const n = state.kills[p][e]; total += n;
      drawText(ctx, `${SPEC.ENEMY[e].score} PTS ${n} ${names[e]}`, x, 84 + e * 16, '#e8e8e8');
    }
    drawText(ctx, `TOTAL ${total}`, x, 152, '#e8e8e8');
  }
  drawText(ctx, state.gameOver ? 'GAME OVER' : 'GET READY', 92, 184, '#b53120');
  drawText(ctx, 'PRESS FIRE', 89, 200, '#636363');
}

function drawFps(ctx, view) {
  if (view.showFps && view.fps) drawText(ctx, `${view.fps}`, 4, 4, '#38c518');
}
