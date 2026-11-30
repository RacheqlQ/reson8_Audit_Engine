import { describe, expect, it } from "vitest";
import {
  analyzeVocalArrangement,
  applyVocalStemAnalysis,
  buildVocalAndSectionPageData,
  detectVocalActivityIntervals,
  estimateF0Candidates,
  segmentArrangement,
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

describe("in-process vocal and arrangement signal analysis", () => {
  it("tracks 70–500 Hz F0 candidates and summarizes the median/range without claiming a singer", () => {
    const sampleRate = 16_000;
    const candidates = estimateF0Candidates(join(tone(220, 1, sampleRate), tone(330, 1, sampleRate), tone(440, 1, sampleRate)), sampleRate);
    expect(candidates.length).toBeGreaterThan(5);
    expect(candidates.every(value => value >= 70 && value <= 500)).toBe(true);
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

  it("rejects a static sustained harmonic tone without syllabic modulation", () => {
    const result = analyzeVocalArrangement(voicedTone(220, 4, 16_000, 0), 16_000, 1);
    expect(result.vocalActivityIntervals).toEqual([]);
    expect(result.vocalPresencePct).toBe(0);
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
    expect(result.sections.map(section => section.label)).toContain("Chorus 2");
    expect(result.sections.map(section => section.label)).toContain("Final Chorus");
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
    expect(result.sectionEnergyProfile).toHaveLength(result.sections.length);
    expect(result.sectionEnergyProfile.some(item => item.normalizedEnergy !== null)).toBe(true);
    for (const section of result.sections.slice(1)) {
      expect((section.startSeconds - downbeatOffsetSeconds) / 9.6)
        .toBeCloseTo(Math.round((section.startSeconds - downbeatOffsetSeconds) / 9.6), 5);
    }
  });

  it("returns bounded signal-derived vocal activity and candidate F0 on a modulated tonal master", () => {
    const sampleRate = 16_000;
    const samples = join(voicedTone(220, 3, sampleRate), new Float32Array(sampleRate * 2));
    const result = analyzeVocalArrangement(samples, sampleRate, 1);
    expect(result.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
    expect(result.vocalPresencePct).toBeGreaterThan(0);
    expect(result.vocalPresencePct).toBeLessThanOrEqual(100);
    expect(result.vocalActivityIntervals.length).toBeGreaterThan(0);
    expect(result.vocalMedianF0Hz).not.toBeNull();
    expect(result.vocalF0RangeHz).not.toBeNull();
    expect(result.inferredSections.length).toBeGreaterThan(0);
    expect(result.detectedTransitions.length).toBeGreaterThanOrEqual(0);
    expect(result.limitations.join(" ")).toMatch(/not proof|not confirmation/i);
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

  it("does not invent Intro or Outro labels solely from track position", () => {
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
    expect(result.sections.length).toBeGreaterThan(1);
    expect(result.sections[0]?.label).not.toBe("Intro");
    expect(result.sections.at(-1)?.label).not.toBe("Outro");
  });


  it("uses non-musical acoustic blocks instead of an invented 100 BPM grid when tempo is unconfirmed", () => {
    const windows: AnalysisWindow[] = [];
    for (let block = 0; block < 12; block++) {
      for (let frame = 0; frame < 16; frame++) {
        const startSeconds = block * 8 + frame * 0.5;
        windows.push({
          startSeconds, endSeconds: startSeconds + 0.5,
          rmsDbfs: block % 2 === 1 ? -8 : -28,
          midBandRatio: 0.12 + block * 0.025,
          harmonicity: 0.2 + (block % 4) * 0.18, spectralFlux: frame === 0 ? 0.9 : 0.02,
          chroma: Array.from({ length: 12 }, (_, index) => index === block ? 1 : 0),
          vocalActivity: block >= 6,
        });
      }
    }
    const result = segmentArrangement(windows, 96);
    expect(result.sections.length).toBeGreaterThan(1);
    for (const section of result.sections.slice(1)) {
      expect(section.startSeconds / 8).toBeCloseTo(Math.round(section.startSeconds / 8), 5);
    }
  });


  it("uses separated-stem vocal intervals and pitch while retaining mixed-master arrangement evidence", () => {
    const base = analyzeVocalArrangement(tone(220, 2), 16_000, 1);
    const stem = {
      status: "analyzed" as const,
      method: "open_unmix_umxhq_vocal_stem" as const,
      model: { name: "Open-Unmix UMX-HQ vocals" as const, artifactSha256: "a".repeat(64) },
      voicePresence: "likely_present" as const,
      vocalStemRmsDbfs: -18,
      vocalEnergyShare: 0.12,
      vocalActivityRatio: 0.4,
      activeDurationSeconds: 0.8,
      activitySegments: [{ startSeconds: 0.4, endSeconds: 1.2, meanLevelDbfs: -20, peakLevelDbfs: -14 }],
      pitch: { medianHz: 220, lowerHz: 180, upperHz: 260, voicedFrameRatio: 0.7, track: [{ timeSeconds: 0.5, fundamentalHz: 220 }] },
      delivery: "not_classified" as const,
      layering: "not_classified" as const,
      lyrics: "not_requested" as const,
      reviewStatus: "not_human_reviewed" as const,
      limitations: ["Separated stem estimates can contain instrumental leakage."],
    };
    const result = applyVocalStemAnalysis(base, stem);
    expect(result).toMatchObject({
      provenance: "SIGNAL_DERIVED_WITH_OPEN_UNMIX_VOCAL_STEM",
      vocalSource: "SEPARATED_VOCAL_STEM",
      vocalSeparationStatus: "ANALYZED",
      vocalPresencePct: 40,
      vocalBandEnergyDbfs: -18,
      vocalMedianF0Hz: 220,
      vocalF0RangeHz: { p10: 180, p90: 260 },
      vocalActivityIntervals: [{ startSeconds: 0.4, endSeconds: 1.2 }],
    });
    expect(result.inferredSections).toEqual(base.inferredSections);
    expect(result.detectedTransitions.map(item => item.reason)).toEqual(expect.arrayContaining(["Vocal onset", "Vocal offset"]));
    expect(result.vocalModel?.artifactSha256).toBe("a".repeat(64));
  });

  it("retains mixed-master vocal proxy when separated-stem analysis is unavailable", () => {
    const base = analyzeVocalArrangement(voicedTone(220, 3), 16_000, 1);
    const before = base.vocalActivityIntervals;
    const result = applyVocalStemAnalysis(base, {
      status: "unavailable",
      method: "not_run",
      model: { name: "Open-Unmix UMX-HQ vocals", artifactSha256: "a".repeat(64) },
      voicePresence: "uncertain",
      vocalStemRmsDbfs: null,
      vocalEnergyShare: null,
      vocalActivityRatio: null,
      activeDurationSeconds: 0,
      activitySegments: [],
      pitch: { medianHz: null, lowerHz: null, upperHz: null, voicedFrameRatio: null, track: [] },
      delivery: "not_classified",
      layering: "not_classified",
      lyrics: "not_requested",
      reviewStatus: "not_human_reviewed",
      limitations: ["Model download failed."],
      reason: "Model download failed.",
    });
    expect(result.vocalSource).toBe("MIXED_MASTER_SIGNAL_PROXY");
    expect(result.vocalSeparationStatus).toBe("UNAVAILABLE");
    expect(result.vocalActivityIntervals).toEqual(before);
    expect(result.limitations).toContain("Model download failed.");
  });

});