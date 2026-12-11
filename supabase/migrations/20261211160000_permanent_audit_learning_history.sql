-- Durable, private feedback and retrospective validation records.
-- Original audit jobs, report versions, and report files remain in their existing tables.
create table public.audit_learning_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  audit_job_id uuid not null references public.audit_jobs(id) on delete restrict,
  report_tier text not null check (report_tier in ('sample', 'full')),
  report_version integer check (report_version is null or report_version > 0),
  inference_id text,
  field_path text not null check (length(trim(field_path)) between 1 and 240),
  original_value jsonb,
  correction jsonb not null,
  rationale text not null check (length(trim(rationale)) between 1 and 4000),
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  created_at timestamptz not null default now(),
  check (jsonb_typeof(correction) in ('object', 'array', 'string', 'number', 'boolean', 'null'))
);

create index audit_learning_reviews_owner_created_idx
  on public.audit_learning_reviews(user_id, created_at desc);
create index audit_learning_reviews_audit_created_idx
  on public.audit_learning_reviews(audit_job_id, created_at desc);

alter table public.audit_learning_reviews enable row level security;
revoke all on table public.audit_learning_reviews from anon, authenticated;
grant select, insert on table public.audit_learning_reviews to authenticated;

create policy "Audit learning reviews owner select"
  on public.audit_learning_reviews for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.audit_jobs j
      where j.id = audit_job_id and j.owner_id = (select auth.uid())
    )
  );

create policy "Audit learning reviews owner insert"
  on public.audit_learning_reviews for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.audit_jobs j
      where j.id = audit_job_id and j.owner_id = (select auth.uid())
    )
  );

create table public.audit_revalidations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  audit_job_id uuid not null references public.audit_jobs(id) on delete restrict,
  learning_review_id uuid references public.audit_learning_reviews(id) on delete restrict,
  evaluator_version text not null check (length(trim(evaluator_version)) between 1 and 120),
  outcome text not null check (outcome in ('supported', 'contradicted', 'inconclusive', 'partially_supported')),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default now()
);

create index audit_revalidations_owner_created_idx
  on public.audit_revalidations(user_id, created_at desc);
create index audit_revalidations_audit_created_idx
  on public.audit_revalidations(audit_job_id, created_at desc);

alter table public.audit_revalidations enable row level security;
revoke all on table public.audit_revalidations from anon, authenticated;
grant select on table public.audit_revalidations to authenticated;

create policy "Audit revalidations owner select"
  on public.audit_revalidations for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.audit_jobs j
      where j.id = audit_job_id and j.owner_id = (select auth.uid())
    )
  );

comment on table public.audit_learning_reviews is
  'Append-only user corrections and independent evidence notes for an owned audit. Does not replace original reports.';
comment on table public.audit_revalidations is
  'Trusted evaluator outcomes for owned audits. Writes are restricted to service-side processing.';
