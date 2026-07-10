# battle-city — project rules (读我再动代码)

- **Deliverable**: one self-contained HTML built by `scripts/build.mjs` → `../成片-交付/坦克大战.html` (double-click playable, file:// safe). Dev source = ES modules in `src/*.mjs`.
- **Welded module boundary**: `src/core.mjs` is deterministic and zero DOM/IO — no `Date`, no `Math.random`, no canvas, no localStorage. All randomness comes from `state.rng` (seeded PRNG carried in state). `step(state, inputs)` may mutate state in place and returns `events[]`. Renderer/audio only consume state+events, never write state.
- **Fixed timestep 60 Hz.** Hitstop/time-warp/screen-shake live in the shell/render layer only — never inside `step`.
- **Internal resolution 256×224**, integer scaling only, `image-rendering: pixelated`. Never draw on half pixels.
- **Grid**: 8 px subtiles, 26×26 playfield at offset (16,8). Tanks are 16×16 and snap the perpendicular axis to 8 px on turns.
- **Spec is the source of truth**: `docs/行为规格表.md` holds every gameplay constant. Tests bind to the spec, not to implementation internals. Change a constant → change the spec first.
- **Before every commit**: `node test/core.test.mjs` green AND `node scripts/build.mjs` succeeds.
- Naming: English identifiers; Chinese only in CEO-facing docs/filenames.

## 复盘 ledger(同一个坑不炸第二次;recurrence ≥2 = 停批找不变量)

- 2026-07-10 无头截图验时序帧:隐藏标签页 rAF 节流,墙钟推进=假绿。解:#ff=N 同步定步进钩子(headless 验证一律走定步进,不走墙钟)。
