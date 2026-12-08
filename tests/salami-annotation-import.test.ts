import { describe, expect, it } from "vitest";
import { importSalamiTrack, parseSalamiLayer } from "../src/audio/salami-annotation-import.js";

const functions1 = [
  "0.0\tSilence", "0.223492063\tIntro", "53.162222222\tVerse",
  "92.820453514\tInterlude", "119.207777777\tVerse", "172.03600907\tBridge",
  "224.810566893\tVerse", "277.775170068\tOutro", "314.269342403\tEnd",
].join("\n");

describe("SALAMI annotation importer", () => {
  it("converts timestamps to intervals and preserves repeated parent roles", () => {
    const result = parseSalamiLayer(functions1, 314.269342403, "functions");
    expect(result.map(s => s.label)).toEqual(["Silence", "Intro", "Verse", "Interlude", "Verse", "Bridge", "Verse", "Outro"]);
    expect(result[2]?.startSeconds).toBeCloseTo(53.162222222);
    expect(result[2]?.endSeconds).toBeCloseTo(92.820453514);
  });
  it("preserves annotators and all three hierarchy layers without approving them", () => {
    const result = importSalamiTrack({
      metadata: { songId: "10", title: "How Beautiful You Are", artist: "The Cure", durationSeconds: 314.269342403, broadGenre: "popular", genre: "Alternative Pop/Rock" },
      annotators: [
        { annotatorId: "1", annotatorFile: "textfile1", functions: functions1, uppercase: "0\tSilence\n0.2\tA\n314.2\tEnd", lowercase: "0\tSilence\n0.2\ta\n314.2\tEnd" },
        { annotatorId: "2", annotatorFile: "textfile2", functions: "0\tSilence\n0.2\tIntro\n53\tBridge\n314\tEnd", uppercase: "0\tSilence\n0.2\tA\n314\tEnd", lowercase: "0\tSilence\n0.2\ta\n314\tEnd" },
      ],
    });
    expect(result.annotators).toHaveLength(2);
    expect(result.annotators[0]?.segments.functions.filter(s => s.label === "Verse")).toHaveLength(3);
    expect(result.annotators[0]?.segments.uppercase[0]?.label).toBe("A");
    expect(result.annotators[0]?.segments.lowercase[0]?.label).toBe("a");
    expect(result.annotators[1]?.segments.functions[0]?.label).toBe("Intro");
    expect(result.benchmarkEligible).toBe(false);
    expect(result.license).toBe("CC0-1.0");
    expect(result.attributionRequested).toBe(true);
  });
  it("preserves multiple functional labels that begin at the same timestamp", () => {
    const result = parseSalamiLayer("0\\tIntro\\n5\\tVerse\\n5\\tChorus\\n10\\tBridge\\n20\\tEnd", 20, "functions");
    expect(result.filter(segment => segment.startSeconds === 5).map(segment => segment.label)).toEqual(["Verse", "Chorus"]);
    expect(result.filter(segment => segment.startSeconds === 5).every(segment => segment.endSeconds === 10)).toBe(true);
  });

  it("rejects malformed rows and out-of-range timestamps", () => {
    expect(() => parseSalamiLayer("not-a-time\tVerse", 30, "functions")).toThrow();
    expect(() => parseSalamiLayer("31\tVerse", 30, "functions")).toThrow();
  });
  it("preserves Silence spans while excluding the terminal End marker", () => {
    const result = importSalamiTrack({
      metadata: { songId: "1", title: "T", artist: "A", durationSeconds: 10 },
      annotators: [{ annotatorId: "1", annotatorFile: "f", functions: "0\tSilence\n1\tVerse\n9\tEnd", uppercase: "0\tSilence\n1\tA\n9\tEnd", lowercase: "0\tSilence\n1\ta\n9\tEnd" }],
    });
    expect(result.annotators[0]?.segments.functions.map(s => s.label)).toEqual(["Silence", "Verse"]);
  });
});
