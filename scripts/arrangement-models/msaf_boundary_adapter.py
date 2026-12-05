#!/usr/bin/env python3
"""Export independent MSAF/Foote boundaries only; never emit semantic labels."""
from __future__ import annotations

import argparse
import json
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import msaf


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--audio", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--feature", default="pcp")
    args = parser.parse_args()

    audio = args.audio.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not audio.is_file():
        parser.error(f"audio file does not exist: {audio}")

    boundaries, _labels = msaf.process(
        str(audio),
        boundaries_id="foote",
        labels_id=None,
        feature=args.feature,
    )
    times = [float(value) for value in boundaries]
    if len(times) < 2 or any(right <= left for left, right in zip(times, times[1:])):
        raise RuntimeError("MSAF returned an invalid boundary sequence.")

    try:
        package_version = version("msaf")
    except PackageNotFoundError:
        package_version = "unknown"

    document = {
        "schema": "reson8.arrangement-boundary-evidence",
        "schema_version": "1.0.0",
        "detector": "msaf-foote",
        "detector_version": package_version,
        "feature": args.feature,
        "audio_path_recorded": None,
        "boundary_times_seconds": times,
        "semantic_labels": None,
        "interpretation": (
            "Independent acoustic boundary evidence only. Do not map MSAF cluster IDs "
            "or silence labels to Verse, Chorus, Bridge, or other semantic section labels."
        ),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(document, indent=2) + "\\n", encoding="utf-8")
    temporary.replace(output)
    print(json.dumps({"status": "completed", "boundaries": len(times), "output": str(output)}))


if __name__ == "__main__":
    main()
