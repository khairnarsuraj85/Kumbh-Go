const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, '..', 'src', 'core', 'config', 'public-config.ts');
const source = fs.readFileSync(configPath, 'utf8');
const findValue = name => {
  const match = source.match(new RegExp(`["']?${name}["']?\\s*:\\s*["']([^"']+)["']`));
  return match?.[1];
};

const environment = findValue('environment');
const apiUrl = findValue('apiUrl');
if (environment !== 'production')
  throw new Error('Release builds require APP_ENV=production. Run npm run configure first.');
if (!apiUrl)
  throw new Error('Release builds require KUMBHGO_API_URL. Run npm run configure first.');

let parsed;
try {
  parsed = new URL(apiUrl);
} catch {
  throw new Error('Release builds require a valid production API URL.');
}
if (
  parsed.protocol !== 'https:' ||
  ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'].includes(parsed.hostname) ||
  parsed.hostname.endsWith('.localhost')
)
  throw new Error('Release builds require an HTTPS API URL, not a localhost address.');
