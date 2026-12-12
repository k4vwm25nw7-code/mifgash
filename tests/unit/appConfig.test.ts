/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const root = new URL('../../', import.meta.url);
const { expo } = JSON.parse(readFileSync(new URL('app.json', root), 'utf8'));

function plugin(name: string): Record<string, unknown> {
  const entry = expo.plugins.find((p: unknown) => (Array.isArray(p) ? p[0] : p) === name);
  assert.ok(entry, `${name} plugin missing`);
  return Array.isArray(entry) ? entry[1] : {};
}

describe('app.json', () => {
  it('has the store ids, scheme and versions', () => {
    assert.equal(expo.name, 'Mifgash');
    assert.equal(expo.slug, 'mifgash');
    assert.equal(expo.scheme, 'mifgash');
    assert.equal(expo.ios.bundleIdentifier, 'com.mifgash.app');
    assert.equal(expo.android.package, 'com.mifgash.app');
    assert.equal(expo.ios.buildNumber, '1');
    assert.equal(expo.android.versionCode, 1);
    assert.equal(expo.orientation, 'portrait');
    assert.equal(expo.ios.supportsTablet, false);
    assert.equal(expo.ios.config.usesNonExemptEncryption, false);
    assert.equal(expo.experiments.baseUrl, '/mifgash');
  });

  it('shows the Hebrew name and forces RTL', () => {
    const he = JSON.parse(readFileSync(new URL(expo.locales.he, root), 'utf8'));
    assert.equal(he.ios.CFBundleDisplayName, 'מפגש');
    assert.equal(he.android.app_name, 'מפגש');
    assert.equal(expo.ios.infoPlist.CFBundleAllowMixedLocalizations, true);
    assert.deepEqual(plugin('expo-localization'), { supportsRTL: true, forcesRTL: true });
  });

  it('asks for photos only, never camera or microphone', () => {
    const picker = plugin('expo-image-picker');
    assert.match(String(picker.photosPermission), /[֐-׿]/);
    assert.equal(picker.cameraPermission, false);
    assert.equal(picker.microphonePermission, false);
  });

  it('configures expo-notifications with an existing Android icon and the brand colour', () => {
    const notifications = plugin('expo-notifications');
    assert.ok(readFileSync(new URL(String(notifications.icon), root)).length > 0);
    assert.equal(notifications.color, expo.android.adaptiveIcon.backgroundColor);
  });

  it('has a 1024x1024 RGB icon without alpha', () => {
    const png = readFileSync(new URL(expo.icon, root));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.equal(png.readUInt32BE(16), 1024);
    assert.equal(png.readUInt32BE(20), 1024);
    assert.equal(png[25], 2, 'colour type 2 (RGB, no alpha)');
  });
});
