import { describe, expect, it } from "vitest";
import { buildProposedArrangement, buildVocalTimelineEnergyPoints, getArrangementSectionColor } from "../src/reports/v2/render.js";
import { philloAuditInput } from "../scripts/fixtures/phillo-audit-input.mjs";

const sectionEvidence={ruleFired:"TEST_SECTION_RULE",confidence:.7,status:"PROVISIONAL",reason:"Synthetic test fixture evidence."};
const cueEvidence={ruleFired:"TEST_TWO_CUE_FAMILIES",cueContributions:{stem:0,f0:.8,formant:.7,syllabic:.6,consonant:0,stereo:.5,instrumentCounterEvidence:.1}};
describe("Sonic Journey Timeline semantics", () => {
  it("uses timestamped measured RMS samples from vocal analysis for the timeline waveform", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = {
      ...input.vocalAndSectionPageData,
      energyOverTimeMethod: "SHORT_TERM_RMS_3S_HOP_0_5S_NORMALIZED_RMS",
      energyOverTime: [
        { timeSeconds: 1.5, value: -30 },
        { timeSeconds: 2, value: -25 },
        { timeSeconds: 2.5, value: -20 },
        { timeSeconds: 3, value: -10 },
        { timeSeconds: 3.5, value: -15 },
        { timeSeconds: 4, value: -25 },
        { timeSeconds: 4.5, value: -30 },
      ],
    };
    const points = buildVocalTimelineEnergyPoints(input);
    expect(points.map(point => point.time)).toEqual([1.5,2,2.5,3,3.5,4,4.5]);
    expect(points[0]!.value).toBe(0);
    expect(points[3]!.value).toBe(5);
    expect(points.at(-1)!.value).toBe(0);
  });

  it("does not fabricate waveform points when no timestamped energy samples exist", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = { ...input.vocalAndSectionPageData, energyOverTime: [] };
    delete input.sonicDna.energyOverTime;
    delete input.sonicDna.energySeries;
    delete input.sonicDna.loudnessTimeSeries;
    if(input.sonicDna.vocalArrangementAnalysis)delete input.sonicDna.vocalArrangementAnalysis.energyOverTime;
    if(input.sonicDna.vocalFeatures)delete input.sonicDna.vocalFeatures.energyOverTime;
    expect(buildVocalTimelineEnergyPoints(input)).toEqual([]);
  });

  it("uses stable novice-friendly colors for the main arrangement roles", () => {
    expect(getArrangementSectionColor("Intro")).toBe("intro");
    expect(getArrangementSectionColor("Verse 1")).toBe("verse");
    expect(getArrangementSectionColor("Chorus")).toBe("chorus");
    expect(getArrangementSectionColor("Bridge")).toBe("bridge");
    expect(getArrangementSectionColor("Outro")).toBe("outro");
    expect(getArrangementSectionColor("Verse 2")).toBe(getArrangementSectionColor("Verse 1"));
    expect(getArrangementSectionColor("Chorus 2")).toBe(getArrangementSectionColor("Chorus"));
  });

  it("maps only the detected section sequence into the proposed emotional arc", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = {
      inferredSections: [
        { index: 1, label: "Intro", startSeconds: 0, endSeconds: 8, provisional: true, ...sectionEvidence },
        { index: 2, label: "Verse 1", startSeconds: 8, endSeconds: 24, provisional: true, ...sectionEvidence },
        { index: 3, label: "Chorus", startSeconds: 24, endSeconds: 40, provisional: true, ...sectionEvidence },
        { index: 4, label: "Outro", startSeconds: 40, endSeconds: 48, provisional: true, ...sectionEvidence },
      ],
      vocalActivityIntervals: [{ startSeconds: 8, endSeconds: 24, ...cueEvidence }],
    };
    input.sonicDna = { ...input.sonicDna, durationSeconds: 48, energyOverTime: [
      { timeSeconds: 0, value: -30 }, { timeSeconds: 12, value: -22 },
      { timeSeconds: 30, value: -10 }, { timeSeconds: 44, value: -28 },
    ] };
    const result = buildProposedArrangement(input);
    expect(result.segments.map(segment => segment.label)).toEqual(["Intro", "Verse 1", "Chorus", "Outro"]);
    expect(result.segments.map(segment => [segment.startSeconds, segment.endSeconds])).toEqual([
      [0, 8], [8, 24], [24, 40], [40, 48],
    ]);
    expect(result.segments[0]!.color).toBe("intro");
    expect(result.segments[2]!.color).toBe("chorus");
    expect(result.segments[3]!.color).toBe("outro");
  });

  it("prints the detected timestamped sequence and does not substitute generic creative-direction copy",()=>{
    const input=structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData={inferredSections:[
      {index:1,label:"Verse 1",startSeconds:0,endSeconds:12,provisional:true,...sectionEvidence},
      {index:2,label:"Chorus 1",startSeconds:12,endSeconds:28,provisional:true,...sectionEvidence},
      {index:3,label:"Bridge",startSeconds:28,endSeconds:36,provisional:true,...sectionEvidence},
      {index:4,label:"Final Chorus",startSeconds:36,endSeconds:52,provisional:true,...sectionEvidence},
    ],vocalActivityIntervals:[]};
    input.sonicDna={...input.sonicDna,durationSeconds:52,energyOverTime:[
      {timeSeconds:0,value:-22},{timeSeconds:12,value:-10},{timeSeconds:28,value:-18},{timeSeconds:36,value:-9},{timeSeconds:51,value:-20}
    ]};
    const result=buildProposedArrangement(input);
    expect(result.summary).toContain("Audio-derived section sequence");
    expect(result.summary).toContain("Verse 1 0.0–12.0s → Chorus 1 12.0–28.0s → Bridge 28.0–36.0s → Final Chorus 36.0–52.0s");
    expect(result.summary).not.toContain("Shape section dynamics around the detected timeline");
    expect(result.summary).toContain("remain provisional until human listening review");
  });

  it("does not invent a genre-template section sequence when section evidence is absent", () => {
    const input = structuredClone(philloAuditInput) as any;
    input.vocalAndSectionPageData = { inferredSections: [], vocalActivityIntervals: [] };
    const result = buildProposedArrangement(input);
    expect(result.segments).toEqual([]);
    expect(result.summary).toMatch(/section timeline|section labels|section sequence/i);
  });
});
