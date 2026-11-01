import * as Sentry from '@sentry/react-native';
import { PUBLIC_CONFIG } from './config/public-config';

type Diagnostic = {
  event_id?: string;
  timestamp?: number;
  platform?: string;
  level?: Sentry.ErrorEvent['level'];
  release?: string;
  environment?: string;
  exception?: Sentry.ErrorEvent['exception'];
};
export function sanitizeEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  const clean: Diagnostic = {
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    release: event.release,
    environment: event.environment,
  };
  clean.exception = {
    values: (event.exception?.values ?? []).map(error => ({
      type: 'ApplicationError',
      value: 'Details redacted',
      stacktrace: {
        frames: (error.stacktrace?.frames ?? []).map(frame => ({
          filename: frame.filename?.split('?')[0],
          function: frame.function,
          lineno: frame.lineno,
          colno: frame.colno,
          in_app: frame.in_app,
        })),
      },
    })),
  };
  return { ...clean, type: undefined };
}
export function initializeMonitoring() {
  if (!PUBLIC_CONFIG.sentryDsn) return;
  Sentry.init({
    dsn: PUBLIC_CONFIG.sentryDsn,
    environment: PUBLIC_CONFIG.environment,
    release: PUBLIC_CONFIG.release,
    sendDefaultPii: false,
    enableNative: false,
    enableNativeCrashHandling: false,
    enableAutoSessionTracking: false,
    tracesSampleRate: 0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    beforeBreadcrumb: () => null,
    beforeSend: sanitizeEvent,
  });
}

export function capturePartnerFailure(
  feature: 'hotel' | 'restaurant' | 'parking' | 'partner' | 'guide',
  operation: string,
  _error: unknown,
) {
  const safeOperation = operation.replace(/[^a-z_]/gi, '').slice(0, 40);
  // Keep user data, API messages, tokens, and file metadata out of telemetry.
  const report = new Error(`${feature} workflow failed (${safeOperation}).`);
  Sentry.withScope(scope => {
    scope.setTag('feature', feature);
    scope.setTag('operation', safeOperation);
    Sentry.captureException(report);
  });
}
