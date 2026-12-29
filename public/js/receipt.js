// Генератор кассового «Чека смены» (PNG ~540x760 px) для шаринга и скачивания
import { SKINS } from './config.js';
import { getFoxFrames } from './assets.js';
import { TEXTS } from './texts.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

const REVIEWS_BY_STARS = {
  5: [
    '«Доставлено идеально! Лис даже снег не стряхнул.»',
    '«Горячее, целое, ещё и раньше срока. Щедрые чаевые!»',
    '«Упаковка как с витрины. Всем енотам рекомендую!»',
    '«Ни одной царапины на бургере. Настоящий профи!»'
  ],
  4: [
    '«Почти идеально, чуть помялась салфетка. Вкусно!»',
    '«Немного тряхнуло на повороте, но соус на месте.»',
    '«Бургер пережил маршрут на отлично, картошка чуть устала.»'
  ],
  3: [
    '«Сытно, но котлета съехала к краю коробки.»',
    '«Курьер явно срезал через пни. Три за скорость.»',
    '«Съедобно! Правда, пара еловых иголок была лишней.»'
  ],
  2: [
    '«Приехало в виде конструктора «Собери сам».»',
    '«Коробка видела некоторое… приключение в лесу.»',
    '«Две звезды за смелость, но напиток теперь на крышке.»'
  ],
  1: [
    '«Привезли пюре вместо бургера. Зато тёплое.»',
    '«Похоже, этим заказом пробивали стены.»',
    '«Котлета ушла в отрыв. В прямом смысле.»'
  ],
  0: [
    '«Привезли пюре вместо бургера. Ем ложкой.»',
    '«Заказ в смятку! Зато аромат на весь лес.»',
    '«Это точно доставка еды, а не краш-тест?»',
    '«Выглядит так, будто пакет упал с сосны. Дважды.»'
  ]
};

export function pickReview(stars) {
  const s = Math.max(0, Math.min(5, Math.round(Number(stars) || 0)));
  const pool = REVIEWS_BY_STARS[s] || REVIEWS_BY_STARS[0];
  return pool[(Math.random() * pool.length) | 0];
}

function formatReceiptDate(ts) {
  const d = ts ? new Date(ts) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawReceiptPaperPath(ctx, x, y, w, h, toothW, toothH) {
  const teeth = Math.max(8, Math.round(w / toothW));
  const step = w / teeth;
  ctx.beginPath();
  ctx.moveTo(x, y + toothH);
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(x + step * (i + 0.5), y);
    ctx.lineTo(x + step * (i + 1), y + toothH);
  }
  ctx.lineTo(x + w, y + h - toothH);
  for (let i = teeth; i > 0; i--) {
    ctx.lineTo(x + step * (i - 0.5), y + h);
    ctx.lineTo(x + step * (i - 1), y + h - toothH);
  }
  ctx.closePath();
}

function drawDashedDivider(ctx, x, y, w) {
  ctx.save();
  ctx.strokeStyle = '#a8967f';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.restore();
}

function drawRow(ctx, leftX, rightX, y, label, value, opts = {}) {
  const font = opts.font || `600 15px ${MONO}`;
  ctx.font = font;
  const labelW = ctx.measureText(label).width;
  const valueW = ctx.measureText(value).width;
  const maxLabelW = (rightX - leftX) - valueW - 14;

  let drawLabel = label;
  if (labelW > maxLabelW && maxLabelW > 20) {
    while (drawLabel.length > 3 && ctx.measureText(drawLabel + '…').width > maxLabelW) {
      drawLabel = drawLabel.slice(0, -1);
    }
    drawLabel += '…';
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = opts.labelColor || '#5c4b3d';
  ctx.fillText(drawLabel, leftX, y);

  const dotsStart = leftX + ctx.measureText(drawLabel).width + 6;
  const dotsEnd = rightX - valueW - 6;
  if (dotsEnd > dotsStart + 10) {
    ctx.fillStyle = '#c2b29b';
    ctx.fillText('.'.repeat(Math.max(2, Math.floor((dotsEnd - dotsStart) / ctx.measureText('.').width))), dotsStart, y);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = opts.valueColor || '#241b15';
  ctx.fillText(value, rightX, y);
  ctx.textAlign = 'left';
}

function drawStarShape(ctx, cx, cy, outerR, innerR, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? '#e09619' : '#dfd2be';
  ctx.fill();
  ctx.strokeStyle = filled ? '#9c5d0b' : '#b7a58e';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drawBarcode(ctx, cx, y, w, h, seedText) {
  let seed = hashString(seedText);
  const nextBit = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
  const x0 = Math.round(cx - w / 2);
  let x = x0;
  ctx.fillStyle = '#241b15';
  // Стартовые защитные полосы
  ctx.fillRect(x, y, 3, h + 6); x += 5;
  ctx.fillRect(x, y, 2, h + 6); x += 5;
  const endGuard = x0 + w - 12;
  while (x < endGuard) {
    const r = nextBit();
    const barW = 1 + (r % 4);
    const gapW = 2 + ((r >>> 4) % 3);
    if (x + barW <= endGuard) {
      ctx.fillRect(x, y, barW, h);
    }
    x += barW + gapW;
  }
  // Финальные защитные полосы
  ctx.fillRect(x0 + w - 10, y, 2, h + 6);
  ctx.fillRect(x0 + w - 5, y, 3, h + 6);
  const codeNum = String(hashString(seedText) % 900000 + 100000);
  ctx.font = `600 12px ${MONO}`;
  ctx.fillStyle = '#5c4b3d';
  ctx.textAlign = 'center';
  ctx.fillText(`FD-${new Date().getFullYear()}-${codeNum}`, cx, y + h + 18);
  ctx.textAlign = 'left';
}

function drawCourierAvatar(ctx, cx, cy, size, skin) {
  const half = size / 2;
  ctx.save();
  ctx.fillStyle = '#efe3cc';
  ctx.strokeStyle = '#9c866d';
  ctx.lineWidth = 2;
  ctx.fillRect(cx - half, cy - half, size, size);
  ctx.strokeRect(cx - half, cy - half, size, size);

  const frames = getFoxFrames(skin.id);
  if (frames && frames.length > 0 && frames[0]) {
    const sp = frames[1] || frames[0];
    const maxDim = size - 10;
    const scale = Math.min(maxDim / sp.width, maxDim / sp.height);
    const dw = Math.round(sp.width * scale);
    const dh = Math.round(sp.height * scale);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sp, Math.round(cx - dw / 2), Math.round(cy + half - 5 - dh), dw, dh);
  } else {
    // Безопасный фоллбэк, если спрайт ещё не загрузился
    const primary = (skin.trail && skin.trail[0]) || '#e07a38';
    const accent = (skin.trail && skin.trail[2]) || '#ffe5b4';
    ctx.fillStyle = primary;
    ctx.fillRect(cx - 14, cy - 6, 28, 22);
    ctx.fillRect(cx - 12, cy - 20, 24, 16);
    // Ушки
    ctx.fillRect(cx - 12, cy - 27, 7, 8);
    ctx.fillRect(cx + 5, cy - 27, 7, 8);
    ctx.fillStyle = accent;
    ctx.fillRect(cx - 8, cy - 10, 16, 6);
    ctx.fillStyle = '#241b15';
    ctx.fillRect(cx - 7, cy - 15, 4, 4);
    ctx.fillRect(cx + 3, cy - 15, 4, 4);
    ctx.fillRect(cx - 2, cy - 9, 4, 3);
  }
  ctx.restore();
}

export function renderReceiptCanvas(data) {
  const W = 540;
  const H = 760;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Тёплый деревянный фон вокруг чека, чтобы зубчатые края хорошо читались в любом мессенджере
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#362216');
  bgGrad.addColorStop(1, '#1d110a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const paperX = 28;
  const paperY = 20;
  const paperW = W - paperX * 2;
  const paperH = H - paperY * 2;

  // Тень под бумагой
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  drawReceiptPaperPath(ctx, paperX, paperY, paperW, paperH, 16, 12);
  ctx.fillStyle = '#fbf4e4';
  ctx.fill();
  ctx.restore();

  // Текстура термобумаги (лёгкий шум)
  ctx.save();
  drawReceiptPaperPath(ctx, paperX, paperY, paperW, paperH, 16, 12);
  ctx.clip();
  const paperGrad = ctx.createLinearGradient(0, paperY, 0, paperY + paperH);
  paperGrad.addColorStop(0, '#f7edd6');
  paperGrad.addColorStop(0.08, '#fbf4e4');
  paperGrad.addColorStop(0.92, '#fbf4e4');
  paperGrad.addColorStop(1, '#f3e7cd');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(paperX, paperY, paperW, paperH);

  let dotSeed = 1337;
  ctx.fillStyle = 'rgba(130, 102, 74, 0.045)';
  for (let i = 0; i < 220; i++) {
    dotSeed = (Math.imul(dotSeed, 1664525) + 1013904223) >>> 0;
    const dx = paperX + (dotSeed % paperW);
    dotSeed = (Math.imul(dotSeed, 1664525) + 1013904223) >>> 0;
    const dy = paperY + (dotSeed % paperH);
    ctx.fillRect(dx, dy, 2, 2);
  }
  ctx.restore();

  const innerL = paperX + 28;
  const innerR = paperX + paperW - 28;
  const innerW = innerR - innerL;
  const cx = W / 2;

  let y = paperY + 48;

  // Шапка
  ctx.textAlign = 'center';
  ctx.fillStyle = '#241b15';
  ctx.font = `800 22px ${MONO}`;
  ctx.fillText('ЛЕСНАЯ ДОСТАВКА • ultimaeblan', cx, y);
  y += 22;
  ctx.fillStyle = '#75604d';
  ctx.font = `600 12.5px ${MONO}`;
  ctx.fillText('КАССОВЫЙ ЧЕК КУРЬЕРСКОЙ СМЕНЫ', cx, y);
  y += 18;

  const isSpeedrun = data.mode === 'speedrun';
  const orderHash = hashString(`${data.mode}|${data.levelName || ''}|${data.time || 0}|${data.dist || 0}|${data.food || 0}|${data.stars || 0}`);
  const receiptNo = String((orderHash % 9000) + 1000);
  const platText = data.isMobile ? 'МОБ.' : 'ПК';
  ctx.fillStyle = '#5c4b3d';
  ctx.font = `600 12.5px ${MONO}`;
  ctx.fillText(`ЧЕК №${receiptNo}  •  ${formatReceiptDate(data.timestamp)}  •  ${platText}`, cx, y);

  y += 20;
  drawDashedDivider(ctx, innerL, y, innerW);

  // Курьер + скин
  const skin = SKINS.find(s => s.id === data.skinId) || SKINS[0];
  y += 16;
  drawCourierAvatar(ctx, innerL + 34, y + 34, 68, skin);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#75604d';
  ctx.font = `600 12px ${MONO}`;
  ctx.fillText('КУРЬЕР', innerL + 84, y + 18);
  ctx.fillStyle = '#241b15';
  ctx.font = `800 18px ${MONO}`;
  ctx.fillText(skin.name, innerL + 84, y + 40);
  ctx.fillStyle = '#8b4e24';
  ctx.font = `700 13px ${MONO}`;
  ctx.fillText(isSpeedrun ? 'РЕЖИМ: СПИДРАН' : 'РЕЖИМ: БЕСКОНЕЧНЫЙ ЛЕС', innerL + 84, y + 60);

  y += 86;
  drawDashedDivider(ctx, innerL, y, innerW);
  y += 28;

  // Результаты забега
  if (isSpeedrun) {
    drawRow(ctx, innerL, innerR, y, 'ТРАССА', String(data.levelName || '—'));
    y += 25;
    drawRow(ctx, innerL, innerR, y, 'ВРЕМЯ', `${Number(data.time || 0).toFixed(2)}с`, {
      valueColor: '#1f1610',
      font: `700 15.5px ${MONO}`
    });
    y += 25;
    const medalLabel = data.usedNoclip ? 'No-Clip' : (data.medalText || 'Доставлено');
    drawRow(ctx, innerL, innerR, y, 'МЕДАЛЬ', medalLabel);
    y += 25;
    const bestStr = data.bestTime !== undefined && data.bestTime !== null
      ? `${Number(data.bestTime).toFixed(2)}с`
      : '—';
    drawRow(ctx, innerL, innerR, y, 'РЕКОРД', data.isNewRecord ? `${bestStr} ★ НОВЫЙ!` : bestStr, {
      valueColor: data.isNewRecord ? '#b85c0b' : '#241b15'
    });
    y += 25;
    drawRow(ctx, innerL, innerR, y, 'СМЕРТЕЙ', String(data.deaths || 0));
    y += 18;
  } else {
    drawRow(ctx, innerL, innerR, y, 'ДИСТАНЦИЯ', `${data.dist || 0} м`, {
      font: `700 15.5px ${MONO}`
    });
    y += 25;
    drawRow(ctx, innerL, innerR, y, 'КОМНАТЫ', String(data.rooms || 0));
    y += 25;
    const bestDistStr = `${data.bestDist || 0} м`;
    drawRow(ctx, innerL, innerR, y, 'РЕКОРД', data.isNewRecord ? `${bestDistStr} ★ НОВЫЙ!` : bestDistStr, {
      valueColor: data.isNewRecord ? '#b85c0b' : '#241b15'
    });
    y += 25;
    drawRow(ctx, innerL, innerR, y, 'ВРЕМЯ СМЕНЫ', `${Number(data.time || 0).toFixed(1)}с`);
    if (data.deathReason === 'crushed') {
      y += 25;
      drawRow(ctx, innerL, innerR, y, 'СТАТУС', TEXTS.rating.crushedFail, {
        valueColor: '#b32d22'
      });
    }
    y += 18;
  }

  drawDashedDivider(ctx, innerL, y, innerW);
  y += 28;

  // Еда и бонус за 5★
  const collectedFood = Math.max(0, Number(data.food) || 0);
  const bonusFood = Math.max(0, Number(data.bonusFood) || 0);
  drawRow(ctx, innerL, innerR, y, 'СОБРАНО ЕДЫ (🍔)', String(collectedFood));
  y += 25;
  if (bonusFood > 0) {
    drawRow(ctx, innerL, innerR, y, 'БОНУС ЗА 5★', `+${bonusFood} 🍔`, {
      valueColor: '#3f7c1b',
      font: `700 15px ${MONO}`
    });
    y += 25;
  }
  drawRow(ctx, innerL, innerR, y, 'ИТОГО ЗА СМЕНУ', `${collectedFood + bonusFood} 🍔`, {
    labelColor: '#241b15',
    valueColor: '#241b15',
    font: `800 16px ${MONO}`
  });
  y += 22;

  drawDashedDivider(ctx, innerL, y, innerW);
  y += 26;

  // Оценка клиента
  const stars = Math.max(0, Math.min(5, Number(data.stars) || 0));
  ctx.textAlign = 'center';
  ctx.fillStyle = '#75604d';
  ctx.font = `700 13px ${MONO}`;
  ctx.fillText(`ОЦЕНКА КЛИЕНТА  (${stars} / 5)`, cx, y);
  y += 26;

  const starSpacing = 38;
  const starStartX = cx - starSpacing * 2;
  for (let i = 0; i < 5; i++) {
    drawStarShape(ctx, starStartX + i * starSpacing, y, 14, 6.5, i < stars);
  }
  y += 32;

  // Случайная ироничная фраза-отзыв
  const reviewText = data.review || pickReview(stars);
  ctx.font = `italic 600 14.5px ${MONO}`;
  ctx.fillStyle = stars >= 4 ? '#3a4a24' : (stars <= 1 ? '#8c2d23' : '#4a3b30');
  const reviewLines = wrapLines(ctx, reviewText, innerW - 12).slice(0, 3);
  for (const line of reviewLines) {
    ctx.fillText(line, cx, y);
    y += 20;
  }

  // Печать No-Clip (если включался в забеге)
  if (data.usedNoclip) {
    ctx.save();
    ctx.translate(cx + 96, paperY + 286);
    ctx.rotate(-0.18);
    ctx.fillStyle = 'rgba(218, 246, 255, 0.86)';
    ctx.strokeStyle = '#1b7a9e';
    ctx.lineWidth = 3;
    ctx.fillRect(-102, -22, 204, 44);
    ctx.strokeRect(-102, -22, 204, 44);
    ctx.strokeStyle = 'rgba(27, 122, 158, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-97, -17, 194, 34);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#135c78';
    ctx.font = `800 15px ${MONO}`;
    ctx.fillText('👻 РЕЖИМ ПОЛЁТА', 0, 5.5);
    ctx.restore();
  }

  // Нижняя секция со штрихкодом (прижата к низу чека)
  const bottomDivY = paperY + paperH - 134;
  drawDashedDivider(ctx, innerL, bottomDivY, innerW);
  drawBarcode(
    ctx,
    cx,
    bottomDivY + 18,
    280,
    50,
    `${data.mode}|${data.levelName || ''}|${data.time || 0}|${data.dist || 0}|${stars}|${receiptNo}`
  );
  ctx.textAlign = 'center';
  ctx.fillStyle = '#75604d';
  ctx.font = `700 12px ${MONO}`;
  ctx.fillText('СПАСИБО ЗА ЗАКАЗ! • @ultimaeblan', cx, paperY + paperH - 28);
  ctx.textAlign = 'left';

  return canvas;
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('toBlob returned null'));
      }, 'image/png');
    } else {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const bin = atob(dataUrl.split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: 'image/png' }));
      } catch (err) {
        reject(err);
      }
    }
  });
}

export function downloadReceiptBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareOrDownloadReceipt(data, hooks = {}) {
  const canvas = renderReceiptCanvas(data);
  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/png');
  } catch (_) {}

  const blob = await canvasToPngBlob(canvas);
  const filename = `forest-delivery-receipt-${data.mode}-${Date.now()}.png`;
  let shared = false;

  if (typeof navigator.share === 'function' && typeof File === 'function') {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      const canShareFiles = typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: 'Чек смены — Лесная Доставка',
          text: `Лесная Доставка • ${data.stars}/5★`
        });
        shared = true;
        if (hooks.onToast) hooks.onToast(TEXTS.rating.receiptShared);
      }
    } catch (_) {
      // Отмена или ошибка нативного шаринга — падаем в скачивание и превью ниже
      shared = false;
    }
  }

  if (!shared) {
    try {
      downloadReceiptBlob(blob, filename);
      if (hooks.onToast) hooks.onToast(TEXTS.rating.receiptDownloaded);
    } catch (_) {}
    if (hooks.onPreview) {
      hooks.onPreview(dataUrl, blob, filename);
    }
  }
}
