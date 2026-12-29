// Точка входа: игровой цикл (120 Гц fixed timestep), интерфейс, рейтинг 5★, чек смены, ввод и Fullscreen
import {
  ALLOWED_HOSTS, FIXED_DT, MAX_FRAME_DT, DELIVERY_RATING, SKINS, BGM_TRACKS, ACHIEVEMENTS
} from './config.js';
import { TEXTS } from './texts.js';
import { SPEEDRUN_LEVELS, INFINITE_ROOMS } from './levels.js';
import {
  save, persist, getSkin, isMobileMode, isWinterMode, getCameraZoom,
  getLevelMedals, getMedalForTime,
  getBestTime, setBestTime, setBestStars, recordPerfectDelivery,
  getBestDist, getBestRooms,
  unlockAchievement
} from './storage.js';
import {
  tg, haptic, syncBgm, setTrack, unlockAudio, onTrackChange, playSfx
} from './audio.js';
import { loadAllAssets } from './assets.js';
import {
  viewport, keys, resetKeys, state, player,
  resetPlayer, resetDeliveryRating, clearWorld, appendChunk
} from './state.js';
import { stepPhysics } from './physics.js';
import { renderFrame, renderSkinPreviews } from './render.js';
import { pickReview, downloadReceiptBlob, shareOrDownloadReceipt } from './receipt.js';

// --- Domain Lock & Basic Anti-Copy Deterrence ---
const host = (window.location.hostname || '').toLowerCase();
if (!ALLOWED_HOSTS.includes(host)) {
  document.body.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#261812;color:#ffdfa8;font-family:sans-serif;text-align:center;padding:24px;"><h2>${TEXTS.domainBlockTitle}</h2><p style="color:#cfb399;max-width:340px;">${TEXTS.domainBlockDesc}</p></div>`;
  throw new Error('Unauthorized host');
}
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyU' || e.code === 'KeyS')) {
    e.preventDefault();
  }
});

// --- Telegram WebApp & Orientation ---
if (tg) {
  try { tg.ready(); tg.expand(); } catch (_) {}
}
try {
  if (screen.orientation && screen.orientation.lock) {
    screen.orientation.lock('landscape').catch(() => {});
  }
} catch (_) {}

// Заполняем редактируемые тексты из texts.js
document.getElementById('menuTitle').textContent = TEXTS.title;
document.getElementById('menuSubtitle').innerHTML = `${TEXTS.subtitlePrefix}<span id="nickTrigger" style="cursor:pointer;">${TEXTS.username}</span>`;
document.getElementById('helpContent').innerHTML = TEXTS.helpHtml;

// Запускаем загрузку спрайтов
loadAllAssets();

// --- Canvas & Resize ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function resize() {
  viewport.w = window.innerWidth;
  viewport.h = window.innerHeight;
  viewport.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(viewport.w * viewport.dpr);
  canvas.height = Math.floor(viewport.h * viewport.dpr);
}
window.addEventListener('resize', resize);
resize();

// --- UI Elements ---
const hud = document.getElementById('hud');
const controls = document.getElementById('controls');
const menuOverlay = document.getElementById('menuOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const winOverlay = document.getElementById('winOverlay');
const infEndOverlay = document.getElementById('infEndOverlay');
const receiptOverlay = document.getElementById('receiptOverlay');
const receiptPreviewImg = document.getElementById('receiptPreviewImg');
const devToast = document.getElementById('devToast');
const achToast = document.getElementById('achToast');
const btnNoclip = document.getElementById('btnNoclip');
const tDashEl = document.getElementById('tDash');
const tJumpEl = document.getElementById('tJump');

let lastReceiptData = null;
let pendingReceiptDownload = null;
let receiptBusy = false;

let toastTimer = null;
function showToast(msg) {
  devToast.textContent = msg;
  devToast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => devToast.classList.add('hidden'), 2000);
}

const achQueue = [];
let achShowing = false;
function pumpAchToast() {
  if (achShowing || !achQueue.length) return;
  const ach = achQueue.shift();
  achShowing = true;
  achToast.textContent = `🏆 Ачивка: ${ach.icon} ${ach.title}`;
  achToast.classList.remove('hidden');
  setTimeout(() => {
    achToast.classList.add('hidden');
    achShowing = false;
    pumpAchToast();
  }, 2600);
}

function tryUnlock(id) {
  if (state.usedNoclip) return;
  const ach = unlockAchievement(id);
  if (!ach) return;
  playSfx('win');
  haptic('success');
  achQueue.push(ach);
  pumpAchToast();
}

function renderStarsHtml(count, max = DELIVERY_RATING.maxStars) {
  const n = Math.max(0, Math.min(max, Number(count) || 0));
  let out = '';
  for (let i = 0; i < max; i++) {
    out += i < n ? '<span class="s-on">★</span>' : '<span class="s-off">★</span>';
  }
  return out;
}

function syncControlsVisibility() {
  // На ПК-балансе и во время паузы тач-кнопки скрыты
  const showTouch = state.screen === 'playing' && !state.menuPaused && isMobileMode();
  controls.classList.toggle('hidden', !showTouch);
}

function syncPauseUI() {
  const anyAudio = (save.musicOn && save.musicVol > 0.001) || (save.sfxOn && save.sfxVol > 0.001);
  const ps = document.getElementById('pauseSoundTitle');
  const ph = document.getElementById('pauseHapticTitle');
  if (ps) ps.textContent = anyAudio ? '🔊 ЗВУК: ВКЛ' : '🔇 ЗВУК: ВЫКЛ';
  if (ph) ph.textContent = save.haptic ? '📳 ВИБРО: ВКЛ' : '📴 ВИБРО: ВЫКЛ';
  const sub = document.getElementById('pauseSubtitle');
  if (sub) {
    const label = state.mode === 'speedrun' ? SPEEDRUN_LEVELS[state.levelIndex].name : TEXTS.hud.infiniteLabel;
    sub.textContent = `${label} • ★${state.deliveryStars} • 💀 Смертей: ${state.runDeaths}`;
  }
}

function openPause() {
  if (state.screen !== 'playing' || state.delivering) return;
  resetKeys();
  state.menuPaused = true;
  syncPauseUI();
  pauseOverlay.classList.remove('hidden');
  syncControlsVisibility();
}

function closePause() {
  if (!state.menuPaused) return;
  resetKeys();
  state.menuPaused = false;
  pauseOverlay.classList.add('hidden');
  syncControlsVisibility();
}

function togglePause() {
  if (state.menuPaused) closePause();
  else openPause();
}

// --- Receipt Preview & Sharing ---
function closeReceiptPreview() {
  if (receiptOverlay) receiptOverlay.classList.add('hidden');
}

function showReceiptPreview(dataUrl, blob, filename) {
  pendingReceiptDownload = blob ? { blob, filename } : null;
  if (receiptPreviewImg && dataUrl) {
    receiptPreviewImg.src = dataUrl;
  }
  if (receiptOverlay) receiptOverlay.classList.remove('hidden');
}

async function openReceipt() {
  if (!lastReceiptData || receiptBusy) return;
  receiptBusy = true;
  haptic('light');
  try {
    await shareOrDownloadReceipt(lastReceiptData, {
      onToast: showToast,
      onPreview: showReceiptPreview
    });
  } catch (_) {
    showToast(TEXTS.rating.receiptError);
  } finally {
    receiptBusy = false;
  }
}

// --- Fullscreen ---
const btnFsMenu = document.getElementById('btnFsMenu');
const btnFsHud = document.getElementById('btnFsHud');

function isFullscreen() {
  return !!(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    (tg && tg.isFullscreen)
  );
}

function syncFullscreenUI() {
  const fs = isFullscreen();
  if (btnFsMenu) {
    btnFsMenu.textContent = fs ? '🗗 Свернуть' : '⛶ Экран';
    btnFsMenu.classList.toggle('off', !fs);
  }
  if (btnFsHud) {
    btnFsHud.textContent = fs ? '🗗' : '⛶';
    btnFsHud.title = fs ? 'Выйти из полного экрана (F)' : 'На весь экран (F)';
  }
}

function toggleFullscreen() {
  haptic('light');
  if (isFullscreen()) {
    if (tg && typeof tg.exitFullscreen === 'function' && tg.isFullscreen) {
      try { tg.exitFullscreen(); } catch (_) {}
    }
    const exitFn = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
    if (exitFn) {
      try {
        const p = exitFn.call(document);
        if (p && p.catch) p.catch(() => {});
      } catch (_) {}
    }
    setTimeout(syncFullscreenUI, 120);
    return;
  }

  if (tg && typeof tg.requestFullscreen === 'function') {
    try { tg.requestFullscreen(); } catch (_) {}
  }
  const el = document.documentElement;
  const reqFn = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
  if (reqFn) {
    try {
      const p = reqFn === el.requestFullscreen
        ? reqFn.call(el, { navigationUI: 'hide' })
        : reqFn.call(el);
      if (p && p.then) {
        p.then(() => {
          try {
            if (screen.orientation && screen.orientation.lock) {
              screen.orientation.lock('landscape').catch(() => {});
            }
          } catch (_) {}
          resize();
          syncFullscreenUI();
        }).catch(() => {
          try { el.requestFullscreen(); } catch (_) {}
        });
      }
    } catch (_) {}
  } else {
    showToast(TEXTS.toasts.fsUnsupported);
  }
  setTimeout(syncFullscreenUI, 150);
}

if (btnFsMenu) btnFsMenu.onclick = toggleFullscreen;
if (btnFsHud) btnFsHud.onclick = toggleFullscreen;
document.addEventListener('fullscreenchange', () => { resize(); syncFullscreenUI(); });
document.addEventListener('webkitfullscreenchange', () => { resize(); syncFullscreenUI(); });
syncFullscreenUI();

// --- Secret No-Clip: 7 нажатий на @ultimaeblan (в меню или на стартовой табличке) ---
function syncNoclipUI() {
  btnNoclip.classList.toggle('hidden', !state.devUnlocked);
  btnNoclip.classList.toggle('noclip-on', state.noclip);
  if (state.noclip) {
    tDashEl.innerHTML = '▼<span>ВНИЗ</span>';
    tJumpEl.innerHTML = '▲<span>ВВЕРХ</span>';
  } else {
    tDashEl.innerHTML = '💨<span>РЫВОК</span>';
    tJumpEl.innerHTML = '🍃<span>ПРЫЖОК</span>';
  }
}

function toggleNoclip() {
  if (state.screen !== 'playing' || state.delivering) return;
  state.devUnlocked = true;
  state.noclip = !state.noclip;
  if (state.noclip) {
    state.usedNoclip = true;
    player.deadTimer = 0;
    player.vx = 0;
    player.vy = 0;
    playSfx('dew');
    showToast(TEXTS.toasts.noclipOn);
  } else {
    playSfx('jump');
    showToast(TEXTS.toasts.noclipOff);
  }
  haptic('medium');
  syncNoclipUI();
}

const SECRET_TAPS_NEEDED = 7;
let menuNickTaps = 0;
let lastMenuNickTs = 0;
const nickTrigger = document.getElementById('nickTrigger');
if (nickTrigger) {
  nickTrigger.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const now = performance.now();
    if (now - lastMenuNickTs > 4000) menuNickTaps = 0;
    lastMenuNickTs = now;
    menuNickTaps++;
    if (menuNickTaps >= SECRET_TAPS_NEEDED) {
      menuNickTaps = 0;
      state.devUnlocked = true;
      playSfx('dew');
      haptic('medium');
      syncNoclipUI();
      showToast(TEXTS.toasts.noclipUnlocked);
    }
  });
}

let signNickTaps = 0;
let lastSignNickTs = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (state.screen !== 'playing' || state.delivering) return;
  const pickupSign = state.signs.find(sg => sg.style === 'pickup');
  if (!pickupSign) return;
  const rect = canvas.getBoundingClientRect();
  const zoom = getCameraZoom();
  const wx = state.camX + (e.clientX - rect.left) / zoom;
  const wy = state.camY + (e.clientY - rect.top) / zoom;
  const bx = pickupSign.x - 37;
  const by = pickupSign.y - 36;
  const pad = 14;
  if (wx >= bx - pad && wx <= bx + 74 + pad && wy >= by - pad && wy <= by + 24 + pad) {
    const now = performance.now();
    if (now - lastSignNickTs > 4000) signNickTaps = 0;
    lastSignNickTs = now;
    signNickTaps++;
    if (signNickTaps >= SECRET_TAPS_NEEDED) {
      signNickTaps = 0;
      toggleNoclip();
    }
  }
});

btnNoclip.onclick = () => toggleNoclip();

// --- HUD ---
const hudEls = {
  dash: document.getElementById('hudDash'),
  pkg: document.getElementById('hudPkg'),
  mode: document.getElementById('hudModeLabel'),
  stars: document.getElementById('hudStars'),
  starsFull: document.querySelector('#hudStars .stars-full'),
  starsShortVal: document.querySelector('#hudStars .stars-short b'),
  food: document.getElementById('hudFood'),
  deaths: document.getElementById('hudDeaths'),
  primary: document.getElementById('hudPrimary'),
  secondary: document.getElementById('hudSecondary')
};
const hudCache = {
  canDash: null, pkg: '', mode: '', stars: null,
  primLabel: '', food: '', deaths: '', primary: '', secondary: ''
};
let starHitTimer = null;

function triggerStarHitAnim() {
  if (!hudEls.stars) return;
  hudEls.stars.classList.remove('star-hit');
  void hudEls.stars.offsetWidth;
  hudEls.stars.classList.add('star-hit');
  clearTimeout(starHitTimer);
  starHitTimer = setTimeout(() => {
    if (hudEls.stars) hudEls.stars.classList.remove('star-hit');
  }, 460);
}

function updateHud() {
  if (hudCache.canDash !== player.canDash) {
    hudCache.canDash = player.canDash;
    hudEls.dash.classList.toggle('cd', !player.canDash);
  }
  const pkgKey = state.mode === 'speedrun' ? (state.hasPackage ? '1' : '0') : 'h';
  if (hudCache.pkg !== pkgKey) {
    hudCache.pkg = pkgKey;
    hudEls.pkg.classList.toggle('hidden', pkgKey === 'h');
    hudEls.pkg.classList.toggle('cd', pkgKey === '0');
    hudEls.pkg.textContent = pkgKey === '1' ? TEXTS.hud.pkgCarry : TEXTS.hud.pkgNeed;
  }
  if (hudCache.stars !== state.deliveryStars && hudEls.stars) {
    hudCache.stars = state.deliveryStars;
    if (hudEls.starsFull) hudEls.starsFull.innerHTML = renderStarsHtml(state.deliveryStars);
    if (hudEls.starsShortVal) hudEls.starsShortVal.textContent = String(state.deliveryStars);
    hudEls.stars.classList.toggle('stars-zero', state.deliveryStars <= 0);
  }
  const foodStr = String(state.runFood);
  if (hudCache.food !== foodStr) {
    hudCache.food = foodStr;
    hudEls.food.lastElementChild.textContent = foodStr;
  }
  const deathsStr = String(state.runDeaths);
  if (hudCache.deaths !== deathsStr && hudEls.deaths) {
    hudCache.deaths = deathsStr;
    hudEls.deaths.lastElementChild.textContent = deathsStr;
  }
  let modeStr, primLabel, primVal, secVal;
  if (state.mode === 'speedrun') {
    const lvl = SPEEDRUN_LEVELS[state.levelIndex];
    const best = getBestTime(lvl.id);
    modeStr = `⏱️ ${lvl.name}`;
    const liveM = getMedalForTime(lvl, state.runTime);
    const mIcon = liveM === 'gold' ? '🥇 ' : liveM === 'silver' ? '🥈 ' : liveM === 'bronze' ? '🥉 ' : '📦 ';
    primLabel = mIcon;
    primVal = state.runTime.toFixed(2) + 'с';
    secVal = best !== undefined ? best.toFixed(2) + 'с' : '—';
  } else {
    modeStr = TEXTS.hud.infiniteLabel;
    primLabel = TEXTS.hud.distLabel;
    primVal = state.maxDist + ' м';
    secVal = getBestDist() + ' м';
  }
  if (hudCache.mode !== modeStr) {
    hudCache.mode = modeStr;
    hudEls.mode.textContent = modeStr;
  }
  if (hudCache.primLabel !== primLabel) {
    hudCache.primLabel = primLabel;
    hudEls.primary.firstChild.nodeValue = primLabel;
  }
  if (hudCache.primary !== primVal) {
    hudCache.primary = primVal;
    hudEls.primary.lastElementChild.textContent = primVal;
  }
  if (hudCache.secondary !== secVal) {
    hudCache.secondary = secVal;
    hudEls.secondary.lastElementChild.textContent = secVal;
  }
}

// --- Level Start & Finish ---
function showPlayUI() {
  syncBgm();
  syncNoclipUI();
  syncFullscreenUI();
  state.menuPaused = false;
  menuOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  winOverlay.classList.add('hidden');
  if (infEndOverlay) infEndOverlay.classList.add('hidden');
  closeReceiptPreview();
  hud.classList.remove('hidden');
  syncControlsVisibility();
  updateHud();
}

function startSpeedrun(idx) {
  resetKeys();
  state.noclip = false;
  state.usedNoclip = false;
  state.mode = 'speedrun';
  state.levelIndex = idx;
  state.screen = 'playing';
  state.runTime = 0;
  state.runFood = 0;
  state.runDeaths = 0;
  state.lastDeathReason = 'hazard';
  resetDeliveryRating();
  clearWorld();
  appendChunk(SPEEDRUN_LEVELS[idx].rows, false, SPEEDRUN_LEVELS[idx].signs || null);
  if (state.finish) {
    if (SPEEDRUN_LEVELS[idx].trollFinish) state.finish.trollEnabled = true;
    if (SPEEDRUN_LEVELS[idx].finishTrap) state.finish.finishTrapEnabled = true;
  }
  resetPlayer();
  state.camX = player.x - 160;
  state.camY = player.y - 120;
  showPlayUI();
}

function startInfinite() {
  resetKeys();
  state.noclip = false;
  state.usedNoclip = false;
  state.mode = 'infinite';
  state.screen = 'playing';
  state.runTime = 0;
  state.runFood = 0;
  state.runDeaths = 0;
  state.roomsPassed = 0;
  state.maxDist = 0;
  state.lastDeathReason = 'hazard';
  state.infBestDistPrev = getBestDist();
  state.infBestRoomsPrev = getBestRooms();
  resetDeliveryRating();
  clearWorld();
  appendChunk([
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '.......F....',
    '......###...',
    '..P.........',
    '############',
    '############',
    '############'
  ]);
  state.startX = state.spawn.x;
  for (let i = 0; i < 4; i++) {
    appendChunk(INFINITE_ROOMS[(Math.random() * INFINITE_ROOMS.length) | 0]);
  }
  resetPlayer();
  state.camX = player.x - 160;
  state.camY = player.y - 120;
  showPlayUI();
}

function restartRun() {
  if (state.mode === 'speedrun') startSpeedrun(state.levelIndex);
  else startInfinite();
}

function medalBadgeText(m) {
  if (m === 'gold') return TEXTS.medals.gold;
  if (m === 'silver') return TEXTS.medals.silver;
  if (m === 'bronze') return TEXTS.medals.bronze;
  return TEXTS.medals.none;
}

function medalPlainText(m) {
  if (m === 'gold') return 'Золото';
  if (m === 'silver') return 'Серебро';
  if (m === 'bronze') return 'Бронза';
  return 'Доставлено';
}

function finishLevel() {
  resetKeys();
  state.screen = 'win';
  controls.classList.add('hidden');
  const lvl = SPEEDRUN_LEVELS[state.levelIndex];
  const prev = getBestTime(lvl.id);
  const isNew = !state.usedNoclip && (prev === undefined || state.runTime < prev);
  if (isNew) {
    setBestTime(lvl.id, state.runTime);
  }

  let bonusFood = 0;
  if (!state.usedNoclip) {
    setBestStars(lvl.id, state.deliveryStars);
    if (state.deliveryStars >= DELIVERY_RATING.maxStars) {
      bonusFood = DELIVERY_RATING.perfectBonusFood;
      recordPerfectDelivery(bonusFood);
      if ((save.totalFood || 0) >= 30) tryUnlock('rich_fox');
    }
  }
  state.starBonusFood = bonusFood;

  const curMedal = state.usedNoclip ? 'none' : getMedalForTime(lvl, state.runTime);
  const medalEl = document.getElementById('winMedal');
  medalEl.className = 'win-medal ' + (curMedal || 'none');
  medalEl.textContent = state.usedNoclip ? TEXTS.medals.noclipBadge : medalBadgeText(curMedal);

  const medals = getLevelMedals(lvl);
  const nextHint = document.getElementById('winNextMedal');
  if (state.usedNoclip) {
    nextHint.textContent = TEXTS.medals.noclipHint;
  } else if (curMedal === 'gold') {
    nextHint.textContent = TEXTS.medals.goldPraise;
  } else if (curMedal === 'silver') {
    nextHint.textContent = `До 🥇 золота: нужно быстрее на ${(state.runTime - medals.gold).toFixed(2)}с (цель ≤ ${medals.gold.toFixed(1)}с)`;
  } else if (curMedal === 'bronze') {
    nextHint.textContent = `До 🥈 серебра: нужно быстрее на ${(state.runTime - medals.silver).toFixed(2)}с (цель ≤ ${medals.silver.toFixed(1)}с)`;
  } else {
    nextHint.textContent = `До 🥉 бронзы: нужно быстрее на ${(state.runTime - medals.bronze).toFixed(2)}с (цель ≤ ${medals.bronze.toFixed(1)}с)`;
  }

  const winStarsEl = document.getElementById('winStars');
  if (winStarsEl) winStarsEl.innerHTML = renderStarsHtml(state.deliveryStars);
  const winBonusEl = document.getElementById('winStarBonus');
  if (winBonusEl) {
    winBonusEl.classList.toggle('hidden', bonusFood <= 0);
    if (bonusFood > 0) winBonusEl.textContent = TEXTS.rating.perfectBonusLabel(bonusFood);
  }

  const modeBadge = isMobileMode() ? '📱' : '💻';
  const suffix = state.usedNoclip ? ' • 👻 Режим полёта' : (isNew ? ' • 🎉 Новый рекорд!' : '');
  const bestNow = getBestTime(lvl.id);
  document.getElementById('winSubtitle').textContent = `${modeBadge} ${lvl.name}${suffix}`;
  document.getElementById('winTime').textContent = state.runTime.toFixed(2) + 'с';
  document.getElementById('winBest').textContent = bestNow !== undefined ? bestNow.toFixed(2) + 'с' : '—';
  document.getElementById('winFood').textContent = bonusFood > 0
    ? `🍔 ${state.runFood} (+${bonusFood})`
    : `🍔 ${state.runFood}`;
  const wdEl = document.getElementById('winDeaths');
  if (wdEl) wdEl.textContent = '💀 ' + state.runDeaths;

  lastReceiptData = {
    mode: 'speedrun',
    levelName: lvl.name,
    time: state.runTime,
    bestTime: bestNow,
    medalText: medalPlainText(curMedal),
    isNewRecord: isNew,
    deaths: state.runDeaths,
    food: state.runFood,
    bonusFood,
    stars: state.deliveryStars,
    review: pickReview(state.deliveryStars),
    skinId: getSkin().id,
    usedNoclip: state.usedNoclip,
    isMobile: isMobileMode(),
    timestamp: Date.now()
  };

  if (!state.usedNoclip) {
    tryUnlock('first_delivery');
    if (state.runDeaths === 0) tryUnlock('no_death_run');
    let goldCount = 0;
    for (const lv of SPEEDRUN_LEVELS) {
      if (getMedalForTime(lv, getBestTime(lv.id)) === 'gold') goldCount++;
    }
    if (goldCount >= 1) tryUnlock('first_gold');
    if (goldCount >= 5) tryUnlock('five_golds');
  }
  const nextBtn = document.getElementById('btnWinNext');
  nextBtn.classList.toggle('hidden', state.levelIndex >= SPEEDRUN_LEVELS.length - 1);
  winOverlay.classList.remove('hidden');
}

function endInfiniteRun(reason = 'hazard') {
  resetKeys();
  state.screen = 'inf_end';
  controls.classList.add('hidden');
  closeReceiptPreview();

  const isCrushed = reason === 'crushed';
  const isNewDist = !state.usedNoclip && state.maxDist > state.infBestDistPrev;
  const bestDistNow = getBestDist();

  let bonusFood = 0;
  if (
    !state.usedNoclip &&
    !isCrushed &&
    state.deliveryStars >= DELIVERY_RATING.maxStars &&
    state.roomsPassed >= DELIVERY_RATING.minInfiniteRoomsForBonus
  ) {
    bonusFood = DELIVERY_RATING.perfectBonusFood;
    recordPerfectDelivery(bonusFood);
    if ((save.totalFood || 0) >= 30) tryUnlock('rich_fox');
  }
  state.starBonusFood = bonusFood;

  const titleEl = document.getElementById('infEndTitle');
  if (titleEl) {
    titleEl.textContent = isCrushed ? TEXTS.rating.shiftCrushedTitle : TEXTS.rating.shiftEndTitle;
  }
  const modeBadge = isMobileMode() ? '📱' : '💻';
  const suffix = state.usedNoclip
    ? ' • 👻 Режим полёта'
    : (isNewDist ? ' • 🎉 Новый рекорд!' : '');
  const reasonTag = isCrushed ? ` • ${TEXTS.rating.crushedFail}` : '';
  const subEl = document.getElementById('infEndSubtitle');
  if (subEl) subEl.textContent = `${modeBadge} Бесконечный лес${reasonTag}${suffix}`;

  const starsEl = document.getElementById('infEndStars');
  if (starsEl) starsEl.innerHTML = renderStarsHtml(state.deliveryStars);
  const bonusEl = document.getElementById('infEndStarBonus');
  if (bonusEl) {
    bonusEl.classList.toggle('hidden', bonusFood <= 0);
    if (bonusFood > 0) bonusEl.textContent = TEXTS.rating.perfectBonusLabel(bonusFood);
  }

  document.getElementById('infEndDist').textContent = `${state.maxDist} м`;
  document.getElementById('infEndRooms').textContent = String(state.roomsPassed);
  document.getElementById('infEndBest').textContent = `${bestDistNow} м`;
  document.getElementById('infEndFood').textContent = bonusFood > 0
    ? `🍔 ${state.runFood} (+${bonusFood})`
    : `🍔 ${state.runFood}`;

  lastReceiptData = {
    mode: 'infinite',
    dist: state.maxDist,
    rooms: state.roomsPassed,
    bestDist: bestDistNow,
    time: state.runTime,
    isNewRecord: isNewDist,
    deathReason: reason,
    food: state.runFood,
    bonusFood,
    stars: state.deliveryStars,
    review: pickReview(state.deliveryStars),
    skinId: getSkin().id,
    usedNoclip: state.usedNoclip,
    isMobile: isMobileMode(),
    timestamp: Date.now()
  };

  if (infEndOverlay) infEndOverlay.classList.remove('hidden');
}

// --- Menus ---
function renderLevels() {
  const el = document.getElementById('levelList');
  const bar = document.getElementById('medalBar');
  el.innerHTML = '';
  let golds = 0, silvers = 0, bronzes = 0;
  SPEEDRUN_LEVELS.forEach((lvl, idx) => {
    const best = getBestTime(lvl.id);
    const m = getMedalForTime(lvl, best);
    if (m === 'gold') golds++;
    else if (m === 'silver') silvers++;
    else if (m === 'bronze') bronzes++;
    const lm = getLevelMedals(lvl);
    const mEmoji = m === 'gold' ? '🥇' : m === 'silver' ? '🥈' : m === 'bronze' ? '🥉' : '⏱️';
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-title">${lvl.name}</div>
      <div class="card-sub">${lvl.desc}</div>
      <div class="card-medals">🥇${lm.gold}с • 🥈${lm.silver}с • 🥉${lm.bronze}с</div>
      <div class="card-foot">${mEmoji} ${best !== undefined ? best.toFixed(2) + 'с' : 'Не пройден'}</div>
    `;
    card.onclick = () => startSpeedrun(idx);
    el.appendChild(card);
  });
  if (bar) {
    const modeTag = isMobileMode() ? '📱 Моб. (+30% медали)' : '💻 ПК';
    bar.innerHTML = `<span>📦 ultimaeblan • ${modeTag}</span><span>🥇 ${golds}/${SPEEDRUN_LEVELS.length} • 🥈 ${silvers} • 🥉 ${bronzes}</span>`;
  }
}

function renderSkins() {
  const el = document.getElementById('skinList');
  el.innerHTML = '';
  SKINS.forEach(sk => {
    const unlocked = save.unlockedSkins.includes(sk.id);
    const selected = save.skin === sk.id;
    const card = document.createElement('div');
    card.className = 'card skin-card' + (selected ? ' selected' : '') + (!unlocked ? ' locked' : '');
    card.innerHTML = `
      <canvas class="skin-preview" width="64" height="54" data-skin="${sk.id}"></canvas>
      <div class="skin-meta">
        <div class="card-title">${sk.name}</div>
        <div class="card-sub">${sk.desc}</div>
        <div class="card-foot">${selected ? '✅ Выбран' : unlocked ? 'Надеть' : `🔒 ${sk.cost} 🍔`}</div>
      </div>
    `;
    card.onclick = () => {
      if (unlocked) {
        save.skin = sk.id;
        persist();
        haptic('light');
        renderSkins();
      } else if (save.orders >= sk.cost) {
        save.orders -= sk.cost;
        save.unlockedSkins.push(sk.id);
        save.skin = sk.id;
        persist();
        playSfx('collect');
        haptic('success');
        document.getElementById('menuOrders').textContent = save.orders;
        tryUnlock('first_skin');
        renderSkins();
      } else {
        haptic('error');
      }
    };
    el.appendChild(card);
  });
}

function renderAchievements() {
  const list = document.getElementById('achList');
  const bar = document.getElementById('achBar');
  if (!list) return;
  const unlockedSet = new Set(save.achievements || []);
  list.innerHTML = '';
  ACHIEVEMENTS.forEach(a => {
    const ok = unlockedSet.has(a.id);
    const card = document.createElement('div');
    card.className = 'ach-card' + (ok ? ' unlocked' : '');
    card.innerHTML = `
      <div class="ach-icon">${a.icon}</div>
      <div class="ach-meta">
        <div class="ach-title">${a.title}</div>
        <div class="ach-desc">${a.desc}</div>
        <div class="ach-status">${ok ? '✅ Открыто' : '🔒 Закрыто'}</div>
      </div>
    `;
    list.appendChild(card);
  });
  if (bar) {
    bar.innerHTML = `<span>🏆 Достижения: ${unlockedSet.size} / ${ACHIEVEMENTS.length}</span><span>★5 доставок: ${save.perfectDeliveries || 0} • 💀 ${save.totalDeaths || 0}</span>`;
  }
}

function syncMenuStats() {
  document.getElementById('menuOrders').textContent = save.orders;
  const md = document.getElementById('menuDeaths');
  if (md) md.textContent = save.totalDeaths || 0;
  const tag = isMobileMode() ? '📱' : '💻';
  document.getElementById('infBestSub').textContent = `${tag} Рекорд: ${getBestDist()} м • ${getBestRooms()} комнат`;
  document.getElementById('skinCurrentSub').textContent = getSkin().name;
  const achSub = document.getElementById('achSummarySub');
  if (achSub) achSub.textContent = `Открыто: ${(save.achievements || []).length} / ${ACHIEVEMENTS.length} • 💀 ${save.totalDeaths || 0}`;
}

function showMenu(sub = 'main') {
  resetKeys();
  state.menuPaused = false;
  state.screen = 'menu';
  hud.classList.add('hidden');
  controls.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  winOverlay.classList.add('hidden');
  if (infEndOverlay) infEndOverlay.classList.add('hidden');
  closeReceiptPreview();
  menuOverlay.classList.remove('hidden');

  syncMenuStats();

  ['viewMain','viewLevels','viewSkins','viewAchievements','viewHelp','viewAudio'].forEach(id => document.getElementById(id).classList.add('hidden'));
  if (sub === 'main') document.getElementById('viewMain').classList.remove('hidden');
  if (sub === 'levels') { renderLevels(); document.getElementById('viewLevels').classList.remove('hidden'); }
  if (sub === 'skins') { renderSkins(); document.getElementById('viewSkins').classList.remove('hidden'); }
  if (sub === 'achievements') { renderAchievements(); document.getElementById('viewAchievements').classList.remove('hidden'); }
  if (sub === 'help') document.getElementById('viewHelp').classList.remove('hidden');
  if (sub === 'audio') { syncToggles(); document.getElementById('viewAudio').classList.remove('hidden'); }
}

document.getElementById('goSpeedrun').onclick = () => showMenu('levels');
document.getElementById('goInfinite').onclick = () => startInfinite();
document.getElementById('goSkins').onclick = () => showMenu('skins');
document.getElementById('goHelp').onclick = () => showMenu('help');
document.getElementById('goAchievements').onclick = () => showMenu('achievements');
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => showMenu('main'));

document.getElementById('btnPause').onclick = () => togglePause();
document.getElementById('btnPauseResume').onclick = () => closePause();
document.getElementById('btnPauseRestart').onclick = () => { closePause(); restartRun(); };
document.getElementById('btnPauseMenu').onclick = () => showMenu('main');
document.getElementById('btnPauseSound').onclick = () => {
  const anyAudio = (save.musicOn && save.musicVol > 0.001) || (save.sfxOn && save.sfxVol > 0.001);
  save.musicOn = !anyAudio;
  save.sfxOn = !anyAudio;
  if (!anyAudio) {
    if (save.musicVol <= 0.01) save.musicVol = 0.89;
    if (save.sfxVol <= 0.01) save.sfxVol = 0.85;
  }
  persist();
  syncToggles();
  syncBgm();
  syncPauseUI();
};
document.getElementById('btnPauseHaptic').onclick = () => {
  save.haptic = !save.haptic;
  persist();
  syncToggles();
  syncPauseUI();
  haptic('light');
};
document.getElementById('btnRestart').onclick = () => restartRun();
document.getElementById('btnWinMenu').onclick = () => showMenu('main');
document.getElementById('btnWinRetry').onclick = () => startSpeedrun(state.levelIndex);
document.getElementById('btnWinNext').onclick = () => startSpeedrun(Math.min(SPEEDRUN_LEVELS.length - 1, state.levelIndex + 1));

const btnWinReceipt = document.getElementById('btnWinReceipt');
if (btnWinReceipt) btnWinReceipt.onclick = openReceipt;
const btnInfReceipt = document.getElementById('btnInfReceipt');
if (btnInfReceipt) btnInfReceipt.onclick = openReceipt;
const btnInfRetry = document.getElementById('btnInfRetry');
if (btnInfRetry) btnInfRetry.onclick = () => startInfinite();
const btnInfMenu = document.getElementById('btnInfMenu');
if (btnInfMenu) btnInfMenu.onclick = () => showMenu('main');
const btnReceiptDownload = document.getElementById('btnReceiptDownload');
if (btnReceiptDownload) {
  btnReceiptDownload.onclick = () => {
    if (pendingReceiptDownload && pendingReceiptDownload.blob) {
      downloadReceiptBlob(pendingReceiptDownload.blob, pendingReceiptDownload.filename);
      showToast(TEXTS.rating.receiptDownloaded);
      haptic('light');
    } else {
      openReceipt();
    }
  };
}
const btnReceiptClose = document.getElementById('btnReceiptClose');
if (btnReceiptClose) btnReceiptClose.onclick = closeReceiptPreview;
if (receiptOverlay) {
  receiptOverlay.addEventListener('click', (e) => {
    if (e.target === receiptOverlay) closeReceiptPreview();
  });
}

// --- Audio & Mode Toggles ---
const btnSound = document.getElementById('btnSound');
const btnHaptic = document.getElementById('btnHaptic');
const btnSeason = document.getElementById('btnSeason');
const btnDiffMode = document.getElementById('btnDiffMode');
const btnMusicToggle = document.getElementById('btnMusicToggle');
const btnSfxToggle = document.getElementById('btnSfxToggle');
const rngMusic = document.getElementById('rngMusic');
const rngSfx = document.getElementById('rngSfx');
const lblMusicPct = document.getElementById('lblMusicPct');
const lblSfxPct = document.getElementById('lblSfxPct');
const btnTrackPrev = document.getElementById('btnTrackPrev');
const btnTrackNext = document.getElementById('btnTrackNext');
const lblTrackCounter = document.getElementById('lblTrackCounter');
const lblTrackName = document.getElementById('lblTrackName');

function syncTrackUI() {
  const total = BGM_TRACKS.length;
  const cur = BGM_TRACKS[save.trackIdx] || BGM_TRACKS[0];
  lblTrackCounter.textContent = `Трек ${save.trackIdx + 1} / ${total}`;
  lblTrackName.textContent = cur ? cur.name : '—';
  const single = total <= 1;
  btnTrackPrev.disabled = single;
  btnTrackNext.disabled = single;
}
onTrackChange(syncTrackUI);

function syncToggles() {
  syncTrackUI();
  const anyAudio = (save.musicOn && save.musicVol > 0.001) || (save.sfxOn && save.sfxVol > 0.001);
  btnSound.classList.toggle('off', !anyAudio);
  btnSound.textContent = anyAudio ? '🔊 Звук' : '🔇 Звук';
  btnHaptic.classList.toggle('off', !save.haptic);
  btnHaptic.textContent = save.haptic ? '📳 Вибро' : '📴 Вибро';
  if (btnSeason) {
    const win = isWinterMode();
    btnSeason.textContent = win ? '❄️ Зима' : '🍂 Осень';
    btnSeason.classList.toggle('winter-on', win);
  }
  if (btnDiffMode) {
    const mob = isMobileMode();
    btnDiffMode.textContent = mob ? '📱 Моб.' : '💻 ПК';
    btnDiffMode.title = mob ? TEXTS.toasts.modeMobile : TEXTS.toasts.modePc;
  }

  const mPct = Math.round(save.musicVol * 100);
  const sPct = Math.round(save.sfxVol * 100);
  btnMusicToggle.classList.toggle('off', !save.musicOn || mPct === 0);
  btnMusicToggle.textContent = (save.musicOn && mPct > 0) ? '🎵 Музыка' : '🔇 Музыка';
  btnSfxToggle.classList.toggle('off', !save.sfxOn || sPct === 0);
  btnSfxToggle.textContent = (save.sfxOn && sPct > 0) ? '🔊 Эффекты' : '🔇 Эффекты';
  rngMusic.value = mPct;
  rngSfx.value = sPct;
  lblMusicPct.textContent = mPct + '%';
  lblSfxPct.textContent = sPct + '%';
}

btnSound.onclick = () => {
  const isAudioOpen = !document.getElementById('viewAudio').classList.contains('hidden');
  showMenu(isAudioOpen ? 'main' : 'audio');
};
btnHaptic.onclick = () => { save.haptic = !save.haptic; persist(); syncToggles(); haptic('light'); };

if (btnSeason) {
  btnSeason.onclick = () => {
    save.season = isWinterMode() ? 'autumn' : 'winter';
    persist();
    syncToggles();
    haptic('light');
    showToast(isWinterMode() ? TEXTS.toasts.seasonWinter : TEXTS.toasts.seasonAutumn);
  };
}

if (btnDiffMode) {
  btnDiffMode.onclick = () => {
    const nextMob = !isMobileMode();
    save.difficultyMode = nextMob ? 'mobile' : 'pc';
    persist();
    syncToggles();
    syncMenuStats();
    syncControlsVisibility();
    if (!document.getElementById('viewLevels').classList.contains('hidden')) renderLevels();
    haptic('light');
    showToast(nextMob ? TEXTS.toasts.modeMobile : TEXTS.toasts.modePc);
  };
}

btnMusicToggle.onclick = () => {
  save.musicOn = !save.musicOn;
  if (save.musicOn && save.musicVol <= 0.01) save.musicVol = 0.89;
  persist(); syncToggles(); syncBgm();
};
btnSfxToggle.onclick = () => {
  save.sfxOn = !save.sfxOn;
  if (save.sfxOn && save.sfxVol <= 0.01) save.sfxVol = 0.85;
  persist(); syncToggles();
  if (save.sfxOn) playSfx('collect');
};
rngMusic.addEventListener('input', () => {
  save.musicVol = Number(rngMusic.value) / 100;
  save.musicOn = save.musicVol > 0;
  persist(); syncToggles(); syncBgm();
});
rngSfx.addEventListener('input', () => {
  save.sfxVol = Number(rngSfx.value) / 100;
  save.sfxOn = save.sfxVol > 0;
  persist(); syncToggles();
});
rngSfx.addEventListener('change', () => {
  if (save.sfxOn && save.sfxVol > 0) playSfx('collect');
});
btnTrackPrev.onclick = () => { unlockAudio(); setTrack(save.trackIdx - 1, true); haptic('light'); };
btnTrackNext.onclick = () => { unlockAudio(); setTrack(save.trackIdx + 1, true); haptic('light'); };
syncToggles();

// --- Keyboard Controls (с защитой от читерства в моб. режиме) ---
const GAME_KEY_CODES = new Set([
  'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowDown', 'KeyS',
  'Space', 'ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight', 'KeyX', 'KeyK'
]);

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape' && receiptOverlay && !receiptOverlay.classList.contains('hidden')) {
    closeReceiptPreview();
    return;
  }
  if (GAME_KEY_CODES.has(e.code) && isMobileMode()) {
    e.preventDefault();
    resetKeys();
    save.difficultyMode = 'pc';
    persist();
    syncToggles();
    syncMenuStats();
    syncControlsVisibility();
    if (!document.getElementById('viewLevels').classList.contains('hidden')) renderLevels();
    if (state.screen === 'playing') {
      restartRun();
    }
    showToast(TEXTS.toasts.cheatBan);
    return;
  }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.left = true; }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.right = true; }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = true;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { keys.jump = true; keys.jumpJust = true; }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX' || e.code === 'KeyK') {
    keys.dashJust = true;
    keys.boost = true;
  }
  if (e.code === 'KeyF') toggleFullscreen();
  if (e.code === 'KeyR' && state.screen === 'playing') restartRun();
  if ((e.code === 'Escape' || e.code === 'KeyP') && state.screen === 'playing') togglePause();
});

window.addEventListener('keyup', (e) => {
  if (isMobileMode() && GAME_KEY_CODES.has(e.code)) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.jump = false;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX' || e.code === 'KeyK') keys.boost = false;
});

window.addEventListener('blur', resetKeys);
document.addEventListener('visibilitychange', () => { if (document.hidden) resetKeys(); syncBgm(); });

// --- Multi-Touch Controls ---
const dpad = document.getElementById('dpad');
const btnLeft = document.getElementById('tLeft');
const btnRight = document.getElementById('tRight');
let dpadPointerId = null;

function updateDpadFromX(clientX, isFreshTap = false) {
  const rect = dpad.getBoundingClientRect();
  const mid = rect.left + rect.width / 2;
  const goLeft = clientX < mid;
  const changed = (goLeft && !keys.left) || (!goLeft && !keys.right);
  keys.left = goLeft;
  keys.right = !goLeft;
  btnLeft.classList.toggle('active', goLeft);
  btnRight.classList.toggle('active', !goLeft);
}

function releaseDpad(e) {
  if (dpadPointerId !== null && e.pointerId !== dpadPointerId) return;
  dpadPointerId = null;
  keys.left = false;
  keys.right = false;
  btnLeft.classList.remove('active');
  btnRight.classList.remove('active');
}

dpad.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  dpadPointerId = e.pointerId;
  try { dpad.setPointerCapture(e.pointerId); } catch (_) {}
  updateDpadFromX(e.clientX, true);
});
dpad.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dpadPointerId) return;
  e.preventDefault();
  updateDpadFromX(e.clientX);
});
dpad.addEventListener('pointerup', releaseDpad);
dpad.addEventListener('pointercancel', releaseDpad);

function bindTouch(id, onDown, onUp) {
  const el = document.getElementById(id);
  let activePid = null;
  const down = (e) => {
    e.preventDefault();
    activePid = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    el.classList.add('active');
    onDown();
  };
  const up = (e) => {
    if (activePid !== null && e.pointerId !== activePid) return;
    e.preventDefault();
    activePid = null;
    el.classList.remove('active');
    if (onUp) onUp();
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
bindTouch('tJump', () => { keys.jump = true; keys.jumpJust = true; }, () => { keys.jump = false; });
bindTouch('tDash', () => { keys.dashJust = true; keys.dashHold = true; }, () => { keys.dashHold = false; });

// --- Main Loop with Fixed-Timestep Physics Accumulator (120Hz) ---
const physicsHooks = {
  onToast: showToast,
  onWin: finishLevel,
  onNoclipSync: syncNoclipUI,
  onRestartInfinite: startInfinite,
  onInfiniteEnd: endInfiniteRun,
  onStarLoss: () => {
    triggerStarHitAnim();
    updateHud();
  },
  onDeath: (reason) => {
    tryUnlock('first_death');
    if (reason === 'poison') tryUnlock('poison_food');
    if ((save.totalDeaths || 0) >= 10) tryUnlock('deaths_10');
    if ((save.totalDeaths || 0) >= 50) tryUnlock('deaths_50');
  },
  onBreakWall: () => tryUnlock('wall_breaker'),
  onFoodCollect: () => {
    if ((save.totalFood || 0) >= 30) tryUnlock('rich_fox');
  },
  onInfiniteDist: (dist) => {
    if (dist >= 100) tryUnlock('inf_100');
  }
};

let lastTs = performance.now();
let accumulator = 0;

function loop(ts) {
  const frameDt = Math.min(MAX_FRAME_DT, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  state.paused = state.menuPaused || (window.innerHeight > window.innerWidth);

  accumulator += frameDt;
  let steps = 0;
  while (accumulator >= FIXED_DT && steps < 8) {
    stepPhysics(FIXED_DT, physicsHooks);
    accumulator -= FIXED_DT;
    steps++;
  }
  if (steps === 8) accumulator = 0;

  if (state.screen === 'playing') updateHud();
  if (state.screen === 'menu' && !document.getElementById('viewSkins').classList.contains('hidden')) {
    renderSkinPreviews(state.time);
  }
  renderFrame(ctx);
  requestAnimationFrame(loop);
}

const testParam = new URLSearchParams(window.location.search).get('test');
if (testParam) {
  const testIdx = SPEEDRUN_LEVELS.findIndex(l => l.id === testParam);
  if (testIdx >= 0) startSpeedrun(testIdx);
  else showMenu('main');
} else {
  showMenu('main');
}
requestAnimationFrame(loop);
