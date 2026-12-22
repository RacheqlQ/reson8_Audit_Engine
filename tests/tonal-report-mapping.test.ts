import { describe, expect, it } from "vitest";
import { adaptReportV2 } from "../src/reports/v2/adapters.js";
import { buildCoverKeyLabel, buildKeyDiagnosticLines, buildRecordingOverviewKeyLabel } from "../src/reports/v2/render.js";
import type { AuditReportInput } from "../src/reports/generate-audit-report.js";
import { parseHumanKeyReview } from "../src/audio/tonal-resolution.js";
import { buildAandRCreativeLines } from "../src/reports/v2/render.js";
import { chartsForSection, sonicDashboardRowsForReport } from "../src/reports/generate-audit-report.js";
import { sanitizeAssessmentForEvidence } from "../src/reports/evidence-guardrails.js";

const candidate = {
  tonic: "C", pitchClass: 0, mode: "major" as const, score: 0.52,
  bootstrapShare: 0.9, windowAgreement: 0.75, margin: 0.08,
};
const thresholds = {
  minWindows: 3, minMeanSalience: 0.12, minBootstrapShare: 0.8,
  minWindowAgreement: 0.7, minRunnerUpMargin: 0.025,
  relativePairAmbiguityMargin: 0.04, adjacentFifthsAmbiguityMargin: 0.04, bootstrapIterations: 256,
};
const input = (status: "CONFIRMED" | "PROVISIONAL" | "UNAVAILABLE"): AuditReportInput => ({
  auditId: "tonal-fixture",
  generatedAt: "2026-11-21T00:00:00.000Z",
  evidence: { masterAudio: { evidenceClass: "OBSERVED", provenance: "uploaded_audio_master" } },
  sonicDna: {
    key: status === "UNAVAILABLE" ? null : "C",
    mode: status === "UNAVAILABLE" ? null : "major",
    keyConfidence: 0.42,
    keySegmentAgreement: 0.75,
    provenance: "uploaded_audio_master",
  },
  tonalResolution: {
    status,
    tonic: status === "UNAVAILABLE" ? null : "C",
    mode: status === "UNAVAILABLE" ? null : "major",
    reasonCodes: status === "PROVISIONAL" ? ["LOW_WINDOW_CONSENSUS"] : status === "UNAVAILABLE" ? ["INSUFFICIENT_TONAL_EVIDENCE"] : [],
    candidates: status === "UNAVAILABLE" ? [] : [candidate],
    bootstrapShare: status === "UNAVAILABLE" ? null : 0.9,
    windowAgreement: status === "UNAVAILABLE" ? null : 0.75,
    runnerUpMargin: status === "UNAVAILABLE" ? null : 0.08,
    validWindowCount: status === "UNAVAILABLE" ? 0 : 8,
    downbeatAnchorWindowCount: status === "UNAVAILABLE" ? 0 : 6,
    cadenceWeightedWindowCount: status === "UNAVAILABLE" ? 0 : 1,
    meanSalience: status === "UNAVAILABLE" ? 0 : 0.6,
    method: "circle_of_fifths_audio_first_v1",
    thresholds,
  },
  assessment: {} as AuditReportInput["assessment"],
});

describe("tonal resolution payload-to-report mapping", () => {
  it("uses the explicit AuditReportInput resolution to report a confirmed tonic", () => {
    const reportInput = input("CONFIRMED");
    const data = adaptReportV2(reportInput);
    expect(data.tonalResolution?.status).toBe("CONFIRMED");
    expect(data.key.value).toBe("C major");
    expect(buildCoverKeyLabel(reportInput, data)).toBe("C major");
    expect(buildKeyDiagnosticLines(reportInput).join(" ")).toContain("Confirmed song key: C major.");
    expect(data.tonalResolution?.candidates[0]?.score).toBe(0.52);
    expect(data.tonalResolution?.runnerUpMargin).toBe(0.08);
  });

  it("keeps a provisional candidate visible without promoting it to a confirmed key", () => {
    const reportInput = input("PROVISIONAL");
    const data = adaptReportV2(reportInput);
    expect(data.tonalResolution?.status).toBe("PROVISIONAL");
    expect(data.key.value).toBeNull();
    expect(buildCoverKeyLabel(reportInput, data)).toBe("C major · provisional");
    // Legacy adapter values may contain a literal placeholder; it must not mask audio-derived candidates.
    data.key.value = "Not determined";
    expect(buildCoverKeyLabel(reportInput, data)).toBe("C major · provisional");
    expect(buildRecordingOverviewKeyLabel(data)).toBe("C major · provisional");
    const diagnostics = buildKeyDiagnosticLines(reportInput).join(" ");
    expect(diagnostics).toContain("Provisional song key: C major.");
    expect(diagnostics).toContain("Action: listen for melodic resolution and bass-root movement");
    expect(diagnostics).not.toContain("alternatives");
    expect(diagnostics).not.toContain("LOW_WINDOW_CONSENSUS");
    expect(data.notYetMeasured.join(" ")).not.toContain("LOW_WINDOW_CONSENSUS");
  });

  it("uses the explicit report tonal resolution to replace stale competing-key prose in assessment fields", () => {
    const reportInput = input("PROVISIONAL");
    const sanitized = sanitizeAssessmentForEvidence({
      productionArrangementGuidance: "Competing key readings: B minor, E minor and A minor remain unresolved; confirm the key before changing the arrangement.",
    }, reportInput.sonicDna as Record<string, unknown>, reportInput.evidence, reportInput.tonalResolution as Record<string, unknown>);
    expect(sanitized.productionArrangementGuidance).toContain("Competing key readings: C major");
    expect(sanitized.productionArrangementGuidance).not.toContain("B minor");
    expect(sanitized.productionArrangementGuidance).not.toContain("E minor");
  });

  it("replaces stale assessment key candidates whenever an operator review exists, even if the machine status is not PROVISIONAL", () => {
    const reportInput = input("PROVISIONAL");
    const review = parseHumanKeyReview({
      tonic: "D", mode: "major", source: "operator_review",
      reviewedAt: "2026-12-16T22:00:00.000Z",
    });
    const sonicDna = {
      ...reportInput.sonicDna,
      tonalResolution: {
        ...reportInput.tonalResolution,
        status: "AMBIGUOUS",
        candidates: [
          { tonic: "E", mode: "minor" },
          { tonic: "D", mode: "major" },
        ],
        humanReview: review,
      },
    };
    const sanitized = sanitizeAssessmentForEvidence({
      creativeIdentity: "The tonal centre is E minor.",
      risks: ["Competing key readings: E minor and D major. These readings are too close to assign one key."],
      productionArrangementGuidance: "Use E minor when changing the arrangement.",
    }, sonicDna, reportInput.evidence);
    const creativeLines = buildAandRCreativeLines({
      ...reportInput,
      tonalResolution: sonicDna.tonalResolution as AuditReportInput["tonalResolution"],
      sonicDna,
    });
    expect(creativeLines.filter(line => line.includes("Human-reviewed song key: D major."))).toHaveLength(1);
    expect(creativeLines.join(" ")).not.toContain("E minor");
    const serialized = JSON.stringify(sanitized);
    expect(serialized).toContain("Human-reviewed song key: D major.");
    expect(serialized).not.toContain("E minor");
    expect(serialized).not.toContain("Competing key readings");
    expect(serialized).toContain("signal-only estimator remains provisional");
  });

  it("preserves the multiple-tuning-window limitation in reader-facing key diagnostics", () => {
    const reportInput = input("PROVISIONAL");
    reportInput.sonicDna = {
      ...reportInput.sonicDna,
      keyTuningCents: 14,
      tuningEvidenceWindows: 3,
    };
    expect(buildKeyDiagnosticLines(reportInput)).toContain(
      "The tuning-offset estimate draws on multiple analysis windows; a single tuning reference is not established. Song-key confirmation is assessed separately.",
    );
  });

  it("reports an unavailable state rather than an unexplained N/D", () => {
    const reportInput = input("UNAVAILABLE");
    const data = adaptReportV2(reportInput);
    expect(data.tonalResolution?.status).toBe("UNAVAILABLE");
    expect(buildCoverKeyLabel(reportInput, data)).toBe("Unavailable");
    expect(buildRecordingOverviewKeyLabel(data)).toBe("Unavailable");
    expect(buildKeyDiagnosticLines(reportInput).join(" ")).toContain("A song key could not be established");
  });
  it("renders an operator-reviewed D major key and its B minor relative without upgrading machine confidence", () => {
    const reportInput = input("PROVISIONAL");
    const review = parseHumanKeyReview({
      tonic: "D", mode: "major", source: "operator_review",
      reviewedAt: "2026-12-16T22:00:00.000Z",
    });
    expect(review?.relativeMinor).toBe("B");
    reportInput.tonalResolution = { ...reportInput.tonalResolution!, humanReview: review! };
    const data = adaptReportV2(reportInput);
    expect(data.key.value).toBe("D major · human-reviewed");
    expect(data.tonalResolution?.status).toBe("PROVISIONAL");
    expect(buildCoverKeyLabel(reportInput, data)).toBe("D major · human-reviewed");
    expect(buildRecordingOverviewKeyLabel(data)).toContain("relative minor B minor");
    const diagnostics = buildKeyDiagnosticLines(reportInput).join(" ");
    expect(diagnostics).toContain("Human-reviewed song key: D major.");
    expect(diagnostics).toContain("Relative minor: B minor.");
    expect(diagnostics).toContain("signal-only estimator remains provisional");
    expect(diagnostics).not.toContain("Provisional song key: C major.");
    const rows = sonicDashboardRowsForReport(reportInput.sonicDna as Record<string, unknown>, true, reportInput.tonalResolution as Record<string, unknown>);
    expect(rows.find(row => row.label === "KEY / MODE")?.value).toBe("D major · human-reviewed");
    expect(rows.find(row => row.label === "KEY / MODE")?.label).toBe("KEY / MODE");
    const sonicPanel = chartsForSection(reportInput, "Sonic DNA and technical profile")[0];
    expect(sonicPanel?.rows.find(row => row.label.startsWith("KEY / MODE"))?.label).toBe("KEY / MODE · HUMAN-REVIEWED");
    expect(rows.find(row => row.label === "KEY / MODE CANDIDATES")?.value).toContain("Relative minor: B minor");
    const sanitized = sanitizeAssessmentForEvidence({
      risks: [
        "Competing key readings: A minor, A major and B minor remain unresolved.",
        "The release-date difference still needs distributor-record confirmation.",
      ],
      productionArrangementGuidance: "Competing key readings remain provisional; confirm the key before changing the arrangement.",
    }, reportInput.sonicDna as Record<string, unknown>, reportInput.evidence, reportInput.tonalResolution as Record<string, unknown>);
    expect(sanitized.risks).not.toContain("Competing key readings: A minor, A major and B minor remain unresolved.");
    expect(sanitized.productionArrangementGuidance).toContain("Human-reviewed song key: D major.");
    expect(sanitized.productionArrangementGuidance).not.toContain("E minor");

  });

});
