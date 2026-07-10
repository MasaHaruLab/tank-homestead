// core.mjs — deterministic game core. Zero DOM/IO. All randomness via state.rngS.
// step(state, inputs) mutates state in place, returns events[].
// Constants bind to docs/行为规格表.md.

export const SPEC = {
  FIELD: 208, SUB: 8, TILE: 16, GRID: 26,
  PLAYER_SPEED: 1.0, BULLET_SLOW: 2.0, BULLET_FAST: 4.0,
  SPAWN_SHIELD: 180, HELMET_SHIELD: 600, SPAWN_FLASH: 60,
  LIVES: 3, FIRE_COOLDOWN: 12,
  ENEMY_INTERVAL: 190, ENEMY_CAP: 4, ENEMIES_PER_STAGE: 20,
  BONUS_TANKS: [3, 10, 17], // 0-based spawn order: 4th/11th/18th flash red, drop powerup
  FREEZE_T: 600, SHOVEL_T: 1200,
  ENEMY: [ // basic, fast, power, armor
    { speed: 0.75, bullet: 2.0, hp: 1, score: 100 },
    { speed: 1.5,  bullet: 2.0, hp: 1, score: 200 },
    { speed: 1.0,  bullet: 4.0, hp: 1, score: 300 },
    { speed: 0.75, bullet: 2.0, hp: 4, score: 400 },
  ],
  AI_KEEP: 0.6, AI_TOBASE: 0.2, AI_FIRE: 0.02, AI_FIRE_COOLDOWN: 30,
  INTRO_T: 120, CLEAR_T: 120, OVER_T: 180, TALLY_T: 300,
  POWERUP_SCORE: 500,
};

// terrain codes
export const T = { EMPTY: 0, BRICK: 1, STEEL: 2, WATER: 3, TREES: 4, ICE: 5 };

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // 0 up,1 right,2 down,3 left

// --- seeded PRNG (mulberry32, seed lives in state) ---
function rand(s) {
  s.rngS = (s.rngS + 0x6D2B79F5) | 0;
  let t = s.rngS;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// --- state construction ---
export function makeState(opts = {}) {
  return {
    phase: 'title', phaseT: 0, menuIdx: 0, frame: 0,
    players: opts.players || 1, stageIdx: 0, stageLoop: 0,
    rngS: (opts.seed === undefined ? 1990 : opts.seed) | 0,
    grid: new Uint8Array(SPEC.GRID * SPEC.GRID),
    baseAlive: true, shovelT: 0, freezeT: 0,
    tanks: [], bullets: [], powerup: null, nextId: 1,
    spawnQueue: [], spawnT: 0, spawnPoint: 0, spawned: 0,
    score: [0, 0], hiScore: opts.hiScore || 20000,
    kills: [[0, 0, 0, 0], [0, 0, 0, 0]],
    lives: [SPEC.LIVES - 1, SPEC.LIVES - 1], stars: [0, 0],
    gameOver: false, stages: opts.stages || null, // injected level data
    prevStart: false,
  };
}

export function g(s, gx, gy) { return s.grid[gy * SPEC.GRID + gx]; }
export function setG(s, gx, gy, v) { s.grid[gy * SPEC.GRID + gx] = v; }

// --- stage loading ---
export function loadStage(s, stageDef) {
  s.grid.fill(0);
  for (let ty = 0; ty < 13; ty++) {
    const row = stageDef.map[ty];
    for (let tx = 0; tx < 13; tx++) {
      const c = { '.': 0, B: 1, S: 2, W: 3, T: 4, I: 5 }[row[tx]] || 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) setG(s, tx * 2 + i, ty * 2 + j, c);
    }
  }
  // base + brick ring (overrides authored map)
  for (const [gx, gy] of baseWallCells()) setG(s, gx, gy, T.BRICK);
  for (let j = 24; j < 26; j++) for (let i = 12; i < 14; i++) setG(s, i, j, T.EMPTY);
  // clear spawn areas
  for (const x of [0, 12, 24]) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) setG(s, x + i, j, T.EMPTY);
  for (const x of [8, 16]) for (let j = 24; j < 26; j++) for (let i = 0; i < 2; i++) setG(s, x + i, j, T.EMPTY);
  s.baseAlive = true; s.shovelT = 0; s.freezeT = 0;
  s.tanks = []; s.bullets = []; s.powerup = null;
  s.spawnQueue = stageDef.enemies.slice(); s.spawned = 0; s.spawnT = 0; s.spawnPoint = 0;
  s.kills = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let p = 0; p < s.players; p++) spawnPlayer(s, p);
}

export function baseWallCells() {
  const cells = [];
  for (let gx = 11; gx <= 14; gx++) cells.push([gx, 23]);
  for (let gy = 24; gy <= 25; gy++) { cells.push([11, gy]); cells.push([14, gy]); }
  return cells;
}

function spawnPlayer(s, p) {
  s.tanks.push({
    id: s.nextId++, player: p, enemy: -1, x: p === 0 ? 64 : 128, y: 192, dir: 0,
    speed: SPEC.PLAYER_SPEED, shieldT: SPEC.SPAWN_SHIELD, spawnT: SPEC.SPAWN_FLASH,
    hp: 1, flash: false, fireCd: 0, moving: false, slide: 0, slideDir: 0, prevFire: false,
  });
}

function spawnEnemy(s) {
  const type = s.spawnQueue.shift();
  const spec = SPEC.ENEMY[type];
  const px = [0, 96, 192][s.spawnPoint];
  s.spawnPoint = (s.spawnPoint + 1) % 3;
  const loopBoost = 1 + 0.1 * s.stageLoop;
  s.tanks.push({
    id: s.nextId++, player: -1, enemy: type, x: px, y: 0, dir: 2,
    speed: spec.speed * loopBoost, shieldT: 0, spawnT: SPEC.SPAWN_FLASH,
    hp: spec.hp, flash: SPEC.BONUS_TANKS.includes(s.spawned), fireCd: SPEC.AI_FIRE_COOLDOWN,
    moving: true, slide: 0, slideDir: 0, prevFire: false,
  });
  s.spawned++;
}

// --- collision ---
function tankBlocked(s, tank, nx, ny) {
  if (nx < 0 || ny < 0 || nx > SPEC.FIELD - 16 || ny > SPEC.FIELD - 16) return true;
  const x0 = Math.floor(nx / 8), y0 = Math.floor(ny / 8);
  const x1 = Math.floor((nx + 15.999) / 8), y1 = Math.floor((ny + 15.999) / 8);
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
    const t = g(s, gx, gy);
    if (t === T.BRICK || t === T.STEEL || t === T.WATER) return true;
  }
  // base
  if (s.baseAlive && rectHit(nx, ny, 16, 16, 96, 192, 16, 16)) return true;
  // other tanks (spawn-flash tanks have no collision body yet)
  for (const o of s.tanks) {
    if (o.id !== tank.id && o.spawnT <= 0 && rectHit(nx, ny, 16, 16, o.x, o.y, 16, 16)) return true;
  }
  return false;
}

function rectHit(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function onIce(s, tank) {
  const gx = Math.floor((tank.x + 8) / 8), gy = Math.floor((tank.y + 8) / 8);
  return gx >= 0 && gy >= 0 && gx < 26 && gy < 26 && g(s, gx, gy) === T.ICE;
}

// --- movement ---
function moveTank(s, tank, dir, run) {
  if (dir !== tank.dir) {
    const wasVert = tank.dir === 0 || tank.dir === 2;
    const isVert = dir === 0 || dir === 2;
    if (wasVert !== isVert) { // snap perpendicular axis to 8px
      if (isVert) tank.x = Math.round(tank.x / 8) * 8;
      else tank.y = Math.round(tank.y / 8) * 8;
    }
    tank.dir = dir;
  }
  tank.moving = run;
  if (!run) return false;
  const nx = tank.x + DX[dir] * tank.speed, ny = tank.y + DY[dir] * tank.speed;
  if (tankBlocked(s, tank, nx, ny)) return true; // blocked
  tank.x = nx; tank.y = ny;
  return false;
}

function fire(s, tank, ev) {
  const isP = tank.player >= 0;
  const star = isP ? s.stars[tank.player] : 0;
  const maxB = isP ? (star >= 2 ? 2 : 1) : 1;
  const alive = s.bullets.filter(b => b.owner === tank.id).length;
  if (alive >= maxB || tank.fireCd > 0) return;
  const speed = isP ? (star >= 1 ? SPEC.BULLET_FAST : SPEC.BULLET_SLOW) : SPEC.ENEMY[tank.enemy].bullet;
  const cx = tank.x + 8, cy = tank.y + 8;
  s.bullets.push({
    x: cx + DX[tank.dir] * 8 - 2, y: cy + DY[tank.dir] * 8 - 2,
    dir: tank.dir, speed, owner: tank.id, fromPlayer: isP ? tank.player : -1,
    power: isP && star >= 3,
  });
  tank.fireCd = SPEC.FIRE_COOLDOWN;
  ev.push({ t: 'fire', p: isP });
}

// --- bullets ---
function stepBullets(s, ev) {
  for (const b of s.bullets) {
    if (b.dead) continue;
    b.x += DX[b.dir] * b.speed; b.y += DY[b.dir] * b.speed;
    // out of bounds
    if (b.x < -4 || b.y < -4 || b.x > SPEC.FIELD || b.y > SPEC.FIELD) {
      b.dead = true; ev.push({ t: 'boomS', x: b.x + 2, y: b.y + 2, quiet: b.fromPlayer < 0 }); continue;
    }
    // terrain: sample two leading-edge points
    const pts = leadingPoints(b);
    let hitTerrain = false, hitSteel = false;
    for (const [px, py] of pts) {
      const gx = Math.floor(px / 8), gy = Math.floor(py / 8);
      if (gx < 0 || gy < 0 || gx > 25 || gy > 25) continue;
      const t = g(s, gx, gy);
      if (t === T.BRICK) {
        destroyPair(s, gx, gy, b.dir); hitTerrain = true; ev.push({ t: 'brick' });
      } else if (t === T.STEEL) {
        if (b.power) { destroyPair(s, gx, gy, b.dir); ev.push({ t: 'brick' }); }
        else hitSteel = true;
        hitTerrain = true;
      }
    }
    if (hitTerrain) {
      b.dead = true; ev.push({ t: 'boomS', x: b.x + 2, y: b.y + 2 });
      if (hitSteel) ev.push({ t: 'steel' });
      continue;
    }
    // base
    if (s.baseAlive && rectHit(b.x, b.y, 4, 4, 96, 192, 16, 16)) {
      b.dead = true; s.baseAlive = false;
      ev.push({ t: 'boomB', x: 104, y: 200 }, { t: 'baseDie' });
      continue;
    }
    // tanks
    for (const tk of s.tanks) {
      if (tk.id === b.owner || tk.spawnT > 0) continue;
      const enemyBullet = b.fromPlayer < 0;
      if (enemyBullet && tk.player < 0) continue;          // enemy fire passes enemies
      if (!enemyBullet && tk.player >= 0) continue;        // player fire passes players
      if (!rectHit(b.x, b.y, 4, 4, tk.x, tk.y, 16, 16)) continue;
      b.dead = true;
      if (tk.shieldT > 0) { ev.push({ t: 'steel' }); break; }
      hitTank(s, tk, b, ev);
      break;
    }
    if (b.dead) continue;
    // bullet vs bullet (player vs enemy cancel)
    for (const o of s.bullets) {
      if (o === b || o.dead) continue;
      if ((b.fromPlayer < 0) === (o.fromPlayer < 0)) continue;
      if (rectHit(b.x, b.y, 4, 4, o.x, o.y, 4, 4)) { b.dead = true; o.dead = true; break; }
    }
  }
  s.bullets = s.bullets.filter(b => !b.dead);
}

function leadingPoints(b) {
  const x0 = b.x, y0 = b.y, x1 = b.x + 3.999, y1 = b.y + 3.999;
  if (b.dir === 0) return [[x0, y0], [x1, y0]];
  if (b.dir === 2) return [[x0, y1], [x1, y1]];
  if (b.dir === 3) return [[x0, y0], [x0, y1]];
  return [[x1, y0], [x1, y1]];
}

function destroyPair(s, gx, gy, dir) {
  // 16px-aligned pair perpendicular to bullet flight
  if (dir === 0 || dir === 2) { const x0 = gx & ~1; setG(s, x0, gy, 0); setG(s, x0 + 1, gy, 0); }
  else { const y0 = gy & ~1; setG(s, gx, y0, 0); setG(s, gx, y0 + 1, 0); }
}

function hitTank(s, tk, b, ev) {
  if (tk.player >= 0) { // player dies
    killPlayer(s, tk, ev);
    return;
  }
  tk.hp--;
  if (tk.hp > 0) { ev.push({ t: 'steel' }); return; }
  // enemy destroyed
  tk.dead = true;
  ev.push({ t: 'boomB', x: tk.x + 8, y: tk.y + 8 }, { t: 'kill' });
  const sc = SPEC.ENEMY[tk.enemy].score;
  if (b && b.fromPlayer >= 0) {
    s.score[b.fromPlayer] += sc;
    s.kills[b.fromPlayer][tk.enemy]++;
    ev.push({ t: 'score', v: sc, x: tk.x + 8, y: tk.y + 8 });
  }
  if (tk.flash) dropPowerup(s, ev);
}

function killPlayer(s, tk, ev) {
  tk.dead = true;
  ev.push({ t: 'boomB', x: tk.x + 8, y: tk.y + 8 }, { t: 'playerDie' });
  const p = tk.player;
  s.stars[p] = 0;
  if (s.lives[p] > 0) { s.lives[p]--; spawnPlayer(s, p); }
}

function dropPowerup(s, ev) {
  const kinds = ['star', 'helmet', 'grenade', 'timer', 'shovel', 'tank'];
  const kind = kinds[Math.floor(rand(s) * kinds.length)];
  // random 8px-aligned spot, keep off the base block
  let x, y, tries = 0;
  do {
    x = Math.floor(rand(s) * ((SPEC.FIELD - 16) / 8 + 1)) * 8;
    y = Math.floor(rand(s) * ((SPEC.FIELD - 16) / 8 + 1)) * 8;
    tries++;
  } while (rectHit(x, y, 16, 16, 88, 184, 32, 32) && tries < 50);
  s.powerup = { kind, x, y };
  ev.push({ t: 'pspawn' });
}

function takePowerup(s, p, ev) {
  const kind = s.powerup.kind;
  s.powerup = null;
  s.score[p] += SPEC.POWERUP_SCORE;
  ev.push({ t: 'ptake', kind }, { t: 'score', v: SPEC.POWERUP_SCORE });
  if (kind === 'star') s.stars[p] = Math.min(3, s.stars[p] + 1);
  else if (kind === 'helmet') { const tk = playerTank(s, p); if (tk) tk.shieldT = SPEC.HELMET_SHIELD; }
  else if (kind === 'grenade') {
    for (const tk of s.tanks) if (tk.enemy >= 0 && tk.spawnT <= 0) {
      tk.dead = true; ev.push({ t: 'boomB', x: tk.x + 8, y: tk.y + 8 });
    }
  }
  else if (kind === 'timer') s.freezeT = SPEC.FREEZE_T;
  else if (kind === 'shovel') { s.shovelT = SPEC.SHOVEL_T; for (const [gx, gy] of baseWallCells()) setG(s, gx, gy, T.STEEL); }
  else if (kind === 'tank') s.lives[p]++;
}

export function playerTank(s, p) { return s.tanks.find(t => t.player === p && !t.dead) || null; }

// --- enemy AI (all randomness via state.rngS) ---
function stepEnemy(s, tk, ev) {
  if (s.freezeT > 0) { tk.moving = false; return; }
  const aligned = (tk.x % 8 === 0) && (tk.y % 8 === 0);
  if (aligned) {
    const r = rand(s);
    if (r < SPEC.AI_TOBASE) tk.dir = dirToBase(s, tk);
    else if (r < SPEC.AI_TOBASE + (1 - SPEC.AI_KEEP - SPEC.AI_TOBASE)) tk.dir = Math.floor(rand(s) * 4);
  }
  const blocked = moveTank(s, tk, tk.dir, true);
  if (blocked) {
    const r = rand(s);
    tk.dir = r < 0.5 ? dirToBase(s, tk) : Math.floor(rand(s) * 4);
  }
  if (tk.fireCd <= 0 && rand(s) < SPEC.AI_FIRE) fire(s, tk, ev);
}

function dirToBase(s, tk) {
  const dx = 96 - tk.x, dy = 192 - tk.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}

// --- main step ---
export function step(s, inputs = []) {
  const ev = [];
  s.frame++;
  const in1 = inputs[0] || {}, in2 = inputs[1] || {};
  const startEdge = (in1.start || in2.start) && !s.prevStart;
  s.prevStart = !!(in1.start || in2.start);

  switch (s.phase) {
    case 'title': {
      if (edge(s, in1, 'u') || edge(s, in1, 'd')) { s.menuIdx = 1 - s.menuIdx; ev.push({ t: 'steel' }); }
      if (startEdge || edgeFire(s, in1)) {
        s.players = s.menuIdx + 1;
        resetRun(s);
        toIntro(s, ev);
      }
      break;
    }
    case 'intro': {
      if (++s.phaseT >= SPEC.INTRO_T) { s.phase = 'play'; s.phaseT = 0; }
      break;
    }
    case 'play': {
      if (startEdge) { s.phase = 'pause'; ev.push({ t: 'pause' }); break; }
      stepPlay(s, [in1, in2], ev);
      break;
    }
    case 'pause': {
      if (startEdge) { s.phase = 'play'; ev.push({ t: 'unpause' }); }
      break;
    }
    case 'clear': {
      if (++s.phaseT >= SPEC.CLEAR_T) { s.phase = 'tally'; s.phaseT = 0; }
      break;
    }
    case 'over': {
      if (++s.phaseT >= SPEC.OVER_T) { s.phase = 'tally'; s.phaseT = 0; }
      break;
    }
    case 'tally': {
      s.phaseT++;
      if (s.phaseT > 60 && (startEdge || edgeFire(s, in1)) || s.phaseT >= SPEC.TALLY_T) {
        const total = s.score[0] + s.score[1];
        if (total > s.hiScore) { s.hiScore = total; ev.push({ t: 'hiscore', v: total }); }
        if (s.gameOver) { s.phase = 'title'; s.phaseT = 0; s.gameOver = false; }
        else {
          s.stageIdx++;
          if (s.stages && s.stageIdx >= s.stages.length) { s.stageIdx = 0; s.stageLoop++; }
          toIntro(s, ev);
        }
      }
      break;
    }
  }
  return ev;
}

function resetRun(s) {
  s.score = [0, 0]; s.lives = [SPEC.LIVES - 1, SPEC.LIVES - 1]; s.stars = [0, 0];
  s.stageIdx = 0; s.stageLoop = 0; s.gameOver = false;
}

function toIntro(s, ev) {
  s.phase = 'intro'; s.phaseT = 0;
  loadStage(s, s.stages[s.stageIdx]);
  ev.push({ t: 'stagestart', n: s.stageIdx + 1 });
}

function edge(s, inp, key) { // per-frame edge detection kept simple: title only needs repeat-free-ish
  const k = '_prev_' + key;
  const now = !!inp[key];
  const was = !!s[k];
  s[k] = now;
  return now && !was;
}
function edgeFire(s, inp) { return edge(s, inp, 'f'); }

function stepPlay(s, ins, ev) {
  // timers
  if (s.freezeT > 0) s.freezeT--;
  if (s.shovelT > 0 && --s.shovelT === 0) {
    for (const [gx, gy] of baseWallCells()) setG(s, gx, gy, T.BRICK);
  }
  // enemy spawning
  if (s.spawnQueue.length > 0) {
    const onField = s.tanks.filter(t => t.enemy >= 0).length;
    if (s.spawnT <= 0 && onField < SPEC.ENEMY_CAP) { spawnEnemy(s); s.spawnT = s.spawned < 3 ? 30 : SPEC.ENEMY_INTERVAL; }
    else s.spawnT--;
  }
  // tanks
  for (const tk of s.tanks) {
    if (tk.fireCd > 0) tk.fireCd--;
    if (tk.shieldT > 0) tk.shieldT--;
    if (tk.spawnT > 0) {
      tk.spawnT--;
      // stay in the flash until the landing spot is free (no-overlap invariant)
      if (tk.spawnT === 0 && s.tanks.some(o => o.id !== tk.id && o.spawnT <= 0 && rectHit(tk.x, tk.y, 16, 16, o.x, o.y, 16, 16))) tk.spawnT = 1;
      continue;
    }
    if (tk.player >= 0) {
      const inp = ins[tk.player] || {};
      const dir = inp.u ? 0 : inp.d ? 2 : inp.l ? 3 : inp.r ? 1 : -1;
      if (dir >= 0) {
        moveTank(s, tk, dir, true);
        if (onIce(s, tk)) { tk.slide = 16; tk.slideDir = tk.dir; }
      } else if (tk.slide > 0 && onIce(s, tk)) {
        tk.slide--;
        const nx = tk.x + DX[tk.slideDir] * 0.5, ny = tk.y + DY[tk.slideDir] * 0.5;
        if (!tankBlocked(s, tk, nx, ny)) { tk.x = nx; tk.y = ny; }
        tk.moving = false;
      } else { tk.moving = false; tk.slide = 0; }
      if (inp.f) fire(s, tk, ev);
      // powerup pickup
      if (s.powerup && rectHit(tk.x, tk.y, 16, 16, s.powerup.x, s.powerup.y, 16, 16)) takePowerup(s, tk.player, ev);
    } else {
      stepEnemy(s, tk, ev);
    }
  }
  stepBullets(s, ev);
  s.tanks = s.tanks.filter(t => !t.dead);
  // outcomes
  const playersAlive = s.tanks.some(t => t.player >= 0) ||
    (s.players > 1 && (s.lives[0] > 0 || s.lives[1] > 0));
  if (!s.baseAlive || !playersAlive) {
    if (!s.gameOver) { s.gameOver = true; s.phase = 'over'; s.phaseT = 0; ev.push({ t: 'over' }); }
    return;
  }
  if (s.spawnQueue.length === 0 && !s.tanks.some(t => t.enemy >= 0)) {
    s.phase = 'clear'; s.phaseT = 0; ev.push({ t: 'clear' });
  }
}

// --- hashing for replay/determinism instruments ---
export function hashState(s) {
  const parts = [s.phase, s.frame, s.stageIdx, s.baseAlive ? 1 : 0,
    s.score[0], s.score[1], s.lives[0], s.lives[1], s.stars[0], s.stars[1], s.rngS];
  for (const tk of s.tanks) parts.push(tk.player, tk.enemy, r2(tk.x), r2(tk.y), tk.dir, tk.hp, tk.shieldT);
  for (const b of s.bullets) parts.push(r2(b.x), r2(b.y), b.dir);
  let i = 0;
  for (const c of s.grid) { parts.push(i % 97 === 0 ? c : 0); i++; } // sampled grid
  const str = parts.join(',');
  let h = 5381;
  for (let j = 0; j < str.length; j++) h = ((h << 5) + h + str.charCodeAt(j)) | 0;
  return (h >>> 0).toString(16);
}
function r2(x) { return Math.round(x * 100) / 100; }
