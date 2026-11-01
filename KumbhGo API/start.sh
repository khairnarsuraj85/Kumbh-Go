#!/bin/sh
set -eu
if [ "${RUN_DB_MIGRATIONS:-false}" = "true" ]; then
  python -m flask --app run db upgrade
fi
exec gunicorn --bind "0.0.0.0:${PORT:-5000}" --workers "${WEB_CONCURRENCY:-2}" --timeout "${GUNICORN_TIMEOUT:-60}" run:app
