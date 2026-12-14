#!/usr/bin/env bash
set -e

if [ "$(id -u)" -eq 0 ]; then
  mkdir -p /app/data/servers /app/data/java
  chown -R singularity:singularity /app/data
  exec gosu singularity "$@"
fi

exec "$@"
