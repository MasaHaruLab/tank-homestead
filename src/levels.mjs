// levels.mjs — 10 stages. 13×13 tiles: '.'empty B brick S steel W water T trees I ice.
// Row 12 base area + rows 0 spawn corners are cleared/overridden by core.loadStage.
// Stage 1 follows the original layout from memory; the rest are originals in the same spirit.
// enemies: 20 per stage, type indices 0 basic / 1 fast / 2 power / 3 armor.

function mix(basic, fast, power, armor) {
  const q = [];
  for (let i = 0; i < basic; i++) q.push(0);
  for (let i = 0; i < fast; i++) q.push(1);
  for (let i = 0; i < power; i++) q.push(2);
  for (let i = 0; i < armor; i++) q.push(3);
  // interleave deterministically so waves feel varied (no RNG here: fixed shuffle)
  const out = []; let a = 0, b = q.length - 1, flip = true;
  while (a <= b) { out.push(flip ? q[a++] : q[b--]); flip = !flip; }
  return out;
}

export const LEVELS = [
  { // 1 — 经典开局:四列砖 + 中央钢点
    map: [
      '.............',
      '.B.B.B.B.B.B.',
      '.B.B.B.B.B.B.',
      '.B.B.BWB.B.B.',
      '.B.B.B.B.B.B.',
      '.B.B.....B.B.',
      '.....BSB.....',
      'SB.B.....B.BS',
      '.B.B.B.B.B.B.',
      '.B.B.B.B.B.B.',
      '.B.B.....B.B.',
      '.B.B.B.B.B.B.',
      '.............',
    ],
    enemies: mix(18, 2, 0, 0),
  },
  { // 2 — 钢十字
    map: [
      '.............',
      '.B..T...T..B.',
      '.B.SB.B.BS.B.',
      '.B..B.B.B..B.',
      '....B.S.B....',
      'BB.SB...BS.BB',
      '......S......',
      'BB.B.....B.BB',
      '...BB.B.BB...',
      '.B..B.B.B..B.',
      '.B.SB...BS.B.',
      '.B....B....B.',
      '.............',
    ],
    enemies: mix(14, 4, 2, 0),
  },
  { // 3 — 水域分割
    map: [
      '.............',
      '.B.B.....B.B.',
      '.B.BWWWWWB.B.',
      '.B...........',
      '...B.BSB.B...',
      'WW.B.B.B.B.WW',
      'WW...B.B...WW',
      '...B.....B...',
      '.B.B.BBB.B.B.',
      '.B.B.B.B.B.B.',
      '.B...T.T...B.',
      '.B.B.TTT.B.B.',
      '.............',
    ],
    enemies: mix(12, 4, 2, 2),
  },
  { // 4 — 森林伏击
    map: [
      '.............',
      '.TTT.B.B.TTT.',
      '.TBT.B.B.TBT.',
      '.TTT.....TTT.',
      '..B..BSB..B..',
      'B...TB.BT...B',
      '..S.T...T.S..',
      'B...TB.BT...B',
      '..B...B...B..',
      '.TTT.BBB.TTT.',
      '.TBT..B..TBT.',
      '.TTT.....TTT.',
      '.............',
    ],
    enemies: mix(10, 5, 3, 2),
  },
  { // 5 — 冰原
    map: [
      '.............',
      '.IIIB...BIII.',
      '.IB.B.B.B.BI.',
      '.I..B.B.B..I.',
      '....II.II....',
      'B.BSI...ISB.B',
      '....I.S.I....',
      'B.B.I...I.B.B',
      '....BB.BB....',
      '.IB.B.B.B.BI.',
      '.IIIB...BIII.',
      '.....B.B.....',
      '.............',
    ],
    enemies: mix(8, 6, 4, 2),
  },
  { // 6 — 钢堡
    map: [
      '.............',
      '.B..S...S..B.',
      '....SBBBS....',
      '.BB.B...B.BB.',
      '....B.W.B....',
      'S.B..WWW..B.S',
      '..B.WWSWW.B..',
      'S.B..WWW..B.S',
      '....B.W.B....',
      '.BB.B...B.BB.',
      '....SBBBS....',
      '.B..S...S..B.',
      '.............',
    ],
    enemies: mix(8, 4, 4, 4),
  },
  { // 7 — 巷战
    map: [
      '.............',
      'BB.B.B.B.B.BB',
      '...B.B.B.B...',
      'B.BB.BSB.BB.B',
      'B....B.B....B',
      'B.BB.....BB.B',
      '..SB.BBB.BS..',
      'B.BB.....BB.B',
      'B....BBB....B',
      'B.BB.B.B.BB.B',
      '...B.....B...',
      'BB.B.BBB.B.BB',
      '.............',
    ],
    enemies: mix(6, 6, 4, 4),
  },
  { // 8 — 开阔地(掩体稀少)
    map: [
      '.............',
      '.....T.T.....',
      '.B..TT.TT..B.',
      '.....B.B.....',
      '..S.......S..',
      '......B......',
      '...B.BSB.B...',
      '......B......',
      '..S.......S..',
      '.....B.B.....',
      '.B..TT.TT..B.',
      '.....T.T.....',
      '.............',
    ],
    enemies: mix(4, 8, 4, 4),
  },
  { // 9 — 水路钢桥
    map: [
      '.............',
      '.B.WWW.WWW.B.',
      '.B.WWW.WWW.B.',
      '.B....B....B.',
      '.SBB.BBB.BBS.',
      '.....B.B.....',
      'WWWB.BSB.BWWW',
      '.....B.B.....',
      '.SBB.BBB.BBS.',
      '.B....B....B.',
      '.B.WWW.WWW.B.',
      '.B.WWW.WWW.B.',
      '.............',
    ],
    enemies: mix(4, 6, 6, 4),
  },
  { // 10 — 决战:钢环重甲
    map: [
      '.............',
      '.SB.B.B.B.BS.',
      '.B.........B.',
      '..B.SBBBS.B..',
      '.B..B...B..B.',
      '.B..B.I.B..B.',
      '..S.B.S.B.S..',
      '.B..B.I.B..B.',
      '.B..B...B..B.',
      '..B.SBBBS.B..',
      '.B.........B.',
      '.SB.B.B.B.BS.',
      '.............',
    ],
    enemies: mix(2, 6, 6, 6),
  },
];
