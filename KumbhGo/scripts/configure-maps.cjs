/* eslint-env node, es2022 */
const fs = require('fs');
const path = require('path');

// Each supplied platform is updated independently, preserving the other key.
// An explicitly empty value disables the map for that platform on the next build.
function configureMaps(root, env) {
  const targets = [
    [
      'KUMBHGO_GOOGLE_MAPS_ANDROID_KEY',
      'android/google-maps.local.properties',
      '=',
    ],
    ['KUMBHGO_GOOGLE_MAPS_IOS_KEY', 'ios/GoogleMaps.local.xcconfig', ' = '],
  ].filter(([name]) => env[name] !== undefined);
  if (!targets.length) {
    throw new Error(
      'Set KUMBHGO_GOOGLE_MAPS_ANDROID_KEY or KUMBHGO_GOOGLE_MAPS_IOS_KEY before running configure:maps.',
    );
  }
  const values = targets.map(([name, relativePath, separator]) => {
    const key = env[name].trim();
    if (key && !/^[A-Za-z0-9_-]+$/.test(key)) {
      throw new Error(
        `${name} must contain a Google SDK API key without whitespace or special characters.`,
      );
    }
    return [relativePath, `${name}${separator}${key}\n`];
  });
  for (const [relativePath, content] of values) {
    const target = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
  }
}

if (require.main === module) {
  configureMaps(path.resolve(__dirname, '..'), process.env);
  console.log(
    'Native Google Maps configuration saved. Rebuild the app to apply it.',
  );
}

module.exports = { configureMaps };
