import { describe, expect, it } from "vitest";
import {
  classifyVocalCueFamilies,
  estimateVibratoFrequency,
  refineVocalPhrases,
  smoothVocalStates,
  type ScoredVocalWindow,
  type VocalCueFamilyInput,
} from "../src/audio/vocal-arrangement-analysis.js";

function windowAt(
  startSec: number,
  endSec: number,
  verdict: ScoredVocalWindow["verdict"],
  options: { syllabic?: number; formant?: number; counter?: number; f0Hz?: number } = {},
): ScoredVocalWindow {
  const f0 = options.f0Hz ?? 220;
  const cueContributions = {
    stem: 0,
    f0: 0.82,
    formant: options.formant ?? 0.62,
    syllabic: options.syllabic ?? 0.72,
    consonant: 0.12,
    stereo: 0.1,
    instrumentCounterEvidence: options.counter ?? 0.05,
  };
  return {
    index: Math.round(startSec * 10),
    startSec,
    endSec,
    vocalScore: 0.62,
    score: 0.62,
    classification: verdict,
    components: {
      bandAndHarmonic: 0.6,
      syllabicModulation: cueContributions.syllabic,
      pitchContourMotion: 0.1,
      spectralShape: 0.6,
      spectralShapeMotion: 0.3,
      spectralBandMotion: 0.4,
      instrumentPenalty: cueContributions.instrumentCounterEvidence,
      f0Smoothness: 0.8,
      harmonicFormantScore: cueContributions.formant,
    },
    activeCueFamilies: ["f0", "formant", "syllabic"],
    cueContributions,
    confidenceStatus: "PROVISIONAL",
    evidence: {
      f0InRegister: true,
      f0Smoothness: 0.8,
      syllabicScore: cueContributions.syllabic,
      harmonicFormantScore: cueContributions.formant,
      instrumentPenalty: cueContributions.instrumentCounterEvidence,
      silencePenalty: 0,
      vibratoHz: null,
    },
    verdict,
    instrumentOverlapRisk: cueContributions.instrumentCounterEvidence >= 0.18,
    f0Hz: f0,
    pitchTrackStable: true,
  };
}

describe("vocal phrase continuity in dense mixes", () => {
  it("bridges a short ambiguous interruption when F0, syllabic and formant evidence remain continuous", () => {
    const windows = [
      windowAt(0, 0.3, "voice_like"),
      windowAt(0.3, 0.6, "ambiguous_instrument"),
      windowAt(0.6, 0.9, "ambiguous_instrument"),
      windowAt(0.9, 1.2, "voice_like"),
    ];
    const phrases = refineVocalPhrases(windows, 1.2);
    expect(phrases).toHaveLength(1);
    expect(phrases[0]).toMatchObject({
      startSeconds: 0,
      endSeconds: 1.2,
      classification: "VOICE_LIKE",
    });
  });

  it("does not bridge an instrument-like sustained note without syllabic support", () => {
    const windows = [
      windowAt(0, 0.3, "voice_like"),
      windowAt(0.3, 0.6, "ambiguous_instrument", { syllabic: 0.12, counter: 0.48 }),
      windowAt(0.6, 0.9, "ambiguous_instrument", { syllabic: 0.1, counter: 0.52 }),
      windowAt(0.9, 1.2, "voice_like"),
    ];
    expect(refineVocalPhrases(windows, 1.2)).toEqual([]);
  });

  it("retains a mid-register sustained-vowel run as provisional voice-like, never confirmed voice", () => {
    const windows = [
      windowAt(0, 0.2, "voice_like"),
      windowAt(0.2, 0.4, "voice_like"),
    ];
    const smoothed = smoothVocalStates(windows);
    expect(smoothed.every(item => item.verdict === "voice_like")).toBe(true);
    expect(smoothed.every(item => item.confidenceStatus === "PROVISIONAL")).toBe(true);
    expect(smoothed.every(item => item.f0Hz === 220)).toBe(true);
  });


  it("recognises vibrato-like vocal evidence when accompaniment masks the line", () => {
    const pitchByIndex = new Map<number, number>();
    for (let index = 0; index <= 40; index++) {
      const time = (index - 20) * 0.04;
      const semitoneMotion = 0.24 * Math.sin(2 * Math.PI * 5 * time);
      pitchByIndex.set(index, 220 * Math.pow(2, semitoneMotion / 12));
    }
    expect(estimateVibratoFrequency(pitchByIndex, 20, 0.04)).toBeCloseTo(5, 0);
    const result = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.9, formantMotion: 0.75, syllabicModulation: 0.78,
      consonantBursts: 0.62, stereoCentering: 0.12, quantizedPitch: false,
      instrumentCounterEvidence: 0.58, pitchContourIndependent: true,
      pitchTrackStable: true, bandProfileModulation: true,
    }, false);
    expect(result.verdict).toBe("VOICE");
    expect(result.status).toBe("PROVISIONAL");
  });

  it("retains a vocal line in a dense mix when independent articulation survives accompaniment", () => {
    const result = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.88, formantMotion: 0.72, syllabicModulation: 0.76,
      consonantBursts: 0.58, stereoCentering: 0.1, quantizedPitch: false,
      instrumentCounterEvidence: 0.36, pitchContourIndependent: true,
      pitchTrackStable: true, bandProfileModulation: true,
    }, false);
    expect(result.verdict).toBe("VOICE");
    expect(result.status).toBe("PROVISIONAL");
  });

  it("rejects synths, strings, guitar bends, brass and sustained instrumental notes as lead-vocal evidence", () => {
    const controls: Array<{name:string;input:VocalCueFamilyInput}> = [
      { name: "synth", input: { stemEnergyRatio:null,instrumentalLeakageRatio:null,f0Track:.9,formantMotion:.08,syllabicModulation:.06,consonantBursts:.03,stereoCentering:.2,quantizedPitch:false,instrumentCounterEvidence:.78 } },
      { name: "strings", input: { stemEnergyRatio:null,instrumentalLeakageRatio:null,f0Track:.88,formantMotion:.62,syllabicModulation:.1,consonantBursts:.04,stereoCentering:.15,quantizedPitch:false,instrumentCounterEvidence:.72,pitchContourIndependent:true,pitchTrackStable:true } },
      { name: "guitar bends", input: { stemEnergyRatio:null,instrumentalLeakageRatio:null,f0Track:.84,formantMotion:.12,syllabicModulation:.05,consonantBursts:.03,stereoCentering:.1,quantizedPitch:false,instrumentCounterEvidence:.7,pitchContourIndependent:true,pitchTrackStable:true } },
      { name: "brass", input: { stemEnergyRatio:null,instrumentalLeakageRatio:null,f0Track:.82,formantMotion:.7,syllabicModulation:.12,consonantBursts:.05,stereoCentering:.12,quantizedPitch:false,instrumentCounterEvidence:.68,pitchTrackStable:true } },
      { name: "sustained instrumental notes", input: { stemEnergyRatio:null,instrumentalLeakageRatio:null,f0Track:.9,formantMotion:.52,syllabicModulation:.08,consonantBursts:.02,stereoCentering:.08,quantizedPitch:false,instrumentCounterEvidence:.74,pitchTrackStable:true } },
    ];
    for (const control of controls) {
      const result = classifyVocalCueFamilies(control.input, false);
      expect(result.verdict, control.name).not.toBe("VOICE");
      expect(result.status, control.name).toBe("PROVISIONAL");
    }
  });

  it("keeps vocal chops and choir-like textures provisional rather than confirming a lead vocal", () => {
    const controls: Array<{name:string;input:VocalCueFamilyInput}> = [
      { name: "vocal chops", input: { stemEnergyRatio:null,instrumentalLeakageRatio:null,f0Track:.82,formantMotion:.68,syllabicModulation:.58,consonantBursts:.12,stereoCentering:.15,quantizedPitch:false,instrumentCounterEvidence:.08,pitchContourIndependent:false,pitchTrackStable:true } },
      { name: "choir-like texture", input: { stemEnergyRatio:null,instrumentalLeakageRatio:null,f0Track:.86,formantMotion:.64,syllabicModulation:.56,consonantBursts:.1,stereoCentering:.18,quantizedPitch:false,instrumentCounterEvidence:.1,pitchContourIndependent:false,pitchTrackStable:true } },
    ];
    for (const control of controls) {
      const result = classifyVocalCueFamilies(control.input, false);
      expect(result.verdict, control.name).toBe("VOICE_LIKE");
      expect(result.status, control.name).toBe("PROVISIONAL");
    }
  });

  it("does not preserve a short instrument-like run merely because its pitch is stable", () => {
    const windows = [
      windowAt(0, 0.2, "voice_like", { syllabic: 0.1, counter: 0.5 }),
      windowAt(0.2, 0.4, "voice_like", { syllabic: 0.12, counter: 0.48 }),
    ];
    const smoothed = smoothVocalStates(windows);
    expect(smoothed.every(item => item.verdict !== "voice_like")).toBe(true);
  });
});
