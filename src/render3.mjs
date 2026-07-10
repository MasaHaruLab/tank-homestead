// render3.mjs — three.js r128 presentation layer. Reads state, never writes it.
// THREE is a global (UMD vendored); camera lives in view.cam, mutated only by the shell.
import { SPEC2, T2, O2, idx2, playerTank2, buildLegal2, facingTile2 } from './core2.mjs';

const C = {
  grassA: 0x7cbd4b, grassB: 0x76b647, dirt: 0x9b7653, water: 0x3f76e4,
  wood: 0xb08a55, brick: 0xb5502a, trunk: 0x6b4f30, leaf: 0x4e8f2e,
  house: 0xa37f4e, roof: 0x8e3b3b, core: 0xe5493a, tuft: 0x5f9c38,
  tank: 0x5a7d34, tankDark: 0x3f5c22, enemy: 0x8a8f98, enemyFast: 0xc25c33,
  cat: 0xe8923a, sky: 0x8fd3f0, nightSky: 0x101a2e, duskSky: 0xe8a06a,
};
const GN = SPEC2.N;

function lambert(color) { return new THREE.MeshLambertMaterial({ color }); }
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function makeView3(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(C.sky, 45, 110);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 300);

  const hemi = new THREE.HemisphereLight(0xbfdcff, 0x557733, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d0, 0.95);
  sun.position.set(18, 32, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 5, far: 70 });
  scene.add(sun); scene.add(sun.target);

  const view = {
    renderer, scene, camera, hemi, sun,
    cam: { yaw: 0, pitch: 1.0, dist: 15, tx: GN / 2, tz: GN / 2 + 2 },
    ground: null, lastObjects: null, objMeshes: new Map(),
    tankMeshes: new Map(), flowerMeshes: new Map(), catMesh: null,
    built: false,
  };
  return view;
}

function buildGround(view, s) {
  const geo = new THREE.BoxGeometry(1, 0.3, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, GN * GN);
  const M = new THREE.Matrix4();
  const col = new THREE.Color();
  for (let z = 0; z < GN; z++) for (let x = 0; x < GN; x++) {
    const i = idx2(x, z), t = s.terrain[i];
    const water = t === T2.WATER;
    M.makeTranslation(x + 0.5, water ? -0.32 : -0.15, z + 0.5);
    mesh.setMatrixAt(i, M);
    col.setHex(t === T2.DIRT ? C.dirt : water ? C.water : ((x + z) % 2 ? C.grassB : C.grassA));
    mesh.setColorAt(i, col);
  }
  mesh.receiveShadow = true;
  view.scene.add(mesh);
  view.ground = mesh;
}

function makeObjMesh(o, x, z) {
  const g = new THREE.Group();
  switch (o) {
    case O2.TUFT: g.add(box(0.5, 0.28, 0.5, C.tuft, 0, 0.14, 0)); break;
    case O2.WOOD: g.add(box(0.96, 0.96, 0.96, C.wood, 0, 0.48, 0)); break;
    case O2.BRICK: g.add(box(0.96, 0.96, 0.96, C.brick, 0, 0.48, 0)); break;
    case O2.TREE:
      g.add(box(0.35, 1.4, 0.35, C.trunk, 0, 0.7, 0));
      g.add(box(1.5, 1.2, 1.5, C.leaf, 0, 1.9, 0));
      g.add(box(1.0, 0.7, 1.0, C.leaf, 0, 2.7, 0));
      break;
    case O2.HOUSE: g.add(box(1, 1.7, 1, C.house, 0, 0.85, 0)); break;
    case O2.CORE: {
      const m = box(0.8, 0.8, 0.8, C.core, 0, 0.5, 0);
      m.material.emissive = new THREE.Color(0x571512);
      g.add(m);
      break;
    }
  }
  g.position.set(x + 0.5, 0, z + 0.5);
  return g;
}

function syncObjects(view, s) {
  if (!view.lastObjects) view.lastObjects = new Uint8Array(GN * GN);
  for (let i = 0; i < GN * GN; i++) {
    const cur = s.objects[i], old = view.lastObjects[i];
    if (cur === old) continue;
    const had = view.objMeshes.get(i);
    if (had) { view.scene.remove(had); view.objMeshes.delete(i); }
    if (cur !== O2.NONE) {
      const m = makeObjMesh(cur, i % GN, Math.floor(i / GN));
      view.scene.add(m); view.objMeshes.set(i, m);
    }
    view.lastObjects[i] = cur;
  }
}

function makeTankMesh(t) {
  const body = t.player >= 0 ? C.tank : (t.type === 1 ? C.enemyFast : C.enemy);
  const g = new THREE.Group();
  g.add(box(0.8, 0.3, 0.8, body, 0, 0.16, 0));                      // hull
  g.add(box(0.9, 0.14, 0.24, C.tankDark, 0, 0.08, -0.28));          // tracks hint
  g.add(box(0.9, 0.14, 0.24, C.tankDark, 0, 0.08, 0.28));
  const turret = box(0.44, 0.24, 0.44, body, 0, 0.42, 0);
  const barrel = box(0.1, 0.1, 0.62, C.tankDark, 0, 0.44, -0.5);    // points -z (dir 0)
  g.add(turret); g.add(barrel);
  return g;
}

function syncTanks(view, s) {
  const seen = new Set();
  for (const t of s.tanks) {
    const key = t.player >= 0 ? 'p' + t.player : 'e' + s.tanks.indexOf(t) + '_' + t.type;
    seen.add(key);
    let m = view.tankMeshes.get(key);
    if (!m) { m = makeTankMesh(t); view.scene.add(m); view.tankMeshes.set(key, m); }
    m.position.set(t.x, 0, t.z);
    m.rotation.y = -t.dir * Math.PI / 2;
    m.visible = t.respawnT <= 0;
    // spawn shield blink
    if (t.shieldT > 0) m.children.forEach(c => { c.material.transparent = true; c.material.opacity = (s.frame >> 3) & 1 ? 0.55 : 1; });
    else m.children.forEach(c => { if (c.material.transparent) { c.material.transparent = false; c.material.opacity = 1; } });
  }
  for (const [key, m] of view.tankMeshes) if (!seen.has(key)) { view.scene.remove(m); view.tankMeshes.delete(key); }
}

const FLOWER_COLORS = [0xe5493a, 0xf0c832, 0xef7fb2, 0x9a6ff0]; // deterministic by tile
function makeFlowerMesh(f) {
  const g = new THREE.Group();
  const stem = box(0.08, 0.3, 0.08, 0x3f7a2a, 0, 0.15, 0);
  g.add(stem);
  const head = box(0.26, 0.26, 0.26, FLOWER_COLORS[(f.x * 7 + f.z * 13) % FLOWER_COLORS.length], 0, 0.42, 0);
  g.add(head);
  g.position.set(f.x + 0.5, 0, f.z + 0.5);
  return g;
}
function syncFlowers(view, s) {
  const seen = new Set();
  for (const f of s.flowers) {
    const key = f.x + '_' + f.z;
    seen.add(key);
    let m = view.flowerMeshes.get(key);
    if (!m) { m = makeFlowerMesh(f); view.scene.add(m); view.flowerMeshes.set(key, m); }
    const sc = f.stage === 0 ? 0.35 : f.stage === 1 ? 0.7 : 1;
    m.scale.set(sc, sc, sc);
    m.children[1].visible = f.stage === 2;               // head only when in bloom
    if (f.stage === 2) m.rotation.y = Math.sin(s.frame * 0.02 + f.x) * 0.15; // sway
  }
  for (const [key, m] of view.flowerMeshes) if (!seen.has(key)) { view.scene.remove(m); view.flowerMeshes.delete(key); }
}

function syncBuildPreview(view, s, buildLegal2, facingTile2) {
  if (!view.previewMesh) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.98),
      new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
    view.scene.add(m); view.previewMesh = m;
  }
  const m = view.previewMesh;
  if (!s.buildMode || s.phase === 'night') { m.visible = false; return; }
  const ft = facingTile2(s);
  if (!ft) { m.visible = false; return; }
  const [x, z] = ft;
  const legal = buildLegal2(s, x, z) &&
    s.scrap >= (s.buildSel === 2 ? SPEC2.COST_BRICK : SPEC2.COST_WOOD);
  m.visible = true;
  m.position.set(x + 0.5, 0.49, z + 0.5);
  m.material.color.setHex(legal ? (s.buildSel === 2 ? C.brick : C.wood) : 0xd03030);
  m.material.opacity = 0.35 + 0.15 * Math.sin(s.frame * 0.15);
}

function syncBullets(view, s) {
  if (!view.bulletPool) { view.bulletPool = []; }
  while (view.bulletPool.length < s.bullets.length) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), lambert(0x2b2b22));
    m.castShadow = true;
    view.scene.add(m); view.bulletPool.push(m);
  }
  view.bulletPool.forEach((m, i) => {
    const b = s.bullets[i];
    m.visible = !!b;
    if (b) m.position.set(b.x, 0.45, b.z);
  });
}

function syncCat(view, s) {
  if (!s.cat) { if (view.catMesh) view.catMesh.visible = false; return; }
  if (!view.catMesh) {
    const g = new THREE.Group();
    g.add(box(0.42, 0.22, 0.6, C.cat, 0, 0.13, 0));          // body
    g.add(box(0.3, 0.26, 0.28, C.cat, 0, 0.3, -0.3));        // head
    g.add(box(0.08, 0.12, 0.06, C.cat, -0.09, 0.48, -0.3));  // ears
    g.add(box(0.08, 0.12, 0.06, C.cat, 0.09, 0.48, -0.3));
    g.add(box(0.07, 0.07, 0.34, C.cat, 0, 0.24, 0.42));      // tail
    view.scene.add(g); view.catMesh = g;
  }
  const m = view.catMesh;
  m.visible = s.phase !== 'night' && s.cat.state !== 'home';
  m.position.set(s.cat.x, 0, s.cat.z);
  m.rotation.y = -s.cat.dir * Math.PI / 2;
  m.children[4].rotation.x = Math.sin(s.frame * 0.08) * 0.4; // tail wag
}

function phaseSky(view, s) {
  const sky = s.phase === 'night' ? C.nightSky : s.phase === 'dusk' ? C.duskSky : C.sky;
  view.renderer.setClearColor(sky);
  view.scene.fog.color.setHex(sky);
  const day = s.phase !== 'night';
  view.hemi.intensity = day ? 0.95 : 0.35;
  view.sun.intensity = day ? 0.95 : 0.25;
  view.sun.color.setHex(s.phase === 'dusk' ? 0xffb066 : day ? 0xfff2d0 : 0x8fa8ff);
}

export function render3(state, view) {
  if (!view.built) { buildGround(view, state); view.built = true; }
  syncObjects(view, state);
  syncTanks(view, state);
  syncBullets(view, state);
  syncFlowers(view, state);
  syncBuildPreview(view, state, buildLegal2, facingTile2);
  syncCat(view, state);
  phaseSky(view, state);
  // camera: orbit around a target that eases toward the player
  const p = playerTank2(state);
  const c = view.cam;
  if (p) { c.tx += (p.x - c.tx) * 0.06; c.tz += (p.z - c.tz) * 0.06; }
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  view.camera.position.set(c.tx + c.dist * cp * Math.sin(c.yaw), c.dist * sp, c.tz + c.dist * cp * Math.cos(c.yaw));
  view.camera.lookAt(c.tx, 0, c.tz);
  view.sun.target.position.set(c.tx, 0, c.tz);
  view.renderer.render(view.scene, view.camera);
}

export function resize3(view, w, h) {
  view.renderer.setSize(w, h, false);
  view.camera.aspect = w / h;
  view.camera.updateProjectionMatrix();
}
