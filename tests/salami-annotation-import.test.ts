import { describe, expect, it } from "vitest";
import { parseSalamiAnnotation, parseSalamiMetadataCsv, buildSalamiImportRecord } from "../src/audio/salami-annotation-import.js";

describe("SALAMI annotation import", () => {
  it("preserves timestamps, case-coded hierarchy, semantic labels and raw event text", () => {
    const parsed = parseSalamiAnnotation([
      "0.000000000\tSilence",
      "0.223492063\tA, a, Intro",
      "53.162222222\tB, c, Verse, (voice",
      "66.339727891\tc",
      "79.588526077\td, voice)",
      "92.820453514\tC, b', Interlude",
      "314.269342403\tEnd",
    ].join("\n"), 314);
    expect(parsed.events).toHaveLength(7);
    expect(parsed.events[1]).toMatchObject({
      timestampSeconds: 0.223492063,
      hierarchyCodes: ["A", "a"],
      upperLayerCodes: ["A"],
      lowerLayerCodes: ["a"],
      semanticLabels: ["intro"],
      rawPayload: "A, a, Intro",
    });
    expect(parsed.events[2]?.semanticLabels).toEqual(["Verse"]);
    expect(parsed.events[2]?.rawPayload).toContain("(voice");
    expect(parsed.events[3]?.hierarchyCodes).toEqual(["c"]);
    expect(parsed.events[3]?.lowerLayerCodes).toEqual(["c"]);
    expect(parsed.events[5]?.semanticLabels).toEqual(["interlude"]);
    expect(parsed.events[6]?.semanticLabels).toEqual(["end"]);
  });

  it("rejects malformed, non-finite, negative and out-of-duration timestamps", () => {
    expect(() => parseSalamiAnnotation("not-a-time\tVerse", 100)).toThrow(/timestamp/i);
    expect(() => parseSalamiAnnotation("-1\tVerse", 100)).toThrow(/timestamp/i);
    expect(() => parseSalamiAnnotation("103\tVerse", 100)).toThrow(/duration/i);
    expect(() => parseSalamiAnnotation("NaN\tVerse", 100)).toThrow(/timestamp/i);
  });

  it("parses quoted metadata CSV fields without splitting embedded commas", () => {
    const rows = parseSalamiMetadataCsv('SONG_ID,SONG_TITLE,ARTIST,GENRE,SONG_DURATION,ANNOTATOR1,ANNOTATOR2\n10,"How Beautiful You Are","The Cure","Alternative_Pop___Rock",314,4,5');
    expect(rows).toEqual([{
      songId: "10", title: "How Beautiful You Are", artist: "The Cure",
      genre: "Alternative_Pop___Rock", durationSeconds: 314,
      annotator1Id: "4", annotator2Id: "5",
    }]);
  });

  it("preserves missing metadata duration without inventing an audio length", () => {
    const [row] = parseSalamiMetadataCsv("SONG_ID,SONG_TITLE,ARTIST,GENRE,SONG_DURATION\n11,Unknown,Unknown,,");
    expect(row?.durationSeconds).toBeNull();
    expect(parseSalamiAnnotation("0\tIntro\n300\tVerse", row!.durationSeconds).events).toHaveLength(2);
  });

  it("keeps annotators independent and blocks any claim of human-approved ground truth", () => {
    const record = buildSalamiImportRecord({
      metadata: { songId: "10", title: "How Beautiful You Are", artist: "The Cure", genre: "Alternative_Pop___Rock", durationSeconds: 314, annotator1Id: "4", annotator2Id: "5" },
      annotations: {
        textfile1: parseSalamiAnnotation("0\tIntro\n10\tVerse\n20\tChorus", 314),
        textfile2: parseSalamiAnnotation("0\tIntro\n12\tBridge\n22\tChorus", 314),
      },
    });
    expect(record.annotators).toHaveLength(2);
    expect(record.annotators[0]?.annotatorId).toBe("4");
    expect(record.annotators[1]?.annotatorId).toBe("5");
    expect(record.annotators[0]?.events[1]?.semanticLabels).toEqual(["verse"]);
    expect(record.annotators[1]?.events[1]?.semanticLabels).toEqual(["bridge"]);
    expect(record.review.status).toBe("unreviewed");
    expect(record.evaluation.eligibleForStrictBenchmark).toBe(false);
    expect(record.audio.rightsStatus).toBe("separate_and_unverified");
  });

  it("supports a single annotator and preserves a third annotation layer without inventing a third annotator", () => {
    const record = buildSalamiImportRecord({
      metadata: { songId: "78", title: "Layered Piece", artist: "Unknown", genre: "", durationSeconds: 120, annotator1Id: "3", annotator2Id: null },
      annotations: {
        textfile1: parseSalamiAnnotation("0\tIntro\n20\tVerse", 120),
        textfile3: parseSalamiAnnotation("0\tA\n20\ta", 120),
      },
    });
    expect(record.annotators).toHaveLength(1);
    expect(record.additionalAnnotationLayers).toHaveLength(1);
    expect(record.additionalAnnotationLayers[0]?.annotatorIdentity).toBe("unknown");
    expect(record.review.independentAnnotatorCount).toBe(1);
  });
});
