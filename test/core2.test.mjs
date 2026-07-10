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

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
