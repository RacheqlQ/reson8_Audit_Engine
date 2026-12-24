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

# Poppler provides independent text extraction, geometry, overlap and raster checks.
if command -v pdftotext >/dev/null 2>&1 && command -v pdfinfo >/dev/null 2>&1; then
  npm run sample-report
  npm run sample-report:v2
elif command -v apt-get >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then
  if apt-get update -y && apt-get install -y poppler-utils; then
    npm run sample-report
    npm run sample-report:v2
  else
    blocked_gates+=("Poppler installation failed; PDF text, geometry, overlap and raster checks did not execute.")
  fi
else
  blocked_gates+=("Poppler is unavailable; PDF text, geometry, overlap and raster checks did not execute.")
fi

# This integration test must use an isolated database, never production.
if [ -n "${WORKER_FENCING_DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  bash .github/scripts/worker-fencing-postgres.sh
else
  blocked_gates+=("PostgreSQL worker-fencing integration did not execute; an isolated WORKER_FENCING_DATABASE_URL and psql are required.")
fi

# Exit non-zero whenever any release-critical validation was skipped.
node scripts/release-gate-status.mjs "${blocked_gates[@]}"
