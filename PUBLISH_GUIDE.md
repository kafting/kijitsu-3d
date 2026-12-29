# Kijitsu 3D — Yayın ve Para Kazanma Rehberi

> **Önemli:** Şu an proje **100% yerel** ve yayına hazır halde tutulmaktadır (hiçbir yere push/yayın yapılmamıştır).

Tüm platformlar (`App Store`, `Yandex Games`, `Blogger / AdSense H5`) tek bir merkezden yönetilir:
- Yapılandırma dosyası: **`www/src/monetization-config.js`**
- SDK yöneticisi: **`www/src/platform.js`**
- Yerel iOS Yandex Mobile Ads köprüsü: **`plugins/yandex-ads/`**

---

## 1. App Store (iOS + Capacitor + Yandex Mobile Ads + IAP)
1. **Canlı Yandex ID'leri:** Yayınlamadan önce `partner.yandex.com` üzerinde `Kijitsu 3D` (`com.kijitsu3d.game`) uygulamasını açıp `Rewarded` ve `Interstitial` `R-M-...` ID'lerini `www/src/monetization-config.js` içine yapıştırın.
2. **Çin Anakarası:** AIGC beyanı istemiyorsanız App Store Connect → Availability bölümünden **China mainland** işaretini kaldırın (`174` ülke açık).
3. **App Privacy:** Yandex Mobile Ads için `Identifiers → Device ID` ve `Usage Data → Advertising Data` (`Third-Party Advertising`, `Used for tracking purposes = Yes`) beyanını yayınlayın.
4. **IAP Ürünleri:**
   - `com.kijitsu3d.gems_150` (Consumable — `$0.99`)
   - `com.kijitsu3d.gems_500` (Consumable — `$2.99`)
   - `com.kijitsu3d.gems_1500` (Consumable — `$6.99`)
   - `com.kijitsu3d.remove_ads` (Non-Consumable — `$3.99`, +250 💎)
5. **Ekran Görüntüleri:** iPhone (`1290×2796` RGB opak) + iPad 13" (`2048×2732` RGB opak).

---

## 2. Yandex Games (HTML5 ZIP)
1. `www/` klasörünün **içindeki** dosyaları (kök dizinde `index.html` olacak şekilde) `.zip` olarak paketleyin.
2. `platform.js`, Yandex üzerinde açıldığında `YaGames` SDK v2'yi (`LoadingAPI`, `GameplayAPI`, `showRewardedVideo`, `showFullscreenAdv`, `getPayments`, `i18n.lang`) otomatik algılar.
3. Yandex Console → IAP bölümüne `gems_150`, `gems_500`, `gems_1500`, `remove_ads` ürünlerini ekleyin.

---

## 3. Blogger / Web (AdSense H5 Games Ads)
1. `www/` klasörünü Netlify / Cloudflare Pages / GitHub Pages üzerinde barındırın.
2. `www/src/monetization-config.js` içindeki `adsense.publisherId` alanına kendi `ca-pub-...` kimliğinizi yazın.
3. `blogger-embed.html` içeriğini Blogger HTML görünümüne yapıştırın.
