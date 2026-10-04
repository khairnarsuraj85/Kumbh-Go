const fs = require('fs');
const environment = (process.env.APP_ENV || 'development').toLowerCase();
const configuredUrl = process.env.KUMBHGO_API_URL;
if (environment === 'production' && !configuredUrl)
  throw new Error('Set KUMBHGO_API_URL to the production HTTPS API before configuring a release.');
const url = configuredUrl || 'http://localhost:5000';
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
if (environment === 'production') {
  if (parsed.protocol !== 'https:')
    throw new Error('Production requires an HTTPS API URL.');
  if (
    ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'].includes(parsed.hostname) ||
    parsed.hostname.endsWith('.localhost')
  )
    throw new Error('Production API URL cannot point to localhost.');
}
const config = {
  mapTileUrl:
    process.env.KUMBHGO_MAP_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  apiUrl: url.replace(/\/$/, ''),
  sentryDsn: process.env.SENTRY_DSN || '',
  environment,
  release: process.env.APP_RELEASE || '1.0.0',
};
fs.writeFileSync(
  'src/core/config/public-config.ts',
  '// Generated public build configuration. Never include secrets.\nexport const PUBLIC_CONFIG = ' +
    JSON.stringify(config) +
    ';\n',
);
