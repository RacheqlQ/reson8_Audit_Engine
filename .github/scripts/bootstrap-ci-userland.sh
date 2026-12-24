#!/usr/bin/env bash
set -euo pipefail

# Cloudflare Workers Builds is an unprivileged Ubuntu runner. Install the
# release-gate binaries into a disposable conda-forge prefix; never use apt,
# sudo, a hosted database, or a persistent worker.
bootstrap_ci_userland() {
  local root="${TMPDIR:-/tmp}/reson8-ci-toolchain"
  local micromamba_version="2.10.0-0"
  local micromamba_sha256="701f39c06f8e6a670a0e186c8479b9e5c0502a2f0cda6cef65d83bdd2875e8bd"
  local archive="$root/micromamba-linux-64.tar.bz2"
  local prefix="$root/env"

  mkdir -p "$root"
  if [[ ! -x "$root/bin/micromamba" ]]; then
    mkdir -p "$root/bin"
    echo "Downloading pinned micromamba $micromamba_version"
    curl --fail --location --silent --show-error \
      "https://github.com/mamba-org/micromamba-releases/releases/download/$micromamba_version/micromamba-linux-64.tar.bz2" \
      --output "$archive"
    echo "$micromamba_sha256  $archive" | sha256sum --check --status || {
      echo "Pinned micromamba archive SHA-256 verification failed" >&2
      return 1
    }
    tar -xjf "$archive" -C "$root" bin/micromamba
    rm -f "$archive"
  fi

  export MAMBA_ROOT_PREFIX="$root/mamba-root"
  export MAMBA_NO_BANNER=1
  export CI_USERLAND="$prefix"

  if [[ ! -x "$prefix/bin/pdftotext" || ! -x "$prefix/bin/initdb" ]]; then
    echo "Creating disposable Poppler and PostgreSQL 17 toolchain"
    "$root/bin/micromamba" create --yes --channel conda-forge --strict-channel-priority \
      --prefix "$prefix" "poppler=26.12.0" "postgresql=17.12"
  else
    echo "Reusing the complete disposable CI toolchain"
  fi

  export PATH="$prefix/bin:$PATH"
  export LD_LIBRARY_PATH="$prefix/lib:${LD_LIBRARY_PATH:-}"
  export PGSHARE="$(pg_config --sharedir)"

  local tool
  for tool in pdftotext pdfinfo pdftoppm initdb pg_ctl psql createdb pg_config postgres; do
    command -v "$tool" >/dev/null 2>&1 || {
      echo "Required release-gate executable is missing after toolchain installation: $tool" >&2
      return 1
    }
    if ldd "$(command -v "$tool")" 2>/dev/null | grep -q "not found"; then
      echo "A shared library required by $tool is missing" >&2
      return 1
    fi
  done

  [[ -d "$PGSHARE" ]] || {
    echo "PostgreSQL shared-data directory reported by pg_config does not exist: $PGSHARE" >&2
    return 1
  }
  pg_config --version | grep -Eq '^PostgreSQL 17\\.' || {
    echo "The worker-fencing gate requires PostgreSQL 17; found: $(pg_config --version)" >&2
    return 1
  }

  echo "Release-gate toolchain ready:"
  pdftotext -v 2>&1 | head -n 1
  pg_config --version
  echo "PostgreSQL shared data: $PGSHARE"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  bootstrap_ci_userland
fi
