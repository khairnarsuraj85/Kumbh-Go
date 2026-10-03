const fs = require('fs');
const url = process.env.KUMBHGO_API_URL || 'http://localhost:5000';
const parsed = new URL(url);
if (
  !['http:', 'https:'].includes(parsed.protocol) ||
  parsed.username ||
  parsed.password ||
  parsed.search ||
  parsed.hash
)
  throw new Error(
    'Use a public HTTP(S) API origin without credentials or query.',
  );
if (process.env.APP_ENV === 'production' && parsed.protocol !== 'https:')
  throw new Error('Production requires HTTPS.');
const config = {
  mapTileUrl:
    process.env.KUMBHGO_MAP_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  apiUrl: url.replace(/\/$/, ''),
  sentryDsn: process.env.SENTRY_DSN || '',
  environment: process.env.APP_ENV || 'development',
  release: process.env.APP_RELEASE || '1.0.0',
};
fs.writeFileSync(
  'src/core/config/public-config.ts',
  '// Generated public build configuration. Never include secrets.\nexport const PUBLIC_CONFIG = ' +
    JSON.stringify(config) +
    ';\n',
);
