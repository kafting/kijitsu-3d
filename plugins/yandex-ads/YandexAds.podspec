Pod::Spec.new do |s|
  s.name = 'YandexAds'
  s.version = '1.0.0'
  s.summary = 'Local Capacitor bridge for Yandex Mobile Ads SDK (iOS)'
  s.homepage = 'https://github.com/kafting/kijitsu-3d'
  s.license = 'MIT'
  s.author = 'Lune Software'
  s.source = { :git => 'https://github.com/kafting/kijitsu-3d.git', :tag => s.version.to_s }
  s.source_files = 'ios/*.{swift,h,m}'
  s.ios.deployment_target = '13.0'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'Capacitor'
  s.dependency 'YandexMobileAds', '~> 7.10.0'
end
