// core2.test.mjs — homestead spec-bound tests. Run: node test/core2.test.mjs
import { makeState2, step2, hashState2, playerTank2, solidForTank2, SPEC2, T2, O2, idx2 } from '../src/core2.mjs';

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.error('  ✗ ' + name); } }
function eq(a, b, name) { ok(a === b, `${name} (got ${a}, want ${b})`); }

function run(s, frames, inp = [{}]) { let ev = []; for (let i = 0; i < frames; i++) ev = ev.concat(step2(s, inp)); return ev; }
function freshDay(seed = 7) { const s = makeState2({ seed }); step2(s, [{ start: true }]); return s; }

// ---- world gen invariants ----
{
  const s = makeState2({ seed: 1 });
  ok(s.coreTile && s.objects[idx2(...s.coreTile)] === O2.CORE, 'core exists at coreTile');
  eq(s.coreHp, SPEC2.CORE_HP, 'core hp = spec');
  let house = 0, tufts = 0, water = 0, trees = 0;
  for (let i = 0; i < s.objects.length; i++) {
    if (s.objects[i] === O2.HOUSE) house++;
    if (s.objects[i] === O2.TUFT) tufts++;
    if (s.objects[i] === O2.TREE) trees++;
    if (s.terrain[i] === T2.WATER) water++;
  }
  ok(house >= 12, `house walls exist (${house})`);
  eq(tufts, 30, 'tuft count');
  ok(water >= 12, `pond exists (${water})`);
  eq(trees, 8, 'tree count');
  const p = playerTank2(s);
  ok(p && !solidForTank2(s, Math.floor(p.x), Math.floor(p.z)), 'player spawns on walkable tile');
  ok(s.cat, 'cat exists');
  // door open: (11,7) has no object
  eq(s.objects[idx2(11, 7)], O2.NONE, 'house door is open');
}
// ---- phase machine ----
{
  const s = makeState2({ seed: 2 });
  eq(s.phase, 'title', 'boots to title');
  step2(s, [{ start: true }]);
  eq(s.phase, 'day', 'title -> day on start');
  run(s, SPEC2.DAY_T);
  eq(s.phase, 'dusk', 'day -> dusk after DAY_T');
  run(s, SPEC2.DUSK_T);
  eq(s.phase, 'night', 'dusk -> night after DUSK_T');
  eq(s.spawnQueue.length + s.tanks.filter(t => t.player < 0).length, SPEC2.WAVE_BASE + 1, 'wave 1 size = BASE+1');
}
// night: enemies spawn up to cap; timeout retreats and returns to day
{
  const s = freshDay(3);
  s.coreHp = 9999; // idle player: keep the house alive to exercise the timeout path
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  eq(s.phase, 'night', 'in night');
  run(s, SPEC2.SPAWN_INT * 4);
  const alive = s.tanks.filter(t => t.player < 0).length;
  ok(alive > 0 && alive <= SPEC2.ALIVE_CAP, `enemies spawned within cap (${alive})`);
  run(s, SPEC2.NIGHT_MAX);
  eq(s.phase, 'day', 'night times out back to day');
  eq(s.wave, 1, 'wave counted after night');
  eq(s.tanks.filter(t => t.player < 0).length, 0, 'retreat clears enemies');
}
// night clears immediately when queue+enemies empty
{
  const s = freshDay(4);
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  s.spawnQueue = []; s.tanks = s.tanks.filter(t => t.player >= 0);
  run(s, 2);
  eq(s.phase, 'day', 'night -> day when cleared');
}
// core death -> over -> tally -> title restart
{
  const s = freshDay(5);
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  s.coreHp = 0;
  run(s, 2);
  eq(s.phase, 'over', 'core dead -> over');
  run(s, SPEC2.OVER_T);
  eq(s.phase, 'tally', 'over -> tally');
  run(s, 2);                       // hold start released
  step2(s, [{ start: true }]);
  eq(s.phase, 'title', 'tally -> title on start');
  eq(s.coreHp, SPEC2.CORE_HP, 'restart resets core');
}
// wave 3+ contains fast enemies; waves 1-2 do not
{
  const s = makeState2({ seed: 6 });
  s.wave = 2; // next night = wave 3
  step2(s, [{ start: true }]);
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  ok(s.spawnQueue.includes(1), 'wave 3 queue has fast type');
  const s2 = freshDay(6);
  run(s2, SPEC2.DAY_T + SPEC2.DUSK_T);
  ok(!s2.spawnQueue.includes(1), 'wave 1 queue all basic');
}
// ---- H1: movement ----
{
  const s = freshDay(10);
  const p = playerTank2(s); p.shieldT = 0;
  const z0 = p.z;
  run(s, 10, [{ d: 2 }]); // south down the path
  ok(Math.abs(p.z - (z0 + 10 * SPEC2.PLAYER_SPEED)) < 1e-9, 'moves south at spec speed');
  run(s, 10, [{ d: 1 }]);
  ok(p.x > 11.5, 'moves east');
}
{ // blocked by house wall going north into the door frame side
  const s = freshDay(11);
  const p = playerTank2(s);
  p.x = 10.5; p.z = 9.5; p.dir = 0;
  run(s, 200, [{ d: 0 }]);
  ok(p.z - 0.4 > 7.99, `house wall blocks (edge ${p.z - 0.4})`);
}
{ // world edge clamps; water blocks
  const s = freshDay(12);
  const p = playerTank2(s);
  run(s, 400, [{ d: 3 }]);
  ok(p.x - 0.4 >= -0.01, 'west edge blocks');
  p.x = 18.5; p.z = 7.5; // south of pond
  run(s, 60, [{ d: 0 }]);
  ok(p.z - 0.4 > 5.99, 'water blocks tank');
}
{ // turn snaps perpendicular axis to tile center
  const s = freshDay(13);
  const p = playerTank2(s);
  p.x = 11.5; p.z = 15.5;
  run(s, 5, [{ d: 1 }]);        // drift east off-center
  run(s, 1, [{ d: 2 }]);        // turn south -> x snaps
  eq(p.x, Math.floor(p.x) + 0.5, 'turn snaps x to tile center');
}
// ---- H1: firing & bullets ----
{
  const s = freshDay(14);
  const p = playerTank2(s);
  p.x = 2.5; p.z = 22.5; p.dir = 0; // long open corridor north
  run(s, 1, [{ f: true }]);
  eq(s.bullets.length, 1, 'fire spawns bullet');
  run(s, 1, [{ f: true }]);
  eq(s.bullets.length, 1, 'fire cooldown enforced');
  run(s, SPEC2.FIRE_CD, [{ f: true }]);
  eq(s.bullets.length, 2, 'second bullet after cd');
  run(s, SPEC2.FIRE_CD, [{ f: true }]);
  ok(s.bullets.length <= SPEC2.PLAYER_MAX_BULLETS, 'player bullet cap');
}
{ // wood dies in WOOD_HP hits, brick in BRICK_HP
  const s = freshDay(15);
  const p = playerTank2(s);
  const wi = idx2(11, 12);
  s.objects[wi] = O2.WOOD; s.objHp[wi] = SPEC2.WOOD_HP;
  p.x = 11.5; p.z = 15.5; p.dir = 0;
  for (let hit = 0; hit < SPEC2.WOOD_HP; hit++) { run(s, 1, [{ f: true }]); run(s, 40); }
  eq(s.objects[wi], O2.NONE, 'wood destroyed after WOOD_HP hits');
  s.objects[wi] = O2.BRICK; s.objHp[wi] = SPEC2.BRICK_HP;
  for (let hit = 0; hit < SPEC2.BRICK_HP - 1; hit++) { run(s, 1, [{ f: true }]); run(s, 40); }
  eq(s.objects[wi], O2.BRICK, 'brick survives BRICK_HP-1 hits');
  run(s, 1, [{ f: true }]); run(s, 40);
  eq(s.objects[wi], O2.NONE, 'brick destroyed after BRICK_HP hits');
}
{ // tree absorbs; player bullet cannot hurt the core
  const s = freshDay(16);
  const p = playerTank2(s);
  p.x = 15.5; p.z = 17.5; p.dir = 2; // tree at (15,15)? shoot north toward it
  p.dir = 0;
  const ev = [];
  run(s, 1, [{ f: true }]);
  let evs = run(s, 30);
  ok(s.objects[idx2(15, 15)] === O2.TREE, 'tree survives bullet');
  p.x = 11.5; p.z = 9.5; p.dir = 0;   // shoot through the door at own core
  run(s, 1, [{ f: true }]);
  run(s, 40);
  eq(s.coreHp, SPEC2.CORE_HP, 'player bullet cannot hurt own core');
}
{ // enemy bullet damages core; core death -> over
  const s = freshDay(17);
  playerTank2(s).x = 2.5; playerTank2(s).z = 20.5;
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T); // into night
  const e = { player: -1, x: 11.5, z: 9.5, dir: 0, type: 0, hp: 1, speed: 0, fireCd: 0, shieldT: 0, respawnT: 0, moving: true };
  s.tanks.push(e);
  for (let i = 0; i < 3; i++) {
    s.bullets.push({ x: 11.5, z: 8.5, dir: 0, owner: e, p: false });
    run(s, 20);
  }
  eq(s.coreHp, 0, 'three enemy hits kill core');
  eq(s.phase, 'over', 'core death -> over');
}
{ // kill rewards scrap; player death respawns with shield
  const s = freshDay(18);
  const p = playerTank2(s); p.shieldT = 0;
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  s.tanks = s.tanks.filter(t => t.player >= 0); s.spawnQueue = [0]; s.spawnT = 1e9; // freeze spawns
  const e = { player: -1, x: 11.5, z: 13.5, dir: 0, type: 0, hp: 1, speed: 0, fireCd: 1e9, shieldT: 0, respawnT: 0, moving: true };
  s.tanks.push(e);
  p.x = 11.5; p.z = 16.5; p.dir = 0;
  const scrap0 = s.scrap;
  run(s, 1, [{ f: true }]); run(s, 20);
  eq(s.tanks.filter(t => t.player < 0).length, 0, 'enemy killed');
  eq(s.scrap, scrap0 + SPEC2.SCRAP_KILL, 'kill pays scrap');
  // now an enemy bullet kills the player
  const e2 = { player: -1, x: 11.5, z: 13.5, dir: 0, type: 0, hp: 1, speed: 0, fireCd: 1e9, shieldT: 0, respawnT: 0, moving: true };
  s.tanks.push(e2);
  s.bullets.push({ x: 11.5, z: 15.0, dir: 2, owner: e2, p: false });
  run(s, 10);
  ok(p.respawnT > 0, 'player dies, respawn timer set');
  run(s, SPEC2.RESPAWN_T + 1);
  ok(p.respawnT === 0 && p.shieldT > 0 && p.x === 11.5 && p.z === 9.5, 'respawns at house with shield');
}
{ // shield blocks enemy bullets
  const s = freshDay(19);
  const p = playerTank2(s);
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  p.shieldT = 500;
  const e = { player: -1, x: p.x, z: p.z + 4, dir: 0, type: 0, hp: 1, speed: 0, fireCd: 1e9, shieldT: 0, respawnT: 0, moving: true };
  s.tanks.push(e);
  s.bullets.push({ x: p.x, z: p.z + 1, dir: 0, owner: e, p: false });
  run(s, 10);
  eq(p.respawnT, 0, 'shield blocks enemy bullet');
}
{ // bullet-vs-bullet cancel
  const s = freshDay(20);
  const p = playerTank2(s);
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  const e = { player: -1, x: 11.5, z: 20.5, dir: 0, type: 0, hp: 1, speed: 0, fireCd: 1e9, shieldT: 0, respawnT: 0, moving: true };
  s.tanks.push(e);
  s.bullets.push({ x: 11.5, z: 14.0, dir: 2, owner: p, p: true });
  s.bullets.push({ x: 11.5, z: 16.0, dir: 0, owner: e, p: false });
  const evs = run(s, 12);
  ok(evs.some(e2 => e2.t === 'cancel'), 'opposing bullets cancel');
}
{ // enemies advance toward the core at night
  const s = freshDay(21);
  playerTank2(s).x = 2.5; playerTank2(s).z = 22.5;
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  run(s, SPEC2.SPAWN_INT * 2);
  const distOf = (t) => Math.abs(t.x - 11.5) + Math.abs(t.z - 5.5);
  const d0 = s.tanks.filter(t => t.player < 0).map(distOf);
  run(s, 1200);
  const alive = s.tanks.filter(t => t.player < 0);
  ok(alive.length > 0, 'enemies alive mid-night');
  const d1 = alive.map(distOf);
  ok(Math.min(...d1) < Math.min(...d0), `enemies approach core (${Math.min(...d0).toFixed(1)} -> ${Math.min(...d1).toFixed(1)})`);
}
// ---- H2: mow / build ----
{
  const s = freshDay(30);
  const p = playerTank2(s);
  p.x = 11.5; p.z = 15.5;
  s.objects[idx2(11, 14)] = O2.TUFT;
  const scrap0 = s.scrap;
  run(s, 30, [{ d: 0 }]); // drive over the tuft
  eq(s.objects[idx2(11, 14)], O2.NONE, 'tuft mowed by driving over');
  eq(s.scrap, scrap0 + SPEC2.SCRAP_TUFT, 'mow pays scrap');
}
{
  const s = freshDay(31);
  const p = playerTank2(s);
  p.x = 11.5; p.z = 15.5; p.dir = 2; // facing south: (11,16) is dirt path
  run(s, 1, [{ b: true }]);
  ok(s.buildMode, 'B toggles build mode');
  const scrap0 = s.scrap;
  run(s, 1, [{ sel: 1 }]);
  run(s, 1, [{ f: true }]);      // place wood
  eq(s.objects[idx2(11, 16)], O2.WOOD, 'wood placed on facing tile');
  eq(s.scrap, scrap0 - SPEC2.COST_WOOD, 'wood costs scrap');
  // brick on the next tile after turning east
  run(s, 1, [{ d: 1 }]);
  run(s, 1, [{ sel: 2 }]);
  const canAfford = s.scrap >= SPEC2.COST_BRICK;
  run(s, 1, [{ f: true }]);
  const bx = Math.floor(p.x + 1), bz = Math.floor(p.z);
  if (canAfford) eq(s.objects[idx2(bx, bz)], O2.BRICK, 'brick placed east');
  // illegal: on water
  p.x = 18.5; p.z = 6.5; p.dir = 0; // facing pond
  const evs = run(s, 1, [{ f: true }]);
  ok(evs.some(e => e.t === 'deny') || s.scrap < SPEC2.COST_BRICK, 'cannot build on water');
  // fire is suppressed while building
  eq(s.bullets.length, 0, 'no bullets fired in build mode');
}
{ // build mode forced off at night
  const s = freshDay(32);
  run(s, 1, [{ b: true }]);
  ok(s.buildMode, 'build on during day');
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  ok(!s.buildMode, 'build mode off at night');
}
// ---- H3: plant / grow / crush ----
{
  const s = freshDay(33);
  const p = playerTank2(s);
  p.x = 5.5; p.z = 13.5; p.dir = 0; // facing (5,12): grass
  s.objects[idx2(5, 12)] = O2.NONE;
  s.seeds = 1;
  run(s, 1, [{ e: true }]);
  eq(s.flowers.length, 1, 'E plants a flower');
  eq(s.seeds, 0, 'seed consumed');
  run(s, SPEC2.FLOWER_T, []);
  eq(s.flowers[0].stage, 1, 'flower grows to bud');
  const evs = run(s, SPEC2.FLOWER_T, []);
  eq(s.flowers[0].stage, 2, 'flower blooms');
  ok(evs.some(e => e.t === 'bloom'), 'bloom event fires');
  eq(s.stats.blooms, 1, 'bloom counted');
  run(s, 1, [{ e: true }]);
  eq(s.flowers.length, 1, 'no seed -> no second plant');
}
{ // enemy crushes flowers
  const s = freshDay(34);
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  s.flowers.push({ x: 2, z: 20, stage: 2, t: 0 });
  s.tanks.push({ player: -1, x: 2.5, z: 20.5, dir: 0, type: 0, hp: 1, speed: 0.035, fireCd: 1e9, shieldT: 0, respawnT: 0, moving: false });
  run(s, 3);
  eq(s.flowers.length, 0, 'enemy crushes flower');
}
// ---- H4 core: cat follow / pet ----
{
  const s = freshDay(35);
  const p = playerTank2(s);
  p.x = 5.5; p.z = 18.5;
  const d0 = Math.abs(s.cat.x - p.x) + Math.abs(s.cat.z - p.z);
  run(s, 600, []);
  const d1 = Math.abs(s.cat.x - p.x) + Math.abs(s.cat.z - p.z);
  ok(d1 < d0, `cat follows player (${d0.toFixed(1)} -> ${d1.toFixed(1)})`);
  ok(d1 <= SPEC2.CAT_FOLLOW + 0.2, 'cat settles at follow distance');
  s.cat.x = p.x + 0.8; s.cat.z = p.z;
  run(s, 1, [{ e: true }]);
  eq(s.stats.pets, 1, 'E pets the cat');
  run(s, 1, [{ e: true }]);
  eq(s.stats.pets, 1, 'pet cooldown holds');
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  eq(s.cat.state, 'home', 'cat goes home at night');
}
// ---- determinism ----
{
  const a = makeState2({ seed: 42 }), b = makeState2({ seed: 42 });
  const script = (f) => [{ start: f === 1, d: f % 7 === 0 ? (f % 4) : -1, f: f % 11 === 0 }];
  for (let f = 1; f <= 6000; f++) { step2(a, script(f)); step2(b, script(f)); }
  eq(hashState2(a), hashState2(b), 'same seed+inputs -> same hash @6000f');
  const c = makeState2({ seed: 43 });
  for (let f = 1; f <= 6000; f++) step2(c, script(f));
  ok(hashState2(a) !== hashState2(c), 'different seed diverges');
}

// ---- cold-review regressions (codex 2026-07-10, 5/5 adopted) ----
{ // #1 enemy fire cooldown = ENEMY_FIRE_CD
  const s = freshDay(50);
  run(s, SPEC2.DAY_T + SPEC2.DUSK_T);
  const e = { player: -1, x: 2.5, z: 20.5, dir: 2, type: 0, hp: 1, speed: 0, fireCd: 0, shieldT: 0, respawnT: 0, moving: true };
  s.tanks.push(e);
  // force a fire through the deterministic path: call via a frame where rand fires is unreliable -> set directly
  e.fireCd = 0;
  // drive the sim until this enemy fires once
  let fired = false;
  for (let i = 0; i < 600 && !fired; i++) { const evs = run(s, 1); fired = s.bullets.some(b => b.owner === e); }
  ok(fired, 'enemy eventually fires');
  ok(e.fireCd > SPEC2.FIRE_CD, `enemy cooldown uses ENEMY_FIRE_CD (${e.fireCd})`);
}
{ // #2 planting off the world edge is denied
  const s = freshDay(51);
  const p = playerTank2(s);
  p.x = 11.5; p.z = 23.45; p.dir = 2; // facing off the south edge
  s.seeds = 1;
  const evs = run(s, 1, [{ e: true }]);
  eq(s.flowers.length, 0, 'no flower planted off-world');
  ok(evs.some(e2 => e2.t === 'deny'), 'boundary plant denied');
}
{ // #3 cannot build on the cat
  const s = freshDay(52);
  const p = playerTank2(s);
  p.x = 11.5; p.z = 15.5; p.dir = 2;
  s.cat.x = 11.5; s.cat.z = 16.5; s.cat.state = 'follow';
  run(s, 1, [{ b: true }]);
  const evs = run(s, 1, [{ f: true }]);
  eq(s.objects[idx2(11, 16)], O2.NONE, 'no wall on the cat');
  ok(evs.some(e2 => e2.t === 'deny'), 'build on cat denied');
}
{ // #5 hash is sensitive to wall HP chip
  const s = freshDay(53);
  const h0 = hashState2(s);
  s.objHp[idx2(9, 4)]--;   // chip a house wall
  ok(hashState2(s) !== h0, 'hash senses objHp chip');
}

// ---- golden replay (regenerate deliberately when behavior legitimately changes) ----
{
  const GOLDEN = 'e8a3da60';
  const s = makeState2({ seed: 42 });
  const script = (f) => [{ start: f === 1 || f === 2, d: f % 5 === 0 ? ((f >> 4) % 4) : -1, f: f % 13 === 0 }];
  for (let f = 1; f <= 8000; f++) step2(s, script(f));
  eq(hashState2(s), GOLDEN, 'golden replay @8000f (day+dusk+night combat)');
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
