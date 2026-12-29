// Физика (фиксированный шаг 120 Гц), коллизии, ловушки, рейтинг доставки и финиш
import { T, LOOK_AHEAD_PX, DELIVERY_RATING } from './config.js';
import { TEXTS } from './texts.js';
import { INFINITE_ROOMS } from './levels.js';
import {
  save, persist, getSkin, getBalance, getCameraZoom,
  getBestDist, setBestDist, getBestRooms, setBestRooms
} from './storage.js';
import { playSfx, haptic } from './audio.js';
import {
  viewport, keys, resetKeys, state, player,
  resetPlayer, addParticles, addFloatingText, appendChunk, pruneBehindCamera
} from './state.js';

function isSolidTile(gx, gy) {
  if (gy < 0 || gy >= state.rows) return false;
  if (gx < 0 || gx >= state.cols) return true;
  return state.grid[gy][gx] >= 1;
}

export function rectOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function getSolidsNear(x, y, w, h) {
  const res = [];
  const x0 = Math.floor(x / T) - 1, x1 = Math.floor((x + w) / T) + 1;
  const y0 = Math.floor(y / T) - 1, y1 = Math.floor((y + h) / T) + 1;
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      if (isSolidTile(gx, gy)) {
        const isIce = gy >= 0 && gy < state.rows && gx >= 0 && gx < state.cols && state.grid[gy][gx] === 2;
        res.push({ x: gx * T, y: gy * T, w: T, h: T, ice: isIce });
      }
    }
  }
  for (let i = 0; i < state.logs.length; i++) {
    const l = state.logs[i];
    if (l.state !== 'gone') res.push({ x: l.x, y: l.y, w: l.w, h: l.h, log: l });
  }
  for (let i = 0; i < state.movers.length; i++) {
    const mv = state.movers[i];
    res.push({ x: mv.x, y: mv.y, w: mv.w, h: mv.h, mover: mv });
  }
  for (let i = 0; i < state.breakables.length; i++) {
    const b = state.breakables[i];
    if (!b.broken) res.push({ x: b.x, y: b.y, w: b.w, h: b.h, breakable: b });
  }
  for (let i = 0; i < state.trapFloors.length; i++) {
    const tf = state.trapFloors[i];
    if (tf.state === 'solid') res.push({ x: tf.x, y: tf.y, w: tf.w, h: tf.h, trapFloor: tf });
  }
  for (let i = 0; i < state.ghostBlocks.length; i++) {
    const gb = state.ghostBlocks[i];
    res.push({ x: gb.x, y: gb.y, w: gb.w, h: gb.h, ghostBlock: gb });
  }
  return res;
}

function shatterBreakable(target, hooks) {
  if (!target || target.broken) return;
  target.broken = true;
  state.shake = Math.max(state.shake, 0.14);
  playSfx('break');
  haptic('medium');
  addParticles(target.x + target.w/2, target.y + target.h/2, 14, ['#8c5630','#c47a3e','#e69532','#4a2a16'], 175);
  for (const other of state.breakables) {
    if (!other.broken && Math.abs(other.x - target.x) < 2 && Math.abs(other.y - target.y) <= T + 2) {
      other.broken = true;
      addParticles(other.x + other.w/2, other.y + other.h/2, 10, ['#8c5630','#c47a3e','#e69532'], 150);
    }
  }
  if (hooks && hooks.onBreakWall) hooks.onBreakWall();
}

export function damageDeliveryStar(reason, hooks = null) {
  if (state.noclip || player.deadTimer > 0 || state.delivering) return;
  if (state.starDamageCd > 0 || state.deliveryStars <= 0) return;

  state.deliveryStars = Math.max(0, state.deliveryStars - 1);
  state.starDamageCd = DELIVERY_RATING.damageCooldown;
  state.starHitFlash = 0.45;
  state.shake = Math.max(state.shake, DELIVERY_RATING.shakeDuration);
  playSfx('starLoss');
  haptic('warning');

  const cx = player.x + player.w / 2;
  const cy = state.gravDir === -1 ? player.y + player.h + 10 : player.y - 6;
  addParticles(cx, player.y + player.h / 2, 10, ['#ffcf70', '#ff6b35', '#fff3b0', '#e07a38'], 125);
  const label = reason === 'dash_wall' ? TEXTS.rating.hitWall : TEXTS.rating.hitFall;
  addFloatingText(cx, cy, label, '#ffd166');

  if (hooks && hooks.onStarLoss) hooks.onStarLoss(state.deliveryStars, reason);

  if (state.deliveryStars <= 0) {
    if (state.mode === 'infinite' && DELIVERY_RATING.failOnZeroStarsInfinite) {
      killPlayer('crushed', hooks);
    } else if (state.mode === 'speedrun' && DELIVERY_RATING.failOnZeroStarsSpeedrun) {
      if (hooks && hooks.onToast) hooks.onToast(TEXTS.rating.crushedToast);
      killPlayer('crushed', hooks);
    }
  }
}

export function killPlayer(reason = 'hazard', hooks = null) {
  if (state.noclip || player.deadTimer > 0) return;
  player.deadTimer = 0.28;
  state.lastDeathReason = reason;
  state.shake = 0.22;
  state.runDeaths++;
  if (!state.usedNoclip) {
    save.totalDeaths = (save.totalDeaths || 0) + 1;
    persist();
  }
  if (reason === 'fall' && state.deliveryStars > 1) {
    state.deliveryStars = Math.max(1, state.deliveryStars - 1);
    state.starHitFlash = 0.45;
    if (hooks && hooks.onStarLoss) hooks.onStarLoss(state.deliveryStars, 'fall');
  }
  playSfx('die');
  haptic('error');
  addParticles(player.x + player.w/2, player.y + player.h/2, 18, getSkin().trail, 180);
  if (hooks && hooks.onDeath) hooks.onDeath(reason);
}

export function startDeliveryDrop() {
  if (state.delivering || state.screen !== 'playing') return;
  resetKeys();
  const fi = state.finish;
  const groundY = fi ? (fi.y + fi.h) : (player.y + player.h);
  const targetX = fi ? (fi.x + fi.w / 2) : (player.x + player.w / 2 + 18);
  state.delivering = {
    timer: 0,
    duration: 0.92,
    bagX: player.x + player.w / 2,
    bagY: player.y + 4,
    startX: player.x + player.w / 2,
    startY: player.y + 4,
    targetX,
    targetY: groundY - 12,
    landed: false
  };
  player.vx = 0;
  player.vy = -160;
  player.facing = targetX >= player.x ? 1 : -1;
  playSfx('win');
  haptic('success');
}

function updateCamera(dt) {
  const targetLead = player.facing * LOOK_AHEAD_PX;
  state.lookAhead += (targetLead - state.lookAhead) * Math.min(1, dt * 4.5);
  const zoom = getCameraZoom();
  const visW = viewport.w / zoom;
  const visH = viewport.h / zoom;
  const targetCamX = player.x + player.w/2 + state.lookAhead - visW * 0.45;
  const targetCamY = player.y + player.h/2 - visH * 0.56;
  const maxCamX = Math.max(0, state.cols * T - visW);
  const maxCamY = Math.max(0, state.rows * T - visH + 24);
  state.camX += (Math.max(0, Math.min(maxCamX, targetCamX)) - state.camX) * Math.min(1, dt * 8);
  state.camY += (Math.max(-40, Math.min(maxCamY, targetCamY)) - state.camY) * Math.min(1, dt * 7);
}

export function stepPhysics(dt, hooks) {
  try {
    stepInner(dt, hooks);
  } finally {
    keys.jumpJust = false;
    keys.dashJust = false;
  }
}

function stepInner(dt, hooks) {
  state.time += dt;

  // Осенние листья и зимний снег на фоне
  for (const lf of state.leaves) {
    lf.x += lf.vx * dt;
    lf.y += lf.vy * dt;
    lf.rot += lf.vrot * dt;
    if (lf.y > viewport.h + 20) { lf.y = -15; lf.x = Math.random() * (viewport.w + 200); }
    if (lf.x < -30) lf.x = viewport.w + 30;
  }
  for (const sf of state.snowflakes) {
    sf.x += (sf.vx + Math.sin(state.time * 1.4 + sf.phase) * sf.sway) * dt;
    sf.y += sf.vy * dt;
    if (sf.y > viewport.h + 12) { sf.y = -10; sf.x = Math.random() * (viewport.w + 180); }
    if (sf.x < -20) sf.x = viewport.w + 20;
    if (sf.x > viewport.w + 180) sf.x = -10;
  }

  if (state.screen !== 'playing' || state.paused) return;

  // Частицы
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) { state.particles.splice(i, 1); continue; }
    p.vy += 320 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  // Всплывающие подписи (−1★ и т.п.)
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.life -= dt;
    if (ft.life <= 0) { state.floatingTexts.splice(i, 1); continue; }
    ft.y += ft.vy * dt;
    ft.vy *= Math.max(0, 1 - dt * 2.2);
  }

  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
  if (state.starDamageCd > 0) state.starDamageCd = Math.max(0, state.starDamageCd - dt);
  if (state.starHitFlash > 0) state.starHitFlash = Math.max(0, state.starHitFlash - dt);

  // Анимация сброса пакета на финише
  if (state.delivering) {
    const dv = state.delivering;
    dv.timer += dt;
    player.vy = Math.min(480, player.vy + 900 * dt);
    player.y = Math.min((state.finish ? state.finish.y + state.finish.h : player.y + player.h) - player.h, player.y + player.vy * dt);
    const t = Math.min(1, dv.timer / 0.42);
    dv.bagX = dv.startX + (dv.targetX - dv.startX) * t;
    dv.bagY = dv.startY + (dv.targetY - dv.startY) * t - Math.sin(t * Math.PI) * 44;
    if (t >= 1 && !dv.landed) {
      dv.landed = true;
      playSfx('drop');
      haptic('medium');
      addParticles(dv.targetX, dv.targetY + 6, 20, ['#ffd166','#ff9f1c','#8ac926','#fff3b0'], 150);
    }
    if (dv.timer >= dv.duration) {
      hooks.onWin();
    }
    return;
  }

  // Задержка респавна / окончания смены после смерти
  if (player.deadTimer > 0) {
    player.deadTimer -= dt;
    if (player.deadTimer <= 0) {
      if (state.mode === 'infinite') {
        if (hooks && hooks.onInfiniteEnd) hooks.onInfiniteEnd(state.lastDeathReason);
        else hooks.onRestartInfinite();
      } else {
        for (const a of state.ambush) { a.pop = 0; a.triggered = false; }
        for (const l of state.logs) { l.state = 'solid'; l.timer = 0; }
        for (const d of state.dews) { d.cooldown = 0; }
        for (const b of state.breakables) { b.broken = false; }
        for (const k of state.falling) { k.x = k.homeX; k.y = k.homeY; k.vy = 0; k.state = 'idle'; k.timer = 0; }
        for (const tf of state.trapFloors) { tf.x = tf.homeX; tf.y = tf.homeY; tf.vy = 0; tf.state = 'solid'; }
        for (const ff of state.fakeFloors) { ff.revealed = false; ff.alpha = 1; }
        for (const zs of state.slideSpikes) { zs.x = zs.homeX; zs.y = zs.homeY; zs.triggered = false; zs.moved = 0; }
        for (const fm of state.fakeMushrooms) { fm.poofed = false; fm.timer = 0; }
        for (const gb of state.ghostBlocks) { gb.revealed = false; gb.flash = 0; }
        for (const gz of state.gravZones) { gz.cooldown = 0; gz.flash = 0; }
        for (const qf of state.fakeFoods) { qf.exploded = false; }
        state.gravDir = 1;
        state.finishSpike = null;
        if (state.finish) { state.finish.x = state.finish.homeX; state.finish.targetX = state.finish.homeX; state.finish.trolled = false; }
        if (state.pickup) { state.pickup.collected = false; state.hasPackage = false; }
        state.runTime = 0;
        state.floatingTexts = [];
        state.starDamageCd = 0;
        state.starHitFlash = 0;
        resetPlayer();
      }
    }
    return;
  }

  state.runTime += dt;

  // Движущиеся платформы
  for (const mv of state.movers) {
    mv.prevX = mv.x;
    mv.prevY = mv.y;
    mv.x = mv.cx + Math.sin(state.time * mv.speed + mv.phase) * mv.ampX;
    mv.y = mv.cy + Math.cos(state.time * mv.speed + mv.phase) * mv.ampY;
    const dx = mv.x - mv.prevX;
    const dy = mv.y - mv.prevY;
    const riding = player.onGround &&
      player.x + player.w > mv.prevX + 1 &&
      player.x < mv.prevX + mv.w - 1 &&
      Math.abs((player.y + player.h) - mv.prevY) <= 4;
    if (riding) {
      player.x += dx;
      player.y += dy;
    }
  }

  // Потоковая генерация комнат в бесконечном лесу
  if (state.mode === 'infinite') {
    const distM = Math.max(0, Math.floor((player.x - state.startX) / T));
    if (distM > state.maxDist) {
      state.maxDist = distM;
      state.roomsPassed = Math.floor(distM / 16);
      if (!state.usedNoclip) {
        if (state.maxDist > getBestDist()) setBestDist(state.maxDist);
        if (state.roomsPassed > getBestRooms()) setBestRooms(state.roomsPassed);
        if (hooks && hooks.onInfiniteDist) hooks.onInfiniteDist(state.maxDist);
      }
    }
    if (player.x > (state.cols - 24) * T) {
      appendChunk(INFINITE_ROOMS[(Math.random() * INFINITE_ROOMS.length) | 0]);
      pruneBehindCamera();
    }
  }

  // --- Режим No-Clip ---
  if (state.noclip) {
    const flySpeed = keys.boost ? 560 : 340;
    const mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const my = ((keys.down || keys.dashHold) ? 1 : 0) - (keys.jump ? 1 : 0);
    if (mx !== 0) player.facing = mx;
    player.vx = mx * flySpeed;
    player.vy = my * flySpeed;
    player.x = Math.max(0, Math.min(state.cols * T - player.w, player.x + player.vx * dt));
    player.y = Math.max(-T * 2, Math.min(state.rows * T - player.h, player.y + player.vy * dt));
    player.onGround = false;
    player.onIce = false;
    player.wallDir = 0;
    player.canDash = true;
    player.dashTimer = 0;
    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

    if ((mx !== 0 || my !== 0) && Math.random() < 0.25) {
      addParticles(player.x + player.w/2, player.y + player.h/2, 1, ['#7ce8ff','#c7f9ff','#ffffff'], 35);
    }

    if (state.pickup && !state.pickup.collected) {
      const pdx = (player.x + player.w / 2) - state.pickup.x;
      const pdy = (player.y + player.h / 2) - state.pickup.y;
      if (pdx * pdx + pdy * pdy < 34 * 34) {
        state.pickup.collected = true;
        state.hasPackage = true;
        playSfx('collect');
        haptic('medium');
        addParticles(state.pickup.x, state.pickup.y, 14, ['#ffd166','#ff9f1c','#8ac926','#fff3b0'], 130);
        hooks.onToast(TEXTS.toasts.pkgTaken);
      }
    }

    if (state.finish && rectOverlap(player.x, player.y, player.w, player.h, state.finish.x, state.finish.y, state.finish.w, state.finish.h)) {
      if (state.mode === 'speedrun' && !state.hasPackage) {
        hooks.onToast(TEXTS.toasts.pkgNeeded);
      } else {
        state.noclip = false;
        hooks.onNoclipSync();
        startDeliveryDrop();
        return;
      }
    }

    updateCamera(dt);
    return;
  }

  // --- Основная физика платформера (с учётом баланса ПК/Телефон и льда) ---
  const bal = getBalance();
  const onIceNow = player.onGround && player.onIce;
  const MOVE_SPEED = onIceNow ? 295 : 245;
  const ACCEL = onIceNow ? 860 : (player.onGround ? 2100 : 1450);
  const FRIC = onIceNow ? 185 : (player.onGround ? 1950 : 750);
  const GRAV = 1280;
  const JUMP_V = -445;
  const DASH_SPEED = 520;

  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (dir !== 0) player.facing = dir;

  if (keys.jumpJust) player.jumpBuf = bal.jumpBuf;
  else player.jumpBuf = Math.max(0, player.jumpBuf - dt);

  if (player.onGround) player.coyote = bal.coyote;
  else player.coyote = Math.max(0, player.coyote - dt);

  // Рывок
  if (keys.dashJust && player.canDash && player.dashTimer <= 0) {
    player.canDash = false;
    player.dashTimer = 0.15;
    player.dashDir = dir !== 0 ? dir : player.facing;
    player.vx = player.dashDir * DASH_SPEED;
    player.vy = 0;
    player.squashX = 1.32; player.squashY = 0.72;
    playSfx('dash');
    haptic('medium');
    addParticles(player.x + player.w/2, player.y + player.h/2, 10, getSkin().trail, 110);
  }

  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    player.vx = player.dashDir * DASH_SPEED;
    player.vy = 0;
    if (Math.random() < 0.4) {
      addParticles(player.x + player.w/2, player.y + player.h/2, 1, getSkin().trail, 40);
    }
  } else {
    if (dir !== 0) {
      player.vx += dir * ACCEL * dt;
      if (Math.abs(player.vx) > MOVE_SPEED) player.vx = Math.sign(player.vx) * MOVE_SPEED;
    } else {
      const drop = FRIC * dt;
      if (Math.abs(player.vx) <= drop) player.vx = 0;
      else player.vx -= Math.sign(player.vx) * drop;
    }

    const gDir = state.gravDir;
    let g = GRAV;
    if (!keys.jump && player.vy * gDir < -120) g *= 2.15;
    player.vy += g * gDir * dt;
    if (gDir === 1 && player.vy > 620) player.vy = 620;
    if (gDir === -1 && player.vy < -620) player.vy = -620;
    if (player.wallDir !== 0 && !player.onGround && player.vy * gDir > 110 && dir === player.wallDir) {
      player.vy = 110 * gDir;
    }

    if (player.jumpBuf > 0) {
      if (player.coyote > 0) {
        player.vy = JUMP_V * gDir;
        player.onGround = false;
        player.coyote = 0;
        player.jumpBuf = 0;
        player.squashX = 0.86; player.squashY = 1.15;
        playSfx('jump');
        haptic('light');
        addParticles(player.x + player.w/2, gDir === 1 ? player.y + player.h : player.y, 6, ['#e8d4b0','#8cb34a'], 70);
      } else if (player.wallDir !== 0) {
        player.vy = JUMP_V * 0.96 * gDir;
        player.vx = -player.wallDir * MOVE_SPEED * 1.15;
        player.facing = -player.wallDir;
        player.jumpBuf = 0;
        player.canDash = true;
        player.squashX = 0.86; player.squashY = 1.15;
        playSfx('jump');
        haptic('light');
        addParticles(player.x + (player.wallDir > 0 ? player.w : 0), player.y + player.h/2, 7, ['#e8d4b0','#c47a3e'], 90);
      }
    }
  }

  // Коллизии по X и Y (при FIXED_DT = 1/120 перемещение за тик <= 5px — туннелирование исключено)
  const wasGround = player.onGround;
  player.wallDir = 0;
  let landedThisFrame = false;
  let maxImpactVy = 0;

  player.x += player.vx * dt;
  let solids = getSolidsNear(player.x, player.y, player.w, player.h);
  for (const s of solids) {
    if (s.breakable && s.breakable.broken) continue;
    if (rectOverlap(player.x, player.y, player.w, player.h, s.x, s.y, s.w, s.h)) {
      if (s.breakable && player.dashTimer > 0) {
        shatterBreakable(s.breakable, hooks);
        continue;
      }
      if (s.ghostBlock && !s.ghostBlock.revealed) {
        s.ghostBlock.revealed = true;
        s.ghostBlock.flash = 1;
        state.shake = Math.max(state.shake, 0.14);
        playSfx('break');
        haptic('medium');
        addParticles(s.x + s.w / 2, s.y + s.h / 2, 10, ['#ffcf70','#e69532','#6e4021'], 125);
      }
      const preHitVx = Math.abs(player.vx);
      const hitDashWall = player.dashTimer > 0 && preHitVx >= DELIVERY_RATING.dashWallMinVx && !s.breakable;
      if (player.vx > 0) {
        player.x = s.x - player.w;
        player.wallDir = 1;
      } else if (player.vx < 0) {
        player.x = s.x + s.w;
        player.wallDir = -1;
      }
      player.vx = 0;
      if (!player.onGround) player.canDash = true;
      if (hitDashWall) {
        damageDeliveryStar('dash_wall', hooks);
        if (player.deadTimer > 0) return;
      }
    }
  }

  player.y += player.vy * dt;
  player.onGround = false;
  player.onIce = false;
  solids = getSolidsNear(player.x, player.y, player.w, player.h);
  for (const s of solids) {
    if (s.breakable && s.breakable.broken) continue;
    if (rectOverlap(player.x, player.y, player.w, player.h, s.x, s.y, s.w, s.h)) {
      const landing = (state.gravDir === 1 && player.vy > 0) || (state.gravDir === -1 && player.vy < 0);
      const impactVy = Math.abs(player.vy);
      if (player.vy > 0) {
        player.y = s.y - player.h;
      } else if (player.vy < 0) {
        player.y = s.y + s.h;
      }
      if (landing) {
        if (impactVy > maxImpactVy) maxImpactVy = impactVy;
        player.vy = 0;
        player.onGround = true;
        if (s.ice) player.onIce = true;
        player.canDash = true;
        landedThisFrame = true;
        if (s.ghostBlock && !s.ghostBlock.revealed) {
          s.ghostBlock.revealed = true;
          s.ghostBlock.flash = 1;
          playSfx('drop');
          addParticles(s.x + s.w / 2, state.gravDir === 1 ? s.y : s.y + s.h, 8, ['#ffcf70','#e69532'], 90);
        }
        if (s.log && s.log.state === 'solid') {
          s.log.state = 'shaking';
          s.log.timer = bal.logTimer;
        }
      } else if (player.vy !== 0) {
        if (s.ghostBlock && !s.ghostBlock.revealed) {
          s.ghostBlock.revealed = true;
          s.ghostBlock.flash = 1;
          state.shake = Math.max(state.shake, 0.16);
          playSfx('break');
          haptic('medium');
          addParticles(s.x + s.w / 2, s.y + s.h, 12, ['#ffcf70','#e69532','#6e4021'], 135);
        }
        player.vy = 0;
      }
    }
  }
  if (landedThisFrame && !wasGround) {
    player.squashX = 1.24; player.squashY = 0.78;
    if (maxImpactVy >= DELIVERY_RATING.hardFallVy) {
      const onMushroomNow = state.mushrooms.some(m => rectOverlap(player.x, player.y, player.w, player.h, m.x + 4, m.y + 10, m.w - 8, m.h - 10));
      if (!onMushroomNow) {
        damageDeliveryStar('hard_fall', hooks);
        if (player.deadTimer > 0) return;
      }
    }
  }

  // Проверка стены даже при vx === 0
  if (!player.onGround && player.wallDir === 0) {
    const leftSol = getSolidsNear(player.x - 2, player.y + 4, 2, player.h - 8);
    if (leftSol.some(s => rectOverlap(player.x - 2, player.y + 4, 2, player.h - 8, s.x, s.y, s.w, s.h))) player.wallDir = -1;
    const rightSol = getSolidsNear(player.x + player.w, player.y + 4, 2, player.h - 8);
    if (rightSol.some(s => rectOverlap(player.x + player.w, player.y + 4, 2, player.h - 8, s.x, s.y, s.w, s.h))) player.wallDir = 1;
  }

  if (player.y > state.rows * T + 70 || player.y < -T * 3) {
    killPlayer('fall', hooks);
    return;
  }

  player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
  player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);
  if (player.onGround && Math.abs(player.vx) > 25) {
    player.animTime += dt * 10;
    if (player.onIce && Math.abs(player.vx) > 75 && Math.random() < 0.18) {
      addParticles(player.x + player.w/2, player.y + player.h, 1, ['#d8f6ff','#9be0ff','#ffffff'], 45);
    }
  }

  // Хрупкие брёвна
  for (const l of state.logs) {
    if (l.state === 'shaking') {
      l.timer -= dt;
      if (l.timer <= 0) {
        l.state = 'gone';
        l.timer = 2.2;
        addParticles(l.x + l.w/2, l.y + l.h/2, 8, ['#6b4423','#7aa33e','#3d2514'], 95);
      }
    } else if (l.state === 'gone') {
      l.timer -= dt;
      if (l.timer <= 0) l.state = 'solid';
    }
  }

  // Грибы-батуты
  for (const m of state.mushrooms) {
    if (m.squash > 0) m.squash = Math.max(0, m.squash - dt * 4);
    if (rectOverlap(player.x, player.y, player.w, player.h, m.x + 4, m.y + 10, m.w - 8, m.h - 10)) {
      player.vy = -595 * state.gravDir;
      player.onGround = false;
      player.canDash = true;
      player.dashTimer = 0;
      player.squashX = 0.82; player.squashY = 1.20;
      m.squash = 1;
      playSfx('bounce');
      haptic('medium');
      addParticles(m.x + m.w/2, m.y + 10, 12, ['#f6d58e','#d65a31','#a3d95b'], 130);
    }
  }

  // Капли росы
  for (const d of state.dews) {
    if (d.cooldown > 0) {
      d.cooldown = Math.max(0, d.cooldown - dt);
      continue;
    }
    const dx = (player.x + player.w/2) - d.x;
    const dy = (player.y + player.h/2) - d.y;
    if (dx * dx + dy * dy < 25 * 25) {
      d.cooldown = 2.2;
      player.canDash = true;
      if (player.vy > -140) player.vy = -175;
      player.squashX = 0.9; player.squashY = 1.12;
      playSfx('dew');
      haptic('light');
      addParticles(d.x, d.y, 12, ['#7ce8ff','#c7f9ff','#ffffff'], 115);
    }
  }

  // Порывы ветра
  for (const u of state.winds) {
    if (rectOverlap(player.x, player.y, player.w, player.h, u.x + 2, u.y, u.w - 4, u.h)) {
      if (player.dashTimer <= 0) {
        player.vy -= 2150 * dt;
        if (player.vy < -285) player.vy = -285;
        player.onGround = false;
      }
      if (Math.random() < 0.18) {
        state.particles.push({
          x: u.x + 4 + Math.random() * (u.w - 8),
          y: u.baseY - Math.random() * 24,
          vx: (Math.random() - 0.5) * 20,
          vy: -160 - Math.random() * 90,
          life: 0.35, maxLife: 0.35,
          size: 2.5 + Math.random() * 2,
          color: Math.random() < 0.5 ? '#f7e6c4' : '#e69532'
        });
      }
    }
  }

  // Статические шипы (напольные и потолочные)
  const hPad = bal.hazardPad;
  for (const s of state.spikes) {
    const sy = s.ceiling ? s.y + hPad : s.y + 6 + hPad;
    if (rectOverlap(player.x + 3, player.y + 3, player.w - 6, player.h - 4, s.x + 3 + hPad, sy, Math.max(4, s.w - 6 - hPad * 2), Math.max(4, s.h - 6 - hPad))) {
      killPlayer('hazard', hooks);
      return;
    }
  }

  // Зоны переворота гравитации (Y)
  for (const gz of state.gravZones) {
    if (gz.cooldown > 0) gz.cooldown = Math.max(0, gz.cooldown - dt);
    if (gz.flash > 0) gz.flash = Math.max(0, gz.flash - dt * 2.5);
    if (gz.cooldown <= 0 && rectOverlap(player.x, player.y, player.w, player.h, gz.x + 4, gz.y, gz.w - 8, gz.h)) {
      state.gravDir = -state.gravDir;
      gz.cooldown = 0.65;
      gz.flash = 1;
      player.onGround = false;
      player.coyote = 0;
      player.vy = state.gravDir * 140;
      state.shake = Math.max(state.shake, 0.14);
      playSfx('grav');
      haptic('medium');
      addParticles(player.x + player.w / 2, player.y + player.h / 2, 14, ['#9b5de5','#7ce8ff','#ffffff'], 150);
    }
  }

  // Фальшивая взрывная еда (Q) — выглядит 1-в-1 как обычная еда!
  for (const qf of state.fakeFoods) {
    if (qf.exploded) continue;
    const dx = (player.x + player.w / 2) - qf.x;
    const dy = (player.y + player.h / 2) - qf.y;
    if (dx * dx + dy * dy < 23 * 23) {
      qf.exploded = true;
      state.shake = 0.28;
      playSfx('boom');
      haptic('error');
      addParticles(qf.x, qf.y, 26, ['#ff4d4d','#ff9f1c','#ffd166','#ffffff'], 220);
      killPlayer('poison', hooks);
      return;
    }
  }

  // Шипы-засады
  for (const a of state.ambush) {
    const dist = Math.hypot((player.x + player.w/2) - (a.x + a.w/2), (player.y + player.h/2) - (a.y + a.h/2));
    if (!a.triggered && dist < T * 2.3) a.triggered = true;
    if (a.triggered && a.pop < 1) a.pop = Math.min(1, a.pop + dt * bal.ambushPopSpeed);
    if (a.pop > 0.4) {
      const curH = a.h * a.pop;
      if (rectOverlap(player.x + 3, player.y + 3, player.w - 6, player.h - 4, a.x + 3 + hPad, a.y + (a.h - curH) + 4 + hPad, Math.max(4, a.w - 6 - hPad * 2), Math.max(4, curH - 4 - hPad))) {
        killPlayer('hazard', hooks);
        return;
      }
    }
  }

  // Падающие шишки и сосульки (чистая ловушка Level Devil на запоминание — без предупреждения!)
  for (const k of state.falling) {
    if (k.state === 'idle') {
      const dx = Math.abs((player.x + player.w/2) - k.x);
      const dy = (player.y + player.h/2) - k.y;
      if (dx < T * 2.2 && dy > -10 && dy < T * 9.5) {
        k.state = 'shaking';
        k.timer = bal.fallShake;
      }
    } else if (k.state === 'shaking') {
      k.timer -= dt;
      if (k.timer <= 0) {
        k.state = 'falling';
        k.vy = 95;
      }
    } else if (k.state === 'falling') {
      k.vy = Math.min(bal.fallMaxV, k.vy + bal.fallGrav * dt);
      k.y += k.vy * dt;
      const kw = Math.max(10, 16 - hPad * 2);
      const kh = Math.max(12, 20 - hPad * 2);
      if (rectOverlap(player.x + 3, player.y + 3, player.w - 6, player.h - 4, k.x - kw / 2, k.y - kh / 2, kw, kh)) {
        killPlayer('hazard', hooks);
        return;
      }
      const gx = Math.floor(k.x / T);
      const gy = Math.floor((k.y + 10) / T);
      if (k.y > state.rows * T + 20 || (gy >= 0 && gy < state.rows && gx >= 0 && gx < state.cols && state.grid[gy][gx] >= 1)) {
        k.state = 'respawn';
        k.timer = 2.8;
        const cols = k.kind === 'icicle' ? ['#d8f6ff','#9be0ff','#ffffff'] : ['#6e4021','#9c6034','#c47a3e'];
        addParticles(k.x, k.y, 10, cols, 120);
        playSfx('break');
      }
    } else if (k.state === 'respawn') {
      k.timer -= dt;
      if (k.timer <= 0) {
        k.x = k.homeX; k.y = k.homeY; k.vy = 0; k.state = 'idle';
      }
    }
  }

  // Патрулирующие пилы-лозы
  for (const w of state.saws) {
    w.angle += dt * 4.5 * bal.sawSpeedMul;
    const sx = w.cx + Math.sin(state.time * w.speed * bal.sawSpeedMul + w.phase) * w.ampX;
    const sy = w.cy + Math.cos(state.time * w.speed * bal.sawSpeedMul + w.phase) * w.ampY;
    w.x = sx; w.y = sy;
    const dx = (player.x + player.w/2) - sx;
    const dy = (player.y + player.h/2) - sy;
    const hitR = w.r + 7 - hPad;
    if (dx * dx + dy * dy < hitR * hitR) {
      killPlayer('hazard', hooks);
      return;
    }
  }

  // Еда / заказы
  for (const f of state.foods) {
    if (f.collected) continue;
    const dx = (player.x + player.w/2) - f.x;
    const dy = (player.y + player.h/2) - f.y;
    if (dx * dx + dy * dy < 24 * 24) {
      f.collected = true;
      state.runFood++;
      if (!state.usedNoclip) {
        save.orders++;
        save.totalFood = (save.totalFood || 0) + 1;
        persist();
        if (hooks && hooks.onFoodCollect) hooks.onFoodCollect();
      }
      playSfx('collect');
      haptic('light');
      addParticles(f.x, f.y, 10, ['#ffd166','#ff9f1c','#fff3b0'], 110);
    }
  }

  // Подбор пакета доставки на старте
  if (state.pickup && !state.pickup.collected) {
    const pdx = (player.x + player.w / 2) - state.pickup.x;
    const pdy = (player.y + player.h / 2) - state.pickup.y;
    if (pdx * pdx + pdy * pdy < 34 * 34) {
      state.pickup.collected = true;
      state.hasPackage = true;
      playSfx('collect');
      haptic('medium');
      addParticles(state.pickup.x, state.pickup.y, 14, ['#ffd166','#ff9f1c','#8ac926','#fff3b0'], 130);
      hooks.onToast(TEXTS.toasts.pkgTaken);
    }
  }

  // --- Ловушки Level Devil: проваливающийся пол (T), фальшивая земля (X), бегущие шипы (Z) ---
  for (const tf of state.trapFloors) {
    if (tf.state === 'solid') {
      const pcx = player.x + player.w / 2;
      const pFoot = player.y + player.h;
      const nearHoriz = Math.abs(pcx - (tf.homeX + tf.w / 2)) < T * 1.05;
      const nearVert = pFoot >= tf.homeY - T * 1.4 && pFoot <= tf.homeY + T * 0.5;
      if (nearHoriz && nearVert) {
        // Обрушиваем всю колонку резко и быстро (в 4 раза быстрее!)
        for (const colTile of state.trapFloors) {
          if (colTile.gx === tf.gx && colTile.state === 'solid') {
            colTile.state = 'falling';
            colTile.vy = 320;
          }
        }
        // Если лис уже стоит прямо на этом блоке — режем coyote time, чтобы нельзя было выпрыгнуть спамом
        if (Math.abs(pcx - (tf.homeX + tf.w / 2)) < T * 0.65 && Math.abs(pFoot - tf.homeY) <= 6) {
          player.onGround = false;
          player.coyote = 0;
        }
        playSfx('break');
        haptic('light');
        addParticles(tf.homeX + tf.w / 2, tf.homeY + 4, 8, ['#6c4228','#739c36','#3d2514'], 115);
      }
    } else if (tf.state === 'falling') {
      tf.vy = Math.min(2400, tf.vy + 5600 * dt);
      tf.y += tf.vy * dt;
      if (tf.y > state.rows * T + 80) tf.state = 'gone';
    }
  }

  for (const ff of state.fakeFloors) {
    if (!ff.revealed && rectOverlap(player.x, player.y, player.w, player.h, ff.x, ff.y, ff.w, ff.h)) {
      ff.revealed = true;
      addParticles(ff.x + ff.w / 2, ff.y + ff.h / 2, 7, ['#e8d4b0','#8cb34a'], 75);
    }
    if (ff.revealed && ff.alpha > 0.28) {
      ff.alpha = Math.max(0.28, ff.alpha - dt * 3.5);
    }
  }

  for (const zs of state.slideSpikes) {
    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    if (!zs.triggered) {
      const dx = (zs.x + zs.w / 2) - pcx;
      const dy = Math.abs((zs.y + zs.h / 2) - pcy);
      if (Math.abs(dx) < T * 3.6 && dy < T * 2.2) {
        zs.triggered = true;
        zs.dir = dx >= 0 ? -1 : 1;
        playSfx('dash');
      }
    } else if (zs.moved < zs.maxMove) {
      const step = Math.min(zs.maxMove - zs.moved, 310 * dt);
      zs.x += zs.dir * step;
      zs.moved += step;
    }
    if (rectOverlap(player.x + 3, player.y + 3, player.w - 6, player.h - 4, zs.x + 3 + hPad, zs.y + 6 + hPad, Math.max(4, zs.w - 6 - hPad * 2), Math.max(4, zs.h - 6 - hPad))) {
      killPlayer('hazard', hooks);
      return;
    }
  }

  // Тролль-финиш (убегает чуть правее, если есть твёрдая земля!)
  if (state.finish) {
    const fi = state.finish;
    if (fi.trollEnabled && !fi.trolled && state.hasPackage) {
      const dx = (fi.x + fi.w / 2) - (player.x + player.w / 2);
      const dy = Math.abs((fi.y + fi.h / 2) - (player.y + player.h / 2));
      if (dx > 0 && dx < T * 2.1 && dy < T * 2.2) {
        const shiftPx = T * 2.2;
        const testGx = Math.floor((fi.x + shiftPx + fi.w / 2) / T);
        const testGy = Math.floor((fi.y + fi.h + 4) / T);
        if (testGx < state.cols - 1 && isSolidTile(testGx, testGy)) {
          const oldX = fi.x;
          fi.trolled = true;
          fi.targetX = fi.x + shiftPx;
          if (fi.finishTrapEnabled && !state.finishSpike) {
            state.finishSpike = {
              x: oldX + 4,
              y: fi.y + fi.h - (T - 12),
              w: T - 8,
              h: T - 12,
              pop: 0
            };
          }
          playSfx('bounce');
          haptic('warning');
        }
      }
    }
    if (fi.x !== fi.targetX) {
      const diff = fi.targetX - fi.x;
      const move = Math.sign(diff) * Math.min(Math.abs(diff), 360 * dt);
      fi.x += move;
    }
  }

  // Фальшивые грибы (N): выглядят как обычные, но при касании рассыпаются в споры!
  for (const fm of state.fakeMushrooms) {
    if (fm.poofed) {
      if (fm.timer > 0) fm.timer = Math.max(0, fm.timer - dt);
      continue;
    }
    if (rectOverlap(player.x, player.y, player.w, player.h, fm.x + 4, fm.y + 10, fm.w - 8, fm.h - 10)) {
      fm.poofed = true;
      fm.timer = 0.25;
      playSfx('break');
      haptic('warning');
      addParticles(fm.x + fm.w / 2, fm.y + fm.h / 2, 16, ['#b84826','#f2dec0','#6b4423','#d8bfa5'], 140);
    }
  }

  for (const gb of state.ghostBlocks) {
    if (gb.flash > 0) gb.flash = Math.max(0, gb.flash - dt * 4);
  }

  // Тролль-шипы перед финишем (на уровнях с finishTrap без убегающего финиша — вылезают прямо перед ковриком!)
  if (state.finish && state.finish.finishTrapEnabled && !state.finish.trollEnabled && !state.finishSpike && state.hasPackage) {
    const fi = state.finish;
    const dx = (fi.x + fi.w / 2) - (player.x + player.w / 2);
    const dy = Math.abs((fi.y + fi.h / 2) - (player.y + player.h / 2));
    if (dx > 0 && dx < T * 2.2 && dy < T * 2.2) {
      state.finishSpike = {
        x: fi.x - T * 0.95 + 4,
        y: fi.y + fi.h - (T - 12),
        w: T - 8,
        h: T - 12,
        pop: 0
      };
      playSfx('dash');
      haptic('warning');
    }
  }

  if (state.finishSpike) {
    const fs = state.finishSpike;
    if (fs.pop < 1) fs.pop = Math.min(1, fs.pop + dt * 8.5);
    if (fs.pop > 0.35) {
      const curH = fs.h * fs.pop;
      if (rectOverlap(player.x + 3, player.y + 3, player.w - 6, player.h - 4, fs.x + 3 + hPad, fs.y + (fs.h - curH) + 4 + hPad, Math.max(4, fs.w - 6 - hPad * 2), Math.max(4, curH - 4 - hPad))) {
        killPlayer('hazard', hooks);
        return;
      }
    }
  }

  // Финиш
  if (state.finish && rectOverlap(player.x, player.y, player.w, player.h, state.finish.x, state.finish.y, state.finish.w, state.finish.h)) {
    if (state.mode === 'speedrun' && !state.hasPackage) {
      hooks.onToast(TEXTS.toasts.pkgNeeded);
    } else {
      startDeliveryDrop();
      return;
    }
  }

  updateCamera(dt);
}
