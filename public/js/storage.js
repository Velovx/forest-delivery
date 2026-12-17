// Сохранение прогресса и раздельные рекорды для ПК и Телефона
import {
  STORE_KEY, SKINS, BGM_TRACKS, IS_TOUCH_DEVICE,
  BALANCE_MOBILE, BALANCE_PC, ACHIEVEMENTS
} from './config.js';

const defaultSave = {
  orders: 0,
  sound: true,
  musicOn: true,
  sfxOn: true,
  musicVol: 0.89,
  sfxVol: 0.85,
  trackIdx: 0,
  volV55: true,
  haptic: true,
  season: 'winter', // 'winter' | 'autumn'
  difficultyMode: 'auto', // 'auto' | 'mobile' | 'pc'
  skin: 'fox',
  unlockedSkins: ['fox'],
  totalDeaths: 0,
  totalFood: 0,
  achievements: [],
  // Раздельные рекорды под каждую платформу
  bestTimesPc: {},
  bestTimesMobile: {},
  bestDistPc: 0,
  bestDistMobile: 0,
  bestRoomsPc: 0,
  bestRoomsMobile: 0,
  recordsV8Migrated: false
};

export const save = Object.assign({}, defaultSave);

try {
  const raw = localStorage.getItem(STORE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    Object.assign(save, defaultSave, parsed);
    if (parsed.musicOn === undefined && parsed.sound === false) save.musicOn = false;
    if (parsed.sfxOn === undefined && parsed.sound === false) save.sfxOn = false;
    if (!parsed.volV55) {
      if (parsed.musicVol === undefined || Math.abs(parsed.musicVol - 0.36) < 0.005) {
        save.musicVol = 0.89;
      }
      save.volV55 = true;
    }
    // Аккуратная одноразовая миграция старых общих рекордов v7 в текущий профиль устройства
    if (!parsed.recordsV8Migrated) {
      const targetMobile = save.difficultyMode === 'mobile' || (save.difficultyMode === 'auto' && IS_TOUCH_DEVICE);
      if (parsed.bestTimes && typeof parsed.bestTimes === 'object') {
        if (targetMobile) save.bestTimesMobile = Object.assign({}, parsed.bestTimes, save.bestTimesMobile);
        else save.bestTimesPc = Object.assign({}, parsed.bestTimes, save.bestTimesPc);
      }
      if (typeof parsed.bestDist === 'number' && parsed.bestDist > 0) {
        if (targetMobile) save.bestDistMobile = Math.max(save.bestDistMobile, parsed.bestDist);
        else save.bestDistPc = Math.max(save.bestDistPc, parsed.bestDist);
      }
      if (typeof parsed.bestRooms === 'number' && parsed.bestRooms > 0) {
        if (targetMobile) save.bestRoomsMobile = Math.max(save.bestRoomsMobile, parsed.bestRooms);
        else save.bestRoomsPc = Math.max(save.bestRoomsPc, parsed.bestRooms);
      }
      save.recordsV8Migrated = true;
    }
  } else {
    save.recordsV8Migrated = true;
  }
} catch (_) {}

save.trackIdx = ((Number(save.trackIdx) || 0) % BGM_TRACKS.length + BGM_TRACKS.length) % BGM_TRACKS.length;

export function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch (_) {}
}

export function getSkin() {
  return SKINS.find(s => s.id === save.skin) || SKINS[0];
}

export function isWinterMode() {
  return save.season !== 'autumn';
}

export function isMobileMode() {
  if (save.difficultyMode === 'mobile') return true;
  if (save.difficultyMode === 'pc') return false;
  return IS_TOUCH_DEVICE;
}

export function getBalance() {
  return isMobileMode() ? BALANCE_MOBILE : BALANCE_PC;
}

export function getCameraZoom() {
  return getBalance().zoom;
}

export function getLevelMedals(lvl) {
  if (!lvl || !lvl.medals) return null;
  const mul = getBalance().medalMul;
  return {
    gold: Math.round(lvl.medals.gold * mul * 10) / 10,
    silver: Math.round(lvl.medals.silver * mul * 10) / 10,
    bronze: Math.round(lvl.medals.bronze * mul * 10) / 10
  };
}

export function getMedalForTime(lvl, t) {
  const m = getLevelMedals(lvl);
  if (t === undefined || t === null || !m) return null;
  if (t <= m.gold) return 'gold';
  if (t <= m.silver) return 'silver';
  if (t <= m.bronze) return 'bronze';
  return 'none';
}

// Раздельные геттеры/сеттеры рекордов (ПК и Телефон никогда не смешиваются)
export function getBestTimesMap() {
  return isMobileMode() ? save.bestTimesMobile : save.bestTimesPc;
}

export function getBestTime(lvlId) {
  return getBestTimesMap()[lvlId];
}

export function setBestTime(lvlId, t) {
  getBestTimesMap()[lvlId] = t;
  persist();
}

export function getBestDist() {
  return isMobileMode() ? save.bestDistMobile : save.bestDistPc;
}

export function setBestDist(val) {
  if (isMobileMode()) save.bestDistMobile = val;
  else save.bestDistPc = val;
  persist();
}

export function getBestRooms() {
  return isMobileMode() ? save.bestRoomsMobile : save.bestRoomsPc;
}

export function setBestRooms(val) {
  if (isMobileMode()) save.bestRoomsMobile = val;
  else save.bestRoomsPc = val;
  persist();
}

export function unlockAchievement(id) {
  if (!Array.isArray(save.achievements)) save.achievements = [];
  if (save.achievements.includes(id)) return null;
  const ach = ACHIEVEMENTS.find(a => a.id === id);
  if (!ach) return null;
  save.achievements.push(id);
  persist();
  return ach;
}
