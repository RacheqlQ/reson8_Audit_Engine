#!/usr/bin/env python3
"""Run the local All-In-One-Infer model and emit Reson8 detector predictions.

This adapter never uploads audio and deliberately does not synthesize confidence
scores: the upstream segment API does not expose calibrated per-section scores.
"""
from __future__ import annotations

import argparse
import json
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import allin1_infer


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--audio", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--device", default="auto", help="All-In-One-Infer device selector: auto, cpu, cuda, or cuda:N")
    parser.add_argument("--model", default="harmonix-all")
    args = parser.parse_args()

    audio = args.audio.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not audio.is_file():
        parser.error(f"audio file does not exist: {audio}")

    result = allin1_infer.analyze(str(audio), model=args.model, device=args.device)
    try:
        package_version = version("all-in-one-infer")
    except PackageNotFoundError:
        package_version = "unknown"

    sections = []
    for segment in result.segments:
        start = float(segment.start)
        end = float(segment.end)
        label = str(segment.label).strip()
        if not label or end <= start:
            continue
        sections.append({
            "startSeconds": start,
            "endSeconds": end,
            "label": label,
        })

    if not sections:
        raise RuntimeError("All-In-One-Infer returned no valid functional segments.")

    document = {
        "schema": "reson8.arrangement-detector-predictions",
        "schema_version": "1.0.0",
        "audio_path_recorded": None,
        "predictions": [{
            "detectorId": "all-in-one-infer",
            "modelVersion": f"{package_version}:{args.model}",
            "sections": sections,
        }],
        "analysis": {
            "bpm": float(result.bpm) if result.bpm is not None else None,
            "device_requested": args.device,
            "confidence_available": False,
            "notes": [
                "Harmonix-trained All-In-One functional segmentation.",
                "No calibrated per-section confidence was returned by the upstream API.",
                "Predictions are machine-provisional and require human review.",
            ],
        },
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)
    print(json.dumps({"status": "completed", "segments": len(sections), "output": str(output)}))


if __name__ == "__main__":
    main()
