/* eslint-env jest */
import fs from 'fs';
import os from 'os';
import path from 'path';
const { configureMaps } = require('../scripts/configure-maps.cjs');

let directory;
beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'kumbhgo-maps-'));
});
afterEach(() => {
  const target = path.resolve(directory);
  if (
    path.dirname(target) !== path.resolve(os.tmpdir()) ||
    !path.basename(target).startsWith('kumbhgo-maps-')
  ) {
    throw new Error(
      'Refusing to remove a path outside the test temporary directory.',
    );
  }
  fs.rmSync(target, { recursive: true, force: true });
});

test('configures both native targets and leaves the other platform intact when updating one key', () => {
  configureMaps(directory, {
    KUMBHGO_GOOGLE_MAPS_ANDROID_KEY: 'test_android_client_key',
    KUMBHGO_GOOGLE_MAPS_IOS_KEY: 'test_ios_client_key',
  });
  configureMaps(directory, {
    KUMBHGO_GOOGLE_MAPS_ANDROID_KEY: 'updated_android_key',
  });
  expect(
    fs.readFileSync(
      path.join(directory, 'android/google-maps.local.properties'),
      'utf8',
    ),
  ).toBe('KUMBHGO_GOOGLE_MAPS_ANDROID_KEY=updated_android_key\n');
  expect(
    fs.readFileSync(
      path.join(directory, 'ios/GoogleMaps.local.xcconfig'),
      'utf8',
    ),
  ).toBe('KUMBHGO_GOOGLE_MAPS_IOS_KEY = test_ios_client_key\n');
});

test('rejects native configuration injection before writing either target', () => {
  expect(() =>
    configureMaps(directory, {
      KUMBHGO_GOOGLE_MAPS_ANDROID_KEY: 'test_android_client_key',
      KUMBHGO_GOOGLE_MAPS_IOS_KEY: 'bad\nOTHER_SETTING = injected',
    }),
  ).toThrow('without whitespace or special characters');
  expect(fs.readdirSync(directory)).toEqual([]);
});

test('does not erase existing keys when no map environment variables are supplied', () => {
  configureMaps(directory, {
    KUMBHGO_GOOGLE_MAPS_ANDROID_KEY: 'test_android_client_key',
  });
  expect(() => configureMaps(directory, {})).toThrow(
    'Set KUMBHGO_GOOGLE_MAPS_ANDROID_KEY',
  );
  expect(
    fs.readFileSync(
      path.join(directory, 'android/google-maps.local.properties'),
      'utf8',
    ),
  ).toContain('test_android_client_key');
});
