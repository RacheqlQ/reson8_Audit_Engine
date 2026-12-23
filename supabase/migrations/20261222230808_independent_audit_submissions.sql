-- Each submission is an independent audit, even when the owner uploads the same bytes or submits the same DSP URL again.
-- SHA-256 remains provenance and a useful non-unique lookup key; it is not an audit identity.
drop index if exists public.audit_jobs_owner_sha256_uidx;
create index if not exists audit_jobs_owner_sha256_idx
  on public.audit_jobs(owner_id, sha256)
  where sha256 is not null;
