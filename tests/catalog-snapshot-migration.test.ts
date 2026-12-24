import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migration = readFileSync(
  resolve(root, "supabase/migrations/20261223100000_preserve_catalog_snapshot_on_lookup_failure.sql"),
  "utf8",
);
const postgresRegression = readFileSync(
  resolve(root, ".github/scripts/worker-fencing-postgres.sh"),
  "utf8",
);

describe("primary catalogue snapshot migration contract", () => {
  it("updates only from the submitted primary catalog URL", () => {
    expect(migration).toContain("p_payload->'eventPayload'->>'canonicalUrl'");
    expect(migration).toContain("p_payload->'eventPayload'->>'sourceUrl'");
    expect(migration).toContain("v_job.catalog_url");
    expect(migration).toContain("prior.payload->>'canonicalUrl'");
    expect(migration).toContain("prior.payload->>'sourceUrl'");
  });

  it("excludes ISRC lookup outcomes from track-level identity and repairs legacy overwrites", () => {
    expect(migration).toContain("p_payload->'eventPayload'->>'lookupType'");
    expect(migration).toContain("WITH primary_catalog_snapshot AS");
    expect(migration).toContain("event.created_at DESC");
    expect(migration).toContain("job.catalog_id ~* '^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$'");
  });

  it("keeps executable Postgres regressions for primary, secondary, partial and legacy records", () => {
    expect(postgresRegression).toContain("JOB_LEGACY_CATALOG");
    expect(postgresRegression).toContain('assert_sql "tidal:1781812:Human Nature"');
    expect(postgresRegression).toContain("A secondary DSP match is retained as event evidence");
    expect(postgresRegression).toContain("ISRC-only recognized event");
    expect(postgresRegression).toContain('assert_sql "spotify:track-test"');
  });
});
