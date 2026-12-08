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
    expect(result.annotators[0]?.segments.uppercase[1]?.label).toBe("A");
    expect(result.annotators[0]?.segments.lowercase[1]?.label).toBe("a");
    expect(result.annotators[1]?.segments.functions[1]?.label).toBe("Intro");
    expect(result.benchmarkEligible).toBe(false);
    expect(result.license).toBe("CC0-1.0");
    expect(result.attributionRequested).toBe(true);
  });

  it("preserves multiple functional labels that begin at the same timestamp", () => {
    const result = parseSalamiLayer("0\tIntro\n5\tVerse\n5\tChorus\n10\tBridge\n20\tEnd", 20, "functions");
    expect(result.filter(segment => segment.startSeconds === 5).map(segment => segment.label)).toEqual(["Verse", "Chorus"]);
    expect(result.filter(segment => segment.startSeconds === 5).every(segment => segment.endSeconds === 10)).toBe(true);
  });

  it("rejects malformed rows and out-of-range timestamps", () => {
    expect(() => parseSalamiLayer("not-a-time\tVerse", 30, "functions")).toThrow();
    expect(() => parseSalamiLayer("31\tVerse", 30, "functions")).toThrow();
  });

  it("preserves Silence and no_function spans while excluding the terminal End marker", () => {
    const result = importSalamiTrack({
      metadata: { songId: "371", title: "SALAMI fixture", artist: "Fixture artist", durationSeconds: 199.657551 },
      annotators: [{
        annotatorId: "3",
        annotatorFile: "annotations/371/parsed/textfile1",
        functions: "0.0\tSilence\n0.253061224\tIntro\n11.261746031\tVerse\n47.802698412\tChorus\n54.121927437\tno_function\n197.162245\tSilence\n199.657551\tEnd",
        uppercase: "0.0\tSilence\n0.253061224\tI\n11.261746031\tV\n47.802698412\tC\n197.162245\tSilence\n199.657551\tEnd",
        lowercase: "0.0\tSilence\n0.253061224\tb\n11.261746031\tc\n197.162245\tSilence\n199.657551\tEnd",
      }],
    });
    expect(result.annotators[0]?.segments.functions.map(s => s.label)).toContain("no_function");
    expect(result.annotators[0]?.segments.functions.at(-1)?.label).toBe("Silence");
    expect(result.annotators[0]?.segments.functions.some(s => s.label === "End")).toBe(false);
  });
});
