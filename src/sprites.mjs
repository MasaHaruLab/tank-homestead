// sprites.mjs — programmatic NES-style pixel art. Browser-only (canvas). No image assets.

const PAL = {
  p1: ['#ffe9a0', '#e7cf72', '#8f6f00'],      // highlight, base, shadow
  p2: ['#b8f0a0', '#6cbf3c', '#1e5c00'],
  e0: ['#e8e8e8', '#adadad', '#5c5c5c'],      // basic
  e1: ['#e8e8e8', '#adadad', '#5c5c5c'],      // fast
  e2: ['#e8e8e8', '#adadad', '#5c5c5c'],      // power
  e3: ['#d8f8d8', '#8fd08f', '#3c7c3c'],      // armor (greenish)
  flash: ['#ffb0a0', '#d03020', '#701000'],   // bonus carrier blink palette
};

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function px(ctx, x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); }

// ---- tank body (drawn facing up, rotated for 4 dirs) ----
function drawTankUp(ctx, pal, frame, kind) {
  const [hi, base, sh] = pal;
  // treads
  for (const tx of [0, 13]) {
    px(ctx, tx, 1, 3, 14, sh);
    for (let y = 1; y < 15; y += 2) px(ctx, tx + 1, y + ((frame + (tx ? 1 : 0)) % 2), 1, 1, hi);
  }
  // body per kind silhouette
  if (kind === 'e1') {            // fast: slim, forward cab
    px(ctx, 4, 6, 8, 9, base); px(ctx, 5, 5, 6, 1, base);
    px(ctx, 4, 6, 8, 1, hi); px(ctx, 4, 14, 8, 1, sh);
    px(ctx, 6, 8, 4, 4, sh);
  } else if (kind === 'e3') {     // armor: bulky
    px(ctx, 3, 4, 10, 11, base);
    px(ctx, 3, 4, 10, 1, hi); px(ctx, 3, 14, 10, 1, sh);
    px(ctx, 5, 7, 6, 5, sh); px(ctx, 6, 8, 4, 3, base);
  } else {                        // default cab
    px(ctx, 4, 5, 8, 10, base);
    px(ctx, 4, 5, 8, 1, hi); px(ctx, 4, 14, 8, 1, sh); px(ctx, 11, 5, 1, 10, sh);
    px(ctx, 6, 8, 4, 4, sh); px(ctx, 7, 9, 2, 2, base);
  }
  // barrel (power type = wide muzzle)
  if (kind === 'e2') { px(ctx, 6, 0, 4, 2, base); px(ctx, 7, 0, 2, 6, base); px(ctx, 7, 0, 1, 6, hi); }
  else { px(ctx, 7, 0, 2, 6, base); px(ctx, 7, 0, 1, 6, hi); }
}

function tankSprite(palKey, frame, kind) {
  const c = cv(16, 16), ctx = c.getContext('2d');
  drawTankUp(ctx, PAL[palKey], frame, kind);
  return c;
}

function rotated(src, dir) {
  const c = cv(16, 16), ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.translate(8, 8); ctx.rotate(dir * Math.PI / 2); ctx.drawImage(src, -8, -8);
  return c;
}

// ---- terrain 8×8 ----
function brickTile() {
  const c = cv(8, 8), ctx = c.getContext('2d');
  px(ctx, 0, 0, 8, 8, '#b53120');
  px(ctx, 0, 3, 8, 1, '#000000'); px(ctx, 0, 7, 8, 1, '#000000');
  px(ctx, 3, 0, 1, 3, '#000000'); px(ctx, 6, 4, 1, 3, '#000000');
  px(ctx, 0, 0, 8, 1, '#d87050'); px(ctx, 0, 4, 8, 1, '#d87050');
  return c;
}
function steelTile() {
  const c = cv(8, 8), ctx = c.getContext('2d');
  px(ctx, 0, 0, 8, 8, '#636363');
  px(ctx, 0, 0, 7, 7, '#ffffff'); px(ctx, 1, 1, 6, 6, '#adadad'); px(ctx, 2, 2, 4, 4, '#dbdbdb');
  return c;
}
function waterTile(f) {
  const c = cv(8, 8), ctx = c.getContext('2d');
  px(ctx, 0, 0, 8, 8, '#2038ec');
  const o = f ? 0 : 4;
  px(ctx, (0 + o) % 8, 1, 2, 1, '#a0d0ff'); px(ctx, (4 + o) % 8, 5, 2, 1, '#a0d0ff');
  return c;
}
function treesTile() {
  const c = cv(8, 8), ctx = c.getContext('2d');
  px(ctx, 0, 0, 8, 8, '#005800');
  for (const [x, y] of [[0, 0], [3, 1], [6, 0], [1, 3], [5, 4], [2, 6], [6, 6], [4, 2], [0, 5], [7, 3]]) px(ctx, x, y, 1, 1, '#38c518');
  return c;
}
function iceTile() {
  const c = cv(8, 8), ctx = c.getContext('2d');
  px(ctx, 0, 0, 8, 8, '#dbdbdb');
  px(ctx, 0, 0, 4, 1, '#ffffff'); px(ctx, 5, 5, 3, 1, '#ffffff'); px(ctx, 6, 1, 1, 2, '#adadad'); px(ctx, 1, 5, 1, 2, '#adadad');
  return c;
}

// ---- eagle ----
const EAGLE = [
  '................',
  '.....l....l.....',
  '..l..ww..ww..l..',
  '..wl.wwwwww.lw..',
  '..www-wwww-www..',
  '...wwwwwwwwww...',
  '..lwww-yy-wwwl..',
  '.lwwwwwyywwwwwl.',
  '.wwlwwwwwwwwlww.',
  '.ww.lwwwwwwl.ww.',
  '.w...wwwwww...w.',
  '.....wwwwww.....',
  '....wwlwwlww....',
  '...ww..ww..ww...',
  '..ss...ss...ss..',
  '.ssssssssssssss.',
];
const EAGLE_DEAD = EAGLE.map((r, i) => i < 6 ? r.replace(/[wly-]/g, 's') : r);
function mapSprite(rows, colors) {
  const h = rows.length, w = rows[0].length;
  const c = cv(w, h), ctx = c.getContext('2d');
  rows.forEach((row, y) => { for (let x = 0; x < w; x++) { const k = row[x]; if (colors[k]) px(ctx, x, y, 1, 1, colors[k]); } });
  return c;
}

// ---- powerup cards 16×16 ----
function powerupCard(kind) {
  const c = cv(16, 16), ctx = c.getContext('2d');
  px(ctx, 0, 0, 16, 15, '#b53120'); px(ctx, 0, 14, 16, 2, '#701000');
  px(ctx, 1, 1, 14, 12, '#000000'); px(ctx, 1, 1, 14, 1, '#e8e8e8'); px(ctx, 1, 1, 1, 12, '#e8e8e8');
  ctx.fillStyle = '#e8e8e8';
  const W = '#ffffff', Y = '#e7cf72', G2 = '#adadad';
  if (kind === 'star') {
    for (const [x, y, w, h] of [[7, 3, 2, 2], [5, 5, 6, 2], [3, 7, 10, 2], [5, 9, 2, 2], [9, 9, 2, 2], [4, 11, 2, 1], [10, 11, 2, 1]]) px(ctx, x, y, w, h, Y);
  } else if (kind === 'helmet') {
    px(ctx, 4, 5, 8, 4, W); px(ctx, 5, 3, 6, 2, W); px(ctx, 3, 9, 10, 2, G2);
  } else if (kind === 'grenade') {
    px(ctx, 6, 4, 4, 2, G2); px(ctx, 9, 2, 2, 2, Y);
    px(ctx, 4, 6, 8, 6, W); px(ctx, 5, 7, 2, 2, G2);
  } else if (kind === 'timer') {
    px(ctx, 5, 3, 6, 1, W); px(ctx, 4, 4, 2, 8, W); px(ctx, 10, 4, 2, 8, W); px(ctx, 5, 12, 6, 1, W);
    px(ctx, 7, 6, 2, 3, Y);
  } else if (kind === 'shovel') {
    px(ctx, 7, 2, 2, 6, W); px(ctx, 6, 8, 4, 4, G2); px(ctx, 5, 12, 6, 1, G2);
  } else if (kind === 'tank') {
    px(ctx, 4, 6, 8, 6, Y); px(ctx, 7, 3, 2, 4, Y); px(ctx, 2, 5, 2, 8, G2); px(ctx, 12, 5, 2, 8, G2);
  }
  return c;
}

// ---- effects ----
function boomFrame(r, big) {
  const s = big ? 32 : 16;
  const c = cv(s, s), ctx = c.getContext('2d');
  const cx = s / 2, cy = s / 2;
  const cols = ['#ffffff', '#e7cf72', '#b53120'];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + (r * 0.7);
    const d = r * (big ? 2.4 : 1.4) * (0.6 + ((i * 7) % 5) / 5);
    px(ctx, Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), 2, 2, cols[(i + r) % 3]);
  }
  px(ctx, cx - r, cy - r, r * 2, r * 2, r < 2 ? '#ffffff' : 'rgba(231,207,114,0.7)');
  return c;
}
function starFrame(k) { // spawn flash: converging star
  const c = cv(16, 16), ctx = c.getContext('2d');
  const arm = [7, 5, 3, 5][k % 4];
  px(ctx, 8 - arm, 7, arm * 2, 2, '#e7cf72'); px(ctx, 7, 8 - arm, 2, arm * 2, '#e7cf72');
  if (k % 2) { px(ctx, 5, 5, 2, 2, '#ffffff'); px(ctx, 9, 9, 2, 2, '#ffffff'); px(ctx, 9, 5, 2, 2, '#ffffff'); px(ctx, 5, 9, 2, 2, '#ffffff'); }
  return c;
}
function shieldFrame(k) {
  const c = cv(16, 16), ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if ((i + k) % 2) px(ctx, Math.round(7.5 + Math.cos(a) * 7.4), Math.round(7.5 + Math.sin(a) * 7.4), 1, 1, '#ffffff');
  }
  return c;
}

// ---- 5×7 pixel font ----
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '####.', '#....', '#....', '#....', '#####'],
  F: ['#####', '#....', '####.', '#....', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  K: ['#...#', '#..#.', '###..', '#..#.', '#...#', '#...#', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  X: ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '.....'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  2: ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
};

export function drawText(ctx, str, x, y, color, scale = 1) {
  ctx.fillStyle = color;
  let cx = x;
  for (const ch of String(str).toUpperCase()) {
    const gl = FONT[ch];
    if (gl) {
      for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) {
        if (gl[gy][gx] === '#') ctx.fillRect(cx + gx * scale, y + gy * scale, scale, scale);
      }
    }
    cx += 6 * scale;
  }
}

export function makeSprites() {
  const S = {};
  const kinds = { p1: 'p1', p2: 'p2', e0: 'e0', e1: 'e1', e2: 'e2', e3: 'e3', flash: 'flash', armorHit: 'p1' };
  S.tank = {};
  for (const key of Object.keys(kinds)) {
    S.tank[key] = [];
    for (let dir = 0; dir < 4; dir++) {
      S.tank[key][dir] = [];
      for (let f = 0; f < 2; f++) {
        const bodyKind = key === 'flash' ? 'e0' : key === 'armorHit' ? 'e3' : key;
        S.tank[key][dir][f] = rotated(tankSprite(kinds[key], f, bodyKind), dir);
      }
    }
  }
  S.brick = brickTile(); S.steel = steelTile();
  S.water = [waterTile(0), waterTile(1)];
  S.trees = treesTile(); S.ice = iceTile();
  S.eagle = mapSprite(EAGLE, { w: '#e8e8e8', l: '#adadad', y: '#e7cf72', '-': '#5c5c5c', s: '#636363' });
  S.eagleDead = mapSprite(EAGLE_DEAD, { w: '#5c5c5c', l: '#3c3c3c', y: '#5c5c5c', '-': '#3c3c3c', s: '#444444' });
  S.powerup = {};
  for (const k of ['star', 'helmet', 'grenade', 'timer', 'shovel', 'tank']) S.powerup[k] = powerupCard(k);
  S.boomS = [1, 3, 5].map(r => boomFrame(r, false));
  S.boomB = [2, 4, 6, 7, 5].map(r => boomFrame(r, true));
  S.star = [0, 1, 2, 3].map(starFrame);
  S.shield = [0, 1].map(shieldFrame);
  // tiny enemy icon for HUD
  const icon = cv(8, 8), ictx = icon.getContext('2d');
  ictx.imageSmoothingEnabled = false; ictx.drawImage(S.tank.e0[0][0], 0, 0, 16, 16, 0, 0, 8, 8);
  S.enemyIcon = icon;
  return S;
}
