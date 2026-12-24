#!/usr/bin/env bash
set -euo pipefail

# Cloudflare is the CI runner. The deploy command remains a safe echo only.
npm test
npm run build
npm run evaluate:audio

# Always validate the actual generated PDF bytes and exact 6/11-page contracts using the existing PDF parser.
npm run sample-report:page-count

# Poppler adds independent text extraction, bounding-box, overlap and raster checks.
if command -v pdftotext >/dev/null 2>&1 && command -v pdfinfo >/dev/null 2>&1; then
  npm run sample-report
  npm run sample-report:v2
elif command -v apt-get >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then
  if apt-get update -y && apt-get install -y poppler-utils; then
    npm run sample-report
    npm run sample-report:v2
  else
    echo "BLOCKED RELEASE GATE: Poppler could not be installed; PDF text, geometry, overlap and raster checks were not executed."
  fi
else
  echo "BLOCKED RELEASE GATE: Poppler is unavailable; PDF text, geometry, overlap and raster checks were not executed."
fi

# The fenced PostgreSQL integration is opt-in and never points at production.
if [ -n "${WORKER_FENCING_DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  bash .github/scripts/worker-fencing-postgres.sh
else
  echo "BLOCKED RELEASE GATE: PostgreSQL fencing integration requires an isolated WORKER_FENCING_DATABASE_URL and psql."
fi
