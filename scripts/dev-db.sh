#!/usr/bin/env bash
# Start the persistent local PGlite Postgres server for development.
# Data is stored in .local/pgdata (gitignored) so it survives reboots.
#
#   scripts/dev-db.sh
#   PGLITE_PORT=54330 scripts/dev-db.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PGLITE_PORT:-54330}"
PG_RUNTIME="${ROOT}/.local/pg"
DATA_DIR="${ROOT}/.local/pgdata"

# Prefer Node 22 on macOS (Homebrew) because Node 26 breaks buffer-equal-constant-time.
if [ -d "/opt/homebrew/opt/node@22/bin" ]; then
  export PATH="/opt/homebrew/opt/node@22/bin:${PATH}"
fi

mkdir -p "${PG_RUNTIME}" "${DATA_DIR}"

if [ ! -x "${PG_RUNTIME}/node_modules/.bin/pglite-server" ]; then
  echo "==> Installing local PGlite runtime into .local/pg ..."
  (
    cd "${PG_RUNTIME}"
    if [ ! -f package.json ]; then
      npm init -y >/dev/null
    fi
    npm install --no-audit --no-fund @electric-sql/pglite@0.6.4 @electric-sql/pglite-socket@0.3.5
  )
fi

echo "==> Starting local PGlite Postgres on 127.0.0.1:${PORT} (data: ${DATA_DIR})"
cd "${PG_RUNTIME}"
exec node node_modules/.bin/pglite-server \
  --port="${PORT}" \
  --max-connections=6 \
  --db="${DATA_DIR}"
