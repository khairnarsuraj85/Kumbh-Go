#!/bin/sh
set -eu
python -m flask --app run db upgrade
exec gunicorn --bind 0.0.0.0:5000 --workers 2 --timeout 60 run:app
