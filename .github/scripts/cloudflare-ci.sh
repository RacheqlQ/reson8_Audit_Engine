#!/usr/bin/env bash
set -euo pipefail

# Cloudflare Workers Builds runs as an unprivileged user. Install the required
# command-line tools into a disposable userland instead of relying on sudo/apt install.
source .github/scripts/bootstrap-ci-userland.sh
bootstrap_ci_userland

npm test
npm run build
npm run evaluate:audio

# The page-count gate is independent from text/layout validation.
npm run sample-report:page-count

blocked_gates=()

if command -v pdftotext >/dev/null 2>&1 && command -v pdfinfo >/dev/null 2>&1 && command -v pdftoppm >/dev/null 2>&1; then
  npm run sample-report
  npm run sample-report:v2
else
  blocked_gates+=("Poppler tools could not be bootstrapped in the ephemeral Cloudflare runner; PDF text, geometry, overlap and raster checks did not execute.")
fi

# Use a disposable PostgreSQL cluster owned by the current unprivileged build user.
# No production database URL or persistent service is used.
if [ -z "${WORKER_FENCING_DATABASE_URL:-}" ] && command -v initdb >/dev/null 2>&1 && command -v pg_ctl >/dev/null 2>&1 && command -v psql >/dev/null 2>&1; then
  PGDATA="$(mktemp -d "${TMPDIR:-/tmp}/reson8-pgdata.XXXXXX")"
  PGPORT_CI=55432
  if initdb -D "$PGDATA" -L "$CI_USERLAND/root/usr/share/postgresql/16" --auth=trust --username="$(id -un)" &&
     pg_ctl -D "$PGDATA" -o "-h 127.0.0.1 -p $PGPORT_CI -F" -w start; then
    export WORKER_FENCING_DATABASE_URL="postgresql://$(id -un)@127.0.0.1:$PGPORT_CI/reson8_worker_fencing_ci"
    createdb -h 127.0.0.1 -p "$PGPORT_CI" -U "$(id -un)" reson8_worker_fencing_ci
    bash .github/scripts/worker-fencing-postgres.sh
    pg_ctl -D "$PGDATA" -m fast -w stop
    rm -rf "$PGDATA"
  else
    blocked_gates+=("Disposable PostgreSQL could not initialize or start; worker-fencing integration did not execute.")
  fi
elif [ -n "${WORKER_FENCING_DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  bash .github/scripts/worker-fencing-postgres.sh
else
  blocked_gates+=("PostgreSQL worker-fencing integration did not execute; portable PostgreSQL binaries are unavailable.")
fi

node scripts/release-gate-status.mjs "${blocked_gates[@]}"
