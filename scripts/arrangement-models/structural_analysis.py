#!/usr/bin/env python3
"""Independent structural analysis of PCM audio — no semantic labels.

This module produces STRUCTURAL evidence only:

  * boundary candidates from self-similarity novelty (Foote-style checkerboard),
  * repetition groups from segment-level acoustic clustering,
  * structural roles derived purely from position, repetition and duration.

It deliberately does NOT infer Verse / Chorus / Bridge or any cultural form
label. "repeated_core" means "this acoustic segment recurs most in this track";
it is not a claim about song form. Standard library only, deterministic output.

Usage:
    python structural_analysis.py --audio track.wav --output out.json
    python structural_analysis.py --self-test
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
import sys
import wave
from datetime import datetime, timezone
from pathlib import Path

STRUCTURAL_VERSION = "structural-ssm-v2"
TARGET_RATE = 16000
HOP_SECONDS = 0.25
KERNEL_HALF_WIDTHS = (4, 8, 16)  # frames -> 1 s, 2 s, 4 s at 0.25 s hop
PRIMARY_KERNEL = 8
MIN_BOUNDARY_SECONDS = 8.0   # section scale floor; phrase scale is ~2-4 s
MAX_SECTION_SECONDS = 20.0   # cap so long tracks are not reduced to a few blocks
SECTIONS_PER_TRACK = 16      # duration / this gives the target section length
EDGE_GUARD_SECONDS = 2.0
STABILITY_TOLERANCE_SECONDS = 2.0
CLUSTER_DISTANCE = 0.12
PEAK_PERCENTILE = 0.80


# --------------------------------------------------------------------------- io
def read_pcm_mono(path: Path):
    with wave.open(str(path), "rb") as handle:
        channels = handle.getnchannels()
        rate = handle.getframerate()
        width = handle.getsampwidth()
        frames = handle.getnframes()
        raw = handle.readframes(frames)
    if width != 2:
        raise ValueError("Expected 16-bit PCM WAV")
    samples = struct.unpack("<{}h".format(len(raw) // 2), raw)
    if channels == 1:
        mono = list(samples)
    else:
        mono = [sum(samples[i:i + channels]) / channels for i in range(0, len(samples), channels)]
    return mono, rate


def decimate(mono, rate):
    """Block-average down to roughly TARGET_RATE; keeps structure, cuts cost."""
    step = max(1, int(round(rate / TARGET_RATE)))
    if step == 1:
        return mono, rate
    out = []
    for start in range(0, len(mono), step):
        block = mono[start:start + step]
        if block:
            out.append(sum(block) / len(block))
    return out, rate / step


# ------------------------------------------------------------------- features
def frame_features(mono, rate):
    """Per-hop band energies via cascaded one-pole splits (O(N), no FFT)."""
    def alpha(cutoff):
        return 1.0 - math.exp(-2.0 * math.pi * cutoff / rate)

    a200, a800, a3000 = alpha(200.0), alpha(800.0), alpha(3000.0)
    lp200 = lp800 = lp3000 = 0.0
    hop = max(1, int(round(rate * HOP_SECONDS)))
    blocks = []
    sums = [0.0, 0.0, 0.0, 0.0]
    zc = 0
    peak = 0.0
    count = 0
    previous = 0.0
    for sample in mono:
        lp200 += a200 * (sample - lp200)
        lp800 += a800 * (sample - lp800)
        lp3000 += a3000 * (sample - lp3000)
        b1 = lp200
        b2 = lp800 - lp200
        b3 = lp3000 - lp800
        b4 = sample - lp3000
        sums[0] += b1 * b1
        sums[1] += b2 * b2
        sums[2] += b3 * b3
        sums[3] += b4 * b4
        if (previous < 0) != (sample < 0):
            zc += 1
        previous = sample
        magnitude = abs(sample)
        if magnitude > peak:
            peak = magnitude
        count += 1
        if count == hop:
            blocks.append((sums[:], zc, peak, count))
            sums = [0.0, 0.0, 0.0, 0.0]
            zc = 0
            peak = 0.0
            count = 0
    if count:
        blocks.append((sums[:], zc, peak, count))

    rows = []
    for index, (band, crossings, block_peak, total) in enumerate(blocks):
        # 50 % overlap: a frame spans the previous hop plus this hop.
        prev = blocks[index - 1] if index > 0 else ([0.0] * 4, 0, 0.0, 0)
        merged = [band[i] + prev[0][i] for i in range(4)]
        merged_count = total + prev[3]
        rms = math.sqrt(max(1e-12, sum(merged) / max(1, merged_count))) / 32768.0
        rows.append({
            "band_db": [10 * math.log10(max(1e-9, value) / max(1, merged_count)) for value in merged],
            "rms_db": 20 * math.log10(max(rms, 1e-9)),
            "zcr": (crossings + prev[1]) / max(1, merged_count),
            "crest": 20 * math.log10(max(max(block_peak, prev[2]), 1e-9) / max(1e-9, rms * 32768.0)),
        })
    return rows


def standardise(rows):
    if not rows:
        return []
    dims = ["rms_db", "zcr", "crest"]
    matrix = [[row["rms_db"], row["zcr"], row["crest"]] + row["band_db"] for row in rows]
    columns = len(matrix[0])
    means = [sum(row[c] for row in matrix) / len(matrix) for c in range(columns)]
    deviations = []
    for c in range(columns):
        variance = sum((row[c] - means[c]) ** 2 for row in matrix) / len(matrix)
        deviations.append(math.sqrt(variance) or 1.0)
    return [[(row[c] - means[c]) / deviations[c] for c in range(columns)] for row in matrix]


def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na < 1e-9 or nb < 1e-9:
        return 0.0
    return dot / (na * nb)


def self_similarity(features):
    return [[cosine(a, b) for b in features] for a in features]


# -------------------------------------------------------------------- novelty
def novelty_curve(similarity, half_width):
    size = len(similarity)
    curve = [0.0] * size
    for center in range(size):
        total = 0.0
        weight = 0
        for da in range(-half_width, half_width):
            ia = center + da
            if ia < 0 or ia >= size:
                continue
            for db in range(-half_width, half_width):
                ib = center + db
                if ib < 0 or ib >= size:
                    continue
                # Checkerboard: +1 on the same-quadrant (diagonal) pairs, -1 on
                # the cross-quadrant pairs, so a genuine change scores high.
                sign = 1.0 if (da >= 0) == (db >= 0) else -1.0
                total += sign * similarity[ia][ib]
                weight += 1
        curve[center] = total / weight if weight else 0.0
    return curve


def percentile(values, p):
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(round((len(ordered) - 1) * p))))
    return ordered[index]


def section_gap(duration):
    """Minimum spacing between section boundaries.

    Phrase-level novelty peaks sit 2-4 s apart, which is below section scale for
    any recorded song. A fixed floor alone still over-segments long pieces, so the
    floor grows with duration up to a cap: a 200 s piece targets ~13 s sections,
    a 60 s piece keeps the 8 s floor. This is a resolution choice, not a claim
    that the piece has that many sections.
    """
    return max(MIN_BOUNDARY_SECONDS, min(MAX_SECTION_SECONDS, duration / SECTIONS_PER_TRACK))


def pick_peaks(curve, duration):
    if not curve:
        return []
    threshold = max(percentile(curve, PEAK_PERCENTILE), 1e-9)
    guard = max(1, int(EDGE_GUARD_SECONDS / HOP_SECONDS))
    # `time` below is in seconds, so the minimum gap must also be in seconds.
    min_gap = section_gap(duration)
    peaks = []
    for index in range(1, len(curve) - 1):
        if index < guard or index > len(curve) - guard:
            continue
        if curve[index] < threshold:
            continue
        if curve[index] < curve[index - 1] or curve[index] < curve[index + 1]:
            continue
        time = index * HOP_SECONDS
        if time >= duration:
            continue
        if peaks and time - peaks[-1][0] < min_gap:
            if curve[index] > peaks[-1][1]:
                peaks[-1] = (time, curve[index])
            continue
        peaks.append((time, curve[index]))
    return peaks


# ----------------------------------------------------------------- clustering
def segment_vectors(features, boundaries):
    vectors = []
    for start, end in zip(boundaries, boundaries[1:]):
        first = int(round(start / HOP_SECONDS))
        last = max(first + 1, int(round(end / HOP_SECONDS)))
        chunk = features[first:last] or features[first:first + 1]
        if not chunk:
            vectors.append([0.0] * (len(features[0]) if features else 1))
            continue
        vectors.append([sum(row[c] for row in chunk) / len(chunk) for c in range(len(chunk[0]))])
    return vectors


def cluster_segments(vectors):
    """Deterministic greedy clustering by cosine distance to cluster centroid."""
    labels = []
    centroids = []
    for vector in vectors:
        best_index, best_distance = -1, 1e9
        for index, centroid in enumerate(centroids):
            distance = 1.0 - cosine(vector, centroid)
            if distance < best_distance:
                best_index, best_distance = index, distance
        if best_index >= 0 and best_distance <= CLUSTER_DISTANCE:
            labels.append(best_index)
            count = sum(1 for label in labels if label == best_index)
            centroids[best_index] = [(c * (count - 1) + v) / count
                                     for c, v in zip(centroids[best_index], vector)]
        else:
            labels.append(len(centroids))
            centroids.append(list(vector))
    return labels


def merge_adjacent_groups(boundaries, labels):
    """Collapse adjacent segments that the clustering placed in one group.

    A boundary between two segments of identical material is a phrase boundary
    inside one section, not a section boundary. Left in place it produces
    sequences like chorus-chorus-chorus, which no form contains. Merging is
    conservative: it only removes boundaries the clustering itself says are
    between the same material.
    """
    if len(labels) < 2:
        return boundaries, labels
    merged_boundaries = [boundaries[0]]
    merged_labels = [labels[0]]
    for index in range(1, len(labels)):
        if labels[index] == merged_labels[-1]:
            continue
        merged_boundaries.append(boundaries[index])
        merged_labels.append(labels[index])
    merged_boundaries.append(boundaries[-1])
    return merged_boundaries, merged_labels


def assign_roles(boundaries, labels, duration):
    """Structural roles from position, repetition and duration only."""
    durations = [end - start for start, end in zip(boundaries, boundaries[1:])]
    counts = {}
    total_by_cluster = {}
    for label, length in zip(labels, durations):
        counts[label] = counts.get(label, 0) + 1
        total_by_cluster[label] = total_by_cluster.get(label, 0.0) + length
    repeated = [label for label, count in counts.items() if count >= 2]
    core = max(repeated, key=lambda label: total_by_cluster[label]) if repeated else None
    median_duration = percentile(durations, 0.5) if durations else 0.0
    roles = []
    for index, (label, length) in enumerate(zip(labels, durations)):
        if index == 0:
            role = "opening"
        elif index == len(labels) - 1:
            role = "closing"
        elif counts[label] >= 2 and label == core:
            role = "repeated_core"
        elif counts[label] >= 2:
            role = "recurring"
        elif length < median_duration * 0.75:
            role = "transitional"
        else:
            role = "unique_passage"
        roles.append(role)
    return roles, counts, core


# --------------------------------------------------------------------- driver
def analyse(audio_path: Path):
    mono, rate = read_pcm_mono(audio_path)
    duration = len(mono) / rate
    mono, rate = decimate(mono, rate)
    rows = frame_features(mono, rate)
    if len(rows) < 16:
        raise ValueError("audio too short for structural analysis")
    features = standardise(rows)
    similarity = self_similarity(features)

    curves = {width: novelty_curve(similarity, width) for width in KERNEL_HALF_WIDTHS}
    primary = curves[PRIMARY_KERNEL]
    peaks = pick_peaks(primary, duration)
    boundaries = [0.0] + [round(time, 3) for time, _ in peaks] + [round(duration, 3)]

    peak_values = [value for _, value in peaks]
    strength_by_time = {}
    for time, value in peaks:
        rank = 100.0 * sum(1 for other in peak_values if other <= value) / max(1, len(peak_values))
        strength_by_time[round(time, 3)] = round(rank, 1)

    labels = cluster_segments(segment_vectors(features, boundaries))
    boundaries, labels = merge_adjacent_groups(boundaries, labels)

    stability = {}
    for time in boundaries[1:-1]:
        support = 0
        for width in KERNEL_HALF_WIDTHS:
            others = [t for t, _ in pick_peaks(curves[width], duration)]
            if any(abs(time - other) <= STABILITY_TOLERANCE_SECONDS for other in others):
                support += 1
        stability[round(time, 3)] = round(support / len(KERNEL_HALF_WIDTHS), 3)

    roles, counts, core = assign_roles(boundaries, labels, duration)

    segments = []
    for index in range(len(boundaries) - 1):
        first = int(round(boundaries[index] / HOP_SECONDS))
        last = max(first + 1, int(round(boundaries[index + 1] / HOP_SECONDS)))
        chunk = rows[first:last] or rows[first:first + 1] or [{"rms_db": -60.0, "band_db": [-60.0] * 4}]
        mean_rms = sum(row["rms_db"] for row in chunk) / len(chunk)
        mean_bands = [sum(row["band_db"][b] for row in chunk) / len(chunk) for b in range(4)]
        total_band = sum(10 ** (value / 10.0) for value in mean_bands) or 1e-12
        mid_ratio = 10 ** (mean_bands[1] / 10.0) / total_band + 10 ** (mean_bands[2] / 10.0) / total_band
        high_ratio = 10 ** (mean_bands[3] / 10.0) / total_band
        segments.append({
            "startSeconds": boundaries[index],
            "endSeconds": boundaries[index + 1],
            "structuralRole": roles[index],
            "repetitionGroup": "rep_" + str(labels[index] + 1),
            "repetitionCount": counts[labels[index]],
            "meanRmsDb": round(mean_rms, 2),
            "midBandRatio": round(mid_ratio, 4),
            "highBandRatio": round(high_ratio, 4),
            "boundaryStrengthPercentile": strength_by_time.get(boundaries[index]),
            "boundaryStability": stability.get(boundaries[index]),
            "semanticLabel": None,
        })

    return {
        "schema": "reson8.structural-analysis",
        "schema_version": "1.0.0",
        "detectorId": "sim-structural-ssm",
        "modelVersion": STRUCTURAL_VERSION,
        "audio": {
            "sha256": hashlib.sha256(audio_path.read_bytes()).hexdigest(),
            "duration_seconds": round(duration, 3),
        },
        "parameters": {
            "hop_seconds": HOP_SECONDS,
            "kernel_half_widths_frames": list(KERNEL_HALF_WIDTHS),
            "primary_kernel_frames": PRIMARY_KERNEL,
            "min_boundary_seconds": round(section_gap(duration), 3),
            "cluster_distance": CLUSTER_DISTANCE,
            "peak_percentile": PEAK_PERCENTILE,
        },
        "structuralSummary": {
            "segmentCount": len(segments),
            "distinctRepetitionGroups": len(counts),
            "repeatedGroupCount": sum(1 for count in counts.values() if count >= 2),
            "coreRepetitionGroup": None if core is None else "rep_" + str(core + 1),
            "roleCounts": {role: roles.count(role) for role in sorted(set(roles))},
        },
        "disclosure": (
            "Structural evidence only: boundaries, repetition topology and positional roles. "
            "No Verse/Chorus/cultural form label is inferred. Not human ground truth."
        ),
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "segments": segments,
    }


# ------------------------------------------------------------------ self-test
def self_test():
    """Synthetic A-B-A-C signal must recover 3 boundaries and pair the two A's."""
    rate = 8000
    pattern = [("A", 8), ("B", 8), ("A", 8), ("C", 8)]
    samples = []
    import random
    rng = random.Random(20261206)
    for name, seconds in pattern:
        for index in range(int(rate * seconds)):
            t = index / rate
            if name == "A":
                value = 0.18 * math.sin(2 * math.pi * 220 * t) + 0.04 * rng.uniform(-1, 1)
            elif name == "B":
                value = 0.16 * math.sin(2 * math.pi * 1400 * t) + 0.10 * rng.uniform(-1, 1)
            else:
                value = 0.14 * math.sin(2 * math.pi * 600 * t) + 0.06 * math.sin(2 * math.pi * 90 * t)
            samples.append(int(max(-1.0, min(1.0, value)) * 32000))
    temporary = Path(__file__).with_name("_structural_self_test.wav")
    with wave.open(str(temporary), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(rate)
        handle.writeframes(struct.pack("<{}h".format(len(samples)), *samples))
    try:
        result = analyse(temporary)
    finally:
        temporary.unlink(missing_ok=True)
    segments = result["segments"]
    expected = [8.0, 16.0, 24.0]
    detected = [segment["startSeconds"] for segment in segments[1:]]
    failures = []
    for target in expected:
        if not any(abs(found - target) <= 1.6 for found in detected):
            failures.append("missing boundary near {:.1f}s (found {})".format(target, detected))
    groups = [segment["repetitionGroup"] for segment in segments]
    if len(groups) >= 3 and groups[0] != groups[2]:
        failures.append("first and third segment should share a repetition group: {}".format(groups))
    if result["structuralSummary"]["distinctRepetitionGroups"] < 2:
        failures.append("expected at least 2 repetition groups")
    payload = {
        "status": "PASSED" if not failures else "FAILED",
        "boundariesDetected": detected,
        "repetitionGroups": groups,
        "roles": [segment["structuralRole"] for segment in segments],
        "failures": failures,
    }
    print(json.dumps(payload, indent=2))
    return 0 if not failures else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--audio", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        sys.exit(self_test())
    if not args.audio or not args.output:
        parser.error("--audio and --output are required unless --self-test is used")
    audio = args.audio.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not audio.is_file():
        parser.error("audio file does not exist: " + str(audio))
    result = analyse(audio)
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)
    print(json.dumps({
        "status": "completed",
        "segments": result["structuralSummary"]["segmentCount"],
        "groups": result["structuralSummary"]["distinctRepetitionGroups"],
        "output": str(output),
    }))


if __name__ == "__main__":
    main()
