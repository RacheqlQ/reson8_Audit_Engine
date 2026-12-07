#!/usr/bin/env python3
"""Generate a synthetic arrangement fixture with known ground truth.

The section times and labels come from the construction spec below, never from
a detector. This makes a non-circular validation possible: the analyser has not
seen the ground truth, and the ground truth was not inferred from its output.

These are test signals, not music and not genre references. They may support a
*structural* validation claim only; they are not human annotation and must never
be described as human accuracy.

Usage:
  python synthetic_fixture_generator.py --spec pop --output-dir DIR
  python synthetic_fixture_generator.py --spec aba --output-dir DIR
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
import struct
import wave
from datetime import datetime, timezone
from pathlib import Path

RATE = 22050

# Each entry: (duration_seconds, base_hz, noise_fraction, label, repeat_group, amplitude)
SPECS = {
    "pop": [
        (12.0, 110.0, 0.01, "intro", "A", 0.55),
        (12.0, 330.0, 0.03, "verse", "B", 0.7),
        (12.5, 550.0, 0.07, "chorus", "C", 1.25),
        (11.5, 330.0, 0.03, "verse", "B", 0.7),
        (12.0, 550.0, 0.07, "chorus", "C", 1.25),
        (12.0, 880.0, 0.09, "bridge", "D", 0.85),
        (12.2, 550.0, 0.07, "chorus", "C", 1.25),
        (11.8, 110.0, 0.01, "outro", "A", 0.55),
    ],
    "aba": [
        (20.0, 196.0, 0.03, "section_a", "A", 1.0),
        (20.0, 392.0, 0.08, "section_b", "B", 1.0),
        (20.0, 196.0, 0.03, "section_a", "A", 1.0),
    ],
}


def render(spec):
    samples = []
    sections = []
    cursor = 0.0
    for index, (duration, base_hz, noise, label, group, amplitude) in enumerate(spec):
        # Identical deterministic noise for a repeated group, so a repeat really
        # is the same material and the ground-truth repeatGroup is honest.
        rng = random.Random(sum(ord(character) for character in group))
        for sample_index in range(int(RATE * duration)):
            t = sample_index / RATE
            tone = (
                0.55 * math.sin(2 * math.pi * base_hz * t)
                + 0.20 * math.sin(2 * math.pi * 2 * base_hz * t)
                + 0.08 * math.sin(2 * math.pi * 3 * base_hz * t)
            )
            value = amplitude * (tone + noise * rng.uniform(-1.0, 1.0))
            samples.append(int(max(-1.0, min(1.0, value)) * 22000))
        end = cursor + duration
        sections.append({
            "startSeconds": round(cursor, 4),
            "endSeconds": round(end, 4),
            "label": label,
            "repeatGroup": group,
        })
        cursor = end
    return samples, sections


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--spec", choices=sorted(SPECS), required=True)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()

    args.output_dir.mkdir(parents=True, exist_ok=True)
    samples, sections = render(SPECS[args.spec])
    audio_path = args.output_dir / f"synthetic-{args.spec}.wav"
    with wave.open(str(audio_path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(struct.pack("<{}h".format(len(samples)), *samples))

    digest = hashlib.sha256(audio_path.read_bytes()).hexdigest()
    ground_truth = {
        "schema": "reson8.synthetic-ground-truth",
        "schema_version": "1.0.0",
        "spec": args.spec,
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "construction spec in synthetic_fixture_generator.py",
        "notHumanAnnotation": True,
        "audio": {
            "filename": audio_path.name,
            "sha256": digest,
            "duration_seconds": round(len(samples) / RATE, 4),
            "sample_rate_hz": RATE,
            "channels": 1,
        },
        "sections": sections,
    }
    truth_path = args.output_dir / f"synthetic-{args.spec}__ground-truth.json"
    truth_path.write_text(json.dumps(ground_truth, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "status": "completed",
        "spec": args.spec,
        "sections": len(sections),
        "sha256": digest,
        "groundTruth": str(truth_path),
    }))


if __name__ == "__main__":
    main()
