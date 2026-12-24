#!/usr/bin/env bash
set -euo pipefail

# Cloudflare is the CI runner. The deploy command remains a safe echo only.
npm test
npm run build
npm run evaluate:audio

# PDF page-count and text checks use Poppler, matching the repository CI.
if command -v pdftotext >/dev/null 2>&1 && command -v pdfinfo >/dev/null 2>&1; then
  npm run sample-report
  npm run sample-report:v2
elif command -v apt-get >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then
  if apt-get update -y && apt-get install -y poppler-utils; then
    npm run sample-report
    npm run sample-report:v2
  else
    echo "SKIP: Poppler could not be installed; PDF page-count fixtures were not executed."
  fi
else
  echo "SKIP: Poppler is unavailable; PDF page-count fixtures were not executed."
fi

# The fenced PostgreSQL integration is opt-in and never points at production.
if [ -n "${WORKER_FENCING_DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  bash .github/scripts/worker-fencing-postgres.sh
else
  echo "SKIP: PostgreSQL fencing integration requires WORKER_FENCING_DATABASE_URL and psql."
fi
