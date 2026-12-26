#!/usr/bin/env bash
set -euo pipefail

# Install the complete release-gate toolchain before running tests. A missing
# tool is a hard CI failure, never a skipped or deferred release gate.
source .github/scripts/bootstrap-ci-userland.sh
bootstrap_ci_userland

# Cloudflare Workers Builds terminates long-running build commands without a
# useful test summary. Shard the complete Vitest suite into four independent
# invocations; every test still runs, and a slow shard cannot hide its result.
for shard in 1/4 2/4 3/4 4/4; do
  echo "Running complete Vitest suite shard $shard"
  npm test -- --silent --shard="$shard"
done
npm run build
npm run evaluate:audio

# These checks require real Poppler CLI binaries; page count alone is not enough.
npm run sample-report:page-count
npm run sample-report
npm run sample-report:v2

# Always use a fresh local PostgreSQL 17 cluster. This keeps the integration
# suite genuinely multi-session while ensuring no persistent/production DB is used.
unset WORKER_FENCING_DATABASE_URL
PGDATA="$(mktemp -d "${TMPDIR:-/tmp}/reson8-pgdata.XXXXXX")"
PGPORT_CI="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')"
PGUSER_CI="$(id -un)"
PGSHARE="$(pg_config --sharedir)"

cleanup_postgres() {
  local result=$?
  trap - EXIT
  if [[ -n "${PGDATA:-}" && -d "$PGDATA" ]]; then
    if pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
      if ! pg_ctl -D "$PGDATA" -m fast -w stop; then
        echo "Failed to stop the disposable PostgreSQL test cluster cleanly" >&2
        result=1
      fi
    fi
    rm -rf "$PGDATA"
  fi
  exit "$result"
}
trap cleanup_postgres EXIT

initdb -D "$PGDATA" -L "$PGSHARE" --auth=trust --username="$PGUSER_CI" --no-instructions
pg_ctl -D "$PGDATA" -o "-h 127.0.0.1 -p $PGPORT_CI -F" -w start
createdb -h 127.0.0.1 -p "$PGPORT_CI" -U "$PGUSER_CI" reson8_worker_fencing_ci
export WORKER_FENCING_DATABASE_URL="postgresql://$PGUSER_CI@127.0.0.1:$PGPORT_CI/reson8_worker_fencing_ci"
bash .github/scripts/worker-fencing-postgres.sh

node scripts/release-gate-status.mjs
