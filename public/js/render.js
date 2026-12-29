// Отрисовка фона, мира, ловушек, табличек, всплывающего текста и лиса
import { T, SPRITE_BOOST, SKINS } from './config.js';
import { TEXTS } from './texts.js';
import { getSkin, getCameraZoom, isWinterMode } from './storage.js';
import { sprites, foodGlowCanvas, dewGlowCanvas, getFoxFrames } from './assets.js';
import { viewport, state, player } from './state.js';

function drawPixelPine(ctx, cx, baseY, trunkH, trunkW, crownCol, snowCol, scalePx) {
  const p = scalePx;
  const x0 = Math.round(cx / p) * p;
  const y0 = Math.round((baseY - trunkH) / p) * p;
  // Ствол
  const tw = Math.max(p * 2, Math.round(trunkW / p) * p);
  ctx.fillStyle = '#1b2636';
  ctx.fillRect(x0 - tw / 2, y0, tw, trunkH + 40);

  // Пиксельная ступенчатая ель (3 яруса по пиксельной сетке)
  const tiers = [
    { dy: -11, rows: 5, baseHalf: 1 },
    { dy: -7,  rows: 6, baseHalf: 2 },
    { dy: -2,  rows: 7, baseHalf: 3 }
  ];
  for (const t of tiers) {
    for (let r = 0; r < t.rows; r++) {
      const half = t.baseHalf + r;
      const ry = y0 + (t.dy + r) * p;
      ctx.fillStyle = crownCol;
      ctx.fillRect(x0 - half * p, ry, (half * 2 + 1) * p, p);
      // Снежная пиксельная шапка на верхних 2 ступеньках каждого яруса
      if (r <= 1) {
        const sh = Math.max(1, half - (r === 1 ? 1 : 0));
        ctx.fillStyle = snowCol;
        ctx.fillRect(x0 - sh * p, ry, (sh * 2 + 1) * p, p);
      }
    }
  }
}

function drawTreeLayer(ctx, offset, baseY, spacing, trunkCol, crownCol, alpha, winter = false) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const startI = Math.floor(offset / spacing) - 1;
  const count = Math.ceil(viewport.w / spacing) + 3;
  for (let i = startI; i < startI + count; i++) {
    const sx = i * spacing - offset;
    const seed = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const trunkH = 85 + seed * 85;
    const trunkW = 10 + seed * 6;
    if (winter) {
      const p = spacing > 130 ? 4 : 3;
      const snowCol = spacing > 130 ? '#d8eeff' : '#bddaf2';
      drawPixelPine(ctx, sx, baseY, trunkH, trunkW, crownCol, snowCol, p);
    } else {
      ctx.fillStyle = trunkCol;
      ctx.fillRect(sx - trunkW/2, baseY - trunkH, trunkW, trunkH + 40);
      ctx.fillStyle = crownCol;
      const r = 34 + seed * 26;
      ctx.beginPath();
      ctx.arc(sx, baseY - trunkH, r, 0, Math.PI * 2);
      ctx.arc(sx - r * 0.55, baseY - trunkH + 12, r * 0.68, 0, Math.PI * 2);
      ctx.arc(sx + r * 0.55, baseY - trunkH + 14, r * 0.64, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBackground(ctx) {
  const viewW = viewport.w, viewH = viewport.h;
  const winter = isWinterMode();
  const scroll = state.screen === 'menu' ? state.time * 22 : state.camX;

  if (winter) {
    if (sprites.bgWinter && sprites.bgWinter.complete && sprites.bgWinter.naturalWidth > 0) {
      const bg = sprites.bgWinter;
      const drawH = viewH;
      const drawW = Math.max(1, Math.round(bg.naturalWidth * (drawH / bg.naturalHeight)));
      const off = -(((scroll * 0.16) % drawW + drawW) % drawW);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      for (let x = Math.floor(off); x < viewW + drawW; x += drawW) {
        ctx.drawImage(bg, x, 0, drawW + 1, drawH);
      }
      ctx.restore();
    } else {
      const skyBands = ['#142136', '#1c2f4d', '#274269', '#355885', '#49709e', '#658db8'];
      const bandH = Math.ceil(viewH / skyBands.length);
      for (let i = 0; i < skyBands.length; i++) {
        ctx.fillStyle = skyBands[i];
        ctx.fillRect(0, i * bandH, viewW, bandH + 1);
      }
    }

    // Одна аккуратная пиксельная луна с мягким свечением в небе (не дублируется при скролле)
    const mx = Math.floor((viewW * 0.78) / 3) * 3;
    const my = Math.floor((viewH * 0.20) / 3) * 3;
    const mg = ctx.createRadialGradient(mx, my, 12, mx, my, 58);
    mg.addColorStop(0, 'rgba(220, 244, 255, 0.34)');
    mg.addColorStop(0.5, 'rgba(150, 210, 255, 0.12)');
    mg.addColorStop(1, 'rgba(150, 210, 255, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(mx, my, 58, 0, Math.PI * 2); ctx.fill();

    const moonRows = [
      [-2, 2], [-4, 4], [-5, 5], [-6, 6], [-6, 6],
      [-6, 6], [-6, 6], [-5, 5], [-4, 4], [-2, 2]
    ];
    ctx.fillStyle = '#eaf6ff';
    for (let r = 0; r < moonRows.length; r++) {
      const [x0, x1] = moonRows[r];
      ctx.fillRect(mx + x0 * 3, my + (r - 5) * 3, (x1 - x0) * 3, 3);
    }
    ctx.fillStyle = '#c4dff5';
    ctx.fillRect(mx - 9, my - 6, 6, 6);
    ctx.fillRect(mx + 3, my + 3, 6, 3);
    ctx.fillRect(mx + 6, my - 9, 3, 3);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, '#c97e56');
    sky.addColorStop(0.42, '#eba975');
    sky.addColorStop(0.78, '#f7d5a8');
    sky.addColorStop(1, '#e8be92');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    const sunX = viewW * 0.74, sunY = viewH * 0.28;
    const sg = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
    sg.addColorStop(0, 'rgba(255, 249, 224, 0.92)');
    sg.addColorStop(0.35, 'rgba(255, 228, 173, 0.38)');
    sg.addColorStop(1, 'rgba(255, 228, 173, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sunX, sunY, 130, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#c48f74';
    ctx.beginPath();
    ctx.moveTo(0, viewH);
    for (let x = 0; x <= viewW + 40; x += 40) {
      const h = Math.sin((x + scroll * 0.12) * 0.0045) * 42 + Math.cos((x + scroll * 0.12) * 0.002) * 26;
      ctx.lineTo(x, viewH * 0.62 + h);
    }
    ctx.lineTo(viewW, viewH); ctx.closePath(); ctx.fill();

    drawTreeLayer(ctx, scroll * 0.25, viewH * 0.88, 110, '#ad6b4b', '#d1824b', 0.72, false);
    drawTreeLayer(ctx, scroll * 0.42, viewH * 0.96, 150, '#8c4f35', '#c46632', 0.85, false);

    ctx.fillStyle = 'rgba(255, 244, 199, 0.65)';
    for (const p of state.pollen) {
      const px = ((p.x - scroll * 0.2 + state.time * p.speed) % (viewW + 40) + viewW + 40) % (viewW + 40) - 20;
      const py = (p.y + Math.sin(state.time * 1.5 + p.phase) * 14) % viewH;
      ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2); ctx.fill();
    }

    for (const lf of state.leaves) {
      ctx.save();
      ctx.translate(lf.x, lf.y);
      ctx.rotate(lf.rot);
      ctx.fillStyle = lf.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, lf.size, lf.size * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawSnowfall(ctx) {
  if (!isWinterMode()) return;
  ctx.save();
  for (let i = 0; i < state.snowflakes.length; i++) {
    const sf = state.snowflakes[i];
    const px = Math.floor(sf.x / 2) * 2;
    const py = Math.floor(sf.y / 2) * 2;
    const sz = sf.r > 2.2 ? 3 : 2;
    ctx.globalAlpha = sf.alpha;
    ctx.fillStyle = (i % 3 === 0) ? '#d6eeff' : '#ffffff';
    ctx.fillRect(px, py, sz, sz);
  }
  ctx.restore();
}

function drawFox(ctx) {
  const skin = getSkin();
  const cx = player.x + player.w / 2;
  const gDir = state.gravDir || 1;
  const footY = gDir === 1 ? (player.y + player.h) : player.y;

  ctx.save();
  ctx.translate(cx, footY);
  if (state.noclip) {
    ctx.drawImage(dewGlowCanvas, -22, gDir === 1 ? -34 : -10, 44, 44);
    ctx.globalAlpha = 0.68;
  }
  ctx.scale(player.facing * player.squashX, player.squashY * gDir);

  const foxFrames = getFoxFrames(skin.id);
  if (foxFrames && foxFrames.length === 6) {
    let frame = 0;
    if (player.dashTimer > 0) frame = 5;
    else if (!player.onGround) frame = player.vy < 0 ? 3 : 4;
    else if (Math.abs(player.vx) > 20) frame = (Math.floor(player.animTime) % 2 === 0) ? 1 : 2;

    const sp = foxFrames[frame];
    const scaleMul = skin.scaleMul || 1.0;
    const pxScale = (31 * SPRITE_BOOST * scaleMul) / foxFrames[0].height;
    const drawW = sp.width * pxScale;
    const drawH = sp.height * pxScale;
    const footOffset = (frame === 3 || frame === 4) ? 5 : 2;
    ctx.drawImage(sp, -drawW / 2, -drawH + footOffset, drawW, drawH);
  } else {
    ctx.fillStyle = '#e07a38';
    ctx.fillRect(-11, -22, 22, 20);
    ctx.fillStyle = '#f5b942';
    ctx.fillRect(-9, -26, 11, 11);
    ctx.fillStyle = '#2b1910';
    ctx.fillRect(5, -18, 3, 3);
  }
  ctx.restore();
}

function drawWorld(ctx) {
  const zoom = getCameraZoom();
  ctx.save();
  ctx.scale(zoom, zoom);
  let shX = 0, shY = 0;
  if (state.shake > 0) {
    shX = (Math.random() - 0.5) * 8;
    shY = (Math.random() - 0.5) * 8;
  }
  ctx.translate(-Math.round(state.camX) + shX, -Math.round(state.camY) + shY);
  ctx.imageSmoothingEnabled = false;

  const visW = viewport.w / zoom;
  const c0 = Math.max(0, Math.floor(state.camX / T) - 1);
  const c1 = Math.min(state.cols - 1, Math.ceil((state.camX + visW) / T) + 1);

  const winter = isWinterMode();
  const activeTiles = (winter && sprites.tilesWinter) ? sprites.tilesWinter : sprites.tiles;
  const edgeCol = winter ? '#1a2433' : '#2b1910';

  // 1. Декор (автоматически зимний или осенний)
  for (const d of state.decor) {
    if (d.x < state.camX - 60 || d.x > state.camX + visW + 60) continue;
    if (activeTiles && activeTiles.decor[d.kind]) {
      const sp = activeTiles.decor[d.kind];
      const dw = 28, dh = Math.round(dw * (sp.height / sp.width));
      ctx.drawImage(sp, d.x + (T - dw)/2, d.y - dh + 2, dw, dh);
    }
  }

  // Маска замаскированных блоков (T в состоянии solid и нераскрытых X)
  const disguisedSet = new Set();
  for (const tf of state.trapFloors) {
    if (tf.state === 'solid') disguisedSet.add((tf.gy << 12) | tf.gx);
  }
  for (const ff of state.fakeFloors) {
    if (!ff.revealed) disguisedSet.add((ff.gy << 12) | ff.gx);
  }
  const hasVisualGround = (gx, gy) => {
    if (gy < 0 || gy >= state.rows || gx < 0 || gx >= state.cols) return false;
    return state.grid[gy][gx] >= 1 || disguisedSet.has((gy << 12) | gx);
  };

  // 2. Тайлсет земли и льда
  for (let r = 0; r < state.rows; r++) {
    for (let c = c0; c <= c1; c++) {
      const cell = state.grid[r][c];
      if (cell < 1) continue;
      const isIce = cell === 2;
      const x = c * T, y = r * T;
      const topOpen = (r === 0 || !hasVisualGround(c, r - 1));
      const botOpen = (r === state.rows - 1 || !hasVisualGround(c, r + 1));
      const leftOpen = (c > 0 && !hasVisualGround(c - 1, r));
      const rightOpen = (c < state.cols - 1 && !hasVisualGround(c + 1, r));

      if (activeTiles) {
        const variant = (c * 7 + r * 3) % 3;
        const tex = (topOpen && !isIce) ? activeTiles.grass[variant] : activeTiles.dirt[variant];
        ctx.drawImage(tex, x, y, T, T);
      } else {
        ctx.fillStyle = winter ? '#4a5266' : '#6c4228';
        ctx.fillRect(x, y, T, T);
        if (topOpen && !isIce) {
          ctx.fillStyle = winter ? '#d9eefc' : '#739c36';
          ctx.fillRect(x, y, T, 9);
        }
      }
      if (isIce) {
        ctx.fillStyle = 'rgba(135, 212, 245, 0.34)';
        ctx.fillRect(x, y, T, T);
        if (topOpen) {
          ctx.fillStyle = '#9fe3ff';
          ctx.fillRect(x, y, T, 9);
          ctx.fillStyle = '#ebfbff';
          ctx.fillRect(x, y + 2, T, 3);
          ctx.fillStyle = '#7acae8';
          ctx.fillRect(x + 5, y + 9, 4, 4);
          ctx.fillRect(x + 17, y + 9, 3, 5);
          ctx.fillRect(x + 27, y + 9, 4, 3);
        }
      }
      ctx.fillStyle = isIce ? '#2d5773' : edgeCol;
      if (topOpen) ctx.fillRect(x, y, T, 2);
      if (botOpen) ctx.fillRect(x, y + T - 2, T, 2);
      if (leftOpen) ctx.fillRect(x, y, 2, T);
      if (rightOpen) ctx.fillRect(x + T - 2, y, 2, T);
    }
  }

  const viewMinX = state.camX - 80;
  const viewMaxX = state.camX + visW + 80;

  // 2.2. Скрытые блоки пола (T и X) — используют тот же пиксель-арт тайлсет без стыков
  const drawDisguisedTile = (tx, ty, gx, gy, topLike, alpha = 1, isSolidInPlace = true) => {
    const leftIce = gx > 0 && state.grid[gy] && state.grid[gy][gx - 1] === 2;
    const rightIce = gx < state.cols - 1 && state.grid[gy] && state.grid[gy][gx + 1] === 2;
    const isIce = leftIce || rightIce;
    const topOpen = topLike;
    const botOpen = isSolidInPlace ? (gy === state.rows - 1 || !hasVisualGround(gx, gy + 1)) : false;
    const leftOpen = isSolidInPlace ? (gx > 0 && !hasVisualGround(gx - 1, gy)) : false;
    const rightOpen = isSolidInPlace ? (gx < state.cols - 1 && !hasVisualGround(gx + 1, gy)) : false;

    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    if (activeTiles) {
      const variant = (gx * 7 + gy * 3) % 3;
      const tex = (topOpen && !isIce) ? activeTiles.grass[variant] : activeTiles.dirt[variant];
      ctx.drawImage(tex, tx, ty, T, T);
    } else {
      ctx.fillStyle = winter ? '#4a5266' : '#6c4228';
      ctx.fillRect(tx, ty, T, T);
      if (topOpen && !isIce) {
        ctx.fillStyle = winter ? '#d9eefc' : '#739c36';
        ctx.fillRect(tx, ty, T, 9);
      }
    }
    if (isIce) {
      ctx.fillStyle = 'rgba(135, 212, 245, 0.34)';
      ctx.fillRect(tx, ty, T, T);
      if (topOpen) {
        ctx.fillStyle = '#9fe3ff';
        ctx.fillRect(tx, ty, T, 9);
        ctx.fillStyle = '#ebfbff';
        ctx.fillRect(tx, ty + 2, T, 3);
        ctx.fillStyle = '#7acae8';
        ctx.fillRect(tx + 5, ty + 9, 4, 4);
        ctx.fillRect(tx + 17, ty + 9, 3, 5);
        ctx.fillRect(tx + 27, ty + 9, 4, 3);
      }
    }
    ctx.fillStyle = isIce ? '#2d5773' : edgeCol;
    if (topOpen) ctx.fillRect(tx, ty, T, 2);
    if (botOpen) ctx.fillRect(tx, ty + T - 2, T, 2);
    if (leftOpen) ctx.fillRect(tx, ty, 2, T);
    if (rightOpen) ctx.fillRect(tx + T - 2, ty, 2, T);
    ctx.restore();
  };

  for (const tf of state.trapFloors) {
    if (tf.state === 'gone' || tf.x + tf.w < viewMinX || tf.x > viewMaxX) continue;
    drawDisguisedTile(tf.x, tf.y, tf.gx, tf.gy, tf.topLike, 1, tf.state === 'solid');
  }
  for (const ff of state.fakeFloors) {
    if (ff.x + ff.w < viewMinX || ff.x > viewMaxX) continue;
    drawDisguisedTile(ff.x, ff.y, ff.gx, ff.gy, ff.topLike, ff.alpha, !ff.revealed);
  }

  // 2.5. Порывы ветра
  for (const u of state.winds) {
    if (u.x + u.w < viewMinX || u.x > viewMaxX) continue;
    const wg = ctx.createLinearGradient(u.x, u.baseY, u.x, u.y);
    wg.addColorStop(0, 'rgba(255, 240, 200, 0.34)');
    wg.addColorStop(0.65, 'rgba(255, 245, 215, 0.16)');
    wg.addColorStop(1, 'rgba(255, 245, 215, 0)');
    ctx.fillStyle = wg;
    ctx.fillRect(u.x + 2, u.y, u.w - 4, u.h);

    ctx.strokeStyle = 'rgba(255, 250, 232, 0.52)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) {
      const prog = ((state.time * 1.45 + u.phase + k * 0.33) % 1);
      const sy = u.baseY - prog * u.h;
      const sx = u.x + 7 + k * 11 + Math.sin(prog * 6.28 + k) * 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 14);
      ctx.stroke();
    }
    ctx.fillStyle = '#4a3120';
    ctx.fillRect(u.x + 3, u.baseY - 5, u.w - 6, 5);
    ctx.fillStyle = '#8ec252';
    ctx.fillRect(u.x + 5, u.baseY - 6, u.w - 10, 2);
  }

  // 2.7. Движущиеся платформы
  for (const mv of state.movers) {
    if (mv.cx + mv.ampX + mv.w < viewMinX || mv.cx - mv.ampX > viewMaxX) continue;
    ctx.save();
    ctx.strokeStyle = 'rgba(44, 27, 18, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(mv.cx - mv.ampX + mv.w/2, mv.cy - mv.ampY + mv.h/2);
    ctx.lineTo(mv.cx + mv.ampX + mv.w/2, mv.cy + mv.ampY + mv.h/2);
    ctx.stroke();
    ctx.restore();

    if (sprites.props && sprites.props.log) {
      ctx.drawImage(sprites.props.log, mv.x - 4, mv.y - 3, mv.w + 8, mv.h + 7);
    } else {
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(mv.x, mv.y, mv.w, mv.h);
      ctx.fillStyle = '#92bf49';
      ctx.fillRect(mv.x + 2, mv.y, mv.w - 4, 4);
    }
    ctx.fillStyle = '#f5b942';
    ctx.fillRect(mv.x + 5, mv.y + mv.h/2 - 2, 4, 4);
    ctx.fillRect(mv.x + mv.w - 9, mv.y + mv.h/2 - 2, 4, 4);
  }

  // 2.8. Хрупкие деревянные преграды
  for (const b of state.breakables) {
    if (b.broken || b.x + b.w < viewMinX || b.x > viewMaxX) continue;
    ctx.fillStyle = '#6e4021';
    ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    ctx.fillStyle = '#8d5630';
    ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, 9);
    ctx.fillRect(b.x + 3, b.y + 14, b.w - 6, 9);
    ctx.fillRect(b.x + 3, b.y + 25, b.w - 6, 8);
    ctx.strokeStyle = '#2b180e';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    ctx.strokeStyle = '#ffcf70';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x + 8, b.y + 6);
    ctx.lineTo(b.x + 18, b.y + 17);
    ctx.lineTo(b.x + 13, b.y + 22);
    ctx.lineTo(b.x + 26, b.y + 30);
    ctx.stroke();
    ctx.strokeStyle = '#2b180e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(b.x + 9, b.y + 6);
    ctx.lineTo(b.x + 19, b.y + 17);
    ctx.lineTo(b.x + 14, b.y + 22);
    ctx.lineTo(b.x + 27, b.y + 30);
    ctx.stroke();
  }

  // 3. Хрупкие брёвна
  for (const l of state.logs) {
    if (l.state === 'gone' || l.x + l.w < viewMinX || l.x > viewMaxX) continue;
    const ox = l.state === 'shaking' ? (Math.random() - 0.5) * 4 : 0;
    if (sprites.props && sprites.props.log) {
      ctx.drawImage(sprites.props.log, l.x - 4 + ox, l.y - 3, l.w + 8, l.h + 7);
    } else {
      ctx.fillStyle = '#5c3820';
      ctx.fillRect(l.x + ox, l.y, l.w, l.h);
      ctx.fillStyle = '#7ca33c';
      ctx.fillRect(l.x + 2 + ox, l.y, l.w - 4, 4);
    }
  }

  // 3.5. Невидимые блоки (G) — проявляются только после столкновения в виде обычного тайла
  for (const gb of state.ghostBlocks) {
    if (!gb.revealed || gb.x + gb.w < viewMinX || gb.x > viewMaxX) continue;
    if (activeTiles) {
      ctx.drawImage(activeTiles.grass[0], gb.x, gb.y, gb.w, gb.h);
    } else {
      ctx.fillStyle = winter ? '#4a5266' : '#6c4228';
      ctx.fillRect(gb.x, gb.y, gb.w, gb.h);
    }
    ctx.fillStyle = edgeCol;
    ctx.fillRect(gb.x, gb.y, gb.w, 2);
    ctx.fillRect(gb.x, gb.y + gb.h - 2, gb.w, 2);
    ctx.fillRect(gb.x, gb.y, 2, gb.h);
    ctx.fillRect(gb.x + gb.w - 2, gb.y, 2, gb.h);
  }

  // 4. Грибы-батуты + фальшивые грибы (N — визуально 1-в-1 как обычные!)
  for (const m of state.mushrooms) {
    if (m.x + m.w < viewMinX || m.x > viewMaxX) continue;
    const sq = m.squash;
    const mw = T * SPRITE_BOOST * (1 + sq * 0.25);
    const mh = T * 0.92 * SPRITE_BOOST * (1 - sq * 0.28);
    const mx = m.x + T/2 - mw/2;
    const my = m.y + T - mh + 2;
    if (sprites.props && sprites.props.mushroom) {
      ctx.drawImage(sprites.props.mushroom, mx, my, mw, mh);
    } else {
      ctx.fillStyle = '#f2dec0';
      ctx.fillRect(mx + mw*0.32, my + mh*0.45, mw*0.36, mh*0.55);
      ctx.fillStyle = '#b84826';
      ctx.beginPath(); ctx.ellipse(mx + mw/2, my + mh*0.45, mw*0.5, mh*0.42, 0, Math.PI, 0); ctx.fill();
    }
  }

  for (const fm of state.fakeMushrooms) {
    if (fm.poofed || fm.x + fm.w < viewMinX || fm.x > viewMaxX) continue;
    const mw = T * SPRITE_BOOST;
    const mh = T * 0.92 * SPRITE_BOOST;
    const mx = fm.x + T/2 - mw/2;
    const my = fm.y + T - mh + 2;
    if (sprites.props && sprites.props.mushroom) {
      ctx.drawImage(sprites.props.mushroom, mx, my, mw, mh);
    } else {
      ctx.fillStyle = '#f2dec0';
      ctx.fillRect(mx + mw*0.32, my + mh*0.45, mw*0.36, mh*0.55);
      ctx.fillStyle = '#b84826';
      ctx.beginPath(); ctx.ellipse(mx + mw/2, my + mh*0.45, mw*0.5, mh*0.42, 0, Math.PI, 0); ctx.fill();
    }
  }

  // 5. Шипы (напольные и потолочные) + бегущие шипы Level Devil (Z)
  for (const s of state.spikes) {
    if (s.x + s.w < viewMinX || s.x > viewMaxX) continue;
    if (s.ceiling) {
      ctx.save();
      ctx.translate(s.x + s.w / 2, s.y + s.h / 2);
      ctx.scale(1, -1);
      if (sprites.props && sprites.props.spikes) {
        ctx.drawImage(sprites.props.spikes, -s.w / 2 - 4, -s.h / 2 - 4, s.w + 8, s.h + 6);
      } else {
        ctx.fillStyle = '#3d251b';
        ctx.beginPath();
        ctx.moveTo(-s.w / 2, s.h / 2); ctx.lineTo(0, -s.h / 2); ctx.lineTo(s.w / 2, s.h / 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (sprites.props && sprites.props.spikes) {
      ctx.drawImage(sprites.props.spikes, s.x - 4, s.y - 4, s.w + 8, s.h + 6);
    } else {
      ctx.fillStyle = '#3d251b';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y + s.h); ctx.lineTo(s.x + s.w/2, s.y); ctx.lineTo(s.x + s.w, s.y + s.h);
      ctx.fill();
    }
  }
  for (const zs of state.slideSpikes) {
    if (zs.x + zs.w < viewMinX || zs.x > viewMaxX) continue;
    if (sprites.props && sprites.props.spikes) {
      ctx.drawImage(sprites.props.spikes, zs.x - 4, zs.y - 4, zs.w + 8, zs.h + 6);
    } else {
      ctx.fillStyle = '#3d251b';
      ctx.beginPath();
      ctx.moveTo(zs.x, zs.y + zs.h); ctx.lineTo(zs.x + zs.w/2, zs.y); ctx.lineTo(zs.x + zs.w, zs.y + zs.h);
      ctx.fill();
    }
  }

  // 6. Шипы-засады (полностью невидимы до срабатывания)
  for (const a of state.ambush) {
    if (a.x + a.w < viewMinX || a.x > viewMaxX) continue;
    if (a.pop <= 0.02) continue;
    const h = (a.h + 6) * a.pop;
    if (sprites.props && sprites.props.spikes) {
      ctx.drawImage(sprites.props.spikes, a.x - 4, a.y + a.h - h + 2, a.w + 8, h);
    } else {
      ctx.fillStyle = '#52221a';
      ctx.fillRect(a.x, a.y + a.h - h, a.w, h);
    }
  }

  // 6.5. Тролль-шипы на финише
  if (state.finishSpike && state.finishSpike.pop > 0.02) {
    const fs = state.finishSpike;
    const h = (fs.h + 6) * fs.pop;
    if (sprites.props && sprites.props.spikes) {
      ctx.drawImage(sprites.props.spikes, fs.x - 4, fs.y + fs.h - h + 2, fs.w + 8, h);
    } else {
      ctx.fillStyle = '#52221a';
      ctx.fillRect(fs.x, fs.y + fs.h - h, fs.w, h);
    }
  }

  // 7. Пилы-лозы
  for (const w of state.saws) {
    const sx = w.x ?? w.cx, sy = w.y ?? w.cy;
    if (sx + w.r * 2 < viewMinX || sx - w.r * 2 > viewMaxX) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(w.angle);
    const sz = w.r * 2.35;
    if (sprites.props && sprites.props.saw) {
      ctx.drawImage(sprites.props.saw, -sz/2, -sz/2, sz, sz);
    } else {
      ctx.fillStyle = '#3b241c';
      ctx.beginPath(); ctx.arc(0, 0, w.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // 7.5. Падающие шишки и сосульки (показываются только во время падения)
  for (const k of state.falling) {
    if (k.state !== 'falling' || k.x < viewMinX || k.x > viewMaxX) continue;
    ctx.save();
    ctx.translate(k.x, k.y);
    if (k.kind === 'icicle') {
      ctx.fillStyle = '#d8f8ff';
      ctx.beginPath();
      ctx.moveTo(-7, -10); ctx.lineTo(7, -10); ctx.lineTo(0, 14); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-3, -10); ctx.lineTo(1, -10); ctx.lineTo(-1, 8); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2d5773';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-7, -10); ctx.lineTo(7, -10); ctx.lineTo(0, 14); ctx.closePath();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#6b3e1f';
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2b180e';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#a36535';
      ctx.fillRect(-5, -6, 4, 3); ctx.fillRect(1, -6, 4, 3);
      ctx.fillRect(-6, -1, 5, 3); ctx.fillRect(1, -1, 5, 3);
      ctx.fillRect(-4, 4, 4, 3);  ctx.fillRect(0, 4, 4, 3);
    }
    ctx.restore();
  }

  // 7.8. Деревянные таблички (стартовая, путевые и кастомные из редактора)
  for (const sg of state.signs) {
    if (sg.x < viewMinX - 90 || sg.x > viewMaxX + 90) continue;
    const isPickup = sg.style === 'pickup';
    const isCustom = sg.style === 'custom';
    ctx.font = 'bold 6.5px sans-serif';
    const w1 = sg.line1 ? ctx.measureText(sg.line1).width : 0;
    ctx.font = 'bold 7.5px sans-serif';
    const w2 = sg.line2 ? ctx.measureText(sg.line2).width : 0;
    const bw = Math.max(isPickup ? 74 : 68, Math.ceil(Math.max(w1, w2)) + 14);
    const bh = 24;
    const bx = Math.round(sg.x - bw / 2);
    const by = Math.round(sg.y - 36);
    ctx.fillStyle = '#4a2b17';
    ctx.fillRect(Math.round(sg.x) - 3, by + bh - 2, 6, 16);
    ctx.fillStyle = (isPickup || isCustom) ? '#7a4824' : '#633b1f';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = isPickup ? '#f5b942' : (isCustom ? '#d9a45b' : '#2b180e');
    ctx.lineWidth = 1.6;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = 'center';
    if (sg.line1 && sg.line2) {
      ctx.fillStyle = '#ffe7bd';
      ctx.font = 'bold 6.5px sans-serif';
      ctx.fillText(sg.line1, sg.x, by + 9.5);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 7.5px sans-serif';
      ctx.fillText(sg.line2, sg.x, by + 19);
    } else {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 7.5px sans-serif';
      ctx.fillText(sg.line1 || sg.line2 || '', sg.x, by + 15);
    }
    ctx.textAlign = 'left';
  }

  // 7.9. Пакет доставки на старте
  if (state.pickup && !state.pickup.collected) {
    const pk = state.pickup;
    const bob = Math.sin(state.time * 4.5) * 3;
    const px = pk.x, py = pk.y + bob;
    ctx.fillStyle = '#6fa843';
    ctx.fillRect(px - 15, pk.y + 11, 30, 3);
    ctx.drawImage(foodGlowCanvas, px - 22, py - 22, 44, 44);
    const sz = 28;
    if (sprites.bag) {
      const sp = sprites.bag;
      const ratio = sp.width / sp.height;
      const dw = ratio >= 1 ? sz : sz * ratio;
      const dh = ratio >= 1 ? sz / ratio : sz;
      ctx.drawImage(sp, px - dw/2, py - dh/2, dw, dh);
    } else {
      ctx.fillStyle = '#c9935b';
      ctx.fillRect(px - 10, py - 11, 20, 22);
      ctx.strokeStyle = '#3b2212'; ctx.lineWidth = 1.8;
      ctx.strokeRect(px - 10, py - 11, 20, 22);
      ctx.fillStyle = '#d9483b';
      ctx.fillRect(px - 10, py - 2, 20, 4);
      ctx.fillRect(px - 2, py - 11, 4, 22);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3b0';
    ctx.font = 'bold 7.5px sans-serif';
    ctx.fillText(TEXTS.signs.pickupPrompt, px, py - 18);
    ctx.textAlign = 'left';
  }

  // 8. Финиш
  if (state.finish) {
    const fi = state.finish;
    ctx.fillStyle = '#c45b28';
    ctx.fillRect(fi.x - 6, fi.y + fi.h - 4, fi.w + 12, 4);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(fi.x - 2, fi.y + fi.h - 4, fi.w + 4, 2);
    if (sprites.props && sprites.props.sign) {
      ctx.drawImage(sprites.props.sign, fi.x - 6, fi.y - 6, fi.w + 14, fi.h + 8);
    } else {
      ctx.fillStyle = '#754828';
      ctx.fillRect(fi.x + 14, fi.y + 12, 8, fi.h - 12);
      ctx.fillRect(fi.x, fi.y + 6, fi.w, 18);
    }
    const banX = fi.x + fi.w / 2, banY = fi.y - 16 + Math.sin(state.time * 3) * 2;
    ctx.fillStyle = 'rgba(44, 27, 18, 0.90)';
    ctx.fillRect(banX - 48, banY - 14, 96, 17);
    ctx.strokeStyle = '#f5b942';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(banX - 48, banY - 14, 96, 17);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffdfa8';
    ctx.font = 'bold 7.5px sans-serif';
    ctx.fillText(TEXTS.signs.finishBanner, banX, banY - 2.5);
    ctx.textAlign = 'left';
    if (isWinterMode()) {
      const bulbColors = ['#ff595e', '#ffca3a', '#8ac926', '#7ce8ff'];
      for (let b = 0; b < 6; b++) {
        const bx = banX - 42 + b * 16.5;
        const on = ((Math.floor(state.time * 4) + b) % 2) === 0;
        ctx.fillStyle = bulbColors[b % bulbColors.length];
        ctx.globalAlpha = on ? 1 : 0.35;
        ctx.beginPath(); ctx.arc(bx, banY - 14, 2.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // 8.2. Сброс пакета на финише
  if (state.delivering) {
    const dv = state.delivering;
    const bounce = dv.landed ? Math.max(0, Math.sin((dv.timer - 0.42) * 14) * Math.exp(-(dv.timer - 0.42) * 5) * 6) : 0;
    const bx = dv.bagX, by = dv.bagY - bounce;
    ctx.drawImage(foodGlowCanvas, bx - 20, by - 20, 40, 40);
    const sz = 28;
    if (sprites.bag) {
      const sp = sprites.bag;
      const ratio = sp.width / sp.height;
      const dw = ratio >= 1 ? sz : sz * ratio;
      const dh = ratio >= 1 ? sz / ratio : sz;
      ctx.drawImage(sp, bx - dw/2, by - dh/2, dw, dh);
    } else {
      ctx.fillStyle = '#c9935b';
      ctx.fillRect(bx - 10, by - 11, 20, 22);
      ctx.strokeStyle = '#3b2212'; ctx.lineWidth = 1.8;
      ctx.strokeRect(bx - 10, by - 11, 20, 22);
      ctx.fillStyle = '#d9483b';
      ctx.fillRect(bx - 10, by - 2, 20, 4);
      ctx.fillRect(bx - 2, by - 11, 4, 22);
    }
    if (dv.landed) {
      const lift = Math.min(22, (dv.timer - 0.42) * 44);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d8f5be';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText(TEXTS.signs.deliveredStamp, bx, by - 16 - lift);
      ctx.textAlign = 'left';
    }
  }

  // 8.5. Капли росы
  for (const d of state.dews) {
    if (d.x < viewMinX || d.x > viewMaxX) continue;
    const bob = Math.sin(state.time * 4.5 + d.bob) * 3.5;
    if (d.cooldown > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 235, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(d.x, d.y + bob, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    ctx.drawImage(dewGlowCanvas, d.x - 20, d.y + bob - 20);
    const sz = 24 * SPRITE_BOOST;
    if (sprites.props && sprites.props.dew) {
      const sp = sprites.props.dew;
      const ratio = sp.width / sp.height;
      const dw = ratio >= 1 ? sz : sz * ratio;
      const dh = ratio >= 1 ? sz / ratio : sz;
      ctx.drawImage(sp, d.x - dw/2, d.y + bob - dh/2, dw, dh);
    } else {
      ctx.fillStyle = '#7ce8ff';
      ctx.beginPath(); ctx.arc(d.x, d.y + bob, 8, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 9. Еда
  for (const f of state.foods) {
    if (f.collected || f.x < viewMinX || f.x > viewMaxX) continue;
    const bob = Math.sin(state.time * 4 + f.bob) * 3.5;
    ctx.drawImage(foodGlowCanvas, f.x - 18, f.y + bob - 18);

    const sz = 25 * SPRITE_BOOST;
    if (sprites.food && sprites.food[f.kind]) {
      const sp = sprites.food[f.kind];
      const ratio = sp.width / sp.height;
      const dw = ratio >= 1 ? sz : sz * ratio;
      const dh = ratio >= 1 ? sz / ratio : sz;
      ctx.drawImage(sp, f.x - dw/2, f.y + bob - dh/2, dw, dh);
    } else {
      ctx.fillStyle = '#f5b942';
      ctx.beginPath(); ctx.arc(f.x, f.y + bob, 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 9.5. Фальшивая взрывная еда (Q) — визуально 1-в-1 как обычная!
  for (const qf of state.fakeFoods) {
    if (qf.exploded || qf.x < viewMinX || qf.x > viewMaxX) continue;
    const bob = Math.sin(state.time * 4 + qf.bob) * 3.5;
    ctx.drawImage(foodGlowCanvas, qf.x - 18, qf.y + bob - 18);
    const sz = 25 * SPRITE_BOOST;
    if (sprites.food && sprites.food[qf.kind]) {
      const sp = sprites.food[qf.kind];
      const ratio = sp.width / sp.height;
      const dw = ratio >= 1 ? sz : sz * ratio;
      const dh = ratio >= 1 ? sz / ratio : sz;
      ctx.drawImage(sp, qf.x - dw/2, qf.y + bob - dh/2, dw, dh);
    } else {
      ctx.fillStyle = '#f5b942';
      ctx.beginPath(); ctx.arc(qf.x, qf.y + bob, 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 10. Лис
  if (player.deadTimer <= 0) {
    drawFox(ctx);
  }

  // 11. Частицы
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // 12. Всплывающий текст (−1★ при растряске заказа)
  if (state.floatingTexts.length) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 10px sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    for (const ft of state.floatingTexts) {
      const a = Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.6)));
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#24120a';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

export function renderFrame(ctx) {
  ctx.save();
  ctx.scale(viewport.dpr, viewport.dpr);
  drawBackground(ctx);
  if (state.screen === 'playing' || state.screen === 'win' || state.screen === 'inf_end') {
    drawWorld(ctx);
  }
  drawSnowfall(ctx);
  ctx.restore();
}

// Живые чёткие HiDPI-превьюшки скинов в магазине
export function renderSkinPreviews(time) {
  const canvases = document.querySelectorAll('canvas.skin-preview[data-skin]');
  if (!canvases.length) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const runCycle = [0, 1, 2, 1];
  const frameIdx = runCycle[Math.floor(time * 5) % runCycle.length];
  canvases.forEach(c => {
    const cssW = 64, cssH = 54;
    const targetW = Math.round(cssW * dpr), targetH = Math.round(cssH * dpr);
    if (c.width !== targetW || c.height !== targetH) {
      c.width = targetW;
      c.height = targetH;
    }
    const skId = c.getAttribute('data-skin');
    const sk = SKINS.find(s => s.id === skId) || SKINS[0];
    const g = c.getContext('2d');
    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cssW, cssH);
    g.imageSmoothingEnabled = false;

    const frames = getFoxFrames(skId);
    if (frames && frames.length === 6) {
      const sp = frames[frameIdx] || frames[0];
      const maxH = 38 * (sk.scaleMul || 1.0);
      const pxScale = Math.min(maxH / frames[0].height, 52 / sp.width);
      const dw = Math.round(sp.width * pxScale);
      const dh = Math.round(sp.height * pxScale);
      const bob = Math.round(Math.sin(time * 6) * 1.5);
      g.fillStyle = 'rgba(0, 0, 0, 0.28)';
      g.fillRect(Math.round(cssW / 2 - 14), cssH - 8, 28, 3);
      g.drawImage(sp, Math.round((cssW - dw) / 2), cssH - 8 - dh + bob, dw, dh);
    } else {
      g.fillStyle = sk.trail[0] || '#e07a38';
      g.fillRect(20, 22, 24, 20);
    }
    g.restore();
  });
}
