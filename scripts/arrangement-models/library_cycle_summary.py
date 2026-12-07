#!/usr/bin/env python3
"""Aggregate the per-track simulated-listening review packets into one corpus index.

Reads every ``*__simulated-review.json`` in the predictions directory and emits a
JSON index plus a Markdown table. It reports only what the packets contain:
boundary concurrence between independent sources, form-hypothesis fit and any
refusal, and label confidence. It never computes accuracy.
"""
from __future__ import annotations

import argparse
import json
import statistics
from datetime import datetime, timezone
from pathlib import Path


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def duration_of(track_id: str, review: dict, predictions_dir: Path):
    structural = predictions_dir / f"{track_id}__structural.json"
    if structural.is_file():
        value = load(structural).get("audio", {}).get("duration_seconds")
        if value is not None:
            return value
    return review.get("durationSeconds")


def summarise(track_id: str, review: dict, predictions_dir: Path) -> dict:
    segments = review.get("segments", [])
    concurrence = [float(s.get("evidenceConcurrence", 0.0)) for s in segments]
    confidences = [s.get("labelConfidence", "unknown") for s in segments]
    form = review.get("formHypothesis", {}) or {}
    fit = form.get("formFit", {}) or {}

    distribution: dict[str, int] = {}
    for segment in segments:
        label = segment.get("proposedSemanticLabel") or segment.get("label") or "unknown"
        distribution[label] = distribution.get(label, 0) + 1

    return {
        "trackId": track_id,
        "audioSha256": review.get("audioSha256"),
        "durationSeconds": duration_of(track_id, review, predictions_dir),
        "sourceCount": review.get("sourceCount"),
        "segmentCount": len(segments),
        "conventionAssumed": form.get("conventionAssumed"),
        "popLabelsApplied": form.get("popLabelsApplied"),
        "forcedLabels": form.get("forcedLabels"),
        "formFitScore": fit.get("score"),
        "formFitBand": fit.get("band"),
        "repeatedDurationShare": fit.get("repeatedDurationShare"),
        "refusalReason": form.get("refusalReason"),
        "labelDistribution": distribution,
        "confidenceDistribution": {c: confidences.count(c) for c in sorted(set(confidences))},
        "concurrence": {
            "mean": round(statistics.fmean(concurrence), 3) if concurrence else None,
            "median": round(statistics.median(concurrence), 3) if concurrence else None,
            "max": max(concurrence) if concurrence else None,
            "segments_at_or_above_0_8": sum(1 for value in concurrence if value >= 0.8),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--predictions-dir", required=True, type=Path)
    parser.add_argument("--json-output", required=True, type=Path)
    parser.add_argument("--markdown-output", required=True, type=Path)
    args = parser.parse_args()

    reviews = sorted(args.predictions_dir.glob("*__simulated-review.json"))
    if not reviews:
        parser.error("no review packets found")

    rows = []
    for path in reviews:
        track_id = path.name.replace("__simulated-review.json", "")
        rows.append(summarise(track_id, load(path), args.predictions_dir))

    rows.sort(key=lambda row: row["trackId"])
    document = {
        "schema": "reson8.library-listening-cycle-summary",
        "schema_version": "1.0.0",
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "trackCount": len(rows),
        "popVocabularyApplied": sum(1 for row in rows if row["popLabelsApplied"]),
        "neutralRefusals": sum(1 for row in rows if not row["popLabelsApplied"]),
        "disclosure": (
            "Machine-provisional. Concurrence is agreement between independent detectors, "
            "not accuracy and not semantic consensus. No human annotation exists for these tracks."
        ),
        "tracks": rows,
    }
    args.json_output.parent.mkdir(parents=True, exist_ok=True)
    args.json_output.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")

    lines = [
        "| Track | Dur (s) | Segs | Form fit | Vocabulary | Labels | Mean concurrence |",
        "|---|---|---|---|---|---|---|",
    ]
    for row in rows:
        vocabulary = "pop" if row["popLabelsApplied"] else "structural-neutral"
        labels = ", ".join(f"{name}×{count}" for name, count in sorted(row["labelDistribution"].items()))
        lines.append(
            f"| {row['trackId']} | {row['durationSeconds']} | {row['segmentCount']} | "
            f"{row['formFitBand']} ({row['formFitScore']}) | {vocabulary} | {labels} | "
            f"{row['concurrence']['mean']} |"
        )
    args.markdown_output.parent.mkdir(parents=True, exist_ok=True)
    args.markdown_output.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"status": "completed", "tracks": len(rows), "json": str(args.json_output)}))


if __name__ == "__main__":
    main()
