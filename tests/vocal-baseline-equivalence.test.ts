/**
 * D1 baseline-equivalence harness.
 *
 * Proves the diagnostic layer is observation-only by comparing *actual outputs*
 * against a snapshot captured from the immutable baseline commit
 * f6c5791c6b49cc9d05e5744d55bc49a02d51995d (tests/fixtures/vocal-baseline-f6c5791.json),
 * not by relying on unrelated assertions passing.
 *
 * Bounded output contract:
 *   - at most 12 sampled windows per fixture
 *   - hard cap of 300 printed lines
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { analyzeVocalArrangement } from "../src/audio/vocal-arrangement-analysis.js";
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

describe("D1 baseline equivalence (f6c5791)", () => {
  it("produces byte-identical outputs with diagnostics attached", () => {
    const lines: string[] = [];
    lines.push(`BASELINE EQUIVALENCE — ${snapshot.baselineCommit}`);
    lines.push(`fixtures=${snapshot.fixtures.length} sampleRate=${snapshot.sampleRate} caps=12-windows/300-lines`);

    expect(snapshot.fixtures).toHaveLength(FIXTURES.length);

    for (const fixture of FIXTURES) {
      const record = snapshot.fixtures.find((item) => item.name === fixture.name);
      expect(record, `missing baseline record for ${fixture.name}`).toBeDefined();
      const baseline = record!;

      const sampledF0: Array<{ index: number; f0Hz: number | null }> = [];
      const result = analyzeVocalArrangement(
        fixture.make(), SAMPLE_RATE, 1, null, 0, false,
        (diagnostic) => {
          if (sampledF0.length < MAX_SAMPLED_WINDOWS) {
            sampledF0.push({ index: sampledF0.length, f0Hz: diagnostic.f0Hz });
          }
        },
      );

      // --- equivalence, asserted on outputs ---
      const verdicts = result.frameCueContributions.map((item) => item.verdict);
      expect(verdicts, `${fixture.name}: window classifications`).toEqual(baseline.verdicts);
      expect(stable(result.vocalActivityIntervals), `${fixture.name}: refined VOICE intervals`)
        .toBe(stable(baseline.vocalActivityIntervals));
      expect(stable(result.uncertainActivityIntervals ?? []), `${fixture.name}: uncertain intervals`)
        .toBe(stable(baseline.uncertainActivityIntervals));
      expect(result.vocalPresencePct, `${fixture.name}: vocalPresencePct`).toBe(baseline.vocalPresencePct);
      expect(result.uncertainPresencePct ?? null, `${fixture.name}: uncertainPresencePct`).toBe(baseline.uncertainPresencePct);
      expect(result.nonVocalPresencePct ?? null, `${fixture.name}: nonVocalPresencePct`).toBe(baseline.nonVocalPresencePct);
      expect(result.vocalMedianF0Hz, `${fixture.name}: vocalMedianF0Hz`).toBe(baseline.vocalMedianF0Hz);
      expect(stable(result.vocalF0RangeHz), `${fixture.name}: vocalF0RangeHz`).toBe(stable(baseline.vocalF0RangeHz));
      expect(sampledF0.slice(0, MAX_SAMPLED_WINDOWS), `${fixture.name}: sampled F0`)
        .toEqual(baseline.sampledF0.slice(0, MAX_SAMPLED_WINDOWS));

      // --- diagnostics must exist and stay observation-only ---
      expect(result.diagnostics.observationOnly, `${fixture.name}: observationOnly`).toBe(true);
      expect(result.diagnostics.baselineCommit).toBe(snapshot.baselineCommit);

      const funnel = result.diagnostics.phraseFunnel;
      lines.push(
        `OK ${fixture.name} | windows=${funnel.windows} scored=${funnel.scored}`
        + ` pre=${funnel.preSmoothingActive} post=${funnel.postSmoothingActive}`
        + ` phrases=${funnel.candidatePhrases} refined=${funnel.refinedIntervals}`
        + ` shortDrops=${funnel.shortPhraseDrops} verdict=${result.diagnostics.presenceVerdict}`,
      );
      lines.push(
        `   stages pre-smoothing=${funnel.stageReasonCounts["pre-smoothing"]}`
        + ` smoothing=${funnel.stageReasonCounts.smoothing}`
        + ` phrase-refinement=${funnel.stageReasonCounts["phrase-refinement"]}`
        + ` accepted=${funnel.stageReasonCounts.accepted}`
        + ` drops=${stable(funnel.dropReasons)}`,
      );
      for (const sample of sampledF0.slice(0, MAX_SAMPLED_WINDOWS)) {
        lines.push(`   w${sample.index} f0=${sample.f0Hz ?? "null"}Hz (baseline match)`);
      }
    }

    lines.push(`TOTAL LINES=${lines.length} (cap ${MAX_OUTPUT_LINES})`);
    // Hard output cap.
    expect(lines.length).toBeLessThanOrEqual(MAX_OUTPUT_LINES);
    // Hard per-fixture sampling cap.
    expect(MAX_SAMPLED_WINDOWS).toBeLessThanOrEqual(12);

    // Surface the bounded evidence in CI logs.
    console.log(lines.join("\n"));
  }, 120_000);
});
