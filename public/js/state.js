// Состояние мира, игрока, частиц и генератор чанков
import { T, LOOK_AHEAD_PX, DELIVERY_RATING } from './config.js';
import { TEXTS } from './texts.js';

export const viewport = {
  w: window.innerWidth,
  h: window.innerHeight,
  dpr: Math.min(window.devicePixelRatio || 1, 2)
};

export const keys = {
  left: false, right: false, down: false,
  jump: false, jumpJust: false,
  dashJust: false, dashHold: false, boost: false
};

export function resetKeys() {
  keys.left = false;
  keys.right = false;
  keys.down = false;
  keys.jump = false;
  keys.jumpJust = false;
  keys.dashJust = false;
  keys.dashHold = false;
  keys.boost = false;
  document.querySelectorAll('.touch-btn.active').forEach(el => el.classList.remove('active'));
}

export const state = {
  screen: 'menu', // 'menu' | 'playing' | 'win' | 'inf_end'
  mode: 'speedrun', // 'speedrun' | 'infinite'
  levelIndex: 0,
  paused: false,
  menuPaused: false,
  devUnlocked: false,
  noclip: false,
  usedNoclip: false,
  time: 0,
  runTime: 0,
  runFood: 0,
  runDeaths: 0,
  deliveryStars: DELIVERY_RATING.maxStars,
  starDamageCd: 0,
  starHitFlash: 0,
  starBonusFood: 0,
  lastDeathReason: 'hazard',
  infBestDistPrev: 0,
  infBestRoomsPrev: 0,
  startX: 0,
  roomsPassed: 0,
  maxDist: 0,
  shake: 0,
  gravDir: 1,

  grid: [],
  cols: 0,
  rows: 12,
  mushrooms: [],
  spikes: [],
  ambush: [],
  logs: [],
  saws: [],
  dews: [],
  winds: [],
  movers: [],
  breakables: [],
  falling: [],
  trapFloors: [],
  fakeFloors: [],
  slideSpikes: [],
  fakeMushrooms: [],
  ghostBlocks: [],
  gravZones: [],
  fakeFoods: [],
  finishSpike: null,
  signs: [],
  foods: [],
  decor: [],
  finish: null,
  pickup: null,
  hasPackage: false,
  delivering: null,
  spawn: { x: 80, y: 260 },

  camX: 0,
  camY: 0,
  lookAhead: 0,

  particles: [],
  floatingTexts: [],
  leaves: [],
  pollen: [],
  snowflakes: []
};

for (let i = 0; i < 24; i++) {
  state.leaves.push({
    x: Math.random() * 1400, y: Math.random() * 700,
    vx: -18 - Math.random() * 24, vy: 18 + Math.random() * 22,
    size: 4 + Math.random() * 4, rot: Math.random() * 6.28,
    vrot: (Math.random() - 0.5) * 3,
    color: ['#d96528','#e69532','#c44527','#8ca83e'][i % 4]
  });
}
for (let i = 0; i < 30; i++) {
  state.pollen.push({
    x: Math.random() * 1400, y: Math.random() * 700,
    r: 1.2 + Math.random() * 1.8, phase: Math.random() * 6.28,
    speed: 8 + Math.random() * 14
  });
}
for (let i = 0; i < 60; i++) {
  const layer = i < 35 ? 0 : 1; // 0 = далёкий мелкий снег, 1 = крупный передний
  state.snowflakes.push({
    x: Math.random() * 1600,
    y: Math.random() * 900,
    r: layer === 0 ? (1.1 + Math.random() * 1.4) : (2.3 + Math.random() * 2.2),
    vy: layer === 0 ? (22 + Math.random() * 20) : (44 + Math.random() * 34),
    vx: layer === 0 ? (-10 - Math.random() * 12) : (-22 - Math.random() * 18),
    phase: Math.random() * 6.28,
    sway: layer === 0 ? (8 + Math.random() * 10) : (16 + Math.random() * 16),
    alpha: layer === 0 ? (0.45 + Math.random() * 0.3) : (0.75 + Math.random() * 0.25)
  });
}

export const player = {
  x: 80, y: 260, w: 24, h: 24,
  vx: 0, vy: 0,
  facing: 1,
  onGround: false,
  onIce: false,
  wallDir: 0,
  coyote: 0,
  jumpBuf: 0,
  canDash: true,
  dashTimer: 0,
  dashDir: 1,
  animTime: 0,
  squashX: 1, squashY: 1,
  deadTimer: 0
};

export function resetPlayer() {
  player.x = state.spawn.x;
  player.y = state.spawn.y;
  player.vx = 0; player.vy = 0;
  player.facing = 1;
  player.onGround = false;
  player.onIce = false;
  player.wallDir = 0;
  player.coyote = 0;
  player.jumpBuf = 0;
  player.canDash = true;
  player.dashTimer = 0;
  player.squashX = 1; player.squashY = 1;
  player.deadTimer = 0;
  state.lookAhead = LOOK_AHEAD_PX;
}

export function resetDeliveryRating() {
  state.deliveryStars = DELIVERY_RATING.maxStars;
  state.starDamageCd = 0;
  state.starHitFlash = 0;
  state.starBonusFood = 0;
}

export function addParticles(x, y, count, colors, speed = 130) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (0.3 + Math.random() * 0.8) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 35,
      life: 0.25 + Math.random() * 0.3,
      maxLife: 0.55,
      size: 3 + Math.random() * 3.5,
      color: colors[(Math.random() * colors.length) | 0]
    });
  }
}

export function addFloatingText(x, y, text, color = '#ffd166') {
  state.floatingTexts.push({
    x, y,
    vy: -42,
    text,
    color,
    life: 0.95,
    maxLife: 0.95
  });
}

export function clearWorld() {
  state.grid = Array.from({ length: 12 }, () => []);
  state.cols = 0;
  state.mushrooms = [];
  state.spikes = [];
  state.ambush = [];
  state.logs = [];
  state.saws = [];
  state.dews = [];
  state.winds = [];
  state.movers = [];
  state.breakables = [];
  state.falling = [];
  state.trapFloors = [];
  state.fakeFloors = [];
  state.slideSpikes = [];
  state.fakeMushrooms = [];
  state.ghostBlocks = [];
  state.gravZones = [];
  state.fakeFoods = [];
  state.finishSpike = null;
  state.gravDir = 1;
  state.signs = [];
  state.foods = [];
  state.decor = [];
  state.finish = null;
  state.pickup = null;
  state.hasPackage = false;
  state.delivering = null;
  state.particles = [];
  state.floatingTexts = [];
}

export function appendChunk(rows, isStart = false, customSigns = null) {
  const startCol = state.cols;
  const chunkW = rows[0].length;
  for (let r = 0; r < 12; r++) {
    const line = rows[r] || '';
    for (let c = 0; c < chunkW; c++) {
      const ch = line[c] || '.';
      const gx = startCol + c;
      const wx = gx * T, wy = r * T;
      state.grid[r][gx] = (ch === '#') ? 1 : (ch === 'C' ? 2 : 0);
      if (ch === 'P' || (isStart && c === 2 && r === 8)) {
        state.spawn = { x: wx + 6, y: wy + T - player.h };
      } else if (ch === 'M') {
        state.mushrooms.push({ x: wx, y: wy, w: T, h: T, squash: 0 });
      } else if (ch === 'S') {
        const upCh = r > 0 && rows[r - 1] ? (rows[r - 1][c] || '.') : '.';
        const dnCh = r < 11 && rows[r + 1] ? (rows[r + 1][c] || '.') : '.';
        const isCeiling = (upCh === '#' || upCh === 'C') && (dnCh !== '#' && dnCh !== 'C');
        state.spikes.push({
          x: wx + 4,
          y: isCeiling ? wy : wy + 12,
          w: T - 8, h: T - 12, gx, gy: r,
          ceiling: isCeiling
        });
      } else if (ch === 'A') {
        state.ambush.push({ x: wx + 4, y: wy + 12, w: T - 8, h: T - 12, pop: 0, triggered: false, gx, gy: r });
      } else if (ch === 'L') {
        state.logs.push({ x: wx, y: wy + 4, w: T, h: 18, state: 'solid', timer: 0 });
      } else if (ch === 'W') {
        state.saws.push({ cx: wx + T/2, cy: wy + T/2, r: 17, ampX: T * 1.9, ampY: 0, phase: gx * 0.7, speed: 2.3, angle: 0 });
      } else if (ch === 'V') {
        state.saws.push({ cx: wx + T/2, cy: wy + T/2, r: 17, ampX: 0, ampY: T * 1.9, phase: gx * 0.7, speed: 2.3, angle: 0 });
      } else if (ch === 'D') {
        state.dews.push({ x: wx + T/2, y: wy + T/2, cooldown: 0, bob: gx * 0.8 + r });
      } else if (ch === 'U') {
        state.winds.push({ x: wx, y: wy - T * 2.6, w: T, h: T * 3.6, baseY: wy + T, phase: gx * 0.9 });
      } else if (ch === 'H') {
        const pw = T * 2.2, ph = 14;
        state.movers.push({ cx: wx + T/2 - pw/2, cy: wy + 8, x: wx + T/2 - pw/2, y: wy + 8, prevX: wx + T/2 - pw/2, prevY: wy + 8, w: pw, h: ph, ampX: T * 2.1, ampY: 0, speed: 1.65, phase: gx * 0.5 });
      } else if (ch === 'I') {
        const pw = T * 2.0, ph = 14;
        state.movers.push({ cx: wx + T/2 - pw/2, cy: wy, x: wx + T/2 - pw/2, y: wy, prevX: wx + T/2 - pw/2, prevY: wy, w: pw, h: ph, ampX: 0, ampY: T * 1.7, speed: 1.8, phase: gx * 0.6 });
      } else if (ch === 'B') {
        state.breakables.push({ x: wx, y: wy, w: T, h: T, broken: false });
      } else if (ch === 'K') {
        const isIceChunk = rows.some(ln => ln.includes('C'));
        state.falling.push({
          homeX: wx + T/2, homeY: wy + 12,
          x: wx + T/2, y: wy + 12,
          vy: 0, state: 'idle', timer: 0,
          kind: isIceChunk ? 'icicle' : 'cone'
        });
      } else if (ch === 'T') {
        const topLike = (r === 0 || (rows[r - 1] && (rows[r - 1][c] || '.') === '.'));
        state.trapFloors.push({
          gx, gy: r,
          homeX: wx, homeY: wy,
          x: wx, y: wy, w: T, h: T,
          vy: 0, state: 'solid', topLike
        });
      } else if (ch === 'X') {
        const topLike = (r === 0 || (rows[r - 1] && (rows[r - 1][c] || '.') === '.'));
        state.fakeFloors.push({
          gx, gy: r,
          x: wx, y: wy, w: T, h: T,
          revealed: false, alpha: 1, topLike
        });
      } else if (ch === 'Z') {
        state.slideSpikes.push({
          homeX: wx + 4, homeY: wy + 12,
          x: wx + 4, y: wy + 12,
          w: T - 8, h: T - 12,
          triggered: false, dir: -1, moved: 0, maxMove: T * 2.1
        });
      } else if (ch === 'N') {
        state.fakeMushrooms.push({
          x: wx, y: wy, w: T, h: T,
          poofed: false, timer: 0
        });
      } else if (ch === 'G') {
        state.ghostBlocks.push({
          x: wx, y: wy, w: T, h: T,
          revealed: false, flash: 0
        });
      } else if (ch === 'Y') {
        state.gravZones.push({
          x: wx, y: wy - T, w: T, h: T * 3,
          cooldown: 0, flash: 0
        });
      } else if (ch === 'Q') {
        state.fakeFoods.push({
          x: wx + T/2, y: wy + T/2,
          kind: (gx + r) % 6,
          exploded: false, bob: gx * 0.6
        });
      } else if (ch === 'F') {
        state.foods.push({ x: wx + T/2, y: wy + T/2, kind: (gx + r) % 6, collected: false, bob: gx * 0.6 });
      } else if (ch === 'O') {
        const pair = (customSigns && customSigns[`${c},${r}`]) || ['', '@ultimaeblan'];
        state.signs.push({
          x: wx + T / 2,
          y: wy + T,
          line1: String(pair[0] || ''),
          line2: String(pair[1] || ''),
          style: 'custom'
        });
      } else if (ch === 'E') {
        state.finish = {
          homeX: wx, homeY: wy - 10,
          x: wx, y: wy - 10, w: T, h: T + 10,
          trollEnabled: false, trolled: false, targetX: wx,
          finishTrapEnabled: false
        };
      }
    }
  }

  // Декор на свободной траве
  for (let c = startCol + 1; c < startCol + chunkW - 1; c++) {
    for (let r = 1; r < 11; r++) {
      if (state.grid[r][c] === 1 && state.grid[r - 1][c] === 0) {
        const hash = (c * 73 + r * 31) % 19;
        if (hash === 0 || hash === 5) {
          const wx = c * T, wy = (r - 1) * T;
          const busy = state.spikes.some(s => Math.abs(s.x - wx) < T) ||
                       state.ambush.some(a => Math.abs(a.x - wx) < T) ||
                       state.mushrooms.some(m => Math.abs(m.x - wx) < T);
          if (!busy) {
            state.decor.push({ x: wx + 2, y: wy + T, kind: (c + r) % 4 });
          }
        }
      }
    }
  }

  const findFlatGroundY = (colIdx) => {
    if (colIdx <= startCol || colIdx >= startCol + chunkW - 1) return null;
    for (let rr = 2; rr < 11; rr++) {
      if (
        state.grid[rr][colIdx] >= 1 && state.grid[rr - 1][colIdx] === 0 &&
        state.grid[rr][colIdx - 1] >= 1 && state.grid[rr - 1][colIdx - 1] === 0 &&
        state.grid[rr][colIdx + 1] >= 1 && state.grid[rr - 1][colIdx + 1] === 0
      ) {
        return rr * T;
      }
    }
    return null;
  };

  if (startCol === 0) {
    const spawnGroundY = state.spawn.y + player.h;
    state.signs.push({
      x: Math.max(38, state.spawn.x - T * 1.05),
      y: spawnGroundY,
      line1: TEXTS.signs.pickupLine1,
      line2: TEXTS.signs.pickupLine2,
      style: 'pickup'
    });
    if (state.mode === 'speedrun') {
      state.pickup = {
        x: state.spawn.x + T * 1.35,
        y: spawnGroundY - 14,
        collected: false
      };
      state.hasPackage = false;
    } else {
      state.pickup = null;
      state.hasPackage = true;
    }
  }

  let lastSignX = startCol === 0 ? state.spawn.x + T * 10 : startCol * T;
  const signTexts = TEXTS.signs.midPairs;
  for (let c = startCol + 12; c < startCol + chunkW - 8; c++) {
    const wx = c * T + T / 2;
    if (wx - lastSignX < T * 24) continue;
    const gy = findFlatGroundY(c);
    if (gy === null) continue;
    const busy =
      state.spikes.some(s => Math.abs((s.x + s.w / 2) - wx) < T * 2.3) ||
      state.ambush.some(a => Math.abs((a.x + a.w / 2) - wx) < T * 2.3) ||
      state.mushrooms.some(m => Math.abs((m.x + m.w / 2) - wx) < T * 2.3) ||
      state.foods.some(f => Math.abs(f.x - wx) < T * 2.1 && Math.abs(f.y - (gy - 18)) < T * 2.2) ||
      state.logs.some(l => Math.abs((l.x + l.w / 2) - wx) < T * 2.5) ||
      state.movers.some(mv => Math.abs((mv.cx + mv.w / 2) - wx) < mv.ampX + T * 2.0) ||
      state.breakables.some(b => Math.abs((b.x + b.w / 2) - wx) < T * 2.2) ||
      state.winds.some(u => Math.abs((u.x + u.w / 2) - wx) < T * 2.0) ||
      state.signs.some(sg => Math.abs(sg.x - wx) < T * 5.0) ||
      (state.finish && Math.abs((state.finish.x + state.finish.w / 2) - wx) < T * 5.0);
    if (!busy) {
      const pair = signTexts[state.signs.length % signTexts.length];
      state.signs.push({ x: wx, y: gy, line1: pair[0], line2: pair[1], style: 'mid' });
      lastSignX = wx;
    }
  }

  state.cols += chunkW;
}

export function pruneBehindCamera() {
  const cutoff = state.camX - 500;
  if (cutoff <= 0) return;
  state.mushrooms = state.mushrooms.filter(m => m.x + m.w > cutoff);
  state.spikes = state.spikes.filter(s => s.x + s.w > cutoff);
  state.ambush = state.ambush.filter(a => a.x + a.w > cutoff);
  state.logs = state.logs.filter(l => l.x + l.w > cutoff);
  state.saws = state.saws.filter(w => w.cx + w.ampX + w.r > cutoff);
  state.dews = state.dews.filter(d => d.x > cutoff);
  state.winds = state.winds.filter(u => u.x + u.w > cutoff);
  state.movers = state.movers.filter(mv => mv.cx + mv.ampX + mv.w > cutoff);
  state.breakables = state.breakables.filter(b => !b.broken && b.x + b.w > cutoff);
  state.falling = state.falling.filter(k => k.homeX > cutoff);
  state.trapFloors = state.trapFloors.filter(tf => tf.homeX + tf.w > cutoff);
  state.fakeFloors = state.fakeFloors.filter(ff => ff.x + ff.w > cutoff);
  state.slideSpikes = state.slideSpikes.filter(zs => zs.homeX + zs.w > cutoff);
  state.fakeMushrooms = state.fakeMushrooms.filter(fm => fm.x + fm.w > cutoff);
  state.ghostBlocks = state.ghostBlocks.filter(gb => gb.x + gb.w > cutoff);
  state.gravZones = state.gravZones.filter(gz => gz.x + gz.w > cutoff);
  state.fakeFoods = state.fakeFoods.filter(qf => qf.x > cutoff);
  state.signs = state.signs.filter(sg => sg.x > cutoff);
  state.foods = state.foods.filter(f => !f.collected && f.x > cutoff);
  state.decor = state.decor.filter(d => d.x > cutoff);
}
