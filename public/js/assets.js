// Загрузчик спрайтов, нарезка 3x2 и кэш свечений
import { SKINS, assetUrl } from './config.js';

export const sprites = {
  fox: null,
  foxSkins: {},
  props: null,
  food: null,
  tiles: null,
  tilesWinter: null,
  bgWinter: null,
  bag: null
};

export const foodGlowCanvas = document.createElement('canvas');
foodGlowCanvas.width = 36;
foodGlowCanvas.height = 36;
(() => {
  const g = foodGlowCanvas.getContext('2d');
  const gr = g.createRadialGradient(18, 18, 2, 18, 18, 18);
  gr.addColorStop(0, 'rgba(255, 224, 130, 0.55)');
  gr.addColorStop(1, 'rgba(255, 224, 130, 0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 36, 36);
})();

export const dewGlowCanvas = document.createElement('canvas');
dewGlowCanvas.width = 40;
dewGlowCanvas.height = 40;
(() => {
  const g = dewGlowCanvas.getContext('2d');
  const gr = g.createRadialGradient(20, 20, 2, 20, 20, 20);
  gr.addColorStop(0, 'rgba(130, 235, 255, 0.65)');
  gr.addColorStop(1, 'rgba(130, 235, 255, 0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 40, 40);
})();

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t;
    if (t < 1/2) return q;
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(h + 1/3) * 255),
    Math.round(hue2rgb(h) * 255),
    Math.round(hue2rgb(h - 1/3) * 255)
  ];
}

function tintFoxFrame(srcCanvas, skinId) {
  if (skinId === 'fox') return srcCanvas;
  const out = document.createElement('canvas');
  out.width = srcCanvas.width;
  out.height = srcCanvas.height;
  const g = out.getContext('2d', { willReadFrequently: true });
  g.drawImage(srcCanvas, 0, 0);
  try {
    const id = g.getImageData(0, 0, out.width, out.height);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      if (skinId === 'ember') {
        h = (h - 18 / 360 + 1) % 1;
        s = Math.min(1, s * 1.45);
        l = Math.min(1, l * 1.08);
      } else if (skinId === 'snow') {
        s = s * 0.28;
        l = Math.min(1, l * 1.22);
      } else if (skinId === 'moss') {
        h = (h + 78 / 360) % 1;
        s = Math.min(1, s * 1.05);
      } else if (skinId === 'frost') {
        // Ледяное пламя: холодный бирюзово-голубой кристалл
        h = 0.54 + (h * 0.08);
        s = Math.min(1, Math.max(0.55, s * 1.15));
        l = Math.min(0.95, l * 1.18 + 0.05);
      }
      const [r, gr, b] = hslToRgb(h, s, l);
      d[i] = r; d[i + 1] = gr; d[i + 2] = b;
    }
    g.putImageData(id, 0, 0);
  } catch (_) {}
  return out;
}

export function getFoxFrames(skinId) {
  if (skinId === 'fox') return sprites.fox;
  if (sprites.foxSkins[skinId]) return sprites.foxSkins[skinId];
  if (skinId === 'frost') {
    const base = sprites.foxSkins.ember || sprites.fox;
    if (!base) return null;
    if (sprites.foxSkins.ember) {
      sprites.foxSkins.frost = base.map(fr => tintFoxFrame(fr, 'frost'));
      return sprites.foxSkins.frost;
    }
    return base.map(fr => tintFoxFrame(fr, 'frost'));
  }
  if (!sprites.fox) return null;
  return sprites.fox.map(fr => tintFoxFrame(fr, skinId));
}

function cleanImageToCanvas(img, stripCornerMark = false) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  try {
    const id = g.getImageData(0, 0, c.width, c.height);
    const d = id.data;
    if (d[3] < 15) return c;
    const w = c.width, h = c.height;
    if (stripCornerMark) {
      const mw = Math.round(w * 0.085), mh = Math.round(h * 0.085);
      for (let y = h - mh; y < h; y++) {
        for (let x = w - mw; x < w; x++) {
          d[(y * w + x) * 4 + 3] = 0;
        }
      }
    }
    const br = d[0], bg = d[1], bb = d[2];
    const isWhiteBg = br > 225 && bg > 225 && bb > 225;
    const tol = isWhiteBg ? 46 : 32;
    const vis = new Uint8Array(w * h);
    const stack = [0, w - 1, (h - 1) * w, h * w - 1, Math.floor(w / 2), (h - 1) * w + Math.floor(w / 2)];
    while (stack.length) {
      const idx = stack.pop();
      if (vis[idx]) continue;
      const p = idx * 4;
      if (d[p + 3] === 0 || (Math.abs(d[p] - br) <= tol && Math.abs(d[p+1] - bg) <= tol && Math.abs(d[p+2] - bb) <= tol)) {
        vis[idx] = 1;
        d[p + 3] = 0;
        const x = idx % w, y = (idx / w) | 0;
        if (x > 0) stack.push(idx - 1);
        if (x < w - 1) stack.push(idx + 1);
        if (y > 0) stack.push(idx - w);
        if (y < h - 1) stack.push(idx + w);
      }
    }
    g.putImageData(id, 0, 0);
  } catch (_) {}
  return c;
}

function cropTrimmed(srcCanvas, sx, sy, sw, sh) {
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(1, Math.round(sw));
  tmp.height = Math.max(1, Math.round(sh));
  const tg2 = tmp.getContext('2d', { willReadFrequently: true });
  tg2.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
  try {
    const d = tg2.getImageData(0, 0, tmp.width, tmp.height).data;
    let minX = tmp.width, minY = tmp.height, maxX = -1, maxY = -1;
    for (let y = 0; y < tmp.height; y++) {
      for (let x = 0; x < tmp.width; x++) {
        if (d[(y * tmp.width + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX >= minX && maxY >= minY) {
      const out = document.createElement('canvas');
      out.width = maxX - minX + 1;
      out.height = maxY - minY + 1;
      out.getContext('2d').drawImage(tmp, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
      return out;
    }
  } catch (_) {}
  return tmp;
}

function sliceGrid3x2(canvas) {
  const w = canvas.width, h = canvas.height;
  let d = null;
  try {
    d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  } catch (_) {}

  if (!d) {
    const cw = w / 3, ch = h / 2;
    const out = [];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) out.push(cropTrimmed(canvas, c * cw, r * ch, cw, ch));
    }
    return out;
  }

  const midY = Math.round(h / 2);
  const yLo = Math.max(1, Math.round(h * 0.35));
  const yHi = Math.min(h - 1, Math.round(h * 0.65));
  let splitY = midY, bestYScore = Infinity;
  for (let y = yLo; y < yHi; y++) {
    let cnt = 0;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (d[rowOff + x * 4 + 3] > 20) cnt++;
    }
    const score = cnt * 10000 + Math.abs(y - midY);
    if (score < bestYScore) { bestYScore = score; splitY = y; }
  }

  const rowBounds = [[0, splitY], [splitY, h]];
  const out = [];
  for (let r = 0; r < 2; r++) {
    const [y0, y1] = rowBounds[r];
    const splits = [0];
    for (const frac of [1/3, 2/3]) {
      const target = Math.round(w * frac);
      const xLo = Math.max(1, Math.round(w * (frac - 0.16)));
      const xHi = Math.min(w - 1, Math.round(w * (frac + 0.16)));
      let bestX = target, bestXScore = Infinity;
      for (let x = xLo; x < xHi; x++) {
        let cnt = 0;
        for (let y = y0; y < y1; y++) {
          if (d[(y * w + x) * 4 + 3] > 20) cnt++;
        }
        const score = cnt * 10000 + Math.abs(x - target);
        if (score < bestXScore) { bestXScore = score; bestX = x; }
      }
      splits.push(bestX);
    }
    splits.push(w);

    for (let c = 0; c < 3; c++) {
      out.push(cropTrimmed(canvas, splits[c], y0, splits[c + 1] - splits[c], y1 - y0));
    }
  }
  return out;
}

function cropExact(canvas, rx, ry, rw, rh) {
  const sx = Math.round(rx * canvas.width);
  const sy = Math.round(ry * canvas.height);
  const sw = Math.max(1, Math.round(rw * canvas.width));
  const sh = Math.max(1, Math.round(rh * canvas.height));
  const out = document.createElement('canvas');
  out.width = sw; out.height = sh;
  out.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

function loadImage(url, cb, stripCornerMark = false) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => cb(cleanImageToCanvas(img, stripCornerMark));
  img.onerror = () => { console.warn('[ForestDelivery] Failed to load asset:', url); };
  img.src = assetUrl(url);
}

export function loadAllAssets() {
  loadImage('./assets/fox_courier.png', (c) => {
    sprites.fox = sliceGrid3x2(c);
  });
  SKINS.forEach(sk => {
    if (sk.id === 'fox' || !sk.asset) return;
    loadImage(sk.asset + '.png', (c) => {
      sprites.foxSkins[sk.id] = sliceGrid3x2(c);
    });
  });
  loadImage('./assets/delivery_bag.png', (c) => {
    sprites.bag = cropTrimmed(c, 0, 0, c.width, c.height);
  });
  loadImage('./assets/props_traps.png', (c) => {
    const items = sliceGrid3x2(c);
    sprites.props = {
      mushroom: items[0],
      dew: items[1],
      saw: items[2],
      spikes: items[3],
      log: items[4],
      sign: items[5]
    };
  });
  loadImage('./assets/food_treats.png', (c) => {
    sprites.food = sliceGrid3x2(c);
  });
  const parseTileSheet = (c) => ({
    grass: [
      cropExact(c, 160/1200, 64/896, 84/1200, 102/896),
      cropExact(c, 268/1200, 64/896, 84/1200, 102/896),
      cropExact(c, 376/1200, 64/896, 84/1200, 102/896)
    ],
    dirt: [
      cropExact(c, 160/1200, 198/896, 84/1200, 88/896),
      cropExact(c, 268/1200, 198/896, 84/1200, 88/896),
      cropExact(c, 376/1200, 198/896, 84/1200, 88/896)
    ],
    decor: [
      cropTrimmed(c, (660/1200)*c.width, (630/896)*c.height, (120/1200)*c.width, (90/896)*c.height),
      cropTrimmed(c, (430/1200)*c.width, (560/896)*c.height, (115/1200)*c.width, (95/896)*c.height),
      cropTrimmed(c, (215/1200)*c.width, (765/896)*c.height, (85/1200)*c.width,  (75/896)*c.height),
      cropTrimmed(c, (790/1200)*c.width, (730/896)*c.height, (130/1200)*c.width, (115/896)*c.height)
    ]
  });
  loadImage('./assets/tiles_decor.png', (c) => { sprites.tiles = parseTileSheet(c); });
  loadImage('./assets/tiles_winter.png', (c) => { sprites.tilesWinter = parseTileSheet(c); });
  const bgImg = new Image();
  bgImg.crossOrigin = 'anonymous';
  bgImg.onload = () => { sprites.bgWinter = bgImg; };
  bgImg.onerror = () => { console.warn('[ForestDelivery] Failed to load bg_winter.png'); };
  bgImg.src = assetUrl('./assets/bg_winter.png');
}
