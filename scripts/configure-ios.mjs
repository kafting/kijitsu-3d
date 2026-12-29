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

  tryDelete('NSUserTrackingUsageDescription');
  setPlist(
    'Add :NSUserTrackingUsageDescription string This identifier will be used to deliver relevant ads and keep Kijitsu 3D free.'
  );

  console.log('Updated Info.plist with portrait lock, 8 locales, export compliance, and ATT.');
} else {
  console.log('Skipping PlistBuddy (non-macOS environment); will run during GitHub Actions macOS build.');
}
