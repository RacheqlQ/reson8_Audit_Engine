#!/usr/bin/env python3
"""Validate predicted sections against synthetic ground truth.

Ground truth is produced by synthetic_fixture_generator.py from its construction
spec, not by any detector and not by a human. This gives a non-circular check of
boundary placement and label recovery on test signals.

It is NOT human accuracy and must never be reported as such. No production
classifier, RAAJ human_approved store or benchmark guard is affected.

Usage:
  python validate_synthetic_ground_truth.py \
    --ground-truth GT.json --predictions REVIEW.json --output RESULT.json
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

TOLERANCES = (1.0, 2.0, 3.0, 5.0)


def boundary_metrics(predicted, reference, tolerance):
    matched_reference = set()
    true_positives = 0
    for time in predicted:
        best_index, best_distance = -1, tolerance + 1
        for index, other in enumerate(reference):
            if index in matched_reference:
                continue
            distance = abs(other - time)
            if distance < best_distance:
                best_index, best_distance = index, distance
        if best_index >= 0 and best_distance <= tolerance:
            matched_reference.add(best_index)
            true_positives += 1
    precision = true_positives / len(predicted) if predicted else 0.0
    recall = true_positives / len(reference) if reference else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {
        "toleranceSeconds": tolerance,
        "matched": true_positives,
        "predicted": len(predicted),
        "reference": len(reference),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ground-truth", required=True, type=Path)
    parser.add_argument("--predictions", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()

    truth = json.loads(args.ground_truth.read_text(encoding="utf-8"))
    packet = json.loads(args.predictions.read_text(encoding="utf-8"))
    if truth["audio"]["sha256"] != packet.get("audioSha256"):
        parser.error("audio hash mismatch: ground truth and predictions describe different files")
    if truth.get("notHumanAnnotation") is not True:
        parser.error("ground truth must be explicitly marked notHumanAnnotation")

    reference_times = [section["startSeconds"] for section in truth["sections"][1:]]
    predicted_segments = [segment for segment in packet.get("segments", [])]
    predicted_times = [segment["startSeconds"] for segment in predicted_segments[1:]]

    metrics = [boundary_metrics(predicted_times, reference_times, tolerance) for tolerance in TOLERANCES]

    predicted_labels = [segment.get("proposedSemanticLabel") for segment in predicted_segments]
    truth_labels = [section["label"] for section in truth["sections"]]

    # Time-based comparison is the meaningful one: it still works when the
    # detected section count differs from the construction.
    at_midpoint = []
    for section in truth["sections"]:
        midpoint = (section["startSeconds"] + section["endSeconds"]) / 2
        covering = next(
            (segment for segment in predicted_segments
             if segment["startSeconds"] <= midpoint < segment["endSeconds"]),
            None,
        )
        at_midpoint.append({
            "referenceLabel": section["label"],
            "predictedLabel": covering.get("proposedSemanticLabel") if covering else None,
            "match": bool(covering) and covering.get("proposedSemanticLabel") == section["label"],
        })
    midpoint_matches = sum(1 for row in at_midpoint if row["match"])
    exact = sum(1 for a, b in zip(predicted_labels, truth_labels) if a == b)
    comparable = min(len(predicted_labels), len(truth_labels))

    report = {
        "schema": "reson8.synthetic-ground-truth-validation",
        "schema_version": "1.0.0",
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "spec": truth.get("spec"),
        "audioSha256": truth["audio"]["sha256"],
        "status": "SYNTHETIC_VALIDATION_COMPUTED",
        "boundary": metrics,
        "labels": {
            "referenceSegments": len(truth_labels),
            "predictedSegments": len(predicted_labels),
            "atReferenceMidpoints": at_midpoint,
            "exactMatchesAtReferenceMidpoints": midpoint_matches,
            "predictedLabelSequence": predicted_labels,
            "referenceLabelSequence": truth_labels,
            "exactMatchesAtSameIndex": exact,
            "note": "Midpoint comparison is primary; index-wise comparison is informational when boundary counts differ.",
        },
        "disclosure": (
            "Ground truth comes from a construction spec, not a human listener. "
            "This is a non-circular structural validation of the detector on test "
            "signals. It is NOT an accuracy claim for real recordings and is not "
            "human ground truth."
        ),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "status": report["status"],
        "spec": report["spec"],
        "f1At2s": metrics[1]["f1"],
        "f1At5s": metrics[3]["f1"],
        "output": str(args.output),
    }))


if __name__ == "__main__":
    main()
