# Kijitsu 3D — GitHub Actions `.ipa` & TestFlight Kurulum Rehberi

Bu proje **yayına hazır** şekilde kurgulandı ancak hiçbir uzak depoya gönderilmedi. Onayladığında aşağıdaki adımlarla dakikalar içinde TestFlight'a alabilirsin:

## Hazır Bileşenler
- Yerel Capacitor `YandexAds` Swift/CocoaPods eklentisi (`plugins/yandex-ads/`, `YandexMobileAds ~> 7.10.0`)
- 8 dilde native iOS izin & uygulama adı (`ios-localization/*.lproj/InfoPlist.strings`)
- Opak `1024×1024` RGB App Store ikonu (`assets/icon-1024.png`)
- Çevrimdışı Three.js paketleyici (`scripts/bundle-three.mjs`)
- Otomatik `Info.plist`, portre kilidi, `ITSAppUsesNonExemptEncryption=false`, ATT (`scripts/configure-ios.mjs`)
- Kanıtlanmış `macos-26-intel` / Xcode 26+ Cloud Managed Signing workflow (`.github/workflows/ios-testflight.yml`)
- Gizlilik politikası (`www/privacy-policy.html`) ve 8 dil mağaza metinleri (`STORE_LISTINGS_8_LANGUAGES.md`)

## Yayın Onayı Verdiğinde Yapılacaklar
1. `www/src/monetization-config.js` içine gerçek `R-M-...` Yandex Mobile Ads ID'lerini yaz.
2. Apple Developer'da Bundle ID `com.kijitsu3d.game` ve App Store Connect'te **Kijitsu 3D** uygulamasını oluştur.
3. GitHub'da özel repo oluştur (`gh repo create kijitsu-3d --private --source=. --push`).
4. GitHub Secrets ekle: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`.
5. **Actions → Build iOS IPA & TestFlight → Run workflow** çalıştır (`Kijitsu3D.ipa` + otomatik TestFlight upload).
