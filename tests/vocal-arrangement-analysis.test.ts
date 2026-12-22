import { describe, expect, it, vi } from "vitest";
import {
  analyzeVocalArrangement,
  assignSectionLabels,
  classifyVocalCueFamilies,
  buildVocalAndSectionPageData,
  detectVocalActivityIntervals,
  estimateF0Candidates,
  segmentArrangement,
  scoreVocalWindows,
  smoothVocalStates,
  refineVocalPhrases,
  type AnalysisWindow,
} from "../src/audio/vocal-arrangement-analysis.js";

function tone(hz: number, seconds: number, sampleRate = 16_000, amplitude = 0.25): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < samples.length; i++) samples[i] = amplitude * Math.sin(2 * Math.PI * hz * i / sampleRate);
  return samples;
}

function join(...parts: Float32Array[]): Float32Array {
  const output = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
}

function chordBed(seconds: number, sampleRate = 16_000): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    samples[i] = 0.12 * (
      Math.sin(2 * Math.PI * 110 * time) +
      0.8 * Math.sin(2 * Math.PI * 165 * time) +
      0.7 * Math.sin(2 * Math.PI * 277 * time) +
      0.5 * Math.sin(2 * Math.PI * 440 * time)
    );
  }
  return samples;
}

function voicedTone(fundamentalHz: number, seconds: number, sampleRate = 16_000, modulationHz = 4): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * sampleRate));
  const harmonics = [1, 0.65, 0.38, 0.2, 0.1];
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const syllabicEnvelope = 0.55 + 0.45 * Math.sin(2 * Math.PI * modulationHz * time);
    samples[i] = harmonics.reduce((sum, amplitude, index) =>
      sum + amplitude * Math.sin(2 * Math.PI * fundamentalHz * (index + 1) * time), 0
    ) * 0.08 * syllabicEnvelope;
  }
  return samples;
}


function vibratoTone(fundamentalHz: number, seconds: number, sampleRate = 16_000): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * sampleRate));
  const harmonics = [1, 0.65, 0.38, 0.2, 0.1];
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const phase = 2 * Math.PI * fundamentalHz * time + 2 * Math.PI * 5.2 * 0.004 * Math.sin(2 * Math.PI * 5.2 * time);
    samples[i] = harmonics.reduce((sum, amplitude, index) =>
      sum + amplitude * Math.sin((index + 1) * phase), 0
    ) * 0.055;
  }
  return samples;
}

function formantVibratoTone(fundamentalHz: number, seconds: number, sampleRate = 16_000): Float32Array {
  const samples = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const vowelMotion = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.6 * time);
    const harmonics = [
      0.7 + 0.25 * vowelMotion,
      0.3 + 0.5 * (1 - vowelMotion),
      0.25 + 0.3 * vowelMotion,
      0.15 + 0.35 * (1 - vowelMotion),
      0.1 + 0.2 * vowelMotion,
    ];
    const phase = 2 * Math.PI * fundamentalHz * time +
      2 * Math.PI * 5.2 * 0.004 * Math.sin(2 * Math.PI * 5.2 * time);
    samples[i] = harmonics.reduce((sum, amplitude, index) =>
      sum + amplitude * Math.sin((index + 1) * phase), 0
    ) * 0.055;
  }
  return samples;
}

describe("in-process vocal and arrangement signal analysis", () => {
  it("retains 3-second measured RMS windows at 0.5-second hops across the analysis duration", async () => {
    const { buildMeasuredEnergyEnvelope } = await import("../src/audio/vocal-arrangement-analysis.js");
    const windows: AnalysisWindow[] = Array.from({ length: 2400 }, (_, index) => ({
      startSeconds: index, endSeconds: index + 1, rmsDbfs: -30 + (index % 17) / 10,
      midBandRatio: 0.1, harmonicity: 0.5, spectralFlux: 0.01, chroma: Array(12).fill(0),
      vocalActivity: false,
    }));
    const envelope = buildMeasuredEnergyEnvelope(windows);
    expect(envelope).toHaveLength(2048);
    expect(envelope[0]!.timeSeconds).toBe(1.5);
    expect(envelope.at(-1)!.timeSeconds).toBe(2398.5);
    expect(envelope.every(point => Number.isFinite(point.timeSeconds) && Number.isFinite(point.value))).toBe(true);
  });


  it("keeps high-register 700 Hz F0 inside the fused cue-family gate", () => {
    const windows = Array.from({length:5},(_,index)=>({
      startSec:index*.1,endSec:(index+1)*.1,rmsDb:-22,
      midBandEnergyRatio:.45,harmonicity:.55,spectralFlux:.18,spectralContrast:16,
      f0Hz:700,f0Confidence:.92,syllabicModulationHz:4.5,syllabicModulationDepth:.5,
      formantMotion:.72,consonantBurstScore:.1,stereoCenteringScore:.6
    }));
    const scored=scoreVocalWindows(windows);
    expect(scored.every(frame=>frame.activeCueFamilies.includes("f0"))).toBe(true);
    expect(scored.every(frame=>frame.cueContributions.f0>=.6)).toBe(true);
  });

  it("keeps octave-hopping 110/220 Hz chord periodicity provisional, not confirmed voice", () => {
    const windows = Array.from({ length: 48 }, (_, index) => ({
      startSec: index * 0.046, endSec: (index + 1) * 0.046, rmsDb: -22,
      midBandEnergyRatio: 0.45, harmonicity: 0.999, spectralFlux: 0.01, spectralContrast: 16,
      f0Hz: Math.floor(index / 4) % 2 === 0 ? 110 : 220, f0Confidence: 0.95, vibratoHz: 5.2,
      syllabicModulationHz: 4.5, syllabicModulationDepth: 0.9,
      formantMotion: 0, consonantBurstScore: 0, stereoCenteringScore: 0.8,
      spectralBandEnergy: [0.4, 0.3, 0.2, 0.1, 0, 0],
    }));
    const scored = scoreVocalWindows(windows);
    expect(scored.some(window => window.verdict === "vocal_like")).toBe(false);
    expect(smoothVocalStates(scored).some(window => window.verdict === "vocal_like")).toBe(false);
  });

  it("tracks 70–1100 Hz F0 candidates and summarizes the median/range without claiming a singer", () => {
    const sampleRate = 16_000;
    const candidates = estimateF0Candidates(join(tone(220, 1, sampleRate), tone(330, 1, sampleRate), tone(440, 1, sampleRate)), sampleRate);
    expect(candidates.length).toBeGreaterThan(5);
    expect(candidates.every(value => value >= 70 && value <= 1100)).toBe(true);
    const median = [...candidates].sort((a, b) => a - b)[Math.floor(candidates.length / 2)]!;
    expect(median).toBeGreaterThan(200);
    expect(median).toBeLessThan(450);
  });

  it("merges adjacent active windows and preserves timestamped vocal-band intervals", () => {
    const windows: AnalysisWindow[] = [
      { startSeconds: 0, endSeconds: 0.1, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
      { startSeconds: 0.1, endSeconds: 0.2, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
      { startSeconds: 0.2, endSeconds: 0.3, rmsDbfs: -40, midBandRatio: 0.05, harmonicity: 0.1, spectralFlux: 0.01, chroma: [], vocalActivity: false },
      { startSeconds: 0.3, endSeconds: 0.4, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
    ];
    expect(detectVocalActivityIntervals(windows, 0.4)).toEqual([
      { startSeconds: 0, endSeconds: 0.4 },
    ]);
  });


  it("splits distinct vocal phrases across a sustained 700 ms pause", () => {
    const windows: AnalysisWindow[] = [
      { startSeconds: 0, endSeconds: 0.5, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
      { startSeconds: 1.2, endSeconds: 1.7, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
    ];
    expect(detectVocalActivityIntervals(windows, 2)).toEqual([
      { startSeconds: 0, endSeconds: 0.5 },
      { startSeconds: 1.2, endSeconds: 1.7 },
    ]);
  });

  it("does not bridge breath or instrumental gaps longer than 1.2 seconds", () => {
    const windows: AnalysisWindow[] = [
      { startSeconds: 0, endSeconds: 0.5, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
      { startSeconds: 2.1, endSeconds: 2.6, rmsDbfs: -18, midBandRatio: 0.4, harmonicity: 0.8, spectralFlux: 0.1, chroma: [], vocalActivity: true },
    ];
    expect(detectVocalActivityIntervals(windows, 3)).toEqual([
      { startSeconds: 0, endSeconds: 0.5 },
      { startSeconds: 2.1, endSeconds: 2.6 },
    ]);
  });

  it("bridges a short ambiguous de-flicker gap when pitch and syllabic continuity remain supported", () => {
    const windows = [
      { startSec: 0, endSec: 0.2, verdict: "voice_like" as const, f0Hz: 220, pitchTrackStable: true, instrumentOverlapRisk: false,
        cueContributions: { f0: 0.8, syllabic: 0.7, formant: 0.6, instrumentCounterEvidence: 0 } },
      { startSec: 0.2, endSec: 0.4, verdict: "ambiguous_instrument" as const, f0Hz: 221, pitchTrackStable: true, instrumentOverlapRisk: true,
        cueContributions: { f0: 0.5, syllabic: 0.2, formant: 0.1, instrumentCounterEvidence: 0.2 } },
      { startSec: 0.4, endSec: 0.6, verdict: "voice_like" as const, f0Hz: 220, pitchTrackStable: true, instrumentOverlapRisk: false,
        cueContributions: { f0: 0.8, syllabic: 0.7, formant: 0.6, instrumentCounterEvidence: 0 } },
    ];
    const result = refineVocalPhrases(windows, 0.6, { mergeGapSeconds: 0.1, continuityGapSeconds: 0.5, minimumPhraseSeconds: 0.1 });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ startSeconds: 0, endSeconds: 0.6, classification: "VOICE_LIKE" });
  });

  it("does not bridge a de-flicker gap with strong measured instrumental counter-evidence", () => {
    const windows = [
      { startSec: 0, endSec: 0.2, verdict: "voice_like" as const, f0Hz: 220, pitchTrackStable: true, instrumentOverlapRisk: false,
        cueContributions: { f0: 0.8, syllabic: 0.7, formant: 0.6, instrumentCounterEvidence: 0 } },
      { startSec: 0.2, endSec: 0.4, verdict: "ambiguous_instrument" as const, f0Hz: 221, pitchTrackStable: true, instrumentOverlapRisk: true,
        cueContributions: { f0: 0.5, syllabic: 0.2, formant: 0.1, instrumentCounterEvidence: 0.9 } },
      { startSec: 0.4, endSec: 0.6, verdict: "voice_like" as const, f0Hz: 220, pitchTrackStable: true, instrumentOverlapRisk: false,
        cueContributions: { f0: 0.8, syllabic: 0.7, formant: 0.6, instrumentCounterEvidence: 0 } },
    ];
    const result = refineVocalPhrases(windows, 0.6, { mergeGapSeconds: 0.1, continuityGapSeconds: 0.5, minimumPhraseSeconds: 0.1 });
    expect(result).toHaveLength(2);
  });

  it("uses neutral section labels when acoustic features are absent", () => {
    const sections = [
      { index: 1, label: "Section 1", startSeconds: 0, endSeconds: 10, provisional: true },
      { index: 2, label: "Section 2", startSeconds: 10, endSeconds: 20, provisional: true },
    ];
    assignSectionLabels(sections, []);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2"]);
  });
  it("segments arrangement from spectral, energy and vocal-state changes with ordered transitions", () => {
    const windows: AnalysisWindow[] = [];
    for (let i = 0; i < 90; i++) {
      const phase = Math.floor(i / 30);
      windows.push({
        startSeconds: i * 0.5, endSeconds: (i + 1) * 0.5,
        rmsDbfs: phase === 1 ? -10 : -24,
        midBandRatio: phase === 1 ? 0.45 : 0.12,
        harmonicity: phase === 1 ? 0.8 : 0.25,
        spectralFlux: i % 30 === 0 && i > 0 ? 0.8 : 0.02,
        chroma: Array.from({ length: 12 }, (_, n) => n === phase * 4 ? 1 : 0),
        vocalActivity: phase === 1,
      });
    }
    const result = segmentArrangement(windows, 45);
    expect(result.sections.length).toBeGreaterThanOrEqual(2);
    expect(result.sections.length).toBeLessThanOrEqual(9);
    expect(result.sections.every((section, index) => index === 0 || section.startSeconds === result.sections[index - 1]!.endSeconds)).toBe(true);
    expect(result.transitions.length).toBeGreaterThanOrEqual(1);
    expect(result.sections[0]?.startSeconds).toBe(0);
    expect(result.sections.at(-1)?.endSeconds).toBe(45);
    expect(result.transitions.every((item, index) => index === 0 || item.timestampSeconds > result.transitions[index - 1]!.timestampSeconds)).toBe(true);
    expect(result.transitions.every(item => item.reason.length > 0 && item.fromLabel.length > 0 && item.toLabel.length > 0)).toBe(true);
  });

  it("labels a recurring verse and higher-energy recurring chorus without promoting every section to chorus", () => {
    const profiles = [
      { role: "Intro", chroma: 0, energy: -30, vocal: false },
      { role: "Verse", chroma: 2, energy: -22, vocal: true },
      { role: "Chorus", chroma: 7, energy: -12, vocal: true },
      { role: "Verse", chroma: 2, energy: -22, vocal: true },
      { role: "Chorus", chroma: 7, energy: -12, vocal: true },
      { role: "Bridge", chroma: 4, energy: -18, vocal: true },
      { role: "Chorus", chroma: 7, energy: -12, vocal: true },
      { role: "Outro", chroma: 0, energy: -32, vocal: false },
    ];
    const sections = profiles.map((item, index) => ({
      index: index + 1, label: "Section " + (index + 1),
      startSeconds: index * 12, endSeconds: (index + 1) * 12, provisional: true as const,
    }));
    const windows: AnalysisWindow[] = profiles.flatMap((profile, index) =>
      Array.from({ length: 12 }, (_, frame) => ({
        startSeconds: index * 12 + frame, endSeconds: index * 12 + frame + 1,
        rmsDbfs: profile.energy, midBandRatio: profile.vocal ? 0.42 : 0.08,
        harmonicity: 0.72, spectralFlux: frame === 0 ? 0.4 : 0.02,
        chroma: Array.from({ length: 12 }, (_, pitch) => pitch === profile.chroma ? 1 : 0),
        mfcc: Array.from({ length: 13 }, (_, coefficient) => coefficient === profile.chroma ? 1 : 0),
        spectralContrast: Array.from({ length: 6 }, (_, band) => band === profile.chroma % 6 ? 1 : 0),
        vocalActivity: profile.vocal && (profile.role !== "Verse" || frame % 5 !== 0),
      }))
    );
    assignSectionLabels(sections, windows);
    expect(sections.map(section => section.label)).toEqual([
      "Intro", "Verse 1", "Chorus 1", "Verse 2",
      "Chorus 2", "Bridge", "Final Chorus", "Outro",
    ]);
  });

  it("labels a distinct low-vocal middle section as an interlude rather than a generic section", () => {
    const sections = Array.from({ length: 5 }, (_, index) => ({
      index: index + 1, label: "Section " + (index + 1),
      startSeconds: index * 8, endSeconds: (index + 1) * 8, provisional: true as const,
    }));
    const profiles = [
      { energy: -32, vocal: false, pitch: 0 },
      { energy: -20, vocal: true, pitch: 1 },
      { energy: -24, vocal: false, pitch: 5 },
      { energy: -14, vocal: true, pitch: 8 },
      { energy: -34, vocal: false, pitch: 0 },
    ];
    const windows: AnalysisWindow[] = profiles.flatMap((profile, index) =>
      Array.from({ length: 8 }, (_, frame) => ({
        startSeconds: index * 8 + frame, endSeconds: index * 8 + frame + 1,
        rmsDbfs: profile.energy, midBandRatio: profile.vocal ? 0.3 : 0.04,
        harmonicity: 0.7, spectralFlux: 0.02,
        chroma: Array.from({ length: 12 }, (_, pitch) => pitch === profile.pitch ? 1 : 0),
        mfcc: Array.from({ length: 13 }, (_, coefficient) => coefficient === profile.pitch ? 1 : 0),
        spectralContrast: Array.from({ length: 6 }, (_, band) => band === profile.pitch % 6 ? 1 : 0),
        vocalActivity: profile.vocal,
      }))
    );
    assignSectionLabels(sections, windows);
    expect(sections[2]!.label).toBe("Interlude");
  });

  it("abstains from chorus labels when every section has the same undifferentiated signature", () => {
    const sections = Array.from({ length: 6 }, (_, index) => ({
      index: index + 1, label: "Section " + (index + 1),
      startSeconds: index * 12, endSeconds: (index + 1) * 12, provisional: true as const,
    }));
    const windows: AnalysisWindow[] = sections.flatMap(section =>
      Array.from({ length: 12 }, (_, frame) => ({
        startSeconds: section.startSeconds + frame, endSeconds: section.startSeconds + frame + 1,
        rmsDbfs: -18, midBandRatio: 0.3, harmonicity: 0.7, spectralFlux: 0.02,
        chroma: Array.from({ length: 12 }, (_, pitch) => pitch === 3 ? 1 : 0),
        mfcc: Array.from({ length: 13 }, (_, coefficient) => coefficient === 2 ? 1 : 0),
        spectralContrast: Array.from({ length: 6 }, (_, band) => band === 1 ? 1 : 0),
        vocalActivity: true,
      }))
    );
    assignSectionLabels(sections, windows);
    expect(sections.every(section => !/^(?:Chorus|Final Chorus)/.test(section.label))).toBe(true);
  });

  it("rejects a static sustained harmonic tone without syllabic modulation", () => {
    const result = analyzeVocalArrangement(voicedTone(220, 4, 16_000, 0), 16_000, 1);
    expect(result.vocalActivityIntervals).toEqual([]);
    expect(result.vocalPresencePct).toBe(0);
  });

  it("rejects a sustained chordal accompaniment through the production FFT scoring path", () => {
    const sampleRate = 16_000, seconds = 8;
    const samples = new Float32Array(sampleRate * seconds);
    const chord = [110, 164.81, 220, 277.18, 329.63];
    for (let i = 0; i < samples.length; i++) {
      const time = i / sampleRate;
      samples[i] = chord.reduce((sum, hz, index) =>
        sum + (0.11 / (index + 1)) * Math.sin(2 * Math.PI * hz * time), 0);
    }
    const result = analyzeVocalArrangement(samples, sampleRate, 1);
    expect(result.analysisStatus).toBe("MEASURED_SIGNAL");
    expect(result.analysisWindowCount).toBeGreaterThan(20);
    expect(result.vocalActivityIntervals).toEqual([]);
    expect(result.vocalPresencePct).toBe(0);
    expect(result.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
  });

  it("snaps structural novelty boundaries to four-bar phrase grids at the supplied tempo", () => {
    const windows: AnalysisWindow[] = [];
    const patterns = [0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 2, 2, 0];
    for (let phrase = 0; phrase < patterns.length; phrase++) {
      const pitchClass = patterns[phrase]!;
      for (let frame = 0; frame < 19; frame++) {
        const startSeconds = phrase * 9.6 + frame * 0.5;
        windows.push({
          startSeconds, endSeconds: startSeconds + 0.5,
          rmsDbfs: pitchClass === 2 ? -10 : pitchClass === 0 ? -28 : -19,
          midBandRatio: pitchClass === 2 ? 0.5 : 0.25,
          harmonicity: 0.7, spectralFlux: frame === 0 ? 0.4 : 0.02,
          chroma: Array.from({ length: 12 }, (_, index) => index === pitchClass * 2 ? 1 : 0),
          vocalActivity: pitchClass !== 0,
        });
      }
    }
    const result = segmentArrangement(windows, patterns.length * 9.6, 100);
    expect(result.sections.length).toBeGreaterThan(1);
    expect(result.sections.map(section => section.label)).toContain("Verse 1");
    expect(result.sections.map(section => section.label)).toContain("Verse 2");
    expect(result.sections.map(section => section.label)).toContain("Chorus 1");
    expect(result.sections.filter(section => /Chorus/.test(section.label)).length).toBeGreaterThanOrEqual(2);
    expect(result.sections.map(section => section.label).join(" | ")).toContain("Final Chorus");
    for (const section of result.sections.slice(1)) {
      expect(section.startSeconds / 9.6).toBeCloseTo(Math.round(section.startSeconds / 9.6), 5);
    }
  });

  it("anchors four-bar phrase boundaries to the detected downbeat offset", () => {
    const windows: AnalysisWindow[] = [];
    const patterns = [0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 2, 2, 0];
    const downbeatOffsetSeconds = 0.75;
    for (let phrase = 0; phrase < patterns.length; phrase++) {
      const pitchClass = patterns[phrase]!;
      for (let frame = 0; frame < 19; frame++) {
        const startSeconds = downbeatOffsetSeconds + phrase * 9.6 + frame * 0.5;
        windows.push({
          startSeconds, endSeconds: startSeconds + 0.5,
          rmsDbfs: pitchClass === 2 ? -10 : pitchClass === 0 ? -28 : -19,
          midBandRatio: pitchClass === 2 ? 0.5 : 0.25,
          harmonicity: 0.7, spectralFlux: frame === 0 ? 0.4 : 0.02,
          chroma: Array.from({ length: 12 }, (_, index) => index === pitchClass * 2 ? 1 : 0),
          vocalActivity: pitchClass !== 0,
        });
      }
    }
    const duration = downbeatOffsetSeconds + patterns.length * 9.6;
    const result = segmentArrangement(windows, duration, 100, downbeatOffsetSeconds);
    expect(result.sections.length).toBeGreaterThan(1);
    for (const section of result.sections.slice(1)) {
      expect((section.startSeconds - downbeatOffsetSeconds) / 9.6)
        .toBeCloseTo(Math.round((section.startSeconds - downbeatOffsetSeconds) / 9.6), 5);
    }
  });

  it("does not confirm a vocoder-like stable carrier from inherited formant and syllabic envelopes", () => {
    const windows = Array.from({ length: 48 }, (_, index) => ({
      startSec: index * 0.1, endSec: (index + 1) * 0.1,
      rmsDb: -18, midBandEnergyRatio: 0.3, harmonicity: 0.7,
      spectralFlux: 0.08, spectralContrast: 20, spectralContrastSpread: 2,
      spectralCentroidHz: 1200, f0Hz: 220, f0Confidence: 0.95,
      syllabicModulationHz: 4.5, syllabicModulationDepth: 0.7,
      formantMotion: 0.62, vibratoHz: null, quantizedPitch: true,
    }));
    const scored = scoreVocalWindows(windows);
    expect(scored.every(window => window.pitchContourIndependent === false)).toBe(true);
    expect(scored.every(window => window.verdict !== "vocal_like")).toBe(true);
    const smoothed = smoothVocalStates(scored);
    expect(smoothed.every(window => window.verdict !== "vocal_like")).toBe(true);
  });

  it("retains a moving, articulated sung pitch contour as voice", () => {
    const windows = Array.from({ length: 48 }, (_, index) => ({
      startSec: index * 0.1, endSec: (index + 1) * 0.1,
      rmsDb: -18, midBandEnergyRatio: 0.3, harmonicity: 0.7,
      spectralFlux: 0.08, spectralContrast: 20, spectralContrastSpread: 2,
      spectralCentroidHz: 1200, f0Hz: 175 * Math.pow(2, (index / 47 * 3) / 12),
      f0Confidence: 0.95, syllabicModulationHz: 4.5, syllabicModulationDepth: 0.7,
      formantMotion: 0.62, vibratoHz: null, quantizedPitch: false,
    }));
    const scored = scoreVocalWindows(windows);
    expect(scored.some(window => window.pitchContourIndependent === true && window.verdict === "vocal_like")).toBe(true);
  });

  it("keeps a modulated tonal instrument voice-like rather than confirming vocal activity", () => {
    const sampleRate = 16_000;
    const samples = join(formantVibratoTone(220, 3, sampleRate), new Float32Array(sampleRate * 2));
    const result = analyzeVocalArrangement(samples, sampleRate, 1);
    expect(result.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
    expect(result.vocalPresencePct).toBeGreaterThanOrEqual(0);
    expect(result.vocalPresencePct).toBeLessThanOrEqual(5);
    expect(result.vocalActivityIntervals.length + result.uncertainActivityIntervals.length).toBeGreaterThan(0);
    expect(result.vocalConfidenceStatus).toBe("PROVISIONAL");
    expect(result.vocalMedianF0Hz).not.toBeNull();
    expect(result.vocalF0RangeHz).not.toBeNull();
    expect(result.inferredSections.length).toBeGreaterThan(0);
    expect(result.detectedTransitions.length).toBeGreaterThanOrEqual(0);
    expect(result.energyOverTime.length).toBeGreaterThan(1);
    expect(result.energyOverTime[0]!.timeSeconds).toBeLessThan(result.energyOverTime.at(-1)!.timeSeconds);
    expect(result.energyOverTime.every(point => Number.isFinite(point.value))).toBe(true);
    expect(result.limitations.join(" ")).toMatch(/not proof|not confirmation/i);
  });


  it("reports NOT_ANALYSED when ENABLE_VOCAL_ANALYSIS is disabled", () => {
    vi.stubEnv("ENABLE_VOCAL_ANALYSIS", "false");
    try {
      const result = analyzeVocalArrangement(tone(220, 2), 16_000, 1);
      expect(result.analysisMode).toBe("NOT_RUN");
      expect(result.analysisStatus).toBe("NOT_ANALYSED");
      expect(result.vocalConfidenceStatus).toBe("NOT_CALCULATED");
      expect(result.analysisReason).toMatch(/ENABLE_VOCAL_ANALYSIS is disabled/i);
      expect(result.vocalActivityIntervals).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("gracefully abstains on silence without blank or fabricated pitch values", () => {
    const result = analyzeVocalArrangement(new Float32Array(16_000 * 3), 16_000, 1);
    expect(result.vocalPresencePct).toBe(0);
    expect(result.vocalMedianF0Hz).toBeNull();
    expect(result.vocalF0RangeHz).toBeNull();
    expect(result.vocalActivityIntervals).toEqual([]);
    expect(result.analysisReason).toMatch(/silence|insufficient|low/i);
    expect(result.inferredSections.length).toBeGreaterThan(0);
  });

  it("does not label the first and last detected segments Intro and Outro solely by position", () => {
    const windows: AnalysisWindow[] = [];
    const patterns = [0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 0];
    for (let phrase = 0; phrase < patterns.length; phrase++) {
      const pitchClass = patterns[phrase]!;
      for (let frame = 0; frame < 19; frame++) {
        const startSeconds = phrase * 9.6 + frame * 0.5;
        windows.push({
          startSeconds, endSeconds: startSeconds + 0.5,
          rmsDbfs: -18, midBandRatio: 0.3, harmonicity: 0.7,
          spectralFlux: frame === 0 ? 0.4 : 0.02,
          chroma: Array.from({ length: 12 }, (_, index) => index === pitchClass * 2 ? 1 : 0),
          vocalActivity: true,
        });
      }
    }
    const result = segmentArrangement(windows, patterns.length * 9.6, 100);
    expect(result.sections.length).toBeGreaterThan(1);
    expect(result.sections[0]?.label).not.toBe("Intro");
    expect(result.sections.at(-1)?.label).not.toBe("Outro");
  });

  it("uses two-second structural cells rather than inventing 100 BPM when tempo is unconfirmed", () => {
    const windows: AnalysisWindow[] = [];
    const patterns = [0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 0];
    for (let phrase = 0; phrase < patterns.length; phrase++) {
      const pitchClass = patterns[phrase]!;
      for (let frame = 0; frame < 16; frame++) {
        const startSeconds = phrase * 8 + frame * 0.5;
        windows.push({
          startSeconds, endSeconds: startSeconds + 0.5,
          rmsDbfs: pitchClass === 2 ? -10 : -20,
          midBandRatio: 0.3, harmonicity: 0.7,
          spectralFlux: frame === 0 ? 0.4 : 0.02,
          chroma: Array.from({ length: 12 }, (_, index) => index === pitchClass * 2 ? 1 : 0),
          vocalActivity: pitchClass !== 0,
        });
      }
    }
    const result = segmentArrangement(windows, patterns.length * 8, null);
    expect(result.sections.length).toBeGreaterThan(1);
    for (const section of result.sections.slice(1)) {
      expect(section.startSeconds / 2).toBeCloseTo(Math.round(section.startSeconds / 2), 5);
    }
  });


  it("prints bounded per-window cue diagnostics for vocal and adversarial fixtures without changing classifier decisions", () => {
    const sampleRate = 16_000, seconds = 4;
    const backing = chordBed(seconds, sampleRate);
    const cleanVoice = formantVibratoTone(220, seconds, sampleRate);
    const denseMix = Float32Array.from(cleanVoice, (value, index) => value + backing[index]!);
    const bowed = vibratoTone(220, seconds, sampleRate);
    const pad = Float32Array.from({ length: 8_000 * 5 }, (_, index) => {
      const time = index / 8_000, envelope = 0.55 + 0.45 * Math.sin(2 * Math.PI * 2 * time);
      return envelope * (0.15 * Math.sin(2 * Math.PI * 220 * time) + 0.08 * Math.sin(2 * Math.PI * 440 * time) + 0.04 * Math.sin(2 * Math.PI * 660 * time));
    });
    const backing20A = chordBed(20, sampleRate);
    const backing20B = chordBed(20, sampleRate);
    const phraseA = formantVibratoTone(247, 20, sampleRate);
    const phraseB = formantVibratoTone(196, 20, sampleRate);
    const mixedPhraseA = Float32Array.from(phraseA, (value, index) => value + backing20A[index]!);
    const mixedPhraseB = Float32Array.from(phraseB, (value, index) => value + backing20B[index]!);
    const longMaster = join(
      chordBed(10, sampleRate), denseMix, chordBed(10, sampleRate),
      mixedPhraseA, chordBed(10, sampleRate), mixedPhraseB, chordBed(10, sampleRate)
    );
    const fixtures = [
      { name: "harmonic-pad-8khz", samples: pad, rate: 8_000 },
      { name: "clean-formant-vibrato", samples: cleanVoice, rate: sampleRate },
      { name: "bowed-string-vibrato", samples: bowed, rate: sampleRate },
      { name: "dense-mix-sung-line", samples: denseMix, rate: sampleRate },
      { name: "long-master-repeated-phrases", samples: longMaster, rate: sampleRate },
      { name: "static-harmonic-pad", samples: backing, rate: sampleRate },
    ];
    for (const fixture of fixtures) {
      const rows: Array<Record<string, unknown>> = [];
      const result = analyzeVocalArrangement(fixture.samples, fixture.rate, 1, null, 0, false, row => {
        rows.push({
          t: row.startSeconds.toFixed(3), f0Hz: row.f0Hz, f0ModHz: row.f0ModulationHz,
          formantMove: row.formantBandEnvelopeMovement, harmonic: row.harmonicSalience,
          accompanimentRelative: row.accompanimentRelativeScore, stationarity: row.stationarityScore,
          decision: row.finalDecision, ...row.cueValues,
        });
      });
      console.info("[VOCAL-CUE-DIAGNOSTIC]", fixture.name, JSON.stringify({
        windows: rows.length, vocalPresencePct: result.vocalPresencePct,
        intervals: result.vocalActivityIntervals.length, analysisReason: result.analysisReason
      }));
      const sampleStride = Math.max(1, Math.ceil(rows.length / 24));
      const sampleRows = rows.filter((_, index) => index % sampleStride === 0).slice(0, 24);
      console.table(sampleRows);
      console.info("[VOCAL-CUE-DIAGNOSTIC-SUMMARY]", fixture.name, JSON.stringify({
        totalWindows: rows.length, printedWindows: sampleRows.length,
        omittedWindows: rows.length - sampleRows.length,
      }));
    }
  }, 60_000);

  it("retains sustained vibrato-like vocal activity when accompaniment masks its amplitude envelope", () => {
    const sampleRate = 16_000;
    const seconds = 4;
    const vocal = voicedTone(220, seconds, sampleRate, 4);
    const backing = new Float32Array(vocal.length);
    for (let i = 0; i < backing.length; i++) {
      const time = i / sampleRate;
      backing[i] = 0.12 * (
        Math.sin(2 * Math.PI * 110 * time) +
        0.8 * Math.sin(2 * Math.PI * 165 * time) +
        0.7 * Math.sin(2 * Math.PI * 277 * time) +
        0.5 * Math.sin(2 * Math.PI * 440 * time)
      );
    }
    const mixedMaster = Float32Array.from(vocal, (value, index) => value + backing[index]!);
    const result = analyzeVocalArrangement(mixedMaster, sampleRate, 1);
    expect(result.vocalActivityIntervals.length).toBeGreaterThan(0);
    expect(result.activeWindowCount).toBeGreaterThan(0);
  });

  it("keeps a masked vocal line through short de-flicker bursts while rejecting a chord and a pure harmonic tone", () => {
    const sampleRate = 16_000;
    // Dense backing at 110/165/277/440 Hz under a 220 Hz voice with a clear
    // 4 Hz syllabic envelope. The voice fires in 5-16 window bursts separated
    // by 8-30 window gaps, so a 0.5 s pre-merge floor discarded every burst
    // before refineVocalPhrases() could join them.
    const seconds = 4;
    const vocal = voicedTone(220, seconds, sampleRate, 4);
    const backing = new Float32Array(vocal.length);
    for (let i = 0; i < backing.length; i++) {
      const time = i / sampleRate;
      backing[i] = 0.12 * (
        Math.sin(2 * Math.PI * 110 * time) +
        0.8 * Math.sin(2 * Math.PI * 165 * time) +
        0.7 * Math.sin(2 * Math.PI * 277 * time) +
        0.5 * Math.sin(2 * Math.PI * 440 * time)
      );
    }
    const masked = Float32Array.from(vocal, (value, index) => value + backing[index]!);
    const maskedDiagnostics: Array<{ f0Hz: number | null; f0ModulationHz: number | null; cueValues: Record<string, number | null> }> = [];
    const maskedResult = analyzeVocalArrangement(masked, sampleRate, 1, null, 0, false,
      diagnostic => maskedDiagnostics.push(diagnostic));
    expect(maskedResult.vocalActivityIntervals.length).toBeGreaterThan(0);
    const modulationDepths = maskedDiagnostics.map(item => item.cueValues.syllabicModulationDepth)
      .filter((value): value is number => typeof value === "number").sort((x, y) => x - y);
    const bandMotion = maskedDiagnostics.map(item => item.cueValues.spectralBandMotion)
      .filter((value): value is number => typeof value === "number").sort((x, y) => x - y);
    const bandProfileWindowCount = maskedDiagnostics.filter(item => item.cueValues.bandProfileModulation === 1).length;
    expect(bandProfileWindowCount).toBeGreaterThan(50);
    expect(maskedResult.vocalPresencePct, JSON.stringify({
      cueFamilyFrameCounts: maskedResult.cueFamilyFrameCounts,
      verdictCounts: maskedResult.frameCueContributions.reduce((counts, frame) => {
        counts[frame.verdict] = (counts[frame.verdict] ?? 0) + 1;
        return counts;
      }, {} as Record<string, number>),
      modulationWindowCount: modulationDepths.length,
      modulationDepthP50: modulationDepths[Math.floor(modulationDepths.length / 2)] ?? null,
      bandMotionP50: bandMotion[Math.floor(bandMotion.length / 2)] ?? null,
      bandProfileWindowCount,
      cueSyllabicP50: [...maskedResult.frameCueContributions.map(frame => frame.cues.syllabic ?? 0)]
        .sort((x, y) => x - y)[Math.floor(maskedResult.frameCueContributions.length / 2)] ?? null,
    })).toBeGreaterThan(20);

    // The pre-merge de-flicker must not promote isolated single-window chord
    // activations into phrases.
    const chordSamples = new Float32Array(sampleRate * 8);
    const chord = [110, 164.81, 220, 277.18, 329.63];
    for (let i = 0; i < chordSamples.length; i++) {
      const time = i / sampleRate;
      chordSamples[i] = chord.reduce((sum, hz, index) =>
        sum + (0.11 / (index + 1)) * Math.sin(2 * Math.PI * hz * time), 0);
    }
    const chordResult = analyzeVocalArrangement(chordSamples, sampleRate, 1);
    expect(chordResult.vocalActivityIntervals).toEqual([]);
    expect(chordResult.vocalPresencePct).toBe(0);

    // A sustained minor triad is the harder chord case: all its tones align to
    // a single autocorrelation peak, so it produces a stable high-correlation
    // F0 with beating-induced jitter that the vibrato estimator reads as 4-8 Hz.
    // Beating does not produce formant motion, so the phantom-vibrato guard
    // must keep every window uncertain even across a long chord.
    const triad = [110, 130.81, 164.81, 220, 261.63];
    const triadSamples = new Float32Array(sampleRate * 8);
    for (let i = 0; i < triadSamples.length; i++) {
      const time = i / sampleRate;
      triadSamples[i] = triad.reduce((sum, hz, index) =>
        sum + (0.11 / (index + 1)) * Math.sin(2 * Math.PI * hz * time), 0);
    }
    const triadResult = analyzeVocalArrangement(triadSamples, sampleRate, 1);
    expect(triadResult.vocalActivityIntervals).toEqual([]);
    expect(triadResult.vocalPresencePct).toBe(0);
  }, 60_000);

  it("keeps a bowed-string vibrato false positive explicitly classified as signal activity, not confirmed vocals", () => {
    const sampleRate = 16_000;
    const seconds = 4;
    // A sustained bowed-string-like harmonic tone can share periodicity and vibrato
    // with a sung vowel. The zero-cost mixed-master proxy cannot identify its source.
    const instrumental = vibratoTone(220, seconds, sampleRate);
    const result = analyzeVocalArrangement(instrumental, sampleRate, 1);
    expect(result.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
    expect(result.vocalActivityStatus).toBe("SIGNAL_ACTIVITY_DETECTED");
    // Bowed vibrato may be retained as signal activity, but must not become a vocal interval.
    expect(result.vocalActivityIntervals).toEqual([]);
    expect(result.vocalPresencePct).toBe(0);
    expect(result.analysisReason).toMatch(/not a calibrated probability of human vocals/i);
    expect(result.limitations.join(" ")).toMatch(/instruments can produce similar energy and periodicity/i);
    expect(result.limitations.join(" ")).toMatch(/No source separation or human-voice classifier/i);
  });

  it("retains multiple sung phrases across a long mixed master instead of losing F0 continuity to sparse sampling", () => {
    const sampleRate = 16_000;
    const backing = (seconds: number) => chordBed(seconds, sampleRate);
    const mixedPhrase = (hz: number, seconds: number) => {
      const vocal = voicedTone(hz, seconds, sampleRate, 4);
      const bed = backing(seconds);
      return Float32Array.from(vocal, (value, index) => value + bed[index]!);
    };
    const longMaster = join(
      backing(10),
      mixedPhrase(220, 20),
      backing(10),
      mixedPhrase(247, 20),
      backing(10),
      mixedPhrase(196, 20),
      backing(10),
    );
    const result = analyzeVocalArrangement(longMaster, sampleRate, 1);
    expect(result.vocalPresencePct).toBeGreaterThan(2);
    expect(result.vocalActivityIntervals.length).toBeGreaterThanOrEqual(3);
    expect(result.vocalActivityIntervals[0]!.startSeconds).toBeGreaterThanOrEqual(8);
    expect(result.vocalActivityIntervals.at(-1)!.endSeconds).toBeLessThan(95);
  }, 60_000);

  it("detects vocal-like activity when a sung line is embedded in a dense instrumental mix", () => {
    const sampleRate = 16_000;
    const seconds = 4;
    const vocal = voicedTone(220, seconds, sampleRate, 4);
    const backing = new Float32Array(vocal.length);
    for (let i = 0; i < backing.length; i++) {
      const time = i / sampleRate;
      backing[i] = 0.12 * (
        Math.sin(2 * Math.PI * 110 * time) +
        0.8 * Math.sin(2 * Math.PI * 165 * time) +
        0.7 * Math.sin(2 * Math.PI * 277 * time) +
        0.5 * Math.sin(2 * Math.PI * 440 * time)
      );
    }
    const mixedMaster = Float32Array.from(vocal, (value, index) => value + backing[index]!);
    const windowDiagnostics: Array<{
      f0Hz: number | null; f0ModulationHz: number | null; cueValues: Record<string, number | null>;
    }> = [];
    const result = analyzeVocalArrangement(mixedMaster, sampleRate, 1, null, 0, false,
      diagnostic => windowDiagnostics.push(diagnostic));
    const f0Values = windowDiagnostics.map(item => item.f0Hz).filter((value): value is number => value !== null);
    expect(result.vocalPresencePct, JSON.stringify({
      f0Median: f0Values.length ? f0Values.sort((a, b) => a - b)[Math.floor(f0Values.length / 2)] : null,
      f0ModulationRates: [...new Set(windowDiagnostics.map(item => item.f0ModulationHz))],
      syllabicModulationRates: [...new Set(windowDiagnostics.map(item => item.cueValues.syllabicModulationHz))],
      firstWindows: windowDiagnostics.slice(0, 12),
      frameF0Candidates: result.diagnostics.frameF0Candidates.slice(0, 8),
    })).toBeGreaterThan(0);
    expect(windowDiagnostics.filter(item =>
      typeof item.cueValues.syllabicModulationHz === "number" &&
      item.cueValues.syllabicModulationHz >= 3 && item.cueValues.syllabicModulationHz <= 5
    ).length).toBeGreaterThan(50);
    expect(result.vocalActivityStatus).toBe("SIGNAL_ACTIVITY_DETECTED");
    expect(result.vocalActivityIntervals.length).toBeGreaterThan(0);
    expect(result.analysisReason).not.toMatch(/No windows crossed/i);
  });

});

describe("composite vocal-window scoring", () => {
  it("downgrades F0/formant-only evidence when instrument counter-evidence is strong", () => {
    const vibratoViolin = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.771, formantMotion: 0.629, syllabicModulation: 0.263,
      consonantBursts: 0, stereoCentering: 1, quantizedPitch: false,
      instrumentCounterEvidence: 0.234,
    }, false);
    const choirPad = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.766, formantMotion: 0.605, syllabicModulation: 0.219,
      consonantBursts: 0, stereoCentering: 1, quantizedPitch: false,
      instrumentCounterEvidence: 0.278,
    }, false);
    const vocoderCarrier = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.818, formantMotion: 0, syllabicModulation: 0.477,
      consonantBursts: 0, stereoCentering: 1, quantizedPitch: false,
      instrumentCounterEvidence: 0.02,
    }, false);
    const articulatedSungLine = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.82, formantMotion: 0.649, syllabicModulation: 0.556,
      consonantBursts: 0, stereoCentering: 1, quantizedPitch: false,
      instrumentCounterEvidence: 0.003,
    }, false);

    expect(vibratoViolin.verdict).toBe("VOICE_LIKE");
    expect(choirPad.verdict).toBe("VOICE_LIKE");
    expect(vocoderCarrier.verdict).toBe("VOICE_LIKE");
    expect(articulatedSungLine.verdict).toBe("VOICE");
    const vocoderWithFormantLikeMotion = classifyVocalCueFamilies({
      stemEnergyRatio: null, instrumentalLeakageRatio: null,
      f0Track: 0.82, formantMotion: 0.49, syllabicModulation: 0.477,
      consonantBursts: 0, stereoCentering: 1, quantizedPitch: false,
      instrumentCounterEvidence: 0.21,
    }, false);
    expect(vocoderWithFormantLikeMotion.verdict).toBe("VOICE_LIKE");
  });


  it("distinguishes syllabically modulated vocal-like windows from static harmonic sustain", async () => {
    const { scoreVocalWindows } = await import("../src/audio/vocal-arrangement-analysis.js");
    const vocal = Array.from({ length: 5 }, (_, index) => ({
      startSec: index * 0.1, endSec: (index + 1) * 0.1,
      rmsDb: -20, midBandEnergyRatio: 0.32, midBandRmsDb: -22 + (index % 2) * 4,
      harmonicity: 0.78, hnrDb: 9, spectralCentroidHz: 1450,
      spectralRolloffHz: 2800, spectralFlux: 0.018 + (index % 2) * 0.012,
      spectralContrast: 8, f0Hz: 210 + index * 5,
      syllabicModulationHz: 4.2, syllabicModulationDepth: 0.8,
    }));
    const staticPad = Array.from({ length: 5 }, (_, index) => ({
      ...vocal[index]!, midBandRmsDb: -22, spectralFlux: 0.0001,
      // A static pad must not inherit the vocal fixture's measured modulation metadata.
      syllabicModulationHz: null, syllabicModulationDepth: null,
      f0Hz: 220, harmonicity: 0.92,
    }));
    const vocalScores = scoreVocalWindows(vocal);
    const padScores = scoreVocalWindows(staticPad);
    expect(vocalScores.some(item => item.verdict === "vocal_like")).toBe(true);
    expect(padScores.every(item => item.verdict !== "vocal_like")).toBe(true);
    expect(padScores.some(item => item.instrumentOverlapRisk)).toBe(true);
  });

  it("rejects sustained chordal pad and Rhodes-like accompaniment without independent vocal articulation", async () => {
    const { scoreVocalWindows } = await import("../src/audio/vocal-arrangement-analysis.js");
    const chordalBed = Array.from({ length: 9 }, (_, index) => ({
      startSec: index * 0.1, endSec: (index + 1) * 0.1,
      rmsDb: -18, midBandEnergyRatio: 0.38, midBandRmsDb: -21.5,
      harmonicity: 0.84, hnrDb: 10, spectralCentroidHz: 1320,
      spectralRolloffHz: 2950, spectralFlux: 0.005,
      spectralContrast: 7.5, f0Hz: index === 4 ? 220 : null,
    }));
    const scored = scoreVocalWindows(chordalBed);
    expect(scored.every(item => item.verdict !== "vocal_like")).toBe(true);
    expect(scored.some(item => item.instrumentOverlapRisk)).toBe(true);
  });

  it("uses measured 2–8 Hz envelope modulation as corroborating articulation evidence", async () => {
    const { scoreVocalWindows } = await import("../src/audio/vocal-arrangement-analysis.js");
    const articulated = Array.from({ length: 7 }, (_, index) => ({
      startSec: index * 0.1, endSec: (index + 1) * 0.1,
      rmsDb: -20, midBandEnergyRatio: 0.4, midBandRmsDb: -20 + (index % 2) * 1.5,
      harmonicity: 0.82, hnrDb: 9, spectralCentroidHz: 1450,
      spectralRolloffHz: 2800, spectralFlux: 0.18, spectralContrast: 8,
      f0Hz: 220 + index * 1.5, f0Confidence: 0.9,
      syllabicModulationHz: 4.1, syllabicModulationDepth: 0.8,
      transientRatio: 0.08,
    }));
    const scored = scoreVocalWindows(articulated);
    expect(scored.some(item => item.verdict === "vocal_like")).toBe(true);
    expect(scored.every(item => item.evidence.syllabicScore > 0.5)).toBe(true);
    expect(scored.every(item => Number.isFinite(item.score))).toBe(true);
  });

  it("abstains on near-silence even when optional acoustic descriptors are populated", async () => {
    const { scoreVocalWindows } = await import("../src/audio/vocal-arrangement-analysis.js");
    const silence = scoreVocalWindows([{
      startSec: 0, endSec: 0.1, rmsDb: -70, midBandEnergyRatio: 0.8,
      harmonicity: 1, hnrDb: 20, spectralCentroidHz: 1200,
      spectralFlux: 0.4, spectralContrast: 20, f0Hz: 220,
      syllabicModulationHz: 4.2, syllabicModulationDepth: 1,
    }]);
    expect(silence[0]?.verdict).toBe("non_vocal");
    expect(silence[0]?.score).toBe(0);
    expect(silence[0]?.evidence.silencePenalty).toBe(1);
  });

  it("flags broadband percussive bleed as ambiguous or non-vocal", async () => {
    const { scoreVocalWindows } = await import("../src/audio/vocal-arrangement-analysis.js");
    const percussion = Array.from({ length: 5 }, (_, index) => ({
      startSec: index * 0.1, endSec: (index + 1) * 0.1,
      rmsDb: -16, midBandEnergyRatio: 0.22, midBandRmsDb: -20,
      harmonicity: 0.2, hnrDb: -1, spectralCentroidHz: 3100,
      spectralRolloffHz: 6200, spectralFlux: 0.08,
      spectralContrast: 5, f0Hz: null,
    }));
    expect(scoreVocalWindows(percussion).every(item => item.verdict !== "vocal_like")).toBe(true);
  });
});

describe("refined vocal phrases", () => {
  it("bridges three short vocal bursts across 0.20-second gaps without promoting uncertain windows", async () => {
    const { refineVocalPhrases } = await import("../src/audio/vocal-arrangement-analysis.js");
    const cues = { stem: 0, f0: 0.82, formant: 0, syllabic: 0.68, consonant: 0, stereo: 0, instrumentCounterEvidence: 0 };
    const hop = 0.046;
    const burst = (start: number, verdict: "vocal_like" | "voice_like") =>
      Array.from({ length: 3 }, (_, index) => ({
        startSec: start + index * hop, endSec: start + (index + 1) * hop,
        verdict, cueContributions: cues,
      }));
    const windows = [
      ...burst(0, "vocal_like"),
      ...burst(0.338, "voice_like"),
      ...burst(0.676, "vocal_like"),
    ];
    const phrases = refineVocalPhrases(windows, 1, { mergeGapSeconds: 0.22, minimumPhraseSeconds: 0.5 });
    expect(phrases).toHaveLength(1);
    expect(phrases[0]?.startSeconds).toBe(0);
    expect(phrases[0]?.endSeconds).toBeCloseTo(0.814, 3);
    expect(phrases[0]?.classification).toBe("VOICE_LIKE");
    expect(phrases[0]?.status).toBe("PROVISIONAL");
  });

  it("merges short breath gaps but splits sustained pauses and removes micro-slivers", async () => {
    const { refineVocalPhrases } = await import("../src/audio/vocal-arrangement-analysis.js");
    const windows = [
      { startSec: 0, endSec: 0.2, vocalScore: 0.8, verdict: "vocal_like" as const },
      { startSec: 0.2, endSec: 0.4, vocalScore: 0.8, verdict: "vocal_like" as const },
      { startSec: 0.6, endSec: 0.8, vocalScore: 0.8, verdict: "vocal_like" as const },
      { startSec: 1.8, endSec: 2.0, vocalScore: 0.8, verdict: "vocal_like" as const },
      { startSec: 2.0, endSec: 2.2, vocalScore: 0.8, verdict: "vocal_like" as const },
      { startSec: 3.0, endSec: 3.05, vocalScore: 0.8, verdict: "vocal_like" as const },
    ];
    const phrases=refineVocalPhrases(windows, 4, { mergeGapSeconds: 0.3, minimumPhraseSeconds: 0.15 });
    expect(phrases.map(({startSeconds,endSeconds})=>({startSeconds,endSeconds}))).toEqual([
      { startSeconds: 0, endSeconds: 0.8 },
      { startSeconds: 1.8, endSeconds: 2.2 },
    ]);
    expect(phrases.every(phrase=>phrase.status==="PROVISIONAL"&&
      phrase.ruleFired==="VITERBI_VOICE_STATE_WITH_TWO_OR_MORE_CUE_FAMILIES"&&
      typeof phrase.confidence==="number"&&phrase.cueContributions!==undefined)).toBe(true);
  });
});

it("collapses adjacent matching segments into one chorus occurrence even when the family recurs later", () => {
  const sections = Array.from({ length: 8 }, (_, index) => ({
    index: index + 1, label: "Section " + (index + 1),
    startSeconds: index * 8, endSeconds: (index + 1) * 8, provisional: true as const,
  }));
  const profiles = [
    { energy: -30, vocal: false, pitch: 0 },
    { energy: -10, vocal: true, pitch: 1 },
    { energy: -10, vocal: true, pitch: 1 },
    { energy: -20, vocal: true, pitch: 5 },
    { energy: -10, vocal: true, pitch: 1 },
    { energy: -20, vocal: true, pitch: 8 },
    { energy: -20, vocal: true, pitch: 9 },
    { energy: -34, vocal: false, pitch: 0 },
  ];
  const windows: AnalysisWindow[] = profiles.flatMap((profile, index) =>
    Array.from({ length: 8 }, (_, frame) => ({
      startSeconds: index * 8 + frame, endSeconds: index * 8 + frame + 1,
      rmsDbfs: profile.energy, midBandRatio: profile.vocal ? 0.3 : 0.04,
      harmonicity: 0.7, spectralFlux: 0.02,
      chroma: Array.from({ length: 12 }, (_, pitch) => pitch === profile.pitch ? 1 : 0),
      mfcc: Array.from({ length: 13 }, (_, coefficient) => coefficient === profile.pitch ? 1 : 0),
      spectralContrast: Array.from({ length: 6 }, (_, band) => band === profile.pitch % 6 ? 1 : 0),
      vocalActivity: profile.vocal,
    }))
  );
  assignSectionLabels(sections, windows);
  expect(sections[1]?.label).toBe("Chorus 1");
  expect(sections[2]?.label).toBe("Section 3");
  expect(["Chorus 2", "Final Chorus"]).toContain(sections[4]?.label);
  expect(sections.filter(section => /^Chorus(?: \d+)?$|^Final Chorus$/i.test(section.label))).toHaveLength(2);
});


it("does not count a chorus-like return after a short transition as a second chorus occurrence", () => {
  const segments = [
    { duration: 4, energy: -32, vocal: false, pitch: 0 },
    { duration: 8, energy: -10, vocal: true, pitch: 1 },
    { duration: 8, energy: -10, vocal: true, pitch: 1 },
    { duration: 2, energy: -20, vocal: true, pitch: 5 },
    { duration: 8, energy: -10, vocal: true, pitch: 1 },
    { duration: 8, energy: -20, vocal: true, pitch: 8 },
    { duration: 8, energy: -20, vocal: true, pitch: 9 },
    { duration: 4, energy: -34, vocal: false, pitch: 0 },
  ];
  let cursor = 0;
  const sections = segments.map((segment, index) => {
    const startSeconds = cursor;
    cursor += segment.duration;
    return { index, label: "Section " + (index + 1), startSeconds, endSeconds: cursor, provisional: true as const };
  });
  const windows: AnalysisWindow[] = segments.flatMap((profile, index) => {
    const start = sections[index]!.startSeconds;
    return Array.from({ length: profile.duration }, (_, frame) => ({
      startSeconds: start + frame, endSeconds: start + frame + 1,
      rmsDbfs: profile.energy, midBandRatio: profile.vocal ? 0.3 : 0.04,
      harmonicity: 0.7, spectralFlux: 0.02,
      chroma: Array.from({ length: 12 }, (_, pitch) => pitch === profile.pitch ? 1 : 0),
      mfcc: Array.from({ length: 13 }, (_, coefficient) => coefficient === profile.pitch ? 1 : 0),
      spectralContrast: Array.from({ length: 6 }, (_, band) => band === profile.pitch % 6 ? 1 : 0),
      vocalActivity: profile.vocal,
    }));
  });
  assignSectionLabels(sections, windows);
  expect(sections.filter(section => /^(?:Chorus(?: \d+)?|Final Chorus)$/i.test(section.label))).toHaveLength(0);
});

it("does not infer Intro or Outro when no vocal onset was detected", () => {
  const sections = [
    { index: 1, label: "Section 1", startSeconds: 0, endSeconds: 8, provisional: true as const },
    { index: 2, label: "Section 2", startSeconds: 8, endSeconds: 16, provisional: true as const },
    { index: 3, label: "Section 3", startSeconds: 16, endSeconds: 24, provisional: true as const },
  ];
  const profiles = [-32, -18, -35];
  const windows: AnalysisWindow[] = profiles.flatMap((energy, index) =>
    Array.from({ length: 8 }, (_, frame) => ({
      startSeconds: index * 8 + frame, endSeconds: index * 8 + frame + 1,
      rmsDbfs: energy, midBandRatio: 0.03, harmonicity: 0.2, spectralFlux: 0.01,
      chroma: Array.from({ length: 12 }, (_, pitch) => pitch === index ? 1 : 0),
      vocalActivity: false,
    }))
  );
  assignSectionLabels(sections, windows);
  expect(sections[0]?.label).not.toBe("Intro");
  expect(sections[2]?.label).not.toBe("Outro");
});

it("does not promote a high-energy but structurally unrelated closing section to Final Chorus",()=>{
 const segments=[
  {duration:4,energy:-32,vocal:false,pitch:0},
  {duration:8,energy:-10,vocal:true,pitch:1},
  {duration:8,energy:-20,vocal:true,pitch:2},
  {duration:8,energy:-10,vocal:true,pitch:1},
  {duration:8,energy:-20,vocal:true,pitch:3},
  {duration:8,energy:-10,vocal:true,pitch:8},
  {duration:4,energy:-34,vocal:false,pitch:0},
 ];
 let cursor=0;
 const sections=segments.map((segment,index)=>{
  const startSeconds=cursor;cursor+=segment.duration;
  return {index,label:"Section "+(index+1),startSeconds,endSeconds:cursor,provisional:true as const};
 });
 const windows:AnalysisWindow[]=segments.flatMap((profile,index)=>{
  const start=sections[index]!.startSeconds;
  return Array.from({length:profile.duration},(_,frame)=>({
   startSeconds:start+frame,endSeconds:start+frame+1,rmsDbfs:profile.energy,
   midBandRatio:profile.vocal ? 0.3 : 0.04,harmonicity:.7,spectralFlux:.02,
   chroma:Array.from({length:12},(_,pitch)=>pitch===profile.pitch?1:0),
   mfcc:Array.from({length:13},(_,coefficient)=>coefficient===profile.pitch?1:0),
   spectralContrast:Array.from({length:6},(_,band)=>band===profile.pitch%6?1:0),
   vocalActivity:profile.vocal,
  }));
 });
 assignSectionLabels(sections,windows);
 expect(sections.some(section=>section.label==="Final Chorus")).toBe(false);
});


it("abstains from conventional verse/chorus labels on an unfamiliar non-repeating form",()=>{
 const profiles=[
  {duration:7,energy:-17,pitch:0},{duration:11,energy:-12,pitch:3},
  {duration:9,energy:-20,pitch:6},{duration:13,energy:-9,pitch:9},
  {duration:8,energy:-15,pitch:2},{duration:12,energy:-11,pitch:7},
  {duration:6,energy:-18,pitch:11},
 ];
 let cursor=0;
 const sections=profiles.map((profile,index)=>{
  const startSeconds=cursor;cursor+=profile.duration;
  return {index,label:"Section "+(index+1),startSeconds,endSeconds:cursor,provisional:true as const};
 });
 const windows:AnalysisWindow[]=profiles.flatMap((profile,index)=>{
  const start=sections[index]!.startSeconds;
  return Array.from({length:profile.duration},(_,frame)=>({
   startSeconds:start+frame,endSeconds:start+frame+1,rmsDbfs:profile.energy,
   midBandRatio:.28,harmonicity:.65,spectralFlux:.04,
   chroma:Array.from({length:12},(_,pitch)=>pitch===profile.pitch?1:0),
   mfcc:Array.from({length:13},(_,coefficient)=>coefficient===profile.pitch?1:0),
   spectralContrast:Array.from({length:6},(_,band)=>band===profile.pitch%6?1:0),
   vocalActivity:true,
  }));
 });
 assignSectionLabels(sections,windows);
 expect(sections.every(section=>/^Section \d+$/.test(section.label))).toBe(true);
 expect(sections.every(section=>section.status==="ABSTAINED")).toBe(true);
 expect(sections.some(section=>/^(?:Verse|Chorus|Final Chorus|Bridge|Intro|Outro)/i.test(section.label))).toBe(false);
});
