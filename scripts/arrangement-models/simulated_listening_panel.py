#!/usr/bin/env python3
"""Deterministic simulated listening panel.

This is NOT a human listener and NOT ground truth. It analyses PCM locally with
three independent descriptor strategies and emits machine-provisional section
candidates with explicit provenance. No semantic genre/form label is inferred.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
import wave
from datetime import datetime, timezone
from pathlib import Path

PANEL_VERSION = "simulated-listening-panel-v1"
WINDOW_SECONDS = 0.10
MIN_SECTION_SECONDS = 4.0
EDGE_GUARD_SECONDS = 2.0


def read_pcm(path: Path):
    with wave.open(str(path), "rb") as handle:
        channels = handle.getnchannels()
        rate = handle.getframerate()
        width = handle.getsampwidth()
        frames = handle.getnframes()
        raw = handle.readframes(frames)
    if width != 2:
        raise ValueError("Expected 16-bit PCM WAV")
    samples = struct.unpack("<{}h".format(len(raw) // 2), raw)
    mono = [sum(samples[i:i + channels]) / channels for i in range(0, len(samples), channels)]
    return mono, rate, len(mono) / rate


def window_values(values, rate):
    size = max(1, int(round(rate * WINDOW_SECONDS)))
    for start in range(0, len(values), size):
        yield values[start:start + size]


def descriptors(mono, rate):
    rows = []
    low = 0.0
    for block in window_values(mono, rate):
        if len(block) < 4:
            continue
        rms = math.sqrt(sum(v * v for v in block) / len(block))
        rms_db = 20 * math.log10(max(rms, 1e-9) / 32768)
        crossings = sum(1 for i in range(1, len(block)) if (block[i - 1] < 0) <= (block[i] >= 0))
        zcr = crossings / max(1, len(block) - 1)
        peak = max(abs(v) for v in block)
        crest = 20 * math.log10(max(peak, 1e-9) / max(rms, 1e-9))
        for value in block:
            low = 0.05 * value + 0.95 * low
        low_energy = sum(v * v for v in block) / len(block)
        high_energy = max(0.0, low_energy - low * low)
        total = max(1e-12, low_energy + high_energy)
        rows.append({
            "rms_db": rms_db,
            "zcr": zcr,
            "crest": crest,
            "low_ratio": low_energy / total,
            "high_ratio": high_energy / total,
        })
    return rows


def smooth(values, radius=3):
    if not values:
        return []
    return [sum(values[max(0, i - radius):min(len(values), i + radius + 1)]) /
            max(1, len(values[max(0, i - radius):min(len(values), i + radius + 1)]))
            for i in range(len(values))]


def percentile(values, p):
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(round((len(ordered) - 1) * p))))
    return ordered[index]


def detect_boundaries(rows, strategy):
    if len(rows) < 8:
        return []
    if strategy == "energy":
        series = [abs(b["rms_db"] - a["rms_db"]) for a, b in zip(rows, rows[1:])]
    elif strategy == "texture":
        series = [abs(b["zcr"] - a["zcr"]) + abs(b["crest"] - a["crest"]) / 20
                  for a, b in zip(rows, rows[1:])]
    elif strategy == "band_balance":
        series = [abs(b["low_ratio"] - a["low_ratio"]) + abs(b["high_ratio"] - a["high_ratio"])
                  for a, b in zip(rows, rows[1:])]
    else:
        raise ValueError("Unknown strategy: " + strategy)
    scored = smooth(series)
    threshold = max(percentile(scored, 0.82), 1e-6)
    min_frames = max(1, int(MIN_SECTION_SECONDS / WINDOW_SECONDS))
    edge_frames = max(1, int(EDGE_GUARD_SECONDS / WINDOW_SECONDS))
    peaks = []
    for index in range(1, len(scored) - 1):
        if index < edge_frames or index > len(scored) - edge_frames:
            continue
        if scored[index] < threshold:
            continue
        if scored[index] < scored[index - 1] or scored[index] < scored[index + 1]:
            continue
        time = (index + 1) * WINDOW_SECONDS
        if peaks and time - peaks[-1][0] < MIN_SECTION_SECONDS:
            if scored[index] > peaks[-1][1]:
                peaks[-1] = (time, scored[index])
            continue
        peaks.append((time, scored[index]))
    return peaks


def make_prediction(rows, duration, strategy, detector_id):
    peaks = detect_boundaries(rows, strategy)
    boundaries = [0.0] + [round(t, 3) for t, _ in peaks] + [round(duration, 3)]
    peak_values = [value for _, value in peaks]
    sections = []
    for index in range(len(boundaries) - 1):
        start, end = boundaries[index], boundaries[index + 1]
        if end - start < 0.05:
            continue
        # Confidence = percentile rank of this boundary's novelty among all
        # candidate boundaries in the same track. This is a defined, reproducible
        # relative quantity, NOT a probability of correctness.
        if index > 0 and index <= len(peaks):
            value = peaks[index - 1][1]
            rank = sum(1 for other in peak_values if other <= value) / max(1, len(peak_values))
            confidence = round(0.30 + 0.55 * rank, 3)
        else:
            confidence = 0.30
        sections.append({
            "startSeconds": start,
            "endSeconds": end,
            "label": "Section",
            "nativeLabel": "unclassified_acoustic_change:{}".format(strategy),
            "confidence": confidence,
            "confidenceSemantics": "boundary_salience_percentile_not_probability",
            "repetitionGroup": None,
            "reviewStatus": "needs_review",
        })
    return {
        "detectorId": detector_id,
        "modelVersion": PANEL_VERSION + ":" + strategy,
        "sections": sections,
        "nativeLabelPolicy": "unknown labels preserved; no Verse/Chorus inference",
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--audio", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--checkpoint", type=Path)
    args = parser.parse_args()
    audio = args.audio.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not audio.is_file():
        parser.error("audio file does not exist: " + str(audio))
    digest = hashlib.sha256(audio.read_bytes()).hexdigest()
    checkpoint_data = None
    if args.checkpoint and args.checkpoint.exists():
        try:
            checkpoint_data = json.loads(args.checkpoint.read_text(encoding="utf-8"))
        except Exception:
            checkpoint_data = None
    if (checkpoint_data and checkpoint_data.get("status") == "completed" and
            checkpoint_data.get("audioSha256") == digest and
            checkpoint_data.get("panelVersion") == PANEL_VERSION and output.exists()):
        print(json.dumps({"status": "SKIPPED_ALREADY_COMPLETE", "output": str(output)}))
        return
    mono, rate, duration = read_pcm(audio)
    rows = descriptors(mono, rate)
    predictions = [
        make_prediction(rows, duration, "energy", "sim-listener-energy"),
        make_prediction(rows, duration, "texture", "sim-listener-texture"),
        make_prediction(rows, duration, "band_balance", "sim-listener-band-balance"),
    ]
    document = {
        "schema": "reson8.simulated-listening-predictions",
        "schema_version": "1.0.0",
        "audio": {"sha256": digest, "duration_seconds": round(duration, 3)},
        "provenance": {
            "annotation_method": "simulated_listening_machine",
            "human_listing_performed": False,
            "ground_truth_claim": False,
            "panel_version": PANEL_VERSION,
            "access_window_seconds": WINDOW_SECONDS,
            "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "disclosure": (
            "Machine-simulated listening only. Not a human annotation, not ground truth, "
            "not suitable for accuracy benchmarking without human-approved references."
        ),
        "predictions": predictions,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)
    if args.checkpoint:
        args.checkpoint.parent.mkdir(parents=True, exist_ok=True)
        args.checkpoint.write_text(json.dumps({
            "schemaVersion": "1.0.0",
            "status": "completed",
            "audioSha256": digest,
            "durationSeconds": round(duration, 3),
            "panelVersion": PANEL_VERSION,
            "completedAtUtc": document["provenance"]["generated_at_utc"],
        }, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": "completed", "listeners": len(predictions), "sections": [len(p["sections"]) for p in predictions], "output": str(output)}))


if __name__ == "__main__":
    main()
