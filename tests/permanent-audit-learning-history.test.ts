import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("permanent audit learning history migration", () => {
  it("stores human corrections as append-only, account-owned records linked to an audit", async () => {
    const sql = await readFile(new URL("../supabase/migrations/20261211160000_permanent_audit_learning_history.sql", import.meta.url), "utf8");

    expect(sql).toContain("create table public.audit_learning_reviews");
    expect(sql).toContain("user_id uuid not null references auth.users(id) on delete restrict");
    expect(sql).toContain("audit_job_id uuid not null references public.audit_jobs(id) on delete restrict");
    expect(sql).toContain("create policy \"Audit learning reviews owner select\"");
    expect(sql).toContain("create policy \"Audit learning reviews owner insert\"");
    expect(sql).toContain("(select auth.uid()) = user_id");
    expect(sql).toContain("j.owner_id = (select auth.uid())");
    expect(sql).toContain("grant select, insert on table public.audit_learning_reviews to authenticated");
    expect(sql).not.toMatch(/grant[^;]*(update|delete)[^;]*audit_learning_reviews/i);
  });

  it("keeps revalidation outcomes private and writable only by trusted server-side processing", async () => {
    const sql = await readFile(new URL("../supabase/migrations/20261211160000_permanent_audit_learning_history.sql", import.meta.url), "utf8");

    expect(sql).toContain("create table public.audit_revalidations");
    expect(sql).toContain("create policy \"Audit revalidations owner select\"");
    expect(sql).toContain("grant select on table public.audit_revalidations to authenticated");
    expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*audit_revalidations/i);
    expect(sql).toContain("alter table public.audit_revalidations enable row level security");
  });

  it("does not expose report storage paths or duplicate report payloads in learning records", async () => {
    const sql = await readFile(new URL("../supabase/migrations/20261211160000_permanent_audit_learning_history.sql", import.meta.url), "utf8");

    expect(sql).toContain("evidence jsonb not null default '{}'::jsonb");
    expect(sql).toContain("correction jsonb not null");
    expect(sql).not.toMatch(/storage_path|pdf_path|report_access_token/i);
  });
});
