// core2.mjs — homestead deterministic core. Zero DOM/IO; all randomness from state.rngS.
// step2(state, inputs) mutates in place, returns events[]. 60 Hz fixed step.
// Inputs are WORLD-space: { d: 0..3|-1, f, e, b, sel, start } — camera yaw never reaches core.

export const SPEC2 = {
  N: 24,                       // world tiles per side; 1 tile = 1 unit
  TANK: 0.8,                   // tank footprint (square, axis-aligned)
  BULLET_R: 0.1,
  ALIGN_EPS: 0.02,             // "at tile center" threshold for AI decisions
  PLAYER_SPEED: 0.06,
  ENEMY_SPEED: [0.035, 0.05],  // basic, fast
  WAVE1_SLOW: 0.8,             // wave 1 speed multiplier (gentle first wave)
  BULLET_SPEED: 0.25,
  FIRE_CD: 20,
  PLAYER_MAX_BULLETS: 2,
  DAY_T: 3600, DUSK_T: 600, NIGHT_MAX: 10800,
  OVER_T: 180,
  WAVE_BASE: 2,                // enemies per wave = WAVE_BASE + wave
  ALIVE_CAP: 3,
  SPAWN_INT: 240,
  RESPAWN_T: 120, SHIELD_T: 180,
  CORE_HP: 3, HOUSE_HP: 6, WOOD_HP: 2, BRICK_HP: 4,
  SCRAP_KILL: 2, SCRAP_TUFT: 1, SEED_CHANCE: 0.3,
  COST_WOOD: 1, COST_BRICK: 3,
  FLOWER_T: 1200,              // frames per growth stage (3 stages)
  CAT_SPEED: 0.045, CAT_FOLLOW: 2, PET_DIST: 1.2, PET_CD: 300,
  ENEMY_FIRE_P: 0.015, ENEMY_FIRE_CD: 40,
};

export const T2 = { GRASS: 0, DIRT: 1, WATER: 2 };
export const O2 = { NONE: 0, TUFT: 1, WOOD: 2, BRICK: 3, TREE: 4, HOUSE: 5, CORE: 6 };
export const DIRS2 = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W

export function rand2(s) { // mulberry32 carried in state
  s.rngS = (s.rngS + 0x6D2B79F5) | 0;
  let t = s.rngS;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const N = SPEC2.N;
export const idx2 = (x, z) => z * N + x;

export function makeState2(opts = {}) {
  const s = {
    frame: 0, rngS: (opts.seed ?? 1) | 0,
    phase: 'title', phaseT: 0,
    wave: 0,                    // completed waves; current night wave = wave + 1
    terrain: new Uint8Array(N * N),
    objects: new Uint8Array(N * N),
    objHp: new Uint8Array(N * N),
    coreHp: SPEC2.CORE_HP,
    coreTile: null,             // set by worldGen
    tanks: [], bullets: [], flowers: [],
    cat: null,
    scrap: 4, seeds: 1,         // small starter kit
    buildMode: false, buildSel: 1, prevEdge: {},
    spawnQueue: [], spawnT: 0,
    stats: { waves: 0, blooms: 0, pets: 0, kills: 0 },
    prevIn: [{}],
  };
  worldGen2(s);
  return s;
}

export function worldGen2(s) {
  const { terrain, objects, objHp } = s;
  terrain.fill(T2.GRASS); objects.fill(O2.NONE); objHp.fill(0);
  // pond NE
  for (let z = 2; z <= 5; z++) for (let x = 16; x <= 20; x++)
    if (!((x === 16 || x === 20) && (z === 2 || z === 5))) terrain[idx2(x, z)] = T2.WATER;
  // house x9..13, z4..7; door (11,7); core (11,5); interior dirt
  for (let x = 9; x <= 13; x++) for (let z = 4; z <= 7; z++) {
    const edge = x === 9 || x === 13 || z === 4 || z === 7;
    terrain[idx2(x, z)] = T2.DIRT;
    if (edge && !(x === 11 && z === 7)) { objects[idx2(x, z)] = O2.HOUSE; objHp[idx2(x, z)] = SPEC2.HOUSE_HP; }
  }
  objects[idx2(11, 5)] = O2.CORE; s.coreTile = [11, 5];
  // dirt path from door to south edge
  for (let z = 8; z < N; z++) terrain[idx2(11, z)] = T2.DIRT;
  // trees
  for (const [x, z] of [[3, 3], [4, 4], [20, 9], [19, 10], [4, 17], [18, 18], [6, 9], [15, 15]]) {
    objects[idx2(x, z)] = O2.TREE;
  }
  // grass tufts scattered on plain grass tiles
  let placed = 0;
  while (placed < 30) {
    const x = Math.floor(rand2(s) * N), z = Math.floor(rand2(s) * N);
    const i = idx2(x, z);
    if (terrain[i] === T2.GRASS && objects[i] === O2.NONE && !(x >= 8 && x <= 14 && z >= 3 && z <= 10)) {
      objects[i] = O2.TUFT; placed++;
    }
  }
  // player tank in front of the door
  s.tanks = [{ player: 0, x: 11.5, z: 9.5, dir: 0, type: -1, hp: 1, speed: SPEC2.PLAYER_SPEED, fireCd: 0, shieldT: SPEC2.SHIELD_T, respawnT: 0, moving: false }];
  // cat naps by the house
  s.cat = { x: 13.8, z: 8.6, dir: 2, state: 'follow', petCd: 0 };
}

export function playerTank2(s) { return s.tanks.find(t => t.player === 0); }

export function solidForTank2(s, x, z) { // tile coords (ints)
  if (x < 0 || x >= N || z < 0 || z >= N) return true;
  const i = idx2(x, z);
  if (s.terrain[i] === T2.WATER) return true;
  const o = s.objects[i];
  return o === O2.WOOD || o === O2.BRICK || o === O2.TREE || o === O2.HOUSE || o === O2.CORE;
}

function setPhase(s, phase, ev) {
  s.phase = phase; s.phaseT = 0;
  ev.push({ t: 'phase', phase, wave: s.wave + 1 });
}

function startNight(s, ev) {
  const count = SPEC2.WAVE_BASE + s.wave + 1;
  s.spawnQueue = [];
  for (let i = 0; i < count; i++) {
    // wave<=2: all basic; later: every 3rd is fast
    const fast = (s.wave + 1) > 2 && (i % 3 === 2);
    s.spawnQueue.push(fast ? 1 : 0);
  }
  s.spawnT = 1;
  setPhase(s, 'night', ev);
}

const SPAWN_PTS = [[0.5, 0.5], [23.5, 0.5], [0.5, 23.5], [23.5, 23.5], [11.5, 23.5]];

function trySpawnEnemy(s, ev) {
  if (!s.spawnQueue.length) return;
  const alive = s.tanks.filter(t => t.player < 0).length;
  if (alive >= SPEC2.ALIVE_CAP) return;
  if (--s.spawnT > 0) return;
  const pt = SPAWN_PTS[Math.floor(rand2(s) * SPAWN_PTS.length)];
  // don't land on the player
  const p = playerTank2(s);
  if (p && Math.abs(p.x - pt[0]) < 1.5 && Math.abs(p.z - pt[1]) < 1.5) { s.spawnT = 30; return; }
  const type = s.spawnQueue.shift();
  const slow = (s.wave + 1) === 1 ? SPEC2.WAVE1_SLOW : 1;
  s.tanks.push({
    player: -1, x: pt[0], z: pt[1], dir: 2, type, hp: 1,
    speed: SPEC2.ENEMY_SPEED[type] * slow, fireCd: SPEC2.ENEMY_FIRE_CD, shieldT: 60, respawnT: 0, moving: false,
  });
  s.spawnT = SPEC2.SPAWN_INT;
  ev.push({ t: 'espawn', x: pt[0], z: pt[1] });
}

// ---- movement (tank footprint 0.8, tile-center corridors) ----
const HALF = SPEC2.TANK / 2;

function tankBlockedAt(s, self, x, z) { // center candidate; true if colliding
  const e = HALF - 0.01;
  for (const [ox, oz] of [[-e, -e], [e, -e], [-e, e], [e, e]]) {
    if (solidForTank2(s, Math.floor(x + ox), Math.floor(z + oz))) return true;
  }
  for (const o of s.tanks) {
    if (o === self || o.respawnT > 0) continue;
    if (Math.abs(o.x - x) < SPEC2.TANK - 0.01 && Math.abs(o.z - z) < SPEC2.TANK - 0.01) return true;
  }
  return false;
}

function moveTank(s, t, dir) {
  if (dir !== t.dir && (dir & 1) !== (t.dir & 1)) { // axis change: snap perp to tile center
    if (dir & 1) { const sz = Math.floor(t.z) + 0.5; if (!tankBlockedAt(s, t, t.x, sz)) t.z = sz; }
    else { const sx = Math.floor(t.x) + 0.5; if (!tankBlockedAt(s, t, sx, t.z)) t.x = sx; }
  }
  t.dir = dir;
  const [dx, dz] = DIRS2[dir];
  let nx = t.x + dx * t.speed, nz = t.z + dz * t.speed;
  if (tankBlockedAt(s, t, nx, nz)) {
    // slide up to the boundary
    if (dx) nx = dx > 0 ? Math.ceil(t.x + HALF) - HALF - 0.001 : Math.floor(t.x - HALF) + HALF + 0.001;
    if (dz) nz = dz > 0 ? Math.ceil(t.z + HALF) - HALF - 0.001 : Math.floor(t.z - HALF) + HALF + 0.001;
    if (tankBlockedAt(s, t, nx, nz)) { t.moving = false; return false; }
  }
  t.x = nx; t.z = nz; t.moving = true;
  return true;
}

function fireTank(s, t, ev) {
  if (t.fireCd > 0) return;
  const mine = s.bullets.filter(b => b.owner === t).length;
  if (t.player >= 0 && mine >= SPEC2.PLAYER_MAX_BULLETS) return;
  if (t.player < 0 && mine >= 1) return;
  const [dx, dz] = DIRS2[t.dir];
  s.bullets.push({ x: t.x + dx * 0.5, z: t.z + dz * 0.5, dir: t.dir, owner: t, p: t.player >= 0 });
  t.fireCd = t.player < 0 ? SPEC2.ENEMY_FIRE_CD : SPEC2.FIRE_CD;
  ev.push({ t: 'fire', p: t.player >= 0 });
}

function respawnPlayer(s, t) {
  t.x = 11.5; t.z = 9.5; t.dir = 0;
  t.respawnT = 0; t.shieldT = SPEC2.SHIELD_T;
}

export function facingTile2(s) { // tile the player is looking at
  const p = playerTank2(s);
  if (!p) return null;
  const [dx, dz] = DIRS2[p.dir];
  return [Math.floor(p.x + dx), Math.floor(p.z + dz)];
}

export function buildLegal2(s, x, z) {
  if (x < 0 || x >= N || z < 0 || z >= N) return false;
  const i = idx2(x, z);
  if (s.terrain[i] === T2.WATER || s.objects[i] !== O2.NONE) return false;
  if (s.flowers.some(f => f.x === x && f.z === z)) return false;
  for (const t of s.tanks) {
    if (t.respawnT > 0) continue;
    if (Math.abs(t.x - (x + 0.5)) < 0.5 + HALF && Math.abs(t.z - (z + 0.5)) < 0.5 + HALF) return false;
  }
  if (s.cat && s.cat.state !== 'home' &&
      Math.abs(s.cat.x - (x + 0.5)) < 0.85 && Math.abs(s.cat.z - (z + 0.5)) < 0.85) return false;
  return true;
}

function tryPlace(s, ev) {
  const ft = facingTile2(s);
  if (!ft) return;
  const [x, z] = ft;
  const type = s.buildSel === 2 ? O2.BRICK : O2.WOOD;
  const cost = type === O2.BRICK ? SPEC2.COST_BRICK : SPEC2.COST_WOOD;
  if (s.scrap < cost || !buildLegal2(s, x, z)) { ev.push({ t: 'deny' }); return; }
  s.scrap -= cost;
  const i = idx2(x, z);
  s.objects[i] = type;
  s.objHp[i] = type === O2.BRICK ? SPEC2.BRICK_HP : SPEC2.WOOD_HP;
  ev.push({ t: 'place', x, z, type });
}

function tryInteract(s, ev) { // E: pet the cat if in reach, else plant a flower
  const p = playerTank2(s);
  if (s.cat && s.cat.state !== 'home' && s.cat.petCd <= 0 &&
      Math.abs(s.cat.x - p.x) <= SPEC2.PET_DIST && Math.abs(s.cat.z - p.z) <= SPEC2.PET_DIST) {
    s.cat.petCd = SPEC2.PET_CD;
    s.stats.pets++;
    ev.push({ t: 'pet', x: s.cat.x, z: s.cat.z });
    return;
  }
  const ft = facingTile2(s);
  if (!ft) return;
  const [x, z] = ft;
  if (x < 0 || x >= N || z < 0 || z >= N) { ev.push({ t: 'deny' }); return; }
  const i = idx2(x, z);
  if (s.seeds > 0 && s.terrain[i] === T2.GRASS && s.objects[i] === O2.NONE &&
      !s.flowers.some(f => f.x === x && f.z === z)) {
    s.seeds--;
    s.flowers.push({ x, z, stage: 0, t: 0 });
    ev.push({ t: 'plant', x, z });
  } else ev.push({ t: 'deny' });
}

function simFlowers(s, ev) {
  for (const f of s.flowers) {
    if (f.stage >= 2) continue;
    if (++f.t >= SPEC2.FLOWER_T) {
      f.t = 0; f.stage++;
      if (f.stage === 2) { s.stats.blooms++; ev.push({ t: 'bloom', x: f.x, z: f.z }); }
      else ev.push({ t: 'grow', x: f.x, z: f.z });
    }
  }
}

function simCat(s, ev) {
  const c = s.cat;
  if (!c) return;
  if (c.petCd > 0) c.petCd--;
  if (s.phase === 'night') { c.state = 'home'; return; }
  if (c.state === 'home') { c.state = 'follow'; c.x = 11.5; c.z = 8.2; } // comes out the door at dawn
  const p = playerTank2(s);
  if (!p || p.respawnT > 0) return;
  const dx = p.x - c.x, dz = p.z - c.z;
  if (Math.abs(dx) + Math.abs(dz) > SPEC2.CAT_FOLLOW) {
    const stepx = Math.abs(dx) > Math.abs(dz);
    const d = stepx ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
    const [mx, mz] = DIRS2[d];
    const nx = c.x + mx * SPEC2.CAT_SPEED, nz = c.z + mz * SPEC2.CAT_SPEED;
    if (!solidForTank2(s, Math.floor(nx), Math.floor(nz))) { c.x = nx; c.z = nz; c.dir = d; }
    else { // slip along the other axis
      const d2 = stepx ? (dz > 0 ? 2 : 0) : (dx > 0 ? 1 : 3);
      const [ox, oz] = DIRS2[d2];
      const qx = c.x + ox * SPEC2.CAT_SPEED, qz = c.z + oz * SPEC2.CAT_SPEED;
      if (!solidForTank2(s, Math.floor(qx), Math.floor(qz))) { c.x = qx; c.z = qz; c.dir = d2; }
    }
  }
}

function simPlayer(s, inp, ev) {
  const p = playerTank2(s);
  if (!p) return;
  if (p.respawnT > 0) { if (--p.respawnT === 0) respawnPlayer(s, p); return; }
  if (p.fireCd > 0) p.fireCd--;
  if (p.shieldT > 0) p.shieldT--;
  p.moving = false;
  if (inp.d >= 0) moveTank(s, p, inp.d);
  const prev = s.prevEdge || {};
  const dayish = s.phase !== 'night';
  if (inp.b && !prev.b && dayish) { s.buildMode = !s.buildMode; ev.push({ t: s.buildMode ? 'buildon' : 'buildoff' }); }
  if (s.phase === 'night') s.buildMode = false;
  if (inp.sel) s.buildSel = inp.sel;
  if (s.buildMode) {
    if (inp.f && !prev.f) tryPlace(s, ev);
  } else if (inp.f) fireTank(s, p, ev);
  if (inp.e && !prev.e && dayish) tryInteract(s, ev);
  s.prevEdge = { f: !!inp.f, b: !!inp.b, e: !!inp.e };
  // mowing: driving over a tuft harvests it
  const ti = idx2(Math.floor(p.x), Math.floor(p.z));
  if (s.objects[ti] === O2.TUFT) {
    s.objects[ti] = O2.NONE;
    s.scrap += SPEC2.SCRAP_TUFT;
    const seed = rand2(s) < SPEC2.SEED_CHANCE;
    if (seed) s.seeds++;
    ev.push({ t: 'mow', seed });
  }
}

// enemy decides at tile centers: 70% toward core, 20% toward player, 10% random
function enemyDir(s, t) {
  const r = rand2(s);
  let tx, tz;
  const p = playerTank2(s);
  if (r < 0.7 || !p) { [tx, tz] = s.coreTile; tx += 0.5; tz += 0.5; }
  else if (r < 0.9) { tx = p.x; tz = p.z; }
  else return Math.floor(rand2(s) * 4);
  const dx = tx - t.x, dz = tz - t.z;
  if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? 1 : 3;
  return dz > 0 ? 2 : 0;
}

function simEnemies(s, ev) {
  for (const t of s.tanks) {
    if (t.player >= 0) continue;
    if (t.fireCd > 0) t.fireCd--;
    if (t.shieldT > 0) t.shieldT--;
    const alignedX = Math.abs(t.x - (Math.floor(t.x) + 0.5)) < SPEC2.ALIGN_EPS;
    const alignedZ = Math.abs(t.z - (Math.floor(t.z) + 0.5)) < SPEC2.ALIGN_EPS;
    if ((alignedX && alignedZ) || !t.moving) {
      let d = enemyDir(s, t);
      if (!moveTank(s, t, d)) {
        for (const alt of [(d + 1) & 3, (d + 3) & 3, (d + 2) & 3]) {
          if (moveTank(s, t, alt)) break;
        }
      }
    } else {
      moveTank(s, t, t.dir);
    }
    // crush flowers under the treads
    const ti = idx2(Math.floor(t.x), Math.floor(t.z));
    const fi = s.flowers.findIndex(f => idx2(f.x, f.z) === ti);
    if (fi >= 0) { const f = s.flowers[fi]; s.flowers.splice(fi, 1); ev.push({ t: 'crush', x: f.x, z: f.z }); }
    if (t.fireCd <= 0 && rand2(s) < SPEC2.ENEMY_FIRE_P) fireTank(s, t, ev);
  }
}

function hitObject(s, b, x, z, ev) { // returns true if the bullet stops here
  if (x < 0 || x >= N || z < 0 || z >= N) return false;
  const i = idx2(x, z);
  const o = s.objects[i];
  if (o === O2.NONE || o === O2.TUFT) return false;
  if (o === O2.TREE) { ev.push({ t: 'thud', x, z }); return true; }
  if (o === O2.CORE) {
    if (b.p) { ev.push({ t: 'thud', x, z }); return true; } // player can't hurt own core
    s.coreHp--; ev.push({ t: 'corehit', hp: s.coreHp });
    return true;
  }
  s.objHp[i]--;
  if (s.objHp[i] <= 0) { const type = o; s.objects[i] = O2.NONE; ev.push({ t: 'bdestroy', x, z, type }); }
  else ev.push({ t: 'chip', x, z });
  return true;
}

function simBullets(s, ev) {
  const dead = new Set();
  for (const b of s.bullets) {
    const [dx, dz] = DIRS2[b.dir];
    b.x += dx * SPEC2.BULLET_SPEED; b.z += dz * SPEC2.BULLET_SPEED;
    if (b.x < -0.5 || b.x > N + 0.5 || b.z < -0.5 || b.z > N + 0.5) { dead.add(b); continue; }
    if (hitObject(s, b, Math.floor(b.x), Math.floor(b.z), ev)) { dead.add(b); ev.push({ t: 'boomS', x: b.x, z: b.z, quiet: true }); continue; }
    for (const t of s.tanks) {
      if (t === b.owner || t.respawnT > 0) continue;
      const friendly = (b.p && t.player >= 0) || (!b.p && t.player < 0);
      if (friendly) continue;
      if (Math.abs(t.x - b.x) < HALF + SPEC2.BULLET_R && Math.abs(t.z - b.z) < HALF + SPEC2.BULLET_R) {
        dead.add(b);
        if (t.shieldT > 0) { ev.push({ t: 'ding' }); break; }
        if (t.player >= 0) {
          t.respawnT = SPEC2.RESPAWN_T;
          ev.push({ t: 'playerDie' }); ev.push({ t: 'boomB', x: t.x, z: t.z });
        } else {
          s.tanks.splice(s.tanks.indexOf(t), 1);
          s.scrap += SPEC2.SCRAP_KILL; s.stats.kills++;
          ev.push({ t: 'kill', x: t.x, z: t.z }); ev.push({ t: 'boomB', x: t.x, z: t.z });
        }
        break;
      }
    }
  }
  // bullet-vs-bullet cancel (player vs enemy)
  for (const a of s.bullets) for (const b of s.bullets) {
    if (a === b || dead.has(a) || dead.has(b) || a.p === b.p) continue;
    if (Math.abs(a.x - b.x) < 0.25 && Math.abs(a.z - b.z) < 0.25) { dead.add(a); dead.add(b); ev.push({ t: 'cancel' }); }
  }
  if (dead.size) s.bullets = s.bullets.filter(b => !dead.has(b));
}

export function step2(s, inputs) {
  const ev = [];
  s.frame++;
  const inp = inputs && inputs[0] || {};
  const prev = s.prevIn[0] || {};
  const startEdge = inp.start && !prev.start;
  s.prevIn = [{ ...inp }];
  s.phaseT++;

  const simming = s.phase === 'day' || s.phase === 'dusk' || s.phase === 'night';
  if (simming) {
    simPlayer(s, inp, ev);
    if (s.phase === 'night') simEnemies(s, ev);
    simBullets(s, ev);
    simFlowers(s, ev);
    simCat(s, ev);
    if (s.coreHp <= 0 && s.phase !== 'over') { setPhase(s, 'over', ev); ev.push({ t: 'baseDie' }); return ev; }
  }

  switch (s.phase) {
    case 'title':
      if (startEdge) { setPhase(s, 'day', ev); ev.push({ t: 'daystart', wave: 1 }); }
      break;
    case 'day':
      if (s.phaseT >= SPEC2.DAY_T) setPhase(s, 'dusk', ev);
      break;
    case 'dusk':
      if (s.phaseT >= SPEC2.DUSK_T) startNight(s, ev);
      break;
    case 'night': {
      trySpawnEnemy(s, ev);
      const enemies = s.tanks.filter(t => t.player < 0);
      const cleared = !s.spawnQueue.length && enemies.length === 0;
      const timedOut = s.phaseT >= SPEC2.NIGHT_MAX;
      if (timedOut && (enemies.length || s.spawnQueue.length)) {
        s.tanks = s.tanks.filter(t => t.player >= 0);
        s.spawnQueue = [];
        ev.push({ t: 'retreat' });
      }
      if (cleared || timedOut) {
        s.wave++; s.stats.waves = s.wave;
        s.bullets = s.bullets.filter(b => b.p);
        setPhase(s, 'day', ev); ev.push({ t: 'daystart', wave: s.wave + 1 });
      }
      break;
    }
    case 'over':
      if (s.phaseT >= SPEC2.OVER_T) setPhase(s, 'tally', ev);
      break;
    case 'tally':
      if (startEdge) {
        const seed = s.rngS;
        const fresh = makeState2({ seed });
        Object.assign(s, fresh);
        setPhase(s, 'title', ev);
      }
      break;
  }
  return ev;
}

export function hashState2(s) { // djb2 over the load-bearing fields
  let h = 5381;
  const mix = (n) => { h = ((h * 33) ^ (n | 0)) >>> 0; };
  mix(s.frame); mix(s.rngS); mix(s.wave); mix(s.coreHp); mix(s.scrap); mix(s.seeds);
  mix(s.phase.length + s.phase.charCodeAt(0) * 7); mix(s.phaseT);
  mix(s.buildMode ? 1 : 0); mix(s.buildSel);
  for (let i = 0; i < s.objects.length; i++) if (s.objects[i]) { mix(i); mix(s.objects[i]); mix(s.objHp[i]); }
  for (const t of s.tanks) { mix(t.x * 1000); mix(t.z * 1000); mix(t.dir); mix(t.player); mix(t.shieldT); mix(t.respawnT); }
  for (const b of s.bullets) { mix(b.x * 1000); mix(b.z * 1000); mix(b.dir); }
  for (const f of s.flowers) { mix(f.x); mix(f.z); mix(f.stage); mix(f.t); }
  if (s.cat) { mix(s.cat.x * 1000); mix(s.cat.z * 1000); mix(s.cat.petCd); mix(s.cat.state.length); }
  return h.toString(16).padStart(8, '0');
}
