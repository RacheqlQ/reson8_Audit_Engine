import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { buildVocalAndSectionPageData } from "../src/audio/vocal-arrangement-analysis.js";
import { buildArrangementGuidanceSummary, buildPage3ArrangementEvidence, buildPlaylistProviderStatusLines, formatSnapshotTime, formatVocalActivityInterval, generateAuditReportV2, getArrangementSectionColor, normalizeArrangementSections, normalizePdfText, normalizeTransitions, normalizeVocalPhrases } from "../src/reports/v2/render.js";
import { fullAudioFixture } from "../scripts/fixtures/sample-report-input.mjs";

function voicedMaster(seconds = 5, sampleRate = 16_000): Float32Array {
  const samples = new Float32Array(seconds * sampleRate);
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const syllabicEnvelope = 0.55 + 0.45 * Math.sin(2 * Math.PI * 4 * time);
    samples[i] = (Math.sin(2 * Math.PI * 220 * time)
      + 0.65 * Math.sin(2 * Math.PI * 440 * time)
      + 0.3 * Math.sin(2 * Math.PI * 660 * time)) * 0.08 * syllabicEnvelope;
  }
  return samples;
}

const testCueEvidence = {
  cueContributions: { stem: 0, f0: 0.8, formant: 0.75, syllabic: 0.65, consonant: 0.2, stereo: 0.7, instrumentCounterEvidence: 0.1 },
  ruleFired: "TEST_VITERBI_TWO_CUE_FAMILIES",
};
const testSectionEvidence = {
  ruleFired: "TEST_SECTION_RULE", confidence: 0.7, status: "PROVISIONAL",
  reason: "Synthetic test fixture evidence.", clusterId: null, similarityScore: null,
};
const testTransitionEvidence = {
  ruleFired: "TEST_TRANSITION_RULE", evidenceRef: "test:transition", confidence: 0.7, status: "PROVISIONAL",
};

describe("conservative song-form role limits", () => {
  it("caps machine-inferred verses at three without dropping measured timeline intervals", () => {
    const roles = [
      "Verse", "Chorus", "Verse", "Chorus", "Verse",
      "Chorus", "Verse", "Chorus", "Verse",
    ];
    const sections = normalizeArrangementSections(roles.map((label, index) => ({
      label,
      startSeconds: index * 12,
      endSeconds: (index + 1) * 12,
      ...testSectionEvidence,
    })));
    expect(sections.map(section => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4", "Section 5",
      "Section 6", "Section 7", "Section 8", "Section 9",
    ]);
    expect(sections.map(section => section.candidateRole)).toEqual([
      "Verse 1", "Chorus 1", "Verse 2", "Chorus 2", "Verse 3",
      "Chorus 3", "Verse 4", "Chorus 4", "Verse 5",
    ]);
    expect(sections[6]).toMatchObject({ status: "ABSTAINED", abstained: true, ruleFired: "VERSE_OCCURRENCE_CAP_REACHED" });
    expect(sections[8]).toMatchObject({ status: "ABSTAINED", abstained: true, ruleFired: "VERSE_OCCURRENCE_CAP_REACHED" });
  });

  it("withholds an overlong machine Intro and a terminal Outro that does not follow a Chorus", () => {
    const sections = normalizeArrangementSections([
      { label: "Intro", startSeconds: 0, endSeconds: 53, ...testSectionEvidence },
      { label: "Verse", startSeconds: 53, endSeconds: 68, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 68, endSeconds: 94, ...testSectionEvidence },
      { label: "Verse", startSeconds: 94, endSeconds: 112, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 112, endSeconds: 134, ...testSectionEvidence },
      { label: "Verse", startSeconds: 134, endSeconds: 156, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 156, endSeconds: 177, ...testSectionEvidence },
      { label: "Verse", startSeconds: 177, endSeconds: 198, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 198, endSeconds: 215, ...testSectionEvidence },
      { label: "Verse", startSeconds: 215, endSeconds: 230, ...testSectionEvidence },
      { label: "Outro", startSeconds: 230, endSeconds: 247, ...testSectionEvidence },
    ]);
    expect(sections[0]).toMatchObject({ label: "Section 1", status: "ABSTAINED", ruleFired: "INTRO_ROLE_NOT_SUPPORTED" });
    expect(sections.at(-1)).toMatchObject({ label: "Section 11", status: "ABSTAINED", ruleFired: "OUTRO_HANDOFF_NOT_SUPPORTED" });
    expect(sections.map(section => section.label)).not.toContain("Verse 4");
    expect(sections.map(section => section.label)).not.toContain("Verse 5");
  });

  it("withholds misplaced Intro and overlong Outro machine roles", () => {
    const sections = normalizeArrangementSections([
      { label: "Verse", startSeconds: 0, endSeconds: 10, ...testSectionEvidence },
      { label: "Intro", startSeconds: 10, endSeconds: 20, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 20, endSeconds: 30, ...testSectionEvidence },
      { label: "Outro", startSeconds: 30, endSeconds: 60, ...testSectionEvidence },
    ]);
    expect(sections.map(section => section.label)).toEqual(["Section 1", "Section 2", "Section 3", "Section 4"]);
    expect(sections.map(section => section.candidateRole)).toEqual(["Verse 1", "Intro", "Chorus", "Outro"]);
    expect(sections[1]).toMatchObject({ status: "ABSTAINED", ruleFired: "INTRO_ROLE_NOT_SUPPORTED" });
    expect(sections[3]).toMatchObject({ status: "ABSTAINED", ruleFired: "OUTRO_HANDOFF_NOT_SUPPORTED" });
  });
  it("uses one canonical, guarded arrangement sequence for Page 3 and Page 7", () => {
    const source = [
      { label: "Intro", startSeconds: 0, endSeconds: 53, ...testSectionEvidence },
      { label: "Verse", startSeconds: 53, endSeconds: 68, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 68, endSeconds: 94, ...testSectionEvidence },
      { label: "Verse", startSeconds: 94, endSeconds: 112, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 112, endSeconds: 134, ...testSectionEvidence },
      { label: "Verse", startSeconds: 134, endSeconds: 156, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 156, endSeconds: 177, ...testSectionEvidence },
      { label: "Verse", startSeconds: 177, endSeconds: 198, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 198, endSeconds: 215, ...testSectionEvidence },
      { label: "Verse", startSeconds: 215, endSeconds: 230, ...testSectionEvidence },
      { label: "Outro", startSeconds: 230, endSeconds: 247, ...testSectionEvidence },
    ];
    const input = {
      evidence: { masterAudio: { provenance: "uploaded_audio_master", evidenceClass: "OBSERVED" } },
      sonicDna: { provenance: "uploaded_audio_master", durationSeconds: 247 },
      vocalAndSectionPageData: { inferredSections: source, arrangementAnalysis: { sections: source, transitions: [] } },
    } as any;
    const page3 = buildPage3ArrangementEvidence(input).sections.map(section => section.label);
    const page7 = buildArrangementGuidanceSummary(input);
    expect(page3).not.toContain("Verse 4");
    expect(page3).not.toContain("Verse 5");
    expect(page3[0]).toBe("Section 1");
    expect(page3.at(-1)).toBe("Section 11");
    expect(page7).toContain(page3.join(", "));
    expect(page7).not.toMatch(/Verse 4|Verse 5|Intro,|, Outro/);
  });
});

describe("canonical arrangement section labels", () => {
  it("keeps only the final closing section labelled Final Chorus", () => {
    const sections = normalizeArrangementSections([
      { label: "Intro", startSeconds: 0, endSeconds: 8, ...testSectionEvidence },
      { label: "Chorus", startSeconds: 8, endSeconds: 24, ...testSectionEvidence },
      { label: "Final Chorus", startSeconds: 24, endSeconds: 40, ...testSectionEvidence },
      { label: "Bridge", startSeconds: 40, endSeconds: 52, ...testSectionEvidence },
      { label: "Final Chorus", startSeconds: 52, endSeconds: 68, ...testSectionEvidence },
      { label: "Outro", startSeconds: 68, endSeconds: 76, ...testSectionEvidence },
    ]);
    expect(sections.filter(section => section.candidateRole === "Final Chorus")).toHaveLength(1);
    expect(sections.map(section => section.label)).toEqual([
      "Section 1", "Section 2", "Section 3", "Section 4", "Section 5", "Section 6",
    ]);
    expect(sections.map(section => section.candidateRole)).toEqual([
      "Intro", "Chorus 1", "Chorus 2", "Bridge", "Final Chorus", "Outro",
    ]);
  });
});

describe("PDF copy normalization and provider diagnostics", () => {
  it("repairs known vocal-presence and report typography artifacts", () => {
    expect(normalizePdfText("g. Vocal presence detected; RMS-18.7 dBFS; release?date; music platform such as Spotify"))
      .toBe("Vocal presence detected; RMS -18.7 dBFS; release-date; music platforms such as Spotify");
  });

  it("preserves the report's explicit provider-availability disclosure", () => {
    const lines = buildPlaylistProviderStatusLines({
      evidence: {
        playlistDiscovery: {
          outcomes: [{
            provider: "spotify",
            status: "unavailable",
            reason: "A music-platform search could not be completed.",
          }],
        },
      },
    } as any);
    expect(lines.join(" ")).toContain("Playlist search unavailable; no target is asserted.");
  });

  it("replaces raw provider errors with safe, actionable status language", () => {
    const lines = buildPlaylistProviderStatusLines({
      evidence: {
        playlistDiscovery: {
          outcomes: [{
            provider: "spotify",
            status: "unavailable",
            reason: "HTTP 503 Internal Server Error at https://api.example.test/v1/search with token abc123",
          }],
        },
      },
    } as any);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe("Playlist search unavailable; no target is asserted.");
    expect(lines[0]).not.toContain("api.example.test");
    expect(lines[0]).not.toContain("abc123");
    expect(lines[0]).not.toContain("HTTP 503");
  });
});

describe("arrangement section identity colors", () => {
  it("assigns stable, distinct colors to section identities", () => {
    const labels = ["Intro", "Verse 1", "Pre-chorus", "Chorus", "Bridge", "Instrumental", "Outro"];
    const colors = labels.map((label, index) => getArrangementSectionColor(label, index));
    expect(new Set(colors).size).toBe(labels.length);
    expect(getArrangementSectionColor("Verse 2", 8)).toBe(getArrangementSectionColor("Verse 1", 1));
    expect(getArrangementSectionColor("Final Chorus", 4)).toBe(getArrangementSectionColor("Chorus", 3));
  });
});

describe("vocal and section timeline normalization", () => {
  it("formats vocal activity intervals as colon-separated mm:ss ranges", () => {
    expect(formatSnapshotTime(138)).toBe("2:18");
    expect(formatVocalActivityInterval(138, 147)).toBe("2:18–2:27");
    expect(formatVocalActivityInterval(2, 8)).toBe("0:02–0:08");
    expect(formatVocalActivityInterval(69.9, 74.2)).toBe("1:09–1:14");
  });

  it("retains every chronological vocal interval instead of truncating to the eight longest", () => {
    const intervals = Array.from({ length: 10 }, (_, index) => ({
      startSeconds: index * 3,
      endSeconds: index * 3 + 1,
      ...testCueEvidence,
    }));
    const sections = [{ label: "Verse 1", startSeconds: 0, endSeconds: 30, ...testSectionEvidence }];
    expect(normalizeVocalPhrases(intervals, sections)).toHaveLength(10);
    expect(normalizeVocalPhrases(intervals, sections).map(item => item.startSeconds))
      .toEqual(intervals.map(item => item.startSeconds));
  });

  it("retains every measured section in chronological order", () => {
    const sections = Array.from({ length: 11 }, (_, index) => ({
      label: "Section " + (index + 1),
      startSeconds: index * 8,
      endSeconds: (index + 1) * 8,
      provisional: true,
      ...testSectionEvidence,
    }));
    const normalized = normalizeArrangementSections(sections);
    expect(normalized).toHaveLength(11);
    expect(normalized[0]?.startSeconds).toBe(0);
    expect(normalized.at(-1)?.endSeconds).toBe(88);
    expect(normalized.every((item, index) => index === 0 || item.startSeconds === normalized[index - 1]?.endSeconds)).toBe(true);
  });

  it("builds a complete ordered transition log from all section boundaries", () => {
    const sections = Array.from({ length: 11 }, (_, index) => ({
      label: "Section " + (index + 1),
      startSeconds: index * 8,
      endSeconds: (index + 1) * 8,
      ...testSectionEvidence,
    }));
    const transitions = normalizeTransitions(sections.slice(1).map((section,index)=>({
      id:"T"+(index+1),timestampSeconds:section.startSeconds, ...testTransitionEvidence, evidenceRef:"test:T"+(index+1)
    })), sections);
    expect(transitions).toHaveLength(10);
    expect(transitions.map(item => item.timestampSeconds))
      .toEqual(sections.slice(1).map(item => item.startSeconds));
    expect(transitions[0]?.fromLabel).toBe("Section 1");
    expect(transitions.at(-1)?.toLabel).toBe("Section 11");
  });
});

describe("vocal and section Page 3 report integration", () => {
  it("renders explicit in-process vocal data without changing Sample or Full page counts", async () => {
    const vocalAndSectionPageData = buildVocalAndSectionPageData(voicedMaster(), 16_000, 1);
    expect(vocalAndSectionPageData.provenance).toBe("SIGNAL_DERIVED_NO_STEM_WORKER");
    expect(vocalAndSectionPageData.vocalActivityIntervals.length).toBeGreaterThan(0);
    expect(vocalAndSectionPageData.inferredSections.length).toBeGreaterThan(0);
    expect(vocalAndSectionPageData.vocalF0RangeHz).not.toBeNull();

    const input = {
      ...structuredClone(fullAudioFixture),
      vocalAndSectionPageData,
    } as any;
    const sample = await PDFDocument.load(await generateAuditReportV2(input, "sample"));
    const full = await PDFDocument.load(await generateAuditReportV2(input, "full"));
    expect(sample.getPageCount()).toBe(6);
    expect(full.getPageCount()).toBe(11);
  });
});
