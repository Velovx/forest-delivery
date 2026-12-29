// Аудиосистема: фоновый плейлист (MP3 + встроенный зимний Synth), процедурные SFX и виброотклик
import { BGM_TRACKS, assetUrl } from './config.js';
import { save, persist } from './storage.js';

export const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

export function haptic(type) {
  if (!save.haptic) return;
  try {
    if (tg && tg.HapticFeedback) {
      if (type === 'error' || type === 'success' || type === 'warning') {
        tg.HapticFeedback.notificationOccurred(type);
      } else {
        tg.HapticFeedback.impactOccurred(type);
      }
    } else if (navigator.vibrate) {
      navigator.vibrate(type === 'error' ? [35, 30, 35] : type === 'warning' ? [20, 25, 20] : type === 'medium' ? 22 : 10);
    }
  } catch (_) {}
}

let audioCtx = null;
function ensureAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

const bgm = new Audio();
bgm.preload = 'auto';
bgm.setAttribute('playsinline', '');
bgm.loop = false;

let bgmUnlocked = false;
let trackChangeCb = null;

export function onTrackChange(cb) {
  trackChangeCb = cb;
}

function getCurrentTrack() {
  return BGM_TRACKS[save.trackIdx] || BGM_TRACKS[0];
}

// --- Built-in Cozy Winter Music-Box Synth (zero extra file weight!) ---
let synthTimer = null;
let synthStep = 0;
// Soft winter minor-9th / major-7th arpeggio (Hz)
const WINTER_MELODY = [
  523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 493.88,
  440.00, 523.25, 659.25, 783.99, 659.25, 523.25, 493.88, 392.00,
  349.23, 440.00, 523.25, 659.25, 523.25, 440.00, 392.00, 329.63,
  392.00, 493.88, 587.33, 783.99, 587.33, 493.88, 440.00, 392.00
];
const WINTER_BASS = [130.81, 110.00, 87.31, 98.00];

function playSynthNote() {
  const vol = Math.max(0, Math.min(1, save.musicVol));
  if (!save.musicOn || vol <= 0.001 || document.hidden || getCurrentTrack().type !== 'synth') {
    stopSynth();
    return;
  }
  try {
    const ctx = ensureAudioCtx();
    const now = ctx.currentTime;
    const freq = WINTER_MELODY[synthStep % WINTER_MELODY.length];

    // Bell / celesta voice
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055 * vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.56);

    // Warm pad bass every 8 steps
    if (synthStep % 8 === 0) {
      const bFreq = WINTER_BASS[Math.floor(synthStep / 8) % WINTER_BASS.length];
      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      bOsc.type = 'triangle';
      bOsc.frequency.setValueAtTime(bFreq, now);
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.05 * vol, now + 0.12);
      bGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.1);
      bOsc.connect(bGain);
      bGain.connect(ctx.destination);
      bOsc.start(now);
      bOsc.stop(now + 2.15);
    }
    synthStep++;
  } catch (_) {}
}

function startSynth() {
  if (synthTimer !== null) return;
  playSynthNote();
  synthTimer = setInterval(playSynthNote, 280);
}

function stopSynth() {
  if (synthTimer !== null) {
    clearInterval(synthTimer);
    synthTimer = null;
  }
}

const UNLOCK_EVENTS = ['click', 'touchend', 'pointerdown', 'keydown'];
function removeUnlockListeners() {
  UNLOCK_EVENTS.forEach(ev => window.removeEventListener(ev, unlockAudio, true));
}

// Initialize initial audio src if MP3 track
if (getCurrentTrack().type !== 'synth' && getCurrentTrack().src) {
  bgm.src = assetUrl(getCurrentTrack().src);
}
bgm.volume = Math.max(0, Math.min(1, save.musicVol));

export function syncBgm() {
  const vol = Math.max(0, Math.min(1, save.musicVol));
  const tr = getCurrentTrack();
  bgm.volume = vol;

  if (!save.musicOn || vol <= 0.001 || document.hidden) {
    bgm.pause();
    stopSynth();
    return;
  }

  if (tr.type === 'synth') {
    bgm.pause();
    startSynth();
    bgmUnlocked = true;
    return;
  }

  stopSynth();
  const targetUrl = assetUrl(tr.src);
  if (!bgm.src || !bgm.src.includes(tr.src.replace('./', ''))) {
    bgm.src = targetUrl;
  }
  bgm.loop = BGM_TRACKS.length <= 1;
  if (!bgm.paused) {
    bgmUnlocked = true;
    return;
  }
  const p = bgm.play();
  if (p && typeof p.then === 'function') {
    p.then(() => {
      bgmUnlocked = true;
      removeUnlockListeners();
    }).catch(() => {});
  } else {
    bgmUnlocked = true;
    removeUnlockListeners();
  }
}

export function setTrack(idx, autoPlay = true) {
  if (!BGM_TRACKS.length) return;
  save.trackIdx = ((idx % BGM_TRACKS.length) + BGM_TRACKS.length) % BGM_TRACKS.length;
  persist();
  stopSynth();
  bgm.pause();
  const tr = getCurrentTrack();
  if (tr.type !== 'synth' && tr.src) {
    bgm.loop = BGM_TRACKS.length <= 1;
    bgm.src = assetUrl(tr.src);
    bgm.currentTime = 0;
  } else {
    synthStep = 0;
  }
  if (trackChangeCb) trackChangeCb();
  if (autoPlay) syncBgm();
}

bgm.addEventListener('ended', () => {
  if (BGM_TRACKS.length > 1) {
    setTrack(save.trackIdx + 1, true);
  }
});

export function unlockAudio() {
  if (bgmUnlocked && (!bgm.paused || synthTimer !== null)) return;
  syncBgm();
}

UNLOCK_EVENTS.forEach(ev => window.addEventListener(ev, unlockAudio, { capture: true, passive: true }));
syncBgm();

export function playSfx(kind) {
  const vol = Math.max(0, Math.min(1, save.sfxVol));
  if (!save.sfxOn || vol <= 0.001) return;
  try {
    const ctx = ensureAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    if (kind === 'jump') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
      gain.gain.setValueAtTime(0.12 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now); osc.stop(now + 0.11);
    } else if (kind === 'dash') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
      gain.gain.setValueAtTime(0.10 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now); osc.stop(now + 0.13);
    } else if (kind === 'bounce') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
      gain.gain.setValueAtTime(0.15 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now); osc.stop(now + 0.18);
    } else if (kind === 'collect') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587, now);
      osc.frequency.setValueAtTime(880, now + 0.055);
      gain.gain.setValueAtTime(0.12 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.16);
    } else if (kind === 'dew') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.11);
      gain.gain.setValueAtTime(0.12 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now); osc.stop(now + 0.14);
    } else if (kind === 'grav') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
      gain.gain.setValueAtTime(0.14 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now); osc.stop(now + 0.18);
    } else if (kind === 'boom') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
      gain.gain.setValueAtTime(0.18 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now); osc.stop(now + 0.26);
    } else if (kind === 'break') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      gain.gain.setValueAtTime(0.14 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.16);
    } else if (kind === 'starLoss') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.16);
      gain.gain.setValueAtTime(0.13 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now); osc.stop(now + 0.19);
    } else if (kind === 'drop') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.10);
      gain.gain.setValueAtTime(0.13 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now); osc.stop(now + 0.12);
    } else if (kind === 'die') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);
      gain.gain.setValueAtTime(0.11 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now); osc.stop(now + 0.2);
    } else if (kind === 'win') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.09);
      osc.frequency.setValueAtTime(784, now + 0.18);
      osc.frequency.setValueAtTime(1046, now + 0.27);
      gain.gain.setValueAtTime(0.14 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.start(now); osc.stop(now + 0.48);
    }
  } catch (_) {}
}
