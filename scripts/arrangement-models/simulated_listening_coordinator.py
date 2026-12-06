#!/usr/bin/env python3
"""Coordinate simulated listeners without claiming consensus or human ground truth."""
from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path


BOUNDARY_TOLERANCE_SECONDS = 2.0


def cluster_boundaries(predictions, duration):
    votes = []
    for prediction in predictions:
        for section in prediction["sections"]:
            votes.append((float(section["startSeconds"]), prediction["detectorId"]))
            votes.append((float(section["endSeconds"]), prediction["detectorId"]))
    votes = sorted((time, detector) for time, detector in votes if 0 < time < duration)
    clusters = []
    for time, detector in votes:
        if clusters and time - sum(item[0] for item in clusters[-1]) / len(clusters[-1]) <= BOUNDARY_TOLERANCE_SECONDS:
            clusters[-1].append((time, detector))
        else:
            clusters.append([(time, detector)])
    return [0.0] + [sum(item[0] for item in cluster) / len(cluster) for cluster in clusters] + [duration]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--predictions", required=True, type=Path)
    parser.add_argument("--audio", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--msaf-boundaries", type=Path)
    args = parser.parse_args()
    source = args.predictions.expanduser().resolve()
    audio = args.audio.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not source.is_file() or not audio.is_file():
        parser.error("predictions or audio file does not exist")
    document = json.loads(source.read_text(encoding="utf-8"))
    predictions = document.get("predictions", [])
    if len(predictions) < 1:
        parser.error("no predictions found")
    digest = hashlib.sha256(audio.read_bytes()).hexdigest()
    if document.get("audio", {}).get("sha256") != digest:
        parser.error("prediction audio hash does not match the provided audio file")
    duration = document["audio"]["duration_seconds"]
    boundaries = cluster_boundaries(predictions, duration)
    segments = []
    for index in range(len(boundaries) - 1):
        start, end = boundaries[index], boundaries[index + 1]
        if end - start < 0.05:
            continue
        midpoint = (start + end) / 2
        support = []
        for prediction in predictions:
            match = next((section for section in prediction["sections"]
                          if float(section["startSeconds"]) <= midpoint < float(section["endSeconds"])), None)
            if match:
                support.append({"detectorId": prediction["detectorId"], "nativeLabel": match["nativeLabel"]})
        segments.append({
            "startSeconds": round(start, 3),
            "endSeconds": round(end, 3),
            "label": "Section",
            "supportingDetectors": support,
            "reviewStatus": "needs_review",
            "note": "No semantic label inferred by simulated listeners.",
        })
    msaf_evidence = None
    if args.msaf_boundaries and args.msaf_boundaries.exists():
        msaf = json.loads(args.msaf_boundaries.read_text(encoding="utf-8"))
        times = [float(value) for value in msaf.get("boundary_times_seconds", [])]
        msaf_evidence = {
            "schema": msaf.get("schema"),
            "detector": msaf.get("detector"),
            "detectorVersion": msaf.get("detector_version"),
            "boundaryTimesSeconds": times,
            "semanticLabels": msaf.get("semantic_labels"),
            "nearestSimulatedBoundaryDistanceSeconds": [
                round(min((abs(t - b) for b in boundaries), default=duration), 3) for t in times
            ],
            "interpretation": "Boundary proximity only; not a semantic detector vote or accuracy score.",
        }
    packet = {
        "schema": "reson8.simulated-listening-review-packet",
        "schema_version": "1.0.0",
        "audioSha256": digest,
        "status": "SINGLE_MODEL_PROVISIONAL" if len(predictions) < 2 else "SIMULATED_MULTI_LISTENER_PROVISIONAL",
        "consensusClaim": False,
        "humanGroundTruthClaim": False,
        "humanReviewRequired": True,
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "segments": segments,
        "msafBoundaryEvidence": msaf_evidence,
        "disclosure": (
            "Simulated machine listeners only. Even multi-listener agreement is not human "
            "consensus and must not be promoted to a strict reference without human review."
        ),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(packet, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)
    print(json.dumps({"status": "completed", "segments": len(segments), "output": str(output)}))


if __name__ == "__main__":
    main()
