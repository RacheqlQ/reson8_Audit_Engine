#!/usr/bin/env python3
"""Coordinate structural detectors and form hypotheses without faking consensus.

Sources combined here (each independent in method):

  1-3. three deterministic PCM listeners from simulated_listening_panel.py
  4.   an independent self-similarity structural detector (structural_analysis.py)
  5.   MSAF/Foote boundaries, boundary evidence only

The output is a review packet. It reports:

  * per-segment evidence concurrence = fraction of sources placing a boundary
    within +/-2 s of the segment start (a defined, reproducible count, not a
    probability and not a semantic vote),
  * per-segment structural role and repetition group,
  * per-segment proposed semantic label + confidence + rationale from the form
    hypothesis, where one exists,
  * a form-hypothesis summary including whether pop vocabulary was applied.

It never claims semantic consensus or human ground truth.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

try:  # same directory when run as a script; keeps the resolution rule in one place
    from structural_analysis import section_gap
except ImportError:  # pragma: no cover - defensive for module-style imports
    def section_gap(duration):
        return max(8.0, min(20.0, duration / 16.0))


BOUNDARY_TOLERANCE_SECONDS = 2.0
# At section scale a 2 s cluster tolerance is tighter than our own 8-20 s
# spacing, so two detectors can report the same section 3 s apart and be scored
# as rivals. Merge candidates at 3 s before ranking; per-boundary concurrence
# still uses the stricter +/-2 s rule.
SECTION_CLUSTER_TOLERANCE_SECONDS = 3.0


def cluster_candidates(times, tolerance=SECTION_CLUSTER_TOLERANCE_SECONDS):
    clusters = []
    for time in times:
        if clusters and time - clusters[-1][-1] <= tolerance:
            clusters[-1].append(time)
        else:
            clusters.append([time])
    return [sum(cluster) / len(cluster) for cluster in clusters]


def support_count(time, sources, duration):
    if time <= 0.05 or time >= duration - 0.05:
        return len(sources)
    return sum(1 for times in sources.values() if any(abs(time - other) <= BOUNDARY_TOLERANCE_SECONDS for other in times))


def select_section_boundaries(boundaries, sources, duration):
    """Reduce the union of all source boundaries to a section-scale grid.

    Each source contributes boundaries at its own resolution; taking the union
    verbatim reproduces phrase-level peaks (a 3-minute piece yielded 54
    "sections"). Boundaries are therefore accepted in order of how many sources
    support them, subject to a minimum section spacing. A boundary only one
    listener heard survives only where it does not crowd out a better-supported
    neighbour, and every surviving boundary keeps its concurrence value.
    """
    gap = section_gap(duration)
    interior = cluster_candidates([time for time in boundaries if 0.0 < time < duration])
    ranked = sorted(interior, key=lambda time: (-support_count(time, sources, duration), time))
    kept = []
    for time in ranked:
        if all(abs(time - other) >= gap for other in kept):
            kept.append(time)
    return [0.0] + sorted(kept) + [duration]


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


def source_boundaries(predictions, msaf, structural, duration):
    """Boundary times per independent source."""
    sources = {}
    for prediction in predictions:
        times = set()
        for section in prediction["sections"]:
            times.add(round(float(section["startSeconds"]), 3))
            times.add(round(float(section["endSeconds"]), 3))
        sources[prediction["detectorId"]] = sorted(times)
    if structural:
        times = {0.0, round(float(duration), 3)}
        for segment in structural.get("segments", []):
            times.add(round(float(segment["startSeconds"]), 3))
            times.add(round(float(segment["endSeconds"]), 3))
        sources["sim-structural-ssm"] = sorted(times)
    if msaf:
        times = {0.0, round(float(duration), 3)}
        for value in msaf.get("boundary_times_seconds", []):
            times.add(round(float(value), 3))
        sources["msaf-foote"] = sorted(times)
    return sources


def concurrence(time, sources, duration):
    if time <= 0.05 or time >= duration - 0.05:
        return 1.0, sorted(sources)
    supporting = []
    for name, times in sources.items():
        if any(abs(time - other) <= BOUNDARY_TOLERANCE_SECONDS for other in times):
            supporting.append(name)
    return round(len(supporting) / max(1, len(sources)), 3), sorted(supporting)


def covering(segments, midpoint):
    for segment in segments:
        if float(segment["startSeconds"]) <= midpoint < float(segment["endSeconds"]):
            return segment
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--predictions", required=True, type=Path)
    parser.add_argument("--audio", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--msaf-boundaries", type=Path)
    parser.add_argument("--structural", type=Path)
    parser.add_argument("--form", type=Path)
    parser.add_argument("--labelled-predictions", type=Path)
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

    structural = None
    if args.structural and args.structural.exists():
        structural = json.loads(args.structural.read_text(encoding="utf-8"))
        if structural.get("audio", {}).get("sha256") != digest:
            parser.error("structural audio hash does not match the provided audio file")
    form = None
    if args.form and args.form.exists():
        form = json.loads(args.form.read_text(encoding="utf-8"))
        if form.get("audioSha256") != digest:
            parser.error("form hypothesis audio hash does not match the provided audio file")
    msaf = None
    if args.msaf_boundaries and args.msaf_boundaries.exists():
        msaf = json.loads(args.msaf_boundaries.read_text(encoding="utf-8"))

    sources = source_boundaries(predictions, msaf, structural, duration)
    # Every source's boundaries must be a candidate, not just the panels'. The
    # structural detector and MSAF were previously used only for support
    # scoring, so their section boundaries could never be selected.
    candidate_times = sorted({time for times in sources.values() for time in times if 0 < time < duration})
    raw_boundaries = [0.0] + candidate_times + [duration]
    boundaries = select_section_boundaries(raw_boundaries, sources, duration)
    form_segments = form.get("segments", []) if form else []
    structural_segments = structural.get("segments", []) if structural else []

    segments = []
    label_counts = {}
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
        score, supporting = concurrence(start, sources, duration)
        structural_match = covering(structural_segments, midpoint)
        form_match = covering(form_segments, midpoint)
        label = form_match["proposedSemanticLabel"] if form_match else "Section"
        if form_match:
            label_counts[label] = label_counts.get(label, 0) + 1
        segments.append({
            "startSeconds": round(start, 3),
            "endSeconds": round(end, 3),
            "label": label,
            "proposedSemanticLabel": label if form_match else None,
            "labelConfidence": form_match["labelConfidence"] if form_match else None,
            "labelRationale": form_match["labelRationale"] if form_match else None,
            "alternativeLabels": form_match["alternativeLabels"] if form_match else [],
            "structuralRole": structural_match["structuralRole"] if structural_match else None,
            "repetitionGroup": structural_match["repetitionGroup"] if structural_match else None,
            "repetitionCount": structural_match.get("repetitionCount") if structural_match else None,
            "boundaryStability": structural_match.get("boundaryStability") if structural_match else None,
            "evidenceConcurrence": score,
            "supportingSources": supporting,
            "sourceCount": len(sources),
            "supportingDetectors": support,
            "reviewStatus": "needs_review",
        })

    packet = {
        "schema": "reson8.simulated-listening-review-packet",
        "schema_version": "1.2.0",
        "audioSha256": digest,
        "status": "SINGLE_MODEL_PROVISIONAL" if len(predictions) < 2 else "SIMULATED_MULTI_LISTENER_PROVISIONAL",
        "consensusClaim": False,
        "semanticConsensusClaim": False,
        "humanGroundTruthClaim": False,
        "humanReviewRequired": True,
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sourceCount": len(sources),
        "sources": sorted(sources),
        "sectionGrid": {
            "minSpacingSeconds": round(section_gap(duration), 3),
            "rawBoundaryCount": len(raw_boundaries) - 2,
            "keptBoundaryCount": len(boundaries) - 2,
            "note": "Union of all sources reduced to section scale by support; dropped boundaries remain in evidenceConcurrence counts.",
        },
        "formHypothesis": None if not form else {
            "conventionAssumed": form.get("conventionAssumed"),
            "formFit": form.get("formFit"),
            "popLabelsApplied": form.get("popLabelsApplied"),
            "forcedLabels": form.get("forcedLabels"),
            "verifiedAgainstHumanReference": form.get("verifiedAgainstHumanReference"),
            "refusalReason": form.get("refusalReason"),
            "labelDistribution": label_counts,
        },
        "msafBoundaryEvidence": None if not msaf else {
            "schema": msaf.get("schema"),
            "detector": msaf.get("detector"),
            "detectorVersion": msaf.get("detector_version"),
            "boundaryTimesSeconds": [float(value) for value in msaf.get("boundary_times_seconds", [])],
            "semanticLabels": msaf.get("semantic_labels"),
            "interpretation": "Boundary evidence only; not a semantic detector vote or accuracy score.",
        },
        "segments": segments,
        "disclosure": (
            "Simulated machine listeners plus one independent structural detector plus MSAF "
            "boundary evidence. Evidence concurrence is a count of sources agreeing on a "
            "boundary position, not a probability and not semantic consensus. Semantic labels "
            "are unverified hypotheses and must not be promoted without human review."
        ),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(packet, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)

    # Optional importer-compatible document so proposed labels reach the RAAJ.
    if args.labelled_predictions:
        band_to_value = {"high": 0.75, "medium": 0.6, "low": 0.45, "very_low": 0.25}
        labelled = {
            "schema": "reson8.simulated-listening-predictions",
            "schema_version": "1.0.0",
            "audio": {"sha256": digest, "duration_seconds": duration},
            "provenance": {
                "annotation_method": "simulated_listening_machine",
                "human_listing_performed": False,
                "ground_truth_claim": False,
                "panel_version": "coordinator-v1.2.0+form-labeler-v2",
                "generated_at_utc": packet["generatedAtUtc"],
            },
            "disclosure": (
                "Semantic labels are unverified rule-based hypotheses derived from structural "
                "evidence. Confidence values are mapped from label-confidence bands and are not "
                "probabilities. Human review is required before any promotion."
            ),
            "predictions": [{
                "detectorId": "sim-coordinated-form",
                "modelVersion": "coordinator-v1.2.0+form-labeler-v2",
                "nativeLabelPolicy": "semantic hypotheses preserved; unknown stays Section",
                "sections": [{
                    "startSeconds": segment["startSeconds"],
                    "endSeconds": segment["endSeconds"],
                    "label": segment["proposedSemanticLabel"] or "Section",
                    "nativeLabel": "form_hypothesis:{}".format(segment["proposedSemanticLabel"] or "unlabelled"),
                    "confidence": band_to_value.get(segment["labelConfidence"] or "very_low", 0.25),
                    "confidenceSemantics": "label_confidence_band_mapped_not_probability",
                    "repetitionGroup": segment["repetitionGroup"],
                    "reviewStatus": "needs_review",
                } for segment in segments],
            }],
        }
        target = args.labelled_predictions.expanduser().resolve()
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_suffix(target.suffix + ".tmp")
        temporary.write_text(json.dumps(labelled, indent=2) + "\n", encoding="utf-8")
        temporary.replace(target)

    print(json.dumps({
        "status": "completed",
        "segments": len(segments),
        "sources": len(sources),
        "convention": None if not form else form.get("conventionAssumed"),
        "output": str(output),
    }))


if __name__ == "__main__":
    main()
