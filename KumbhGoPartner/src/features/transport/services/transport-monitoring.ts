import * as Sentry from '@sentry/react-native';

export function captureTransportFailure(
  operation: string,
  _error: unknown,
) {
  const safeOperation = operation.replace(/[^a-z_]/gi, '').slice(0, 40);
  // Never forward API error text or user supplied data to telemetry.
  const report = new Error(`Transport workflow failed (${safeOperation}).`);
  Sentry.withScope(scope => {
    scope.setTag('feature', 'transport');
    scope.setTag('operation', safeOperation);
    Sentry.captureException(report);
  });
}
