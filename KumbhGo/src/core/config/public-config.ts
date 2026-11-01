// Public defaults. Override with npm run configure before bundling; never add private credentials.
export const PUBLIC_CONFIG = {
  apiUrl: 'http://localhost:5000',
  sentryDsn: '',
  environment: 'development',
  release: '1.0.0',
};
