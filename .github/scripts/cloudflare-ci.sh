#!/usr/bin/env bash
set -euo pipefail

# Cloudflare is the CI runner. The deploy command remains a safe echo only.
npm test
npm run build
npm run evaluate:audio

# Validate exact page counts using generated PDF bytes and the existing parser.
npm run sample-report:page-count

# Release readiness is fail-closed: a successful build must not hide skipped checks.
blocked_gates=()

# Try to make the independent PDF and database checks available on the ephemeral
# Cloudflare runner. This creates no persistent service and never touches production.
SUDO=()
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO=(sudo)
fi
if { [ "$(id -u)" -eq 0 ] || [ "${#SUDO[@]}" -gt 0 ]; } && command -v apt-get >/dev/null 2>&1; then
  if ! { command -v pdftotext >/dev/null 2>&1 && command -v pdfinfo >/dev/null 2>&1 && command -v psql >/dev/null 2>&1 && command -v service >/dev/null 2>&1; }; then
    echo "Installing ephemeral CI-only Poppler and PostgreSQL prerequisites"
    if "${SUDO[@]}" apt-get update -y && "${SUDO[@]}" apt-get install -y poppler-utils postgresql postgresql-client; then
      echo "Installed CI prerequisites"
    else
      echo "CI prerequisite installation was unavailable; mandatory gates will report blockers"
    fi
  fi
fi

# Poppler provides independent text extraction, geometry, overlap and raster checks.
if command -v pdftotext >/dev/null 2>&1 && command -v pdfinfo >/dev/null 2>&1; then
  npm run sample-report
  npm run sample-report:v2
else
  blocked_gates+=("Poppler is unavailable; PDF text, geometry, overlap and raster checks did not execute.")
fi

# This integration test must use an isolated database, never production.
# Prefer an explicitly supplied isolated test URL. Otherwise start a disposable
# PostgreSQL service inside this single CI job and discard it with the runner.
if [ -n "${WORKER_FENCING_DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  bash .github/scripts/worker-fencing-postgres.sh
elif command -v psql >/dev/null 2>&1 && command -v service >/dev/null 2>&1 && { [ "$(id -u)" -eq 0 ] || [ "${#SUDO[@]}" -gt 0 ]; }; then
  echo "Starting disposable PostgreSQL for worker-fencing integration"
  if "${SUDO[@]}" service postgresql start; then
    DB_NAME="reson8_worker_fencing_ci"
    DB_PASSWORD="reson8_ci_ephemeral_only"
    if [ "$(id -u)" -eq 0 ] && command -v runuser >/dev/null 2>&1; then
      run_as_postgres() { runuser -u postgres -- "$@"; }
    else
      run_as_postgres() { sudo -u postgres "$@"; }
    fi
    if run_as_postgres psql -v ON_ERROR_STOP=1 -c "ALTER ROLE postgres WITH PASSWORD '$DB_PASSWORD'" &&
       run_as_postgres createdb "$DB_NAME"; then
      export WORKER_FENCING_DATABASE_URL="postgresql://postgres:$DB_PASSWORD@127.0.0.1:5432/$DB_NAME"
      bash .github/scripts/worker-fencing-postgres.sh
    else
      blocked_gates+=("Disposable PostgreSQL could not be initialized; worker-fencing integration did not execute.")
    fi
  else
    blocked_gates+=("Disposable PostgreSQL could not start; worker-fencing integration did not execute.")
  fi
else
  blocked_gates+=("PostgreSQL worker-fencing integration did not execute; no isolated database or local PostgreSQL service is available.")
fi

# Exit non-zero whenever any release-critical validation was skipped.
node scripts/release-gate-status.mjs "${blocked_gates[@]}"
