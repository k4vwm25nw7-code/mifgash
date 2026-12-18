/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const root = new URL('../../', import.meta.url);
const { expo } = JSON.parse(readFileSync(new URL('app.json', root), 'utf8'));
const eas = JSON.parse(readFileSync(new URL('eas.json', root), 'utf8'));

function plugin(name: string): Record<string, unknown> {
  const entry = expo.plugins.find((p: unknown) => (Array.isArray(p) ? p[0] : p) === name);
  assert.ok(entry, `${name} plugin missing`);
  return Array.isArray(entry) ? entry[1] : {};
}

describe('app.json', () => {
  it('has the store ids, scheme and versions', () => {
    assert.equal(expo.name, 'Comen');
    assert.equal(expo.slug, 'mifgash');
    assert.equal(expo.scheme, 'mifgash');
    assert.equal(expo.ios.bundleIdentifier, 'com.mifgash.app');
    assert.equal(expo.android.package, 'com.mifgash.app');
    assert.equal(expo.ios.buildNumber, '1');
    assert.equal(expo.android.versionCode, 1);
    assert.equal(expo.orientation, 'portrait');
    assert.equal(expo.ios.supportsTablet, false);
    assert.equal(expo.ios.config.usesNonExemptEncryption, false);
    assert.equal(expo.experiments.baseUrl, undefined);
  });

  it('shows the Hebrew name and forces RTL', () => {
    const he = JSON.parse(readFileSync(new URL(expo.locales.he, root), 'utf8'));
    assert.equal(he.ios.CFBundleDisplayName, 'Comen');
    assert.equal(he.android.app_name, 'Comen');
    assert.equal(expo.ios.infoPlist.CFBundleAllowMixedLocalizations, true);
    assert.deepEqual(plugin('expo-localization'), { supportsRTL: true, forcesRTL: true });
  });

  it('asks for photos only, in Hebrew, never camera or microphone', () => {
    const picker = plugin('expo-image-picker');
    const photos = String(picker.photosPermission);
    assert.match(photos, /[֐-׿]/);
    assert.equal(photos.includes('/'), false);
    assert.equal(expo.ios.infoPlist.NSPhotoLibraryUsageDescription, photos);
    assert.equal(picker.cameraPermission, false);
    assert.equal(picker.microphonePermission, false);
  });

  it('prepares universal links for the public site without an Apple Team ID', () => {
    assert.deepEqual(expo.ios.associatedDomains, ['applinks:mifgash-il.pages.dev']);
    const filter = expo.android.intentFilters[0];
    assert.equal(filter.action, 'VIEW');
    assert.equal(filter.autoVerify, true);
    assert.deepEqual(filter.category, ['BROWSABLE', 'DEFAULT']);
    assert.deepEqual(filter.data, [{ scheme: 'https', host: 'mifgash-il.pages.dev', pathPrefix: '/' }]);
    assert.equal(expo.android.softwareKeyboardLayoutMode, 'resize');
  });

  it('blocks Android permissions the app does not use', () => {
    const blocked = expo.android.blockedPermissions as string[];
    for (const permission of [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.RECEIVE_BOOT_COMPLETED',
    ]) {
      assert.ok(blocked.includes(permission), permission);
    }
    for (const kept of [
      'android.permission.INTERNET',
      'android.permission.VIBRATE',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.ACCESS_NETWORK_STATE',
    ]) {
      assert.equal(blocked.includes(kept), false, kept);
    }
  });

  it('uses the icon plate colour for the adaptive icon and the logo plate for the splash screen', () => {
    const splash = plugin('expo-splash-screen');
    assert.equal(expo.android.adaptiveIcon.backgroundColor, '#35136A');
    // Same colour as the logo's own plate and the intro behind it, so there is no seam.
    assert.equal(splash.backgroundColor, '#34116B');
  });

  it('configures expo-notifications with an existing Android icon and the icon colour', () => {
    const notifications = plugin('expo-notifications');
    assert.ok(readFileSync(new URL(String(notifications.icon), root)).length > 0);
    assert.equal(notifications.color, expo.android.adaptiveIcon.backgroundColor);
    assert.equal(notifications.sounds, undefined);
    assert.equal(notifications.enableBackgroundRemoteNotifications, undefined);
  });

  it('has a 1024x1024 RGB icon without alpha', () => {
    const png = readFileSync(new URL(expo.icon, root));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.equal(png.readUInt32BE(16), 1024);
    assert.equal(png.readUInt32BE(20), 1024);
    assert.equal(png[25], 2, 'colour type 2 (RGB, no alpha)');
  });
});

describe('eas.json', () => {
  it('keeps store ids on the production profile and submit placeholders without secrets', () => {
    assert.equal(eas.cli.appVersionSource, 'remote');
    assert.equal(eas.build.production.autoIncrement, true);
    assert.equal(eas.build.production.distribution, 'store');
    const submit = eas.submit.production;
    assert.equal(submit.ios.language, 'he');
    assert.match(submit.ios.appleId, /^REPLACE_WITH_/);
    assert.match(submit.ios.ascAppId, /^REPLACE_WITH_/);
    assert.match(submit.ios.appleTeamId, /^REPLACE_WITH_/);
    assert.equal(submit.android.track, 'internal');
    assert.equal(submit.android.releaseStatus, 'draft');
    assert.equal(submit.android.serviceAccountKeyPath, undefined);
    assert.equal(submit.ios.ascApiKeyPath, undefined);
    const raw = JSON.stringify(eas);
    assert.equal(raw.includes('PRIVATE KEY'), false);
    assert.equal(raw.includes('BEGIN '), false);
  });
});

describe('web icons', () => {
  const pngSize = (rel: string) => {
    const png = readFileSync(new URL(rel, root));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR', rel);
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  };

  it('lists manifest icons that exist at their stated size', () => {
    const manifest = JSON.parse(readFileSync(new URL('public/manifest.webmanifest', root), 'utf8'));
    assert.ok(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable'));
    for (const icon of manifest.icons) {
      assert.match(icon.src, /\?v=3$/);
      assert.equal(pngSize(`public/${icon.src.replace(/\?.*$/, '')}`), icon.sizes, icon.src);
    }
  });

  it('links an existing 180x180 home-screen icon and cache-busts icon urls', () => {
    const html = readFileSync(new URL('src/app/+html.tsx', root), 'utf8');
    const href = /rel="apple-touch-icon" sizes="180x180" href=\{`\$\{BASE\}\/([^?`]+)\?v=3`\}/.exec(html);
    assert.ok(href, 'apple-touch-icon link missing');
    assert.equal(pngSize(`public/${href[1]}`), '180x180');
    assert.equal(pngSize(expo.web.favicon), '48x48');
    assert.match(html, /rel="icon" href=\{`\$\{BASE\}\/favicon\.ico\?v=3`\}/);
    assert.match(html, /rel="manifest" href=\{`\$\{BASE\}\/manifest\.webmanifest\?v=3`\}/);
    assert.match(html, /content=\{OG_IMAGE\}/);
    assert.equal(pngSize('public/og-comen.png'), '1200x630');
  });
});
