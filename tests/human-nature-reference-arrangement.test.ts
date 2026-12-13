/**
 * Human Nature reference-arrangement fixture integrity + engine capability test.
 *
 * IMPORTANT SCOPE: this does NOT claim the engine correctly labels the real
 * recording. The reference is a published chord transcription (secondary
 * source, no timings, one reviewer), not a human annotation of the submitted
 * master. What this suite proves:
 *   1. The fixture is internally consistent and honestly marked provisional.
 *   2. The production labeling function CAN derive the documented verse /
 *      chorus / intro / outro families from measured-style window evidence,
 *      rather than needing the reference labels injected by hand.
 *   3. The engine still abstains on undifferentiated material.
 * Real-world accuracy remains gated on rights-cleared audio + independent
 * annotations (docs/VOCAL_ARRANGEMENT_VALIDATION.md).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { humanNaturePage8ExpectedSections } from "../scripts/fixtures/human-nature-page8-contract.mjs";
import { assignSectionLabels, type AnalysisWindow, type InferredArrangementSection } from "../src/audio/vocal-arrangement-analysis.js";
import { humanNatureReferenceArrangement as reference } from "../scripts/fixtures/human-nature-reference-arrangement.mjs";

describe("Human Nature provisional reference arrangement", () => {
  it("records an attributed, untimed secondary-source reference without fabricated boundaries", () => {
    expect(reference.referenceTier).toBe("PROVISIONAL_SECONDARY_SOURCE");
    expect(reference.validationStatus).toBe("NOT_VALIDATED_AGAINST_MASTER");
    expect(reference.boundaryTimingsAvailable).toBe(false);
    expect(reference.sources.length).toBeGreaterThanOrEqual(2);
    for (const source of reference.sources) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(source.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    for (const section of reference.sections) {
      expect(section.startSeconds).toBeNull();
      expect(section.endSeconds).toBeNull();
    }
    expect(reference.structuralFacts.orderedLabels).toEqual(reference.sections.map(section => section.label));
    expect(reference.structuralFacts.repeatedFamilies.chorus).toHaveLength(3);
    expect(reference.structuralFacts.instrumentalSections).toEqual(expect.arrayContaining(["Intro", "Interlude", "Outro"]));
  });

  it("keeps the rendered Human Nature contract fixture aligned to the timed corpus manifest", () => {
    const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "fixtures/reference-arrangements/michael-jackson-human-nature.json"), "utf8"));
    const fixtureDuration = 247.6;
    const expectedLabels = ["Intro", "Verse 1", "Chorus 1", "Verse 2", "Chorus 2", "Bridge", "Verse 3", "Final Chorus", "Outro"];
    expect(humanNaturePage8ExpectedSections.map(section => section.label)).toEqual(expectedLabels);
    expect(humanNaturePage8ExpectedSections).toHaveLength(manifest.sections.length);
    for (const [index, template] of manifest.sections.entries()) {
      const rendered = humanNaturePage8ExpectedSections[index];
      expect(Math.abs(rendered.startSeconds - template.startRatio * manifest.durationSec)).toBeLessThan(1);
      expect(Math.abs(rendered.endSeconds - Math.min(fixtureDuration, template.endRatio * manifest.durationSec))).toBeLessThan(1);
    }
    expect(humanNaturePage8ExpectedSections.some(section => section.label === "Pre-chorus")).toBe(false);
  });

  it("derives the documented verse/chorus/intro/outro structure from window evidence, not injected labels", () => {
    // Mirrors the sourced sequence: Intro, V1, V2, C1, V3, C2, Interlude, V5, C3, Outro.
    // Two verse groups share a signature and three choruses share another;
    // the engine must recover those families from chroma/mfcc/energy/activity.
    const profiles = [
      { role: "Intro", chroma: 0, energy: -34, vocal: false },
      { role: "Verse", chroma: 2, energy: -22, vocal: true },
      { role: "Verse", chroma: 2, energy: -22, vocal: true },
      { role: "Chorus", chroma: 7, energy: -12, vocal: true },
      { role: "Verse", chroma: 2, energy: -22, vocal: true },
      { role: "Chorus", chroma: 7, energy: -12, vocal: true },
      { role: "Interlude", chroma: 5, energy: -26, vocal: false },
      { role: "Verse", chroma: 2, energy: -22, vocal: true },
      { role: "Chorus", chroma: 7, energy: -12, vocal: true },
      { role: "Outro", chroma: 0, energy: -36, vocal: false },
    ];
    const sections: InferredArrangementSection[] = profiles.map((_, index) => ({
      index: index + 1, label: "Section " + (index + 1),
      startSeconds: index * 10, endSeconds: (index + 1) * 10, provisional: true,
    }));
    const windows: AnalysisWindow[] = profiles.flatMap((profile, index) =>
      Array.from({ length: 10 }, (_, frame) => ({
        startSeconds: index * 10 + frame, endSeconds: index * 10 + frame + 1,
        rmsDbfs: profile.energy, midBandRatio: profile.vocal ? 0.42 : 0.08,
        harmonicity: 0.72, spectralFlux: frame === 0 ? 0.4 : 0.02,
        chroma: Array.from({ length: 12 }, (_, pitch) => pitch === profile.chroma ? 1 : 0),
        mfcc: Array.from({ length: 13 }, (_, coefficient) => coefficient === profile.chroma ? 1 : 0),
        spectralContrast: Array.from({ length: 6 }, (_, band) => band === profile.chroma % 6 ? 1 : 0),
        vocalActivity: profile.vocal,
      }))
    );
    assignSectionLabels(sections, windows);
    const labels = sections.map(section => section.label);
    expect(labels[0]).toBe("Intro");
    expect(labels[9]).toBe("Outro");
    expect(labels.filter(label => /^Verse/.test(label)).length).toBeGreaterThanOrEqual(3);
    expect(labels.filter(label => /^Chorus/.test(label)).length).toBeGreaterThanOrEqual(2);
    expect(labels[6]).toBe("Interlude");
    // Every assigned label must carry a real rule, never the generic fallback.
    for (const section of sections) expect(section.ruleFired).not.toBe("NO_RULE_MET");
  });

  it("does not fabricate structure when the sections are acoustically undifferentiated", () => {
    const count = 6;
    const sections: InferredArrangementSection[] = Array.from({ length: count }, (_, index) => ({
      index: index + 1, label: "Section " + (index + 1),
      startSeconds: index * 10, endSeconds: (index + 1) * 10, provisional: true,
    }));
    const windows: AnalysisWindow[] = Array.from({ length: count }, (_, index) =>
      Array.from({ length: 10 }, (_, frame) => ({
        startSeconds: index * 10 + frame, endSeconds: index * 10 + frame + 1,
        rmsDbfs: -22, midBandRatio: 0.4, harmonicity: 0.72, spectralFlux: 0.02,
        chroma: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        mfcc: Array.from({ length: 13 }, (_, coefficient) => coefficient === 0 ? 1 : 0),
        spectralContrast: [1, 0, 0, 0, 0, 0],
        vocalActivity: true,
      }))
    ).flat();
    assignSectionLabels(sections, windows);
    expect(sections.every(section => section.label === "Section " + section.index)).toBe(true);
  });
});
