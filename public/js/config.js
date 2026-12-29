// Основные настройки игры, баланс ПК/Телефон, скины и плейлист

export const ASSET_V = '9.5';
export const STORE_KEY = 'forest_delivery_v3';

export const T = 36;
export const LOOK_AHEAD_PX = 95;
export const SPRITE_BOOST = 1.15;

// Фиксированный шаг физики (120 тиков/сек) — одинаковые прыжки на 60Hz, 90Hz и 120Hz экранах
export const FIXED_DT = 1 / 120;
export const MAX_FRAME_DT = 0.05;

export const ALLOWED_HOSTS = [
  'dmVsb3YuY3RybGZyZWUuaG9zdA==',
  'bG9jYWxob3N0',
  'MTI3LjAuMC4x',
  'dmVsb3Z4LmdpdGh1Yi5pbw=='
].map(s => atob(s));

export function assetUrl(url) {
  if (!url) return url;
  return url + (url.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(ASSET_V);
}

export const IS_TOUCH_DEVICE = !!(
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
  ('ontouchstart' in window) ||
  (navigator.maxTouchPoints > 0)
);

export const BALANCE_MOBILE = {
  zoom: 1.18,
  coyote: 0.18,
  jumpBuf: 0.18,
  logTimer: 0.85,
  sawSpeedMul: 0.75,
  ambushPopSpeed: 4.2,
  fallShake: 0.10,
  fallGrav: 880,
  fallMaxV: 430,
  hazardPad: 3,
  medalMul: 1.30
};

export const BALANCE_PC = {
  zoom: 1.4,
  coyote: 0.11,
  jumpBuf: 0.12,
  logTimer: 0.55,
  sawSpeedMul: 1.0,
  ambushPopSpeed: 6.5,
  fallShake: 0.05,
  fallGrav: 1180,
  fallMaxV: 540,
  hazardPad: 0,
  medalMul: 1.0
};

// Настройки рейтинга доставки (5★) за аккуратность
// Реальные скорости в physics.js: GRAV = 1280, JUMP_V = -445, гриб = -595, кап падения = 620,
// макс. бег = 245 (лёд 295), воллджамп vx = 281.75 (лёд 339.25), рывок DASH_SPEED = 520.
export const DELIVERY_RATING = {
  maxStars: 5,
  hardFallVy: 605,              // выше обычного прыжка (445) и прыжка с гриба (595); срабатывает на падении с 2+ тайлов прыжком / 4+ шагом (до капа 620)
  dashWallMinVx: 420,           // выше бега (245/295) и воллджампа (282/339), ниже скорости рывка (520)
  damageCooldown: 1.0,          // защитный кулдаун (сек) после потери звезды
  shakeDuration: 0.16,          // короткая тряска экрана при растряске заказа (сек)
  perfectBonusFood: 2,          // бонус еды (🍔) за 5★ без No-Clip
  minInfiniteRoomsForBonus: 1,  // минимум пройденных комнат в бесконечном режиме для бонуса 5★
  failOnZeroStarsInfinite: false,
  failOnZeroStarsSpeedrun: false
};

export const SKINS = [
  { id: 'fox',   name: 'Осенний лис',   desc: 'Классический рыжий курьер',        cost: 0,  asset: './assets/fox_courier', scaleMul: 1.0,  trail: ['#f39c38','#e06326','#ffd166'] },
  { id: 'ember', name: 'Огненный дух',  desc: 'Пылающий лис с кожаным рюкзаком',  cost: 15, asset: './assets/fox_ember',   scaleMul: 1.0,  trail: ['#ff6b35','#ffba08','#fff3b0'] },
  { id: 'snow',  name: 'Снежный песец', desc: 'В красном шарфе и зимней шапке',   cost: 30, asset: './assets/fox_snow',    scaleMul: 1.0,  trail: ['#e2f1ff','#a8d5f7','#ffffff'] },
  { id: 'moss',  name: 'Лесной мох',    desc: 'Хранитель в плаще с грибами',      cost: 50, asset: './assets/fox_moss',    scaleMul: 1.18, trail: ['#8ac926','#b5e48c','#52b788'] }
];

export const BGM_TRACKS = [
  { name: 'Midnight Console Ritual', src: './assets/bgm.mp3', type: 'audio' },
  { name: '❄️ Зимняя шкатулка (Synth)', src: null, type: 'synth' }
  // Чтобы добавить новые .mp3 треки, закинь файл в public/assets/ и допиши:
  // { name: 'Новый трек', src: './assets/track2.mp3', type: 'audio' },
];

export const ACHIEVEMENTS = [
  { id: 'first_delivery', icon: '📦', title: 'Первый заказ',    desc: 'Доставь первый заказ в спидране' },
  { id: 'first_death',    icon: '💀', title: 'Боевое крещение', desc: 'Погибни первый раз на трассе' },
  { id: 'poison_food',    icon: '💣', title: 'Сладкая ловушка', desc: 'Подорвись на отравленной еде' },
  { id: 'deaths_10',      icon: '🔥', title: 'Горит, но едет',  desc: 'Погибни 10 раз суммарно' },
  { id: 'deaths_50',      icon: '☠️', title: 'Железные нервы',  desc: 'Погибни 50 раз суммарно' },
  { id: 'no_death_run',   icon: '🦊', title: 'Чистый курьер',   desc: 'Пройди трассу спидрана без смертей' },
  { id: 'first_gold',     icon: '🥇', title: 'Золотой экспресс',desc: 'Забери первую золотую медаль' },
  { id: 'five_golds',     icon: '⭐', title: 'Мастер скорости', desc: 'Собери 5 золотых медалей' },
  { id: 'wall_breaker',   icon: '🧱', title: 'Напролом',        desc: 'Пробей хрупкую стену рывком' },
  { id: 'inf_100',        icon: '🌲', title: 'В глубь леса',    desc: 'Пробеги 100 м в Бесконечном лесу' },
  { id: 'first_skin',     icon: '🎨', title: 'Стильный лис',    desc: 'Разблокируй любой скин в магазине' },
  { id: 'rich_fox',       icon: '🍔', title: 'Сытый курьер',    desc: 'Собери 30 бургеров за всё время' }
];
