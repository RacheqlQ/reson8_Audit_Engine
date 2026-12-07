#!/usr/bin/env bash
# Run the full simulated-listening chain over every recording in the reference library.
#
#   structural_analysis  -> form_labeler -> simulated panel -> MSAF -> coordinator
#
# Each stage is independent; a failure in one track is recorded and the run continues.
# All outputs are machine-provisional and land in 03_ANALYSIS/genre_predictions/simulated/.
#
# Usage: library_listening_cycle.sh <library-root> <engine-root> [track-id ...]
set -u

LIB="${1:?library root required}"
ENGINE="${2:?engine root required}"
shift 2 || true

OUT="$LIB/03_ANALYSIS/genre_predictions/simulated"
AUDIO_DIR="$LIB/02_AUDIO_LIBRARY/regional_collections"
MSAF_PY="$LIB/09_STATE/private_models/msaf-venv/Scripts/python.exe"
LOG="$LIB/09_STATE/run_history/$(date +%Y-%m-%d)_library_listening_cycle.log"

mkdir -p "$OUT" "$(dirname "$LOG")"

declare -A TRACKS=(
  [bolani-gusle-serbia]="bolani_dojcin_gusle_serbia.wav"
  [rebetiko-abatzi-1936]="margarita_rebetiko_abatzi_1936.wav"
  [rebetiko-eskenazi-1932]="neo_hasapaki_rebetiko_eskenazi_1932.wav"
  [rimur-iceland]="numa_rimur_extract_iceland.wav"
  [punta-belize]="punta_music_example_belize.wav"
  [tuvan-kargyraa]="tuvan_internationale_vocal_kargyraa.wav"
  [tuvan-anthem]="tuvan_national_anthem.wav"
)

if [ "$#" -gt 0 ]; then
  SELECTED=("$@")
else
  SELECTED=("${!TRACKS[@]}")
fi

for id in "${SELECTED[@]}"; do
  file="${TRACKS[$id]:-}"
  audio="$AUDIO_DIR/$file"
  if [ -z "$file" ] || [ ! -f "$audio" ]; then
    echo "SKIP $id (audio missing)" | tee -a "$LOG"
    continue
  fi

  echo "=== $id $(date -u +%FT%TZ) ===" | tee -a "$LOG"

  python "$ENGINE/scripts/arrangement-models/structural_analysis.py" \
    --audio "$audio" --output "$OUT/${id}__structural.json" >>"$LOG" 2>&1 \
    || echo "FAIL structural $id" | tee -a "$LOG"

  python "$ENGINE/scripts/arrangement-models/form_labeler.py" \
    --structural "$OUT/${id}__structural.json" --output "$OUT/${id}__form.json" >>"$LOG" 2>&1 \
    || echo "FAIL form $id" | tee -a "$LOG"

  python "$ENGINE/scripts/arrangement-models/simulated_listening_panel.py" \
    --audio "$audio" --output "$OUT/${id}__simulated.json" >>"$LOG" 2>&1 \
    || echo "FAIL panel $id" | tee -a "$LOG"

  if [ -x "$MSAF_PY" ]; then
    "$MSAF_PY" "$ENGINE/scripts/arrangement-models/msaf_boundary_adapter.py" \
      --audio "$audio" --output "$OUT/${id}__msaf-foote.json" >>"$LOG" 2>&1 \
      || echo "FAIL msaf $id" | tee -a "$LOG"
  else
    echo "WARN msaf interpreter missing, continuing with 4 sources" | tee -a "$LOG"
  fi

  python "$ENGINE/scripts/arrangement-models/simulated_listening_coordinator.py" \
    --predictions "$OUT/${id}__simulated.json" --audio "$audio" \
    --output "$OUT/${id}__simulated-review.json" \
    --structural "$OUT/${id}__structural.json" --form "$OUT/${id}__form.json" \
    --msaf-boundaries "$OUT/${id}__msaf-foote.json" \
    --labelled-predictions "$OUT/${id}__labelled.json" >>"$LOG" 2>&1 \
    || echo "FAIL coordinator $id" | tee -a "$LOG"

  echo "done $id" | tee -a "$LOG"
done
