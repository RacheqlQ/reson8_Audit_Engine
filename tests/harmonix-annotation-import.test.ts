import { describe, expect, it } from "vitest";
import { parseHarmonixMetadataCsv, parseHarmonixSegments, buildHarmonixImportRecord } from "../src/audio/harmonix-annotation-import.js";

describe("Harmonix annotation import", () => {
  it("preserves ordered boundaries and derives intervals from the next explicit segment boundary", () => {
    const parsed = parseHarmonixSegments([
      "0.0 intro",
      "8.495568 verse",
      "25.486704 chorus",
      "42.475328 verse",
      "59.47014 chorus",
      "78.594744 verse",
      "95.585708 chorus",
      "112.578716 chorus",
      "129.565932 outro",
      "138.062064 end",
    ].join("\n"), 142.47);
    expect(parsed.boundaries).toHaveLength(10);
    expect(parsed.segments[0]).toMatchObject({ labelRaw: "intro", role: "intro", startSeconds: 0, endSeconds: 8.495568 });
    expect(parsed.segments[1]).toMatchObject({ labelRaw: "verse", role: "verse", startSeconds: 8.495568, endSeconds: 25.486704, occurrenceIndex: 1 });
    expect(parsed.segments[7]?.occurrenceIndex).toBe(4);
    expect(parsed.boundaries[9]?.labelRaw).toBe("end");
  });

  it("rejects malformed, negative, out-of-order and out-of-duration boundaries", () => {
    expect(() => parseHarmonixSegments("bad verse", 100)).toThrow(/timestamp/i);
    expect(() => parseHarmonixSegments("-1 verse", 100)).toThrow(/timestamp/i);
    expect(() => parseHarmonixSegments("10 verse\n9 chorus", 100)).toThrow(/ordered/i);
    expect(() => parseHarmonixSegments("102 verse", 100)).toThrow(/duration/i);
  });

  it("parses quoted CSV metadata and preserves missing optional values", () => {
    const [row] = parseHarmonixMetadataCsv('File,Title,Artist,Release,Duration,BPM,Genre,MusicBrainz Id,Acoustid Id\n0001_12step,"1, 2 Step",Ciara,Goodies,142.47,113,R&B,mbid-1,');
    expect(row).toMatchObject({ file: "0001_12step", title: "1, 2 Step", artist: "Ciara", durationSeconds: 142.47, bpm: 113, genre: "R&B", musicBrainzId: "mbid-1", acoustidId: null });
  });

  it("keeps the source annotation separate from audio rights and strict benchmark approval", () => {
    const record = buildHarmonixImportRecord({
      metadata: { file: "0001_12step", title: "1, 2 Step", artist: "Ciara", release: "Goodies", durationSeconds: 142.47, bpm: 113, genre: "R&B", musicBrainzId: "mbid-1", acoustidId: null },
      parsed: parseHarmonixSegments("0.0 intro\n8.5 verse\n25.4 chorus\n138 end", 142.47),
    });
    expect(record.segments).toHaveLength(3);
    expect(record.source.annotationLicense).toBe("MIT");
    expect(record.audio.included).toBe(false);
    expect(record.audio.rightsStatus).toBe("separate_and_unverified");
    expect(record.evaluation.eligibleForStrictBenchmark).toBe(false);
  });
});
