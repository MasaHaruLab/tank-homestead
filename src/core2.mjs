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

// H0 skeleton: phase machine + spawn plumbing. Movement/combat land in H1.
export function step2(s, inputs) {
  const ev = [];
  s.frame++;
  const inp = inputs && inputs[0] || {};
  const prev = s.prevIn[0] || {};
  const startEdge = inp.start && !prev.start;
  s.prevIn = [{ ...inp }];
  s.phaseT++;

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
        setPhase(s, 'day', ev); ev.push({ t: 'daystart', wave: s.wave + 1 });
      }
      if (s.coreHp <= 0) setPhase(s, 'over', ev);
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
  mix(s.phase.length + s.phase.charCodeAt(0) * 7);
  for (let i = 0; i < s.objects.length; i += 7) mix(s.objects[i]);
  for (const t of s.tanks) { mix(t.x * 1000); mix(t.z * 1000); mix(t.dir); mix(t.player); }
  for (const b of s.bullets) { mix(b.x * 1000); mix(b.z * 1000); }
  for (const f of s.flowers) { mix(f.x); mix(f.z); mix(f.stage); }
  return h.toString(16).padStart(8, '0');
}
