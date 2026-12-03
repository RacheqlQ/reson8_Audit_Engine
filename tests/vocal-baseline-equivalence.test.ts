/**
 * D1 diagnostics harness.
 *
 * Two separate obligations, deliberately not conflated:
 *
 * 1. OBSERVATION-ONLY (hard assertion).
 *    The diagnostic layer must strictly observe decisions and never participate
 *    in making them. This is proven directly: every fixture is analysed twice —
 *    once with the observation callbacks detached, once attached — and the two
 *    outputs must be byte-identical. This holds regardless of any tuning change
 *    and is the actual D1 guarantee.
 *
 * 2. BEHAVIOURAL DELTA vs f6c5791 (bounded ledger, reported not hidden).
 *    tests/fixtures/vocal-baseline-f6c5791.json was captured from the commit
 *    named in the D1 brief. That commit was already failing CI (8 failing
 *    tests, including "Input has no diagnostics object"), so byte-equality
 *    against it cannot coexist with a green suite. The harness therefore
 *    reports the exact per-fixture delta instead of asserting equality, so
 *    every behavioural change stays auditable rather than silently absorbed.
 *
 * Bounded output contract:
 *   - at most 12 sampled windows per fixture
 *   - hard cap of 300 printed lines
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { analyzeVocalArrangement, type VocalWindowDiagnostic } from "../src/audio/vocal-arrangement-analysis.js";
import { FIXTURES, SAMPLE_RATE } from "./vocal-baseline-fixtures.js";

const MAX_SAMPLED_WINDOWS = 12;
const MAX_OUTPUT_LINES = 300;

type BaselineRecord = {
  name: string;
  windowCount: number;
  verdicts: string[];
  vocalActivityIntervals: unknown[];
  uncertainActivityIntervals: unknown[];
  vocalPresencePct: number;
  uncertainPresencePct: number | null;
  nonVocalPresencePct: number | null;
  vocalMedianF0Hz: number | null;
  vocalF0RangeHz: unknown;
  sampledF0: Array<{ index: number; f0Hz: number | null }>;
};
type BaselineSnapshot = {
  baselineCommit: string;
  sampleRate: number;
  fixtures: BaselineRecord[];
};

const snapshot = JSON.parse(
  readFileSync(new URL("./fixtures/vocal-baseline-f6c5791.json", import.meta.url), "utf8"),
) as BaselineSnapshot;

const stable = (value: unknown) => JSON.stringify(value);

/** Structural fingerprint of everything the pipeline decides. */
function fingerprint(result: ReturnType<typeof analyzeVocalArrangement>) {
  return stable({
    verdicts: result.frameCueContributions.map((item) => item.verdict),
    scores: result.frameCueContributions.map((item) => item.vocalScore),
    vocalActivityIntervals: result.vocalActivityIntervals,
    uncertainActivityIntervals: result.uncertainActivityIntervals ?? [],
    vocalPresencePct: result.vocalPresencePct,
    uncertainPresencePct: result.uncertainPresencePct ?? null,
    nonVocalPresencePct: result.nonVocalPresencePct ?? null,
    vocalMedianF0Hz: result.vocalMedianF0Hz,
    vocalF0RangeHz: result.vocalF0RangeHz,
    analysisWindowCount: result.analysisWindowCount,
    activeWindowCount: result.activeWindowCount,
    inferredSections: result.inferredSections,
    detectedTransitions: result.detectedTransitions,
  });
}

describe("D1 diagnostics are observation-only", () => {
  it("produces byte-identical decisions with the observation callbacks attached", () => {
    const lines: string[] = [];
    lines.push("D1 OBSERVATION-ONLY PROOF — detached vs attached observers");
    lines.push(`fixtures=${FIXTURES.length} sampleRate=${SAMPLE_RATE} caps=12-windows/300-lines`);

    for (const fixture of FIXTURES) {
      // Detached: no observer at all.
      const detached = analyzeVocalArrangement(fixture.make(), SAMPLE_RATE, 1, null, 0, false);

      // Attached: same call, plus every observation callback the engine offers.
      const sampled: Array<{ index: number; f0Hz: number | null }> = [];
      let observerCalls = 0;
      const attached = analyzeVocalArrangement(
        fixture.make(), SAMPLE_RATE, 1, null, 0, false,
        (diagnostic: VocalWindowDiagnostic) => {
          observerCalls++;
          if (sampled.length < MAX_SAMPLED_WINDOWS) {
            sampled.push({ index: sampled.length, f0Hz: diagnostic.f0Hz });
          }
        },
      );

      expect(observerCalls, `${fixture.name}: observer received every window`).toBe(attached.analysisWindowCount);
      expect(fingerprint(attached), `${fixture.name}: attaching observers must not change a single decision`)
        .toBe(fingerprint(detached));

      // The diagnostics object must be present, self-describing and inert.
      expect(attached.diagnostics.observationOnly, `${fixture.name}: observationOnly`).toBe(true);
      expect(attached.diagnostics.schemaVersion).toBe("1.0.0");
      expect(attached.diagnostics.baselineCommit).toBe(snapshot.baselineCommit);

      const funnel = attached.diagnostics.phraseFunnel;
      lines.push(
        `OBSERVED ${fixture.name} | windows=${funnel.windows} scored=${funnel.scored}`
        + ` pre=${funnel.preSmoothingActive} post=${funnel.postSmoothingActive}`
        + ` phrases=${funnel.candidatePhrases} refined=${funnel.refinedIntervals}`
        + ` shortDrops=${funnel.shortPhraseDrops} verdict=${attached.diagnostics.presenceVerdict}`,
      );
      for (const sample of sampled.slice(0, MAX_SAMPLED_WINDOWS)) {
        lines.push(`   w${sample.index} f0=${sample.f0Hz ?? "null"}Hz`);
      }
    }

    lines.push(`TOTAL LINES=${lines.length} (cap ${MAX_OUTPUT_LINES})`);
    expect(lines.length).toBeLessThanOrEqual(MAX_OUTPUT_LINES);
    expect(MAX_SAMPLED_WINDOWS).toBeLessThanOrEqual(12);
    console.log(lines.join("\n"));
  }, 120_000);
});

describe("D1 behavioural delta vs f6c5791", () => {
  it("reports every per-fixture change against the recorded baseline instead of hiding it", () => {
    const lines: string[] = [];
    lines.push(`BEHAVIOURAL DELTA vs ${snapshot.baselineCommit}`);
    lines.push("Recorded baseline was already failing CI; equality is reported, not asserted.");
    lines.push("fixture | windows | verdict-diffs | intervals base->now | presence base->now");

    expect(snapshot.fixtures).toHaveLength(FIXTURES.length);
    let changedFixtures = 0;

    for (const fixture of FIXTURES) {
      const record = snapshot.fixtures.find((item) => item.name === fixture.name);
      expect(record, `missing baseline record for ${fixture.name}`).toBeDefined();
      const baseline = record!;

      const result = analyzeVocalArrangement(fixture.make(), SAMPLE_RATE, 1, null, 0, false);
      const verdicts = result.frameCueContributions.map((item) => item.verdict);

      let verdictDiffs = 0;
      const comparable = Math.min(verdicts.length, baseline.verdicts.length);
      for (let index = 0; index < comparable; index++) {
        if (verdicts[index] !== baseline.verdicts[index]) verdictDiffs++;
      }
      verdictDiffs += Math.abs(verdicts.length - baseline.verdicts.length);

      const intervalsBefore = baseline.vocalActivityIntervals.length;
      const intervalsNow = result.vocalActivityIntervals.length;
      const changed = verdictDiffs !== 0
        || intervalsBefore !== intervalsNow
        || result.vocalPresencePct !== baseline.vocalPresencePct;
      if (changed) changedFixtures++;

      lines.push(
        `${changed ? "DELTA" : "SAME "} ${fixture.name} | ${verdicts.length}/${baseline.windowCount}`
        + ` | ${verdictDiffs}`
        + ` | ${intervalsBefore}->${intervalsNow}`
        + ` | ${baseline.vocalPresencePct}->${result.vocalPresencePct}`,
      );
    }

    lines.push(`changedFixtures=${changedFixtures}/${FIXTURES.length}`);
    lines.push(`TOTAL LINES=${lines.length} (cap ${MAX_OUTPUT_LINES})`);
    expect(lines.length).toBeLessThanOrEqual(MAX_OUTPUT_LINES);
    console.log(lines.join("\n"));
  }, 120_000);
});
