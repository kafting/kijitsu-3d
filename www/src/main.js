import { loadState, saveState, todayKey } from './storage.js';
import { SoundEngine } from './audio.js';
import { THEMES, getThemeById } from './vessels.js';
import { KijitsuGame } from './game.js';
import { MONETIZATION_CONFIG } from './monetization-config.js';
import { PlatformManager } from './platform.js';
import {
  SUPPORTED_LANGS,
  detectBestLanguage,
  setActiveLanguage,
  getActiveLanguage,
  t,
  tVessel,
  tTheme,
  tProduct,
} from './i18n.js';

const DAILY_REWARD = 25;

const state = loadState();
setActiveLanguage(detectBestLanguage({ savedLang: state.lang }));

const sound = new SoundEngine(state.muted);

let lastHud = { level: state.level, shapeKey: 'ancient_amphora', placed: 0, total: 6, bestStreak: state.bestStreak };
let lastWin = null;
let freeHintUsedOnLevel = false;

// DOM refs
const bgSky = document.getElementById('bg-sky');
const canvas = document.getElementById('game-canvas');
const fxLayer = document.getElementById('fx-layer');

const overlayHome = document.getElementById('overlay-home');
const homeGems = document.getElementById('home-gems');
const homeStreak = document.getElementById('home-streak');
const homeStageLabel = document.getElementById('home-stage-label');
const platformBadge = document.getElementById('platform-badge');
const btnDaily = document.getElementById('btn-daily');
const dailyLabel = document.getElementById('daily-label');
const btnPlay = document.getElementById('btn-play');
const playBtnLabel = document.getElementById('play-btn-label');

const hud = document.getElementById('hud');
const hudGems = document.getElementById('hud-gems');
const hudLevelTitle = document.getElementById('hud-level-title');
const hudVesselName = document.getElementById('hud-vessel-name');
const starsRow = document.getElementById('stars-row');

const sideControls = document.getElementById('side-controls');
const btnOrbit = document.getElementById('btn-orbit');
const lblOrbit = document.getElementById('lbl-orbit');
const btnHint = document.getElementById('btn-hint');
const lblHint = document.getElementById('lbl-hint');
const hintBadge = document.getElementById('hint-badge');

const dock = document.getElementById('dock');
const dragTip = document.getElementById('drag-tip');
const shardsLabel = document.getElementById('shards-label');
const shardsFill = document.getElementById('shards-fill');
const btnRestore = document.getElementById('btn-restore');
const lblRestoreMain = document.getElementById('lbl-restore-main');
const lblRestoreSub = document.getElementById('lbl-restore-sub');

const modalWin = document.getElementById('modal-win');
const modalStore = document.getElementById('modal-store');
const modalThemes = document.getElementById('modal-themes');
const modalStats = document.getElementById('modal-stats');
const modalLang = document.getElementById('modal-lang');
const modalAdSim = document.getElementById('modal-ad-sim');
const modalIapSim = document.getElementById('modal-iap-sim');

function persist() {
  saveState(state);
}

function showToast(msg, variant = 'gold') {
  const el = document.createElement('div');
  el.className = `float-toast ${variant}`;
  el.textContent = msg;
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

function applyThemeBackground(themeId) {
  const th = getThemeById(themeId);
  document.documentElement.style.setProperty('--sky-top', th.skyTop);
  document.documentElement.style.setProperty('--sky-mid', th.skyMid);
  document.documentElement.style.setProperty('--sky-bottom', th.skyBottom);
  bgSky.dataset.theme = th.id;
}

function syncSoundIcons() {
  document.querySelectorAll('.sound-glyph').forEach((el) => {
    el.textContent = state.muted ? '🔇' : '🔊';
  });
}

function syncGemsUI() {
  homeGems.textContent = String(state.gems);
  hudGems.textContent = String(state.gems);
  homeStreak.textContent = String(state.bestStreak);
}

function syncDailyUI() {
  const claimed = state.lastDailyClaim === todayKey();
  btnDaily.classList.toggle('claimed', claimed);
  dailyLabel.textContent = claimed ? t('dailyClaimed') : t('dailyReady', { gems: DAILY_REWARD });
}

function syncHintBadge() {
  const isFree = state.level === 1 && !freeHintUsedOnLevel;
  hintBadge.textContent = isFree ? t('freeBadge') : t('adBadge');
}

function syncHudUI(data = lastHud) {
  lastHud = { ...lastHud, ...data };
  const vName = tVessel(lastHud.shapeKey);
  homeStageLabel.textContent = t('stageLabel', { level: lastHud.level, name: vName });
  playBtnLabel.textContent = t('continueBtn', { level: lastHud.level });
  hudLevelTitle.textContent = t('levelNum', { level: lastHud.level });
  hudVesselName.textContent = vName;
  shardsLabel.textContent = t('shardsLabel', { placed: lastHud.placed, total: lastHud.total });
  const pct = lastHud.total > 0 ? Math.min(100, Math.round((lastHud.placed / lastHud.total) * 100)) : 0;
  shardsFill.style.width = `${pct}%`;

  const stars = starsRow.querySelectorAll('.star');
  const lit = pct >= 99 ? 3 : pct >= 55 ? 2 : pct >= 10 ? 1 : 0;
  stars.forEach((s, i) => s.classList.toggle('on', i < lit));
  syncHintBadge();
}

function applyAllTranslations() {
  const code = getActiveLanguage().toUpperCase();
  document.getElementById('lang-code-badge').textContent = code;
  document.getElementById('hud-lang-badge').textContent = code;
  document.getElementById('app-tag').textContent = t('appTag');
  platformBadge.textContent = platform.mode === 'web' ? t('previewBadge') : platform.getPlatformBadge();
  document.getElementById('lbl-nav-store').textContent = t('navStore');
  document.getElementById('lbl-nav-themes').textContent = t('navThemes');
  document.getElementById('lbl-nav-stats').textContent = t('navStats');
  lblOrbit.textContent = game.isAutoOrbiting ? t('orbitOn') : t('orbit');
  lblHint.textContent = t('hint');
  dragTip.textContent = t('dragTip');
  lblRestoreMain.textContent = t('restoreBtn');
  lblRestoreSub.textContent = t('restoreAdSub');

  document.getElementById('store-title').textContent = t('storeTitle');
  document.getElementById('store-sub').textContent = t('storeSub');
  document.getElementById('btn-restore-purchases').textContent = t('restorePurchases');
  document.getElementById('themes-title').textContent = t('themesTitle');
  document.getElementById('themes-sub').textContent = t('themesSub');
  document.getElementById('stats-title').textContent = t('statsTitle');
  document.getElementById('stat-level-lbl').textContent = t('statLevel');
  document.getElementById('stat-vessels-lbl').textContent = t('statVessels');
  document.getElementById('stat-shards-lbl').textContent = t('statShards');
  document.getElementById('stat-streak-lbl').textContent = t('statStreak');
  document.getElementById('lang-title').textContent = t('langTitle');
  document.getElementById('btn-lang-auto').textContent = t('langAuto');
  document.getElementById('btn-next-level').textContent = t('nextLevelBtn');
  document.getElementById('btn-win-home').textContent = t('homeBtn');
  document.getElementById('btn-iap-cancel').textContent = t('cancel');

  document.querySelectorAll('.close-btn').forEach((b) => {
    b.textContent = t('close');
  });

  if (lastWin) {
    document.getElementById('win-title').textContent = t('winTitle');
    document.getElementById('win-sub').textContent = t('winSub', { name: tVessel(lastWin.shapeKey) });
    document.getElementById('win-bonus').textContent = t('winBonus', { gems: lastWin.bonusGems });
  }

  syncDailyUI();
  syncHudUI();
  syncGemsUI();
}

function setModeUI(mode) {
  overlayHome.classList.toggle('hidden', mode !== 'menu');
  hud.classList.toggle('hidden', mode !== 'playing' && mode !== 'win');
  sideControls.classList.toggle('hidden', mode !== 'playing');
  dock.classList.toggle('hidden', mode !== 'playing');
  if (mode !== 'win') modalWin.classList.add('hidden');
}

// ===== Ad & IAP Preview Simulators (used on localhost / web preview) =====
function runSimAd({ title, durationSec = 3, skippable = true }) {
  return new Promise((resolve) => {
    const tag = document.getElementById('ad-sim-tag');
    const h2 = document.getElementById('ad-sim-title');
    const cd = document.getElementById('ad-sim-countdown');
    const fill = document.getElementById('ad-sim-fill');
    const skipBtn = document.getElementById('btn-ad-skip');

    tag.textContent = t('adPreviewTag');
    h2.textContent = title || t('adPreviewTitle');
    skipBtn.textContent = t('adPreviewSkip');
    skipBtn.classList.toggle('hidden', !skippable);
    modalAdSim.classList.remove('hidden');

    let left = durationSec;
    cd.textContent = String(left);
    fill.style.width = '0%';

    let done = false;
    const finish = (earned) => {
      if (done) return;
      done = true;
      clearInterval(timer);
      modalAdSim.classList.add('hidden');
      resolve(earned);
    };

    skipBtn.onclick = () => finish(false);

    const start = Date.now();
    const timer = setInterval(() => {
      const elapsed = (Date.now() - start) / 1000;
      const pct = Math.min(100, (elapsed / durationSec) * 100);
      fill.style.width = `${pct}%`;
      const rem = Math.max(0, Math.ceil(durationSec - elapsed));
      cd.textContent = String(rem);
      if (elapsed >= durationSec) finish(true);
    }, 100);
  });
}

function runSimPurchase({ product, displayInfo }) {
  return new Promise((resolve) => {
    document.getElementById('iap-sim-tag').textContent = t('iapPreviewTag');
    document.getElementById('iap-sim-icon').textContent = product.icon;
    document.getElementById('iap-sim-title').textContent = displayInfo.title;
    document.getElementById('iap-sim-sub').textContent = displayInfo.subtitle;
    const confirmBtn = document.getElementById('btn-iap-confirm');
    const cancelBtn = document.getElementById('btn-iap-cancel');
    confirmBtn.textContent = t('iapBuyBtn', { price: displayInfo.price });
    modalIapSim.classList.remove('hidden');

    confirmBtn.onclick = () => {
      modalIapSim.classList.add('hidden');
      resolve(true);
    };
    cancelBtn.onclick = () => {
      modalIapSim.classList.add('hidden');
      resolve(false);
    };
  });
}

// ===== Platform SDK Manager =====
const platform = new PlatformManager({
  onAdStart: () => sound.setAdPaused(true),
  onAdEnd: () => sound.setAdPaused(false),
  onSimRewarded: ({ title }) => runSimAd({ title, durationSec: 3, skippable: true }),
  onSimInterstitial: () => runSimAd({ title: t('adInterTitle'), durationSec: 2, skippable: false }),
  onSimPurchase: (info) => runSimPurchase(info),
});
platform.setRemoveAds(state.removeAds);

// ===== Three.js 3D Game Instance =====
const game = new KijitsuGame({
  canvas,
  container: document.getElementById('app-shell'),
  sound,
  initialLevel: state.level,
  themeId: state.selectedTheme,
  callbacks: {
    onHudUpdate: (data) => syncHudUI(data),
    onLevelLoaded: (data) => {
      freeHintUsedOnLevel = false;
      syncHudUI(data);
    },
    onOrbitChange: (active) => {
      btnOrbit.classList.toggle('active', active);
      lblOrbit.textContent = active ? t('orbitOn') : t('orbit');
    },
    onHaptic: (style) => platform.haptic(style),
    onShardPlaced: (count, streak) => {
      state.totalShardsPlaced += count;
      if (streak > state.bestStreak) state.bestStreak = streak;
      persist();
      syncGemsUI();
    },
    onFloat: (msgObj, variant) => {
      showToast(t(msgObj.key, msgObj.vars || {}), variant);
    },
    onWin: (info) => {
      lastWin = info;
      state.totalVesselsRestored += 1;
      state.gems += info.bonusGems;
      if (info.bestStreak > state.bestStreak) state.bestStreak = info.bestStreak;
      // Linear endless progression: always advance & save next level
      state.level = info.level + 1;
      persist();
      syncGemsUI();
      document.getElementById('win-title').textContent = t('winTitle');
      document.getElementById('win-sub').textContent = t('winSub', { name: tVessel(info.shapeKey) });
      document.getElementById('win-bonus').textContent = t('winBonus', { gems: info.bonusGems });
      setTimeout(() => {
        if (game.mode === 'win') modalWin.classList.remove('hidden');
      }, 900);
    },
    onStateChange: (mode) => setModeUI(mode),
  },
});

applyThemeBackground(state.selectedTheme);
syncSoundIcons();
applyAllTranslations();
setModeUI('menu');

platform.init().then(() => {
  platformBadge.textContent = platform.mode === 'web' ? t('previewBadge') : platform.getPlatformBadge();
  const yLang = platform.getYandexLang();
  if (state.lang === 'auto' && yLang) {
    setActiveLanguage(detectBestLanguage({ savedLang: 'auto', yandexLang: yLang }));
    applyAllTranslations();
  }
});

// ===== Store / Themes / Stats / Language Modals =====
function renderStore() {
  const list = document.getElementById('store-list');
  list.innerHTML = '';
  for (const prod of MONETIZATION_CONFIG.iapProducts) {
    const info = tProduct(prod);
    const owned = prod.removeAds && state.removeAds;
    const row = document.createElement('div');
    row.className = 'store-row';
    if (info.badge) {
      const b = document.createElement('div');
      b.className = 'store-badge';
      b.textContent = info.badge;
      row.appendChild(b);
    }
    row.innerHTML += `
      <div class="store-icon">${prod.icon}</div>
      <div class="store-meta">
        <div class="store-title">${info.title}</div>
        <div class="store-sub">${info.subtitle}</div>
      </div>
      <button class="buy-btn" type="button" ${owned ? 'disabled' : ''}>${owned ? t('adFreeActive') : info.price}</button>
    `;
    const btn = row.querySelector('.buy-btn');
    if (!owned) {
      btn.onclick = async () => {
        sound.playUi();
        const res = await platform.purchaseProduct(prod.id, info);
        if (res.ok) {
          if (prod.gems > 0) state.gems += prod.gems;
          if (prod.removeAds) {
            state.removeAds = true;
            platform.setRemoveAds(true);
          }
          persist();
          syncGemsUI();
          sound.playPurchase();
          showToast(t('boughtToast', { gems: prod.gems || 0 }), 'gold');
          renderStore();
        }
      };
    }
    list.appendChild(row);
  }
}

function renderThemes() {
  const grid = document.getElementById('themes-grid');
  grid.innerHTML = '';
  for (const th of THEMES) {
    const unlocked = state.unlockedThemes.includes(th.id);
    const isActive = state.selectedTheme === th.id;
    const watched = state.themeAdProgress[th.id] || 0;

    const card = document.createElement('div');
    card.className = `theme-card${isActive ? ' active' : ''}`;
    card.innerHTML = `
      <div class="theme-swatch" style="background: ${th.swatch};"></div>
      <div class="theme-name">${tTheme(th.id)}</div>
    `;

    if (unlocked) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `theme-act-btn${isActive ? ' active' : ''}`;
      btn.textContent = isActive ? t('activeLbl') : t('useLbl');
      btn.onclick = () => {
        sound.playUi();
        state.selectedTheme = th.id;
        persist();
        applyThemeBackground(th.id);
        game.setTheme(th.id);
        renderThemes();
      };
      card.appendChild(btn);
    } else {
      const adBtn = document.createElement('button');
      adBtn.type = 'button';
      adBtn.className = 'theme-act-btn';
      adBtn.textContent = t('watchLbl', { watched, req: th.adsRequired });
      adBtn.onclick = async () => {
        sound.playUi();
        const ok = await platform.showRewardedAd('theme_unlock', { title: tTheme(th.id) });
        if (ok) {
          const next = (state.themeAdProgress[th.id] || 0) + 1;
          state.themeAdProgress[th.id] = next;
          if (next >= th.adsRequired) {
            state.unlockedThemes = Array.from(new Set([...state.unlockedThemes, th.id]));
            state.selectedTheme = th.id;
            applyThemeBackground(th.id);
            game.setTheme(th.id);
            sound.playPurchase();
            showToast(t('themeUnlocked', { name: tTheme(th.id) }), 'gold');
          }
          persist();
          renderThemes();
        }
      };
      card.appendChild(adBtn);

      const gemBtn = document.createElement('button');
      gemBtn.type = 'button';
      gemBtn.className = 'theme-act-btn gem';
      gemBtn.textContent = `${th.price} 💎`;
      gemBtn.onclick = () => {
        sound.playUi();
        if (state.gems < th.price) {
          showToast(t('notEnoughGems'), 'hint');
          modalThemes.classList.add('hidden');
          renderStore();
          modalStore.classList.remove('hidden');
          return;
        }
        state.gems -= th.price;
        state.unlockedThemes = Array.from(new Set([...state.unlockedThemes, th.id]));
        state.selectedTheme = th.id;
        persist();
        syncGemsUI();
        applyThemeBackground(th.id);
        game.setTheme(th.id);
        sound.playPurchase();
        showToast(t('themeUnlocked', { name: tTheme(th.id) }), 'gold');
        renderThemes();
      };
      card.appendChild(gemBtn);
    }

    grid.appendChild(card);
  }
}

function renderStats() {
  document.getElementById('stat-level-val').textContent = String(state.level);
  document.getElementById('stat-vessels-val').textContent = String(state.totalVesselsRestored);
  document.getElementById('stat-shards-val').textContent = String(state.totalShardsPlaced);
  document.getElementById('stat-streak-val').textContent = String(state.bestStreak);
}

function renderLangPicker() {
  const autoBtn = document.getElementById('btn-lang-auto');
  autoBtn.classList.toggle('active', state.lang === 'auto');
  const grid = document.getElementById('lang-grid');
  grid.innerHTML = '';
  for (const l of SUPPORTED_LANGS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `lang-item${state.lang === l.code ? ' active' : ''}`;
    b.textContent = `${l.flag} ${l.label}`;
    b.onclick = () => {
      sound.playUi();
      state.lang = l.code;
      persist();
      setActiveLanguage(l.code);
      applyAllTranslations();
      renderLangPicker();
      modalLang.classList.add('hidden');
    };
    grid.appendChild(b);
  }
}

// ===== Event Wiring =====
btnPlay.onclick = () => {
  sound.unlock();
  sound.playUi();
  if (game.level !== state.level) {
    game.loadLevel(state.level, { keepMode: false });
  }
  game.startGame();
};

document.getElementById('btn-home').onclick = () => {
  sound.playUi();
  game.goHome();
};

document.getElementById('btn-win-home').onclick = () => {
  sound.playUi();
  modalWin.classList.add('hidden');
  game.loadLevel(state.level, { keepMode: true });
  game.goHome();
};

document.getElementById('btn-next-level').onclick = async () => {
  sound.playUi();
  modalWin.classList.add('hidden');
  const completed = state.level - 1;
  if (completed % MONETIZATION_CONFIG.interstitialEveryNLevels === 0) {
    await platform.showInterstitialAd('next_level');
  }
  game.loadLevel(state.level, { keepMode: false });
  setModeUI('playing');
};

document.getElementById('btn-restart').onclick = () => {
  game.restartLevel();
};

btnOrbit.onclick = () => {
  game.toggleOrbit();
};

btnHint.onclick = async () => {
  sound.playUi();
  if (state.level === 1 && !freeHintUsedOnLevel) {
    freeHintUsedOnLevel = true;
    syncHintBadge();
    game.useHint();
    return;
  }
  const ok = await platform.showRewardedAd('hint', { title: t('hint') });
  if (ok) game.useHint();
};

btnRestore.onclick = async () => {
  sound.playUi();
  const ok = await platform.showRewardedAd('golden_restore', { title: t('restoreBtn') });
  if (ok) game.triggerGoldenRestore(3);
};

btnDaily.onclick = () => {
  sound.unlock();
  if (state.lastDailyClaim === todayKey()) {
    showToast(t('dailyTomorrow'), 'hint');
    return;
  }
  state.gems += DAILY_REWARD;
  state.lastDailyClaim = todayKey();
  persist();
  syncGemsUI();
  syncDailyUI();
  sound.playPurchase();
  showToast(t('dailyToast', { gems: DAILY_REWARD }), 'gold');
};

const openStore = () => {
  sound.playUi();
  renderStore();
  modalStore.classList.remove('hidden');
};
const openThemes = () => {
  sound.playUi();
  renderThemes();
  modalThemes.classList.remove('hidden');
};
const openStats = () => {
  sound.playUi();
  renderStats();
  modalStats.classList.remove('hidden');
};
const openLang = () => {
  sound.playUi();
  renderLangPicker();
  modalLang.classList.remove('hidden');
};

document.getElementById('btn-home-gems').onclick = openStore;
document.getElementById('btn-hud-gems').onclick = openStore;
document.getElementById('btn-open-store').onclick = openStore;
document.getElementById('btn-open-themes').onclick = openThemes;
document.getElementById('btn-theme').onclick = openThemes;
document.getElementById('btn-open-stats').onclick = openStats;
document.getElementById('btn-lang').onclick = openLang;
document.getElementById('btn-hud-lang').onclick = openLang;

document.getElementById('btn-lang-auto').onclick = () => {
  sound.playUi();
  state.lang = 'auto';
  persist();
  setActiveLanguage(detectBestLanguage({ savedLang: 'auto', yandexLang: platform.getYandexLang() }));
  applyAllTranslations();
  renderLangPicker();
  modalLang.classList.add('hidden');
};

document.getElementById('btn-restore-purchases').onclick = async () => {
  sound.playUi();
  const res = await platform.restorePurchases();
  if (res.restoredRemoveAds) {
    state.removeAds = true;
    platform.setRemoveAds(true);
    persist();
    showToast(t('restoredOk'), 'gold');
    renderStore();
  } else {
    showToast(t('noRestore'), 'hint');
  }
};

const toggleSound = () => {
  state.muted = !state.muted;
  sound.setMuted(state.muted);
  persist();
  syncSoundIcons();
  if (!state.muted) sound.playUi();
};
document.getElementById('btn-sound').onclick = toggleSound;
document.getElementById('btn-home-sound').onclick = toggleSound;

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.onclick = () => {
    sound.playUi();
    document.getElementById(btn.dataset.close)?.classList.add('hidden');
  };
});

// Close modals on backdrop click (except ad/IAP sims)
[modalStore, modalThemes, modalStats, modalLang].forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target === m) {
      sound.playUi();
      m.classList.add('hidden');
    }
  });
});
