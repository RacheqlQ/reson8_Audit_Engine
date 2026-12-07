#!/usr/bin/env python3
"""Propose conventional section labels from structural evidence.

Input is the JSON produced by structural_analysis.py. Output is a FORM
HYPOTHESIS: per-segment proposed labels (intro / verse / pre_chorus / chorus /
bridge / instrumental / breakdown / interlude / outro), each with a confidence
band, a rationale and alternative labels.

Two rules govern this module:

1. It never claims to know the "true" arrangement. Without a human-verified
   reference the output is a hypothesis and is marked as such.
2. It refuses to force Western pop vocabulary onto material whose structure
   does not support it. When structural fit is low it emits neutral structural
   labels instead (opening / closing plus section_a..section_z) unless the caller explicitly
   forces the pop convention, in which case every label is marked forced and
   very_low confidence.

Usage:
    python form_labeler.py --structural struct.json --output form.json
    python form_labeler.py --structural struct.json --output form.json --force-pop
    python form_labeler.py --self-test
"""
from __future__ import annotations

import argparse
import json
import math
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path

LABELER_VERSION = "form-labeler-v2"
POP_VOCABULARY = [
    "intro", "verse", "pre_chorus", "chorus", "bridge",
    "instrumental", "breakdown", "interlude", "outro",
]
NEUTRAL_VOCABULARY = ["opening", "closing", "section_a..section_z"]
FIT_THRESHOLD = 0.66


def percentile(values, p):
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(round((len(ordered) - 1) * p))))
    return ordered[index]


def group_statistics(segments):
    groups = {}
    for segment in segments:
        group = segment["repetitionGroup"]
        entry = groups.setdefault(group, {
            "count": 0, "duration": 0.0, "energy": [], "mid": [],
        })
        entry["count"] += 1
        entry["duration"] += segment["endSeconds"] - segment["startSeconds"]
        entry["energy"].append(segment["meanRmsDb"])
        entry["mid"].append(segment["midBandRatio"])
    energies = [segment["meanRmsDb"] for segment in segments]
    low, high = min(energies), max(energies)
    span = max(1e-6, high - low)
    for entry in groups.values():
        mean_energy = sum(entry["energy"]) / len(entry["energy"])
        energy_norm = (mean_energy - low) / span
        recurrence = min(1.0, entry["count"] / 3.0)
        entry["salience"] = round(0.6 * energy_norm + 0.4 * recurrence, 4)
        entry["meanMid"] = sum(entry["mid"]) / len(entry["mid"])
    return groups


def form_fit(segments, groups, duration):
    checks = {}
    checks["segment_count_in_range"] = 4 <= len(segments) <= 16
    repeated = [group for group, entry in groups.items() if entry["count"] >= 2]
    checks["has_repeated_material"] = len(repeated) >= 1
    checks["has_multiple_repeat_groups"] = len(repeated) >= 2
    total = max(1e-6, duration)
    # Pop forms are repetition-dominant: recurring material must occupy a large
    # share of the track, and one group must clearly dominate. Without this a
    # through-composed or largely unique piece can pass on positional checks.
    repeated_duration = sum(groups[group]["duration"] for group in repeated)
    checks["repetition_covers_half"] = (repeated_duration / total) >= 0.5
    dominant = max((groups[group]["duration"] for group in repeated), default=0.0)
    checks["dominant_group_share"] = (dominant / total) >= 0.2
    # Mostly-unique structure cannot be a pop form regardless of other checks.
    checks["structure_is_not_mostly_unique"] = (len(repeated) / max(1, len(groups))) >= 0.34
    checks["opens_with_unique"] = segments[0]["repetitionCount"] == 1
    checks["closes_with_unique"] = segments[-1]["repetitionCount"] == 1
    stability = [s.get("boundaryStability") or 0.0 for s in segments]
    checks["boundaries_stable"] = (sum(stability) / len(stability)) >= 0.6 if stability else False
    # Scale gate. A 4 s "segment" is a phrase, not a section: verse/chorus
    # vocabulary applied at phrase scale produces claims like "15 choruses in a
    # 3-minute anthem". Sections must be at section scale before the vocabulary
    # is even considered, however repetitive the material looks.
    durations = [s["endSeconds"] - s["startSeconds"] for s in segments]
    median_section = statistics.median(durations) if durations else 0.0
    checks["sections_are_section_scale"] = median_section >= 8.0
    checks["section_count_is_plausible"] = len(segments) <= max(4.0, duration / 8.0)
    score = sum(1 for value in checks.values() if value) / len(checks)
    # Hard gates: without recurring, repetition-dominant material there is no
    # basis for verse/chorus at all, regardless of positional checks.
    if not checks["sections_are_section_scale"] or not checks["section_count_is_plausible"]:
        band = "very_low"
    elif not checks["has_repeated_material"] or not checks["repetition_covers_half"]:
        band = "very_low"
    elif not checks["structure_is_not_mostly_unique"]:
        band = "low"
    elif score >= FIT_THRESHOLD + 0.17:
        band = "high"
    elif score >= FIT_THRESHOLD:
        band = "medium"
    elif score >= 0.5:
        band = "low"
    else:
        band = "very_low"
    return {"score": round(score, 3), "band": band, "checks": checks,
            "medianSectionSeconds": round(median_section, 3),
            "repeatedGroupCount": len(repeated),
            "repeatedDurationShare": round(repeated_duration / total, 3)}


def neutral_labels(segments):
    """Letter-name the material instead of claiming a function.

    A/B/C section naming is ordinary music analysis: it states which passages are
    the same material and which are new, without asserting verse, chorus or any
    other culture-specific role. "passage" said nothing; "section_b" says this is
    the second distinct block of material and shows where it returns.
    """
    letters = {}
    for segment in segments:
        group = segment["repetitionGroup"]
        if group not in letters:
            letters[group] = chr(ord("a") + len(letters) % 26)

    labels = []
    for index, segment in enumerate(segments):
        letter = letters[segment["repetitionGroup"]]
        if index == 0:
            label, confidence = "opening", "medium"
            rationale = "First segment; position only, no form claim. Material {0}.".format(letter)
        elif index == len(segments) - 1:
            label, confidence = "closing", "medium"
            rationale = "Final segment; position only, no form claim. Material {0}.".format(letter)
        elif segment["repetitionCount"] >= 2:
            label, confidence = "section_" + letter, "low"
            rationale = "Material {0}; recurs {1}x within this track. Structural repetition only.".format(
                letter, segment["repetitionCount"])
        else:
            label, confidence = "section_" + letter, "low"
            rationale = "Material {0}; occurs once. Structural evidence only.".format(letter)
        labels.append({
            "startSeconds": segment["startSeconds"],
            "endSeconds": segment["endSeconds"],
            "proposedSemanticLabel": label,
            "labelConfidence": confidence,
            "labelRationale": rationale,
            "alternativeLabels": [],
            "repetitionGroup": segment["repetitionGroup"],
            "structuralRole": segment["structuralRole"],
            "forced": False,
        })
    return labels


def pop_labels(segments, groups, duration, forced):
    """Rule-based pop-form hypothesis. Deterministic and documented."""
    labels = [None] * len(segments)
    durations = [s["endSeconds"] - s["startSeconds"] for s in segments]
    median_duration = percentile(durations, 0.5)
    repeated = {group: entry for group, entry in groups.items() if entry["count"] >= 2}
    total = max(1e-6, duration)

    def confidence_for(value):
        if forced:
            return "very_low"
        return value

    group_positions = {}
    for index, segment in enumerate(segments):
        group_positions.setdefault(segment["repetitionGroup"], []).append(index)

    # Intro / outro: positional and short. A bookend group — material that occurs
    # only at the very start and/or very end — is framing material even though it
    # recurs, which is common when an outro restates the intro. Such a group must
    # not compete for "chorus": it is not an interior recurring section.
    def bookend_only(group):
        positions = group_positions.get(group, [])
        return bool(positions) and all(p == 0 or p == len(segments) - 1 for p in positions)

    interior_repeated = {group: entry for group, entry in repeated.items() if not bookend_only(group)}
    ranked = sorted(interior_repeated.items(), key=lambda item: item[1]["salience"], reverse=True)
    chorus_group = ranked[0][0] if ranked else None
    verse_groups = [group for group, _ in ranked[1:]]

    first, last = segments[0], segments[-1]
    first_is_frame = first["repetitionCount"] == 1 or bookend_only(first["repetitionGroup"])
    last_is_frame = last["repetitionCount"] == 1 or bookend_only(last["repetitionGroup"])
    if first_is_frame and durations[0] <= 0.25 * total:
        labels[0] = ("intro", confidence_for("medium"),
                     "First segment, framing material, {0:.1f}s ({1:.0f}% of track).".format(
                         durations[0], 100 * durations[0] / total))
    if last_is_frame and durations[-1] <= 0.30 * total and len(segments) > 2:
        labels[-1] = ("outro", confidence_for("medium"),
                      "Final segment, framing material, {0:.1f}s ({1:.0f}% of track).".format(
                          durations[-1], 100 * durations[-1] / total))

    # Chorus: most salient recurring group, appearing more than once.
    if chorus_group is not None:
        for index, segment in enumerate(segments):
            if segment["repetitionGroup"] == chorus_group and labels[index] is None:
                labels[index] = ("chorus", confidence_for("medium" if groups[chorus_group]["count"] >= 3 else "low"),
                                 "Most salient recurring group ({0}x, salience {1:.2f}).".format(
                                     groups[chorus_group]["count"], groups[chorus_group]["salience"]))

    # Verse: other recurring groups.
    for group in verse_groups:
        for index, segment in enumerate(segments):
            if segment["repetitionGroup"] == group and labels[index] is None:
                labels[index] = ("verse", confidence_for("medium"),
                                 "Recurring group ({0}x) below the chorus salience.".format(groups[group]["count"]))

    # Pre-chorus: short, usually non-recurring segment immediately before a chorus.
    for index in range(1, len(segments)):
        if labels[index] and labels[index][0] == "chorus":
            previous = index - 1
            # A pre-chorus is a short approach, not merely any segment shorter
            # than the median: a full-length bridge before the final chorus is
            # a bridge, not a pre-chorus.
            if labels[previous] is None and durations[previous] <= 0.6 * median_duration:
                labels[previous] = ("pre_chorus", confidence_for("low"),
                                    "Short segment immediately preceding a chorus.")

    # Bridge: non-recurring segment in the latter half, between repeated material.
    for index, segment in enumerate(segments):
        if labels[index] is not None:
            continue
        if segment["startSeconds"] >= 0.55 * total and index < len(segments) - 1:
            labels[index] = ("bridge", confidence_for("low"),
                             "Non-recurring segment in the latter half; contrast hypothesis.")
            break

    # Instrumental: a repeat of a known group with clearly reduced mid-band energy.
    for index, segment in enumerate(segments):
        if labels[index] is not None:
            continue
        group = segment["repetitionGroup"]
        if group in groups and segment["midBandRatio"] < 0.75 * groups[group]["meanMid"]:
            labels[index] = ("instrumental", confidence_for("low"),
                             "Repeats group {0} with mid-band energy {1:.0f}% of that group.".format(
                                 group, 100 * segment["midBandRatio"] / max(1e-9, groups[group]["meanMid"])))

    # Breakdown: sharp energy drop inside a recurring group.
    for index, segment in enumerate(segments):
        if labels[index] is not None:
            continue
        if index > 0 and segment["meanRmsDb"] < segments[index - 1]["meanRmsDb"] - 6.0:
            labels[index] = ("breakdown", confidence_for("low"),
                             "Energy drops {0:.1f} dB versus the preceding segment.".format(
                                 segments[index - 1]["meanRmsDb"] - segment["meanRmsDb"]))

    # Remaining segments: interlude.
    for index, segment in enumerate(segments):
        if labels[index] is None:
            labels[index] = ("interlude", confidence_for("low"),
                             "No stronger structural rule applied.")

    result = []
    for index, segment in enumerate(segments):
        label, confidence, rationale = labels[index]
        alternatives = []
        if label == "chorus" and verse_groups:
            alternatives = ["verse"]
        elif label == "verse" and chorus_group is not None:
            alternatives = ["chorus"]
        elif label in ("pre_chorus", "bridge", "instrumental", "breakdown", "interlude"):
            alternatives = ["verse", "interlude"]
        result.append({
            "startSeconds": segment["startSeconds"],
            "endSeconds": segment["endSeconds"],
            "proposedSemanticLabel": label,
            "labelConfidence": confidence,
            "labelRationale": rationale,
            "alternativeLabels": [value for value in alternatives if value != label],
            "repetitionGroup": segment["repetitionGroup"],
            "structuralRole": segment["structuralRole"],
            "forced": forced,
        })
    return result


def build(structural, force_pop=False):
    segments = structural["segments"]
    duration = structural["audio"]["duration_seconds"]
    groups = group_statistics(segments)
    fit = form_fit(segments, groups, duration)
    if force_pop:
        convention = "western_pop_forced"
        labels = pop_labels(segments, groups, duration, forced=True)
        refusal = None
    elif fit["band"] in ("high", "medium"):
        convention = "western_pop"
        labels = pop_labels(segments, groups, duration, forced=False)
        refusal = None
    else:
        convention = "structural_neutral"
        labels = neutral_labels(segments)
        scale_failed = (
            not fit["checks"]["sections_are_section_scale"]
            or not fit["checks"]["section_count_is_plausible"]
        )
        if scale_failed:
            refusal = (
                "Segmentation is not at section scale: median segment {0:.1f}s, {1} segments over "
                "{2:.1f}s. Verse/chorus labels describe sections, so applying them to phrase-length "
                "segments would misrepresent the arrangement. Neutral structural labels are emitted "
                "instead.".format(fit["medianSectionSeconds"], len(segments), duration)
            )
        else:
            refusal = (
                "Structural fit for Western pop form is {0} ({1:.2f}). Pop labels were NOT applied; "
                "neutral structural labels are emitted instead. Use --force-pop only if you accept "
                "unverified, forced labels.".format(fit["band"], fit["score"])
            )
    return {
        "schema": "reson8.form-hypothesis",
        "schema_version": "1.0.0",
        "labelerVersion": LABELER_VERSION,
        "detectorId": structural.get("detectorId"),
        "audioSha256": structural["audio"]["sha256"],
        "durationSeconds": duration,
        "conventionAssumed": convention,
        "formFit": fit,
        "popLabelsApplied": convention.startswith("western_pop"),
        "forcedLabels": bool(force_pop),
        "verifiedAgainstHumanReference": False,
        "refusalReason": refusal,
        "vocabulary": POP_VOCABULARY if convention.startswith("western_pop") else NEUTRAL_VOCABULARY,
        "structuralSummary": structural.get("structuralSummary"),
        "segments": labels,
        "disclosure": (
            "Form hypothesis from structural evidence only. Labels are proposals, not verified "
            "ground truth, and carry per-label confidence. No human annotator approved them."
        ),
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def self_test():
    failures = []

    def structural(segments, duration=120.0):
        for index, segment in enumerate(segments):
            segment.setdefault("boundaryStability", 1.0)
        return {"detectorId": "sim-structural-ssm", "audio": {"sha256": "0" * 64,
                "duration_seconds": duration}, "segments": segments,
                "structuralSummary": {}}

    def seg(start, end, group, count, rms, mid=0.5, high=0.2, role="passage"):
        return {"startSeconds": start, "endSeconds": end, "repetitionGroup": group,
                "repetitionCount": count, "meanRmsDb": rms, "midBandRatio": mid,
                "highBandRatio": high, "structuralRole": role, "boundaryStability": 1.0}

    # Pop-like: intro, verse, chorus, verse, chorus, bridge, chorus, outro
    pop = structural([
        seg(0, 6, "rep_9", 1, -22, role="opening"),
        seg(6, 20, "rep_1", 2, -16, role="unique_passage"),
        seg(20, 34, "rep_2", 3, -12, role="repeated_core"),
        seg(34, 48, "rep_1", 2, -16),
        seg(48, 62, "rep_2", 3, -12, role="repeated_core"),
        seg(62, 76, "rep_3", 1, -18),
        seg(76, 90, "rep_2", 3, -12, role="repeated_core"),
        seg(90, 100, "rep_8", 1, -24, role="closing"),
    ], 100.0)
    result = build(pop)
    if result["conventionAssumed"] != "western_pop":
        failures.append("pop fixture should use western_pop, got " + result["conventionAssumed"])
    labels = [segment["proposedSemanticLabel"] for segment in result["segments"]]
    if labels[0] != "intro":
        failures.append("expected intro, got " + labels[0])
    if labels[-1] != "outro":
        failures.append("expected outro, got " + labels[-1])
    if labels.count("chorus") < 2:
        failures.append("expected >=2 chorus labels, got " + str(labels))
    if "verse" not in labels:
        failures.append("expected verse labels, got " + str(labels))

    # Through-composed: every segment unique, no repetition.
    through = structural([
        seg(0, 15, "rep_1", 1, -20, role="opening"),
        seg(15, 32, "rep_2", 1, -14),
        seg(32, 50, "rep_3", 1, -17),
        seg(50, 68, "rep_4", 1, -15),
        seg(68, 84, "rep_5", 1, -21, role="closing"),
    ], 84.0)
    neutral = build(through)
    if neutral["conventionAssumed"] != "structural_neutral":
        failures.append("through-composed fixture must not adopt pop form")
    neutral_labels = [segment["proposedSemanticLabel"] for segment in neutral["segments"]]
    if any(label in POP_VOCABULARY for label in neutral_labels):
        failures.append("neutral mode leaked pop labels: " + str(neutral_labels))

    forced = build(through, force_pop=True)
    if not forced["forcedLabels"] or forced["conventionAssumed"] != "western_pop_forced":
        failures.append("forced mode must be explicit")
    if any(segment["labelConfidence"] != "very_low" for segment in forced["segments"]):
        failures.append("forced labels must all be very_low confidence")

    print(json.dumps({
        "status": "PASSED" if not failures else "FAILED",
        "popLabels": labels,
        "neutralLabels": neutral_labels,
        "failures": failures,
    }, indent=2))
    return 0 if not failures else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--structural", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--force-pop", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        sys.exit(self_test())
    if not args.structural or not args.output:
        parser.error("--structural and --output are required unless --self-test is used")
    structural = json.loads(args.structural.expanduser().resolve().read_text(encoding="utf-8"))
    result = build(structural, force_pop=args.force_pop)
    output = args.output.expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)
    print(json.dumps({
        "status": "completed",
        "convention": result["conventionAssumed"],
        "fit": result["formFit"]["band"],
        "labels": [segment["proposedSemanticLabel"] for segment in result["segments"]],
        "output": str(output),
    }))


if __name__ == "__main__":
    main()
