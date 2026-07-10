// core.test.mjs — spec-bound tests. Run: node test/core.test.mjs
import { makeState, step, loadStage, hashState, playerTank, SPEC, T, g, setG, baseWallCells } from '../src/core.mjs';
import { LEVELS } from '../src/levels.mjs';

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; console.error('  ✗ ' + name); }
}
function eq(a, b, name) { ok(a === b, `${name} (got ${a}, want ${b})`); }

const IDLE = [{}, {}];
function run(s, frames, inputs = IDLE) { let ev = []; for (let i = 0; i < frames; i++) ev = ev.concat(step(s, inputs)); return ev; }
function freshPlay(seed = 7) { // state already in 'play' phase, stage 1
  const s = makeState({ seed, stages: LEVELS });
  step(s, [{ start: true }]);           // title -> intro
  run(s, SPEC.INTRO_T + 1);             // intro -> play
  return s;
}
function clearField(s) { // empty arena but keep one never-arriving enemy so the stage doesn't auto-clear
  s.grid.fill(0); s.tanks = s.tanks.filter(t => t.player >= 0); s.bullets = [];
  s.spawnQueue = [0]; s.spawnT = 1e9;
}

// ---- state machine ----
{
  const s = makeState({ stages: LEVELS });
  eq(s.phase, 'title', 'boots to title');
  step(s, [{ start: true }]);
  eq(s.phase, 'intro', 'title -> intro on start');
  run(s, SPEC.INTRO_T + 1);
  eq(s.phase, 'play', 'intro -> play');
  step(s, [{ start: true }]); step(s, [{}]);
  eq(s.phase, 'pause', 'play -> pause on start');
  step(s, [{ start: true }]);
  eq(s.phase, 'play', 'pause -> play on start');
}
// pause freezes simulation
{
  const s = freshPlay();
  step(s, [{ start: true }]); step(s, [{}]);
  const h1 = hashState(s); const f = s.frame;
  run(s, 60);
  const h2 = hashState(s);
  // frame counter advances but world state (tanks/bullets/grid/score) must not
  ok(s.frame === f + 60, 'pause: frames tick');
  const t1 = s.tanks.map(t => t.x + ',' + t.y).join('|');
  run(s, 60);
  const t2 = s.tanks.map(t => t.x + ',' + t.y).join('|');
  eq(t1, t2, 'pause: tanks frozen');
}
// ---- movement & collision ----
{
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96;
  run(s, 10, [{ u: true }]);
  eq(p.y, 96 - 10 * SPEC.PLAYER_SPEED, 'moves up at spec speed');
  run(s, 10, [{ r: true }]);
  ok(p.x > 64, 'moves right');
}
{ // brick blocks
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  setG(s, 8, 10, T.BRICK); setG(s, 9, 10, T.BRICK); // wall right above at y=80..88
  run(s, 30, [{ u: true }]);
  eq(p.y, 88, 'brick blocks tank at wall face');
}
{ // water blocks tank
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  setG(s, 8, 10, T.WATER); setG(s, 9, 10, T.WATER);
  run(s, 30, [{ u: true }]);
  eq(p.y, 88, 'water blocks tank');
}
{ // trees block nothing
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  setG(s, 8, 10, T.TREES); setG(s, 9, 10, T.TREES);
  run(s, 20, [{ u: true }]);
  ok(p.y < 88, 'trees do not block');
}
{ // turn snapping to 8px
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  run(s, 3, [{ u: true }]);   // y = 93
  run(s, 1, [{ r: true }]);   // turn to horizontal -> y snaps to 8px
  eq(p.y % 8, 0, 'perpendicular axis snaps to 8px on turn');
}
// ---- bullets ----
{ // bullet destroys 16px-aligned brick pair
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  setG(s, 8, 8, T.BRICK); setG(s, 9, 8, T.BRICK); setG(s, 8, 9, T.BRICK); setG(s, 9, 9, T.BRICK);
  run(s, 1, [{ f: true }]); run(s, 30); // single shot
  ok(g(s, 8, 9) === 0 && g(s, 9, 9) === 0, 'brick pair destroyed by bullet');
  ok(g(s, 8, 8) === T.BRICK || g(s, 9, 8) === T.BRICK, 'only 8px depth destroyed per hit');
}
{ // steel blocks star-0, falls to star-3
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  setG(s, 8, 9, T.STEEL); setG(s, 9, 9, T.STEEL);
  run(s, 30, [{ f: true }]);
  eq(g(s, 8, 9), T.STEEL, 'steel survives star-0 bullet');
  s.stars[0] = 3;
  run(s, 40, [{ f: true }]);
  eq(g(s, 8, 9), T.EMPTY, 'star-3 bullet destroys steel');
}
{ // bullet vs bullet cancellation
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  s.bullets.push({ x: 70, y: 20, dir: 2, speed: 2, owner: 9999, fromPlayer: -1, power: false });
  run(s, 1, [{ f: true }]);
  run(s, 40, [{}]);
  eq(s.bullets.length, 0, 'player and enemy bullets cancel');
}
{ // enemy bullet kills unshielded player; shield blocks
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.shieldT = 0; p.x = 64; p.y = 96;
  const lives = s.lives[0];
  s.bullets.push({ x: 70, y: 80, dir: 2, speed: 2, owner: 9999, fromPlayer: -1, power: false });
  run(s, 20);
  eq(s.lives[0], lives - 1, 'enemy bullet costs a life');
  const p2 = playerTank(s, 0); p2.spawnT = 0; p2.shieldT = 500; p2.x = 64; p2.y = 96;
  s.bullets.push({ x: 70, y: 80, dir: 2, speed: 2, owner: 9999, fromPlayer: -1, power: false });
  run(s, 20);
  eq(s.lives[0], lives - 1, 'shield blocks enemy bullet');
}
// ---- enemies / waves ----
{ // cap ≤4 on field
  const s = freshPlay();
  run(s, 1200);
  const onField = s.tanks.filter(t => t.enemy >= 0).length;
  ok(onField <= SPEC.ENEMY_CAP, `enemy cap respected (${onField})`);
  eq(s.spawnQueue.length + s.spawned, SPEC.ENEMIES_PER_STAGE, 'wave totals 20');
}
{ // eagle hit -> game over
  const s = freshPlay(); clearField(s);
  s.bullets.push({ x: 102, y: 170, dir: 2, speed: 2, owner: 9999, fromPlayer: -1, power: false });
  run(s, 30);
  eq(s.phase, 'over', 'base death -> over');
  run(s, SPEC.OVER_T + 2);
  eq(s.phase, 'tally', 'over -> tally');
  run(s, SPEC.TALLY_T + 2);
  eq(s.phase, 'title', 'tally after game over -> title');
}
{ // all lives lost -> game over
  const s = freshPlay(); clearField(s);
  s.lives[0] = 0;
  const p = playerTank(s, 0); p.spawnT = 0; p.shieldT = 0;
  s.bullets.push({ x: p.x + 6, y: p.y - 16, dir: 2, speed: 2, owner: 9999, fromPlayer: -1, power: false });
  run(s, 30);
  eq(s.phase, 'over', 'lives exhausted -> over');
}
{ // stage clear path: kill all 20 -> clear -> tally -> next intro
  const s = freshPlay(); clearField(s);
  s.spawnQueue = []; // pretend all killed
  run(s, 2);
  eq(s.phase, 'clear', 'field empty + queue empty -> clear');
  run(s, SPEC.CLEAR_T + 2);
  eq(s.phase, 'tally', 'clear -> tally');
  run(s, SPEC.TALLY_T + 2);
  eq(s.phase, 'intro', 'tally -> next stage intro');
  eq(s.stageIdx, 1, 'stage advanced');
}
// ---- scoring & powerups ----
{ // kill scores by type
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  s.tanks.push({ id: 777, player: -1, enemy: 1, x: 64, y: 40, dir: 2, speed: 0, shieldT: 0, spawnT: 0, hp: 1, flash: false, fireCd: 999, moving: false, slide: 0, slideDir: 0 });
  run(s, 30, [{ f: true }]);
  eq(s.score[0], SPEC.ENEMY[1].score, 'fast tank scores 200');
  eq(s.kills[0][1], 1, 'kill tally counted');
}
{ // armor takes 4 hits
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  s.tanks.push({ id: 778, player: -1, enemy: 3, x: 64, y: 40, dir: 2, speed: 0, shieldT: 0, spawnT: 0, hp: 4, flash: false, fireCd: 9999, moving: false, slide: 0, slideDir: 0 });
  run(s, 200, [{ f: true }]);
  ok(!s.tanks.some(t => t.id === 778), 'armor dies after 4 hits');
  eq(s.score[0], 400, 'armor scores 400');
}
{ // powerup effects
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96;
  s.powerup = { kind: 'star', x: 64, y: 96 };
  run(s, 1);
  eq(s.stars[0], 1, 'star upgrades');
  eq(s.score[0], 500, 'powerup scores 500');
  s.powerup = { kind: 'tank', x: 64, y: 96 };
  const l = s.lives[0]; run(s, 1);
  eq(s.lives[0], l + 1, 'tank powerup +1 life');
  s.powerup = { kind: 'helmet', x: 64, y: 96 }; run(s, 1);
  ok(playerTank(s, 0).shieldT > 500, 'helmet grants shield');
  s.tanks.push({ id: 800, player: -1, enemy: 0, x: 160, y: 40, dir: 2, speed: 0.75, shieldT: 0, spawnT: 0, hp: 1, flash: false, fireCd: 9999, moving: false, slide: 0, slideDir: 0 });
  s.powerup = { kind: 'timer', x: 64, y: 96 }; run(s, 1);
  const ex = s.tanks.find(t => t.id === 800).x, ey = s.tanks.find(t => t.id === 800).y;
  run(s, 60);
  ok(s.tanks.find(t => t.id === 800).x === ex && s.tanks.find(t => t.id === 800).y === ey, 'timer freezes enemies');
  s.powerup = { kind: 'grenade', x: 64, y: 96 }; run(s, 1);
  ok(!s.tanks.some(t => t.enemy >= 0), 'grenade clears field');
  s.powerup = { kind: 'shovel', x: 64, y: 96 }; run(s, 1);
  ok(baseWallCells().every(([gx, gy]) => g(s, gx, gy) === T.STEEL), 'shovel walls base with steel');
  run(s, SPEC.SHOVEL_T + 2);
  ok(baseWallCells().every(([gx, gy]) => g(s, gx, gy) === T.BRICK), 'shovel expires back to brick');
}
{ // spawn-flash tanks: no collision body + landing overlap guard
  const s = freshPlay(); clearField(s);
  const p = playerTank(s, 0); p.spawnT = 0; p.x = 64; p.y = 96; p.dir = 0;
  s.tanks.push({ id: 900, player: -1, enemy: 0, x: 64, y: 72, dir: 2, speed: 0, shieldT: 0, spawnT: 30, hp: 1, flash: false, fireCd: 9999, moving: false, slide: 0, slideDir: 0 });
  run(s, 10, [{ u: true }]);
  ok(p.y < 90, 'spawn-flash tank does not block movement');
  // park the player ON the spawn spot; the spawn must hold at flash until clear
  p.x = 64; p.y = 72;
  run(s, 60);
  const sp = s.tanks.find(t2 => t2.id === 900);
  ok(sp.spawnT > 0, 'spawn holds in flash while spot occupied');
}
// ---- determinism & golden replay ----
{
  const script = f => [{ u: f % 120 < 40, r: f % 120 >= 40 && f % 120 < 70, f: f % 13 === 0 }, {}];
  const runScripted = () => {
    const s = makeState({ seed: 42, stages: LEVELS });
    step(s, [{ start: true }]);
    for (let f = 0; f < 1800; f++) step(s, script(f));
    return s;
  };
  const a = runScripted(), b = runScripted();
  eq(hashState(a), hashState(b), 'determinism: same seed+inputs => same hash @1800f');
  console.log('GOLDEN_HASH', hashState(a)); // locked below once recorded
  const GOLDEN = '3a9f072e';
  if (GOLDEN) eq(hashState(a), GOLDEN, 'golden replay hash matches');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
