#!/usr/bin/env bash
set -euo pipefail

bootstrap_ci_userland() {
  if command -v pdftotext >/dev/null 2>&1 &&
     command -v pdfinfo >/dev/null 2>&1 &&
     command -v pdftoppm >/dev/null 2>&1 &&
     command -v initdb >/dev/null 2>&1 &&
     command -v pg_ctl >/dev/null 2>&1 &&
     command -v psql >/dev/null 2>&1; then
    echo "PDF and PostgreSQL release-gate tools are already available"
    return 0
  fi

  for tool in apt-get apt-cache dpkg-deb; do
    command -v "$tool" >/dev/null 2>&1 || {
      echo "Cannot bootstrap CI tools: $tool is missing from the Cloudflare build image" >&2
      return 0
    }
  done

  export CI_USERLAND="${TMPDIR:-/tmp}/reson8-ci-userland"
  mkdir -p "$CI_USERLAND/debs" "$CI_USERLAND/root" "$CI_USERLAND/apt/lists/partial" "$CI_USERLAND/apt/archives/partial"
  local -a apt_options=(
    -o "Dir::State::lists=$CI_USERLAND/apt/lists"
    -o "Dir::Cache::archives=$CI_USERLAND/apt/archives"
    -o "Debug::NoLocking=1"
  )
  echo "Refreshing package indexes into temporary CI storage"
  if ! apt-get "${apt_options[@]}" update; then
    echo "Cannot refresh temporary package indexes; PDF/PostgreSQL tools remain unavailable" >&2
    return 0
  fi

  # The worker-fencing gate only needs the PostgreSQL server/client binaries.\n  # Ubuntu noble does not publish a postgresql-contrib-16 candidate in every\n  # configured mirror; contrib is not required for initdb, pg_ctl, createdb or psql.\n  local packages=(poppler-utils postgresql-16 postgresql-client-16)
  local dependency_output
  dependency_output="$(apt-cache "${apt_options[@]}" depends --recurse --no-recommends --no-suggests --no-conflicts --no-breaks --no-replaces --no-enhances "${packages[@]}" 2>/dev/null || true)"

  mapfile -t candidates < <(
    {
      printf '%s\n' "${packages[@]}"
      printf '%s\n' "$dependency_output" | awk '/^[[:space:]]*(PreDepends|Depends):/ { p=$2; if (p !~ /^</ && p !~ /^\|/) print p }'
    } | sed 's/:any$//; s/:amd64$//' | sort -u
  )

  # The runner may report host-installed packages through dpkg-query even when
  # their executables are not on PATH or their files are outside our extracted
  # userland. Always download the dependency closure into the disposable root.
  local -a download=()
  local package
  for package in "${candidates[@]}"; do
    apt-cache "${apt_options[@]}" show "$package" >/dev/null 2>&1 || continue
    download+=("$package")
  done

  if (("${#download[@]}" > 0)); then
    echo "Downloading unprivileged, ephemeral PDF/PostgreSQL packages (${#download[@]} packages)"
    (cd "$CI_USERLAND/debs" && apt-get "${apt_options[@]}" download "${download[@]}")
  fi

  local deb
  shopt -s nullglob
  local debs=("$CI_USERLAND"/debs/*.deb)
  if (("${#debs[@]}" == 0)); then
    echo "No package archives were available for ephemeral CI tools" >&2
    return 0
  fi
  for deb in "${debs[@]}"; do
    dpkg-deb -x "$deb" "$CI_USERLAND/root"
  done

  export PATH="$CI_USERLAND/root/usr/lib/postgresql/16/bin:$CI_USERLAND/root/usr/bin:$CI_USERLAND/root/usr/sbin:$PATH"
  export LD_LIBRARY_PATH="$CI_USERLAND/root/usr/lib/x86_64-linux-gnu:$CI_USERLAND/root/lib/x86_64-linux-gnu:$CI_USERLAND/root/usr/lib/postgresql/16/lib:${LD_LIBRARY_PATH:-}"
  export PGSHARE="$CI_USERLAND/root/usr/share/postgresql/16"
  export PGDATA="$CI_USERLAND/pgdata"

  for tool in pdftotext pdfinfo pdftoppm initdb pg_ctl psql; do
    if ! command -v "$tool" >/dev/null 2>&1; then
      echo "Ephemeral package extraction did not provide required tool: $tool" >&2
      continue
    fi
    if ldd "$(command -v "$tool")" 2>/dev/null | grep -q "not found"; then
      echo "A shared library required by $tool is missing" >&2
    fi
  done
}
