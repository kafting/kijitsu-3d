import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const iosAppDir = path.join(root, 'ios', 'App', 'App');

if (!fs.existsSync(iosAppDir)) {
  throw new Error(`iOS app directory not found: ${iosAppDir}. Run "npx cap add ios" first.`);
}

// 1. Copy opaque 1024x1024 App Store icon and write Xcode 14+ single-size Contents.json
const iconSrc = path.join(root, 'assets', 'icon-1024.png');
const iconSetDir = path.join(iosAppDir, 'Assets.xcassets', 'AppIcon.appiconset');
if (fs.existsSync(iconSrc)) {
  fs.mkdirSync(iconSetDir, { recursive: true });
  fs.copyFileSync(iconSrc, path.join(iconSetDir, 'AppIcon-1024.png'));
  const contentsJson = {
    images: [
      {
        filename: 'AppIcon-1024.png',
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
    ],
    info: {
      author: 'xcode',
      version: 1,
    },
  };
  fs.writeFileSync(
    path.join(iconSetDir, 'Contents.json'),
    JSON.stringify(contentsJson, null, 2),
    'utf8'
  );
  console.log('Installed 1024x1024 App Store icon.');
} else {
  console.warn('Warning: assets/icon-1024.png not found; skipping icon copy.');
}

// 2. Copy all 8 native iOS localization folders (*.lproj/InfoPlist.strings)
const locSrcRoot = path.join(root, 'ios-localization');
const locales = ['en', 'tr', 'ru', 'de', 'es', 'fr', 'pt-BR', 'ja'];
if (fs.existsSync(locSrcRoot)) {
  for (const loc of locales) {
    const srcDir = path.join(locSrcRoot, `${loc}.lproj`);
    const destDir = path.join(iosAppDir, `${loc}.lproj`);
    if (fs.existsSync(srcDir)) {
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(
        path.join(srcDir, 'InfoPlist.strings'),
        path.join(destDir, 'InfoPlist.strings')
      );
      console.log(`Copied localization ${loc}.lproj/InfoPlist.strings`);
    }
  }
}

// 3. Configure Info.plist (using PlistBuddy on macOS)
const plistPath = path.join(iosAppDir, 'Info.plist');
const admobAppId =
  process.env.ADMOB_APP_ID_IOS || 'ca-app-pub-1320209158800599~1347323293';

// Official Google AdMob recommended SKAdNetwork identifiers (iOS)
const skAdNetworkIds = [
  'cstr6suwn9.skadnetwork',
  '4fzdc2evr5.skadnetwork',
  '2fnua5tdw4.skadnetwork',
  'ydx93a7ass.skadnetwork',
  'p78axxw29g.skadnetwork',
  'v72qych5uu.skadnetwork',
  'ludvb6z3bs.skadnetwork',
  'cp8zw746q7.skadnetwork',
  '3sh42y64q3.skadnetwork',
  'c6k4g5qg8m.skadnetwork',
  's39g8k73mm.skadnetwork',
  '3qy4746246.skadnetwork',
  'hs6bdukanm.skadnetwork',
  'mlmmfzh3r3.skadnetwork',
  'v4nxqhlyqp.skadnetwork',
  'wzmmz9fp6w.skadnetwork',
  'su67r6k2v3.skadnetwork',
  'yclnxrl5pm.skadnetwork',
  '7ug5zh24hu.skadnetwork',
  'gta9lk7p23.skadnetwork',
  'vutu7akeur.skadnetwork',
  'y5ghdn5j9k.skadnetwork',
  'v9wttpbfk9.skadnetwork',
  'n38lu8286q.skadnetwork',
  '47vhws6wlr.skadnetwork',
  'kbd757ywx3.skadnetwork',
  '9t245vhmpl.skadnetwork',
  'a2p9lx4jpn.skadnetwork',
  '22mmun2rn5.skadnetwork',
  '4468km3ulz.skadnetwork',
  '2u9pt9hc89.skadnetwork',
  '8s468mfl3y.skadnetwork',
  'ppxm28t8ap.skadnetwork',
  'uw77j35x4d.skadnetwork',
  'pwa73g5rt2.skadnetwork',
  '578prtvx9j.skadnetwork',
  '4dzt52r2t5.skadnetwork',
  'tl55sbb4fm.skadnetwork',
  'e5fvkxwrpn.skadnetwork',
  '8c4e2ghe7u.skadnetwork',
  '3rd42ekr43.skadnetwork',
  '3qcr597p9d.skadnetwork',
];

function setPlist(cmd) {
  execFileSync('/usr/libexec/PlistBuddy', ['-c', cmd, plistPath], { stdio: 'pipe' });
}

if (process.platform === 'darwin' && fs.existsSync('/usr/libexec/PlistBuddy') && fs.existsSync(plistPath)) {
  const tryDelete = (key) => {
    try {
      setPlist(`Delete :${key}`);
    } catch {
      // Key did not exist
    }
  };

  tryDelete('CFBundleDisplayName');
  setPlist('Add :CFBundleDisplayName string Kijitsu 3D');

  tryDelete('ITSAppUsesNonExemptEncryption');
  setPlist('Add :ITSAppUsesNonExemptEncryption bool false');

  tryDelete('UIRequiresFullScreen');
  setPlist('Add :UIRequiresFullScreen bool true');

  tryDelete('UISupportedInterfaceOrientations');
  setPlist('Add :UISupportedInterfaceOrientations array');
  setPlist('Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait');

  tryDelete('UISupportedInterfaceOrientations~ipad');
  setPlist('Add :UISupportedInterfaceOrientations~ipad array');
  setPlist('Add :UISupportedInterfaceOrientations~ipad:0 string UIInterfaceOrientationPortrait');

  tryDelete('CFBundleLocalizations');
  setPlist('Add :CFBundleLocalizations array');
  locales.forEach((loc, idx) => {
    setPlist(`Add :CFBundleLocalizations:${idx} string ${loc}`);
  });

  tryDelete('GADApplicationIdentifier');
  setPlist(`Add :GADApplicationIdentifier string ${admobAppId}`);

  tryDelete('SKAdNetworkItems');
  setPlist('Add :SKAdNetworkItems array');
  skAdNetworkIds.forEach((id, idx) => {
    setPlist(`Add :SKAdNetworkItems:${idx} dict`);
    setPlist(`Add :SKAdNetworkItems:${idx}:SKAdNetworkIdentifier string ${id}`);
  });

  tryDelete('NSUserTrackingUsageDescription');
  setPlist(
    'Add :NSUserTrackingUsageDescription string This identifier will be used to deliver relevant ads and keep Kijitsu 3D free.'
  );

  console.log('Updated Info.plist with portrait lock, 8 locales, export compliance, AdMob, SKAdNetworkItems, and ATT.');
} else {
  console.log('Skipping PlistBuddy (non-macOS environment); will run during GitHub Actions macOS build.');
}
