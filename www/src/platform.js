import { MONETIZATION_CONFIG, getProductById } from './monetization-config.js';

/**
 * Unified Multi-Platform SDK Manager:
 * - App Store / Capacitor (Native YandexMobileAds + Haptics + StoreKit hook)
 * - Yandex Games (ysdk Ads + Payments + LoadingAPI + GameplayAPI + i18n)
 * - Blogger / Web (Google AdSense H5 Games Ads + Interactive Preview Simulator)
 */
export class PlatformManager {
  constructor({ onAdStart, onAdEnd, onSimRewarded, onSimInterstitial, onSimPurchase } = {}) {
    this.onAdStart = onAdStart || (() => {});
    this.onAdEnd = onAdEnd || (() => {});
    this.onSimRewarded = onSimRewarded || (async () => true);
    this.onSimInterstitial = onSimInterstitial || (async () => {});
    this.onSimPurchase = onSimPurchase || (async () => true);

    this.mode = 'web'; // 'capacitor' | 'yandex' | 'adsense' | 'web'
    this.ysdk = null;
    this.yandexPayments = null;
    this.admob = null;
    this.yandexAds = null;
    this.haptics = null;
    this.removeAds = false;
    this.initialized = false;
    this._adInFlight = false;
    this._lastInterstitialAt = 0;
  }

  setRemoveAds(flag) {
    this.removeAds = Boolean(flag);
  }

  _isYandexHost() {
    const h = window.location.hostname || '';
    return Boolean(window.YaGames) || /yandex|yastatic|games\.s3/i.test(h);
  }

  _isCapacitorNative() {
    return Boolean(window.Capacitor?.isNativePlatform?.());
  }

  _hasLiveAdSense() {
    const pub = MONETIZATION_CONFIG.adsense.publisherId;
    return (
      MONETIZATION_CONFIG.adsense.enabled &&
      typeof window.adBreak === 'function' &&
      pub &&
      !pub.includes('XXXX')
    );
  }

  async init() {
    if (this.initialized) return this.mode;
    this.initialized = true;

    if (this._isCapacitorNative()) {
      this.mode = 'capacitor';
      await this._initCapacitor();
      return this.mode;
    }

    if (this._isYandexHost()) {
      this.mode = 'yandex';
      await this._initYandex();
      return this.mode;
    }

    if (this._hasLiveAdSense()) {
      this.mode = 'adsense';
      this._initAdSense();
      return this.mode;
    }

    this.mode = 'web';
    return this.mode;
  }

  async _initCapacitor() {
    const plugins = window.Capacitor?.Plugins || {};
    this.admob = plugins.AdMob || null;
    this.yandexAds = plugins.YandexAds || null;
    this.haptics = plugins.Haptics || null;

    // 1. PRIMARY: Google AdMob (ATT prompt + SDK init)
    if (this.admob) {
      if (this.admob.requestTrackingAuthorization) {
        try {
          await this.admob.requestTrackingAuthorization();
        } catch {
          // Ignore ATT error on older iOS / partial environments
        }
      }
      if (this.admob.initialize) {
        try {
          await this.admob.initialize({
            initializeForTesting: Boolean(MONETIZATION_CONFIG.admob?.testMode),
          });
        } catch {
          // Ignore init error; fallback provider can still serve ads
        }
      }
    }

    // 2. FALLBACK: Yandex Mobile Ads
    if (this.yandexAds?.initialize) {
      try {
        await this.yandexAds.initialize();
      } catch {
        // Ignore in partial webview setups
      }
    }
  }

  async _showAdMobRewarded() {
    const adId = MONETIZATION_CONFIG.admob?.rewardedIos;
    if (
      !MONETIZATION_CONFIG.admob?.enabled ||
      !adId ||
      !this.admob?.prepareRewardVideoAd ||
      !this.admob?.showRewardVideoAd
    ) {
      return { handled: false, rewarded: false };
    }

    let earned = false;
    let rewardListener = null;
    try {
      if (this.admob.addListener) {
        rewardListener = await this.admob.addListener('onRewardedVideoAdReward', () => {
          earned = true;
        });
      }
      await this.admob.prepareRewardVideoAd({
        adId,
        isTesting: Boolean(MONETIZATION_CONFIG.admob.testMode),
      });
      const res = await this.admob.showRewardVideoAd();
      return {
        handled: true,
        rewarded: Boolean(earned || res?.type || res?.amount),
      };
    } catch {
      return { handled: false, rewarded: false };
    } finally {
      try {
        await rewardListener?.remove?.();
      } catch {
        // Ignore listener cleanup errors
      }
    }
  }

  async _showAdMobInterstitial() {
    const adId = MONETIZATION_CONFIG.admob?.interstitialIos;
    if (
      !MONETIZATION_CONFIG.admob?.enabled ||
      !adId ||
      !this.admob?.prepareInterstitial ||
      !this.admob?.showInterstitial
    ) {
      return { handled: false, shown: false };
    }

    try {
      await this.admob.prepareInterstitial({
        adId,
        isTesting: Boolean(MONETIZATION_CONFIG.admob.testMode),
      });
      await this.admob.showInterstitial();
      return { handled: true, shown: true };
    } catch {
      return { handled: false, shown: false };
    }
  }

  _loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  async _initYandex() {
    try {
      if (!window.YaGames && MONETIZATION_CONFIG.yandex.autoLoadSdk) {
        await this._loadScript(MONETIZATION_CONFIG.yandex.sdkUrl);
      }
      if (window.YaGames?.init) {
        this.ysdk = await window.YaGames.init();
        this.ysdk.features?.LoadingAPI?.ready?.();
        try {
          this.yandexPayments = await this.ysdk.getPayments({ signed: true });
        } catch {
          this.yandexPayments = null;
        }
      }
    } catch {
      this.mode = 'web';
    }
  }

  _initAdSense() {
    try {
      window.adConfig?.({
        preloadAdBreaks: 'on',
        sound: 'on',
        onReady: () => {},
      });
    } catch {
      // Ignore
    }
  }

  getPlatformBadge() {
    if (this.mode === 'capacitor') return 'APP STORE';
    if (this.mode === 'yandex') return 'YANDEX GAMES';
    if (this.mode === 'adsense') return 'BLOGGER • ADS';
    return 'TEST • REKLAM & IAP';
  }

  getYandexLang() {
    return this.ysdk?.environment?.i18n?.lang || null;
  }

  gameplayStart() {
    try {
      this.ysdk?.features?.GameplayAPI?.start?.();
    } catch {
      // Ignore
    }
  }

  gameplayStop() {
    try {
      this.ysdk?.features?.GameplayAPI?.stop?.();
    } catch {
      // Ignore
    }
  }

  async haptic(style = 'light') {
    if (!this.haptics) return;
    try {
      const map = { heavy: 'HEAVY', medium: 'MEDIUM', light: 'LIGHT' };
      await this.haptics.impact({ style: map[style] || 'LIGHT' });
    } catch {
      // Ignore
    }
  }

  async showRewardedAd(placement = 'reward', { title = 'Rewarded Ad' } = {}) {
    if (this._adInFlight) return false;
    this._adInFlight = true;
    this.gameplayStop();
    this.onAdStart();
    try {
      if (this.mode === 'yandex' && this.ysdk?.adv?.showRewardedVideo) {
        return await new Promise((resolve) => {
          let rewarded = false;
          this.ysdk.adv.showRewardedVideo({
            callbacks: {
              onRewarded: () => {
                rewarded = true;
              },
              onClose: () => resolve(rewarded),
              onError: () => resolve(false),
            },
          });
        });
      }

      if (this.mode === 'capacitor') {
        const admobRes = await this._showAdMobRewarded();
        if (admobRes.handled) {
          return admobRes.rewarded;
        }
        if (this.yandexAds?.showRewarded && MONETIZATION_CONFIG.yandexMobileAds.rewardedIos) {
          const res = await this.yandexAds.showRewarded({
            adUnitId: MONETIZATION_CONFIG.yandexMobileAds.rewardedIos,
          });
          return Boolean(res?.rewarded);
        }
        return false;
      }

      if (this.mode === 'adsense' && typeof window.adBreak === 'function') {
        return await new Promise((resolve) => {
          let earned = false;
          window.adBreak({
            type: 'reward',
            name: placement,
            beforeReward: (showAdFn) => showAdFn(),
            adDismissed: () => resolve(earned),
            adViewed: () => {
              earned = true;
            },
            adBreakDone: () => resolve(earned),
          });
        });
      }

      return await this.onSimRewarded({ placement, title });
    } catch {
      return false;
    } finally {
      this._adInFlight = false;
      this.onAdEnd();
      this.gameplayStart();
    }
  }

  async showInterstitialAd(placement = 'next_level') {
    if (this.removeAds || this._adInFlight) return false;
    const cooldownMs = Number(MONETIZATION_CONFIG.interstitialMinCooldownMs || 0);
    if (cooldownMs > 0 && Date.now() - this._lastInterstitialAt < cooldownMs) {
      return false;
    }
    this._adInFlight = true;
    this.gameplayStop();
    this.onAdStart();
    try {
      if (this.mode === 'yandex' && this.ysdk?.adv?.showFullscreenAdv) {
        return await new Promise((resolve) => {
          this.ysdk.adv.showFullscreenAdv({
            callbacks: {
              onClose: () => {
                this._lastInterstitialAt = Date.now();
                resolve(true);
              },
              onError: () => resolve(false),
            },
          });
        });
      }

      if (this.mode === 'capacitor') {
        const admobRes = await this._showAdMobInterstitial();
        if (admobRes.handled) {
          this._lastInterstitialAt = Date.now();
          return true;
        }
        if (this.yandexAds?.showInterstitial && MONETIZATION_CONFIG.yandexMobileAds.interstitialIos) {
          const res = await this.yandexAds.showInterstitial({
            adUnitId: MONETIZATION_CONFIG.yandexMobileAds.interstitialIos,
          });
          if (res?.shown) {
            this._lastInterstitialAt = Date.now();
          }
          return Boolean(res?.shown);
        }
        return false;
      }

      if (this.mode === 'adsense' && typeof window.adBreak === 'function') {
        return await new Promise((resolve) => {
          window.adBreak({
            type: 'next',
            name: placement,
            adBreakDone: () => {
              this._lastInterstitialAt = Date.now();
              resolve(true);
            },
          });
        });
      }

      await this.onSimInterstitial({ placement });
      this._lastInterstitialAt = Date.now();
      return true;
    } catch {
      return false;
    } finally {
      this._adInFlight = false;
      this.onAdEnd();
      this.gameplayStart();
    }
  }

  async purchaseProduct(productId, displayInfo = null) {
    const product = getProductById(productId);
    if (!product) return { ok: false, error: 'Product not found' };

    try {
      if (this.mode === 'yandex' && this.yandexPayments?.purchase) {
        const purchase = await this.yandexPayments.purchase({ id: product.yandexId });
        if (purchase && !product.removeAds && this.yandexPayments.consumePurchase) {
          await this.yandexPayments.consumePurchase(purchase.purchaseToken);
        }
        return { ok: true, product };
      }

      if (this.mode === 'capacitor' && window.Capacitor?.Plugins?.Purchases?.purchaseProduct) {
        await window.Capacitor.Plugins.Purchases.purchaseProduct({ productIdentifier: product.id });
        return { ok: true, product };
      }

      const ok = await this.onSimPurchase({ product, displayInfo });
      return { ok: Boolean(ok), product };
    } catch {
      return { ok: false, cancelled: true };
    }
  }

  async restorePurchases() {
    try {
      if (this.mode === 'yandex' && this.yandexPayments?.getPurchases) {
        const list = await this.yandexPayments.getPurchases();
        const hasRemoveAds = list.some((p) => p.productID === 'remove_ads');
        return { ok: true, restoredRemoveAds: hasRemoveAds };
      }
      if (this.mode === 'capacitor' && window.Capacitor?.Plugins?.Purchases?.restorePurchases) {
        const res = await window.Capacitor.Plugins.Purchases.restorePurchases();
        const hasRemoveAds = Boolean(res?.customerInfo?.entitlements?.active?.remove_ads);
        return { ok: true, restoredRemoveAds: hasRemoveAds };
      }
      return { ok: true, restoredRemoveAds: false };
    } catch {
      return { ok: false, restoredRemoveAds: false };
    }
  }
}
