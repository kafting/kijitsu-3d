/**
 * Kijitsu 3D — Merkezi Reklam, Mağaza (IAP) ve Platform Yapılandırması
 * Yayına almadan önce placeholder ID'leri kendi canlı ID'lerinizle değiştirin.
 */
export const MONETIZATION_CONFIG = {
  appName: 'Kijitsu 3D',
  appId: 'com.kijitsu3d.game',
  version: '1.0.1',

  platforms: {
    appStore: true,
    yandex: true,
    blogger: true,
  },

  // Google AdMob (App Store / iOS — PRIMARY live Ad Unit IDs!)
  admob: {
    enabled: true,
    testMode: false,
    appIdIos: 'ca-app-pub-1320209158800599~1347323293',
    interstitialIos: 'ca-app-pub-1320209158800599/9239476946',
    rewardedIos: 'ca-app-pub-1320209158800599/2468833278',
    bannerIos: 'ca-app-pub-1320209158800599/7721159950',
    bannerAndroid: '',
    interstitialAndroid: '',
    rewardedAndroid: '',
  },

  // Yandex Mobile Ads SDK (App Store / iOS — FALLBACK when AdMob has no fill / errors)
  yandexMobileAds: {
    appId: '20774497',
    rewardedIos: 'R-M-20774497-1',
    interstitialIos: 'R-M-20774497-2',
  },

  // Google AdSense H5 Games Ads (Blogger / Web)
  adsense: {
    enabled: true,
    publisherId: 'ca-pub-XXXXXXXXXXXXXXXX',
    adFrequencyHint: '30s',
    testMode: false,
  },

  // Yandex Games SDK v2
  yandex: {
    autoLoadSdk: true,
    sdkUrl: 'https://yandex.ru/games/sdk/v2',
  },

  // Kaç bölümde bir geçiş (Interstitial) reklamı gösterilsin?
  interstitialEveryNLevels: 2,
  // İki geçiş reklamı arasında minimum bekleme süresi (ms)
  interstitialMinCooldownMs: 45000,

  // Uygulama İçi Satın Alma (IAP) Ürünleri — App Store / Yandex Games Ortak SKU Listesi
  iapProducts: [
    {
      id: 'com.kijitsu3d.gems_150',
      yandexId: 'gems_150',
      gems: 150,
      removeAds: false,
      badgeKey: '',
      icon: '💎',
    },
    {
      id: 'com.kijitsu3d.gems_500',
      yandexId: 'gems_500',
      gems: 500,
      removeAds: false,
      badgeKey: 'popular',
      icon: '💰',
    },
    {
      id: 'com.kijitsu3d.gems_1500',
      yandexId: 'gems_1500',
      gems: 1500,
      removeAds: false,
      badgeKey: 'bestValue',
      icon: '👑',
    },
    {
      id: 'com.kijitsu3d.remove_ads',
      yandexId: 'remove_ads',
      gems: 250,
      removeAds: true,
      badgeKey: 'adFree',
      icon: '🚫',
    },
  ],
};

export function getProductById(productId) {
  return (
    MONETIZATION_CONFIG.iapProducts.find((p) => p.id === productId || p.yandexId === productId) ||
    null
  );
}
