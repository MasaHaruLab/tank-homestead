# 坦克大战 · 家园版 / Tank Homestead

一个单文件 3D 体素小游戏:**白天开着坦克种花、割草、盖房、撸猫;夜晚敌军来袭,保卫自己的家园。**
零依赖、零构建、双击即玩 —— 下载 [`dist/tank-homestead.html`](dist/tank-homestead.html) 打开即可。

![白天 · 建设](docs/screenshot-day.png)
![夜晚 · 保卫家园](docs/screenshot-night.png)

## 玩法

每一天:白天(建设)→ 黄昏(警报)→ 夜晚(敌军来袭)。守住红色房芯就赢下这一晚,天亮继续建设;房芯被毁则家园陷落,结算你活过的夜数、开过的花、撸过的猫。

| 按键 | 作用 |
|---|---|
| 方向键 | 开车(方向跟随镜头) |
| 空格 | 开炮(建造模式下 = 放置) |
| B | 进/出建造模式(1 木墙 / 2 砖墙) |
| E | 种花(消耗种子)/ 撸猫(靠近猫时) |
| 碾过草丛 | 割草得材料,概率掉种子 |
| 拖拽 / 滚轮 / Q·R | 转镜头 / 缩放 |
| P | 暂停(暂停时仍可转镜头) |
| M | 静音 · Enter 开始 |

## 技术

- **确定性核心**:`step2(state, inputs) → events[]`,零 DOM/IO,种子随机(mulberry32),60Hz 定步进;84 条规格绑定测试 + 金样回放(`node test/core2.test.mjs`)。
- **渲染层**:three.js r128(UMD 内联),InstancedMesh 体素地面、单光源阴影;镜头 yaw 永不进核心(壳层把方向键量化成世界方向)。
- **音频**:WebAudio 全程序化芯片音 —— 白天田园曲 / 夜晚进行曲双 BGM,连猫叫都是正弦滑音合成的。
- **构建**:`node scripts/build.mjs` 把核心/渲染/音频/壳 + three.js 拼成一个 HTML。
- **无头验证**:`#ff=N` 同步步进 N 帧后强制渲染(headless Chrome + `--use-angle=swiftshader` 截图自查)。

历史版本:tag `v1-classic` = 红白机《Battle City》忠实复刻(本项目的前身,`index.html` + `src/core.mjs` 等 v1 文件仍在树中)。

---

# Tank Homestead (English)

A single-file 3D voxel game: **farm, build and pet your cat by day; defend your homestead in a tank by night.**
Zero dependencies, zero build step — download [`dist/tank-homestead.html`](dist/tank-homestead.html) and double-click to play.

## How to play

Each day cycles day (build) → dusk (alarm) → night (enemy waves). Keep the red house core alive to win the night; lose it and the run ends with a tally of nights survived, flowers bloomed and cats petted.

Controls: arrows drive (camera-relative), Space fires (or places in build mode), B toggles build mode (1 wood / 2 brick), E plants a flower or pets the cat, driving over grass tufts mows them for scrap, drag/wheel/Q·R orbit the camera, P pauses (camera stays live), M mutes, Enter starts.

## Tech notes

- **Deterministic core** — `step2(state, inputs) → events[]`, zero DOM/IO, seeded RNG (mulberry32), fixed 60Hz; 84 spec-bound tests + a golden replay (`node test/core2.test.mjs`).
- **Renderer** — three.js r128 (vendored UMD), instanced voxel ground, single shadow light; camera yaw never reaches the core (the shell quantizes arrow keys into world directions).
- **Audio** — fully procedural WebAudio chiptune: pastoral day loop, battle march at night, and a sine-slide cat meow.
- **Build** — `node scripts/build.mjs` concatenates core/render/audio/shell + three.js into one HTML file.
- **Headless verification** — a `#ff=N` hook steps N frames synchronously then forces a render, so the game screenshots itself under headless Chrome (`--use-angle=swiftshader`).

Lineage: tag `v1-classic` is a faithful NES *Battle City* clone this project grew out of (its v1 sources are still in the tree).

## License

MIT. Bundles [three.js](https://threejs.org) r128 (MIT, © three.js authors) in `vendor/` and inlined into the built HTML.
