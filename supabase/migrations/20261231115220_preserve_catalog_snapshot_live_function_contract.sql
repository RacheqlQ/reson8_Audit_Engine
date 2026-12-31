-- Preserve the submitted primary catalogue snapshot from later secondary lookup overwrites.
do $$
declare
  v_definition text;
  v_old text := $old$
    when 'catalog_metadata' then
      update public.audit_jobs
      set catalog_platform = p_payload->>'platform',
          catalog_id = p_payload->>'catalogId',
          catalog_metadata = p_payload->'raw'
      where id = p_job_id;
      v_event_type := 'catalog_ingestion';
      v_event_status := coalesce(p_payload->>'evidenceStatus', 'recognized');
$old$;
  v_new text := $new$
    when 'catalog_metadata' then
      if jsonb_typeof(p_payload) = 'object'
         and NULLIF(COALESCE(p_payload->>'lookupType', p_payload->'eventPayload'->>'lookupType', p_payload->'raw'->>'lookupType'), '') IS NULL
         AND NULLIF(v_job.catalog_url, '') IS NOT NULL
         AND lower(trim(regexp_replace(coalesce(nullif(p_payload->'eventPayload'->>'canonicalUrl', ''), nullif(p_payload->'eventPayload'->>'sourceUrl', ''), nullif(p_payload->>'canonicalUrl', ''), nullif(p_payload->>'sourceUrl', ''), ''), '/+$', ''))) =
             lower(trim(regexp_replace(v_job.catalog_url, '/+$', '')))
         AND (
           coalesce(p_payload->>'evidenceStatus', 'recognized') = 'recognized'
           OR (
             coalesce(p_payload->>'evidenceStatus', 'recognized') = 'partial'
             AND NOT EXISTS (
               SELECT 1 FROM public.audit_events prior
               WHERE prior.audit_job_id = p_job_id
                 AND prior.event_type = 'catalog_ingestion'
                 AND prior.status = 'recognized'
                 AND NULLIF(COALESCE(prior.payload->>'lookupType', prior.payload->'raw'->>'lookupType'), '') IS NULL
                 AND lower(trim(regexp_replace(coalesce(nullif(prior.payload->>'canonicalUrl', ''), nullif(prior.payload->>'sourceUrl', ''), ''), '/+$', ''))) =
                     lower(trim(regexp_replace(v_job.catalog_url, '/+$', '')))
             )
           )
         )
      then
        UPDATE public.audit_jobs
        SET catalog_platform = COALESCE(NULLIF(p_payload->>'platform', ''), catalog_platform),
            catalog_id = COALESCE(NULLIF(p_payload->>'catalogId', ''), catalog_id),
            catalog_metadata = COALESCE(NULLIF(p_payload->'raw', 'null'::jsonb), catalog_metadata)
        WHERE id = p_job_id;
      end if;
      v_event_type := 'catalog_ingestion';
      v_event_status := coalesce(p_payload->>'evidenceStatus', 'recognized');
$new$;
begin
  select pg_get_functiondef('public.persist_fenced_audit_step(uuid, uuid, text, jsonb)'::regprocedure) into v_definition;
  if position(v_new in v_definition) > 0 then return; end if;
  if position(v_old in v_definition) = 0 then raise exception 'Could not locate expected live catalogue persistence branch'; end if;
  execute replace(v_definition, v_old, v_new);
end $$;
WITH primary_catalog_snapshot AS (
  SELECT DISTINCT ON (job.id) job.id AS audit_job_id,
    event.payload->>'platform' AS platform,
    event.payload->>'catalogId' AS catalog_id,
    COALESCE(event.payload->'raw', '{}'::jsonb) AS catalog_metadata
  FROM public.audit_jobs job JOIN public.audit_events event ON event.audit_job_id = job.id
  WHERE event.event_type = 'catalog_ingestion'
    AND COALESCE(event.payload->>'status', event.status) = 'recognized'
    AND NULLIF(COALESCE(event.payload->>'lookupType', event.payload->'raw'->>'lookupType'), '') IS NULL
    AND NULLIF(job.catalog_url, '') IS NOT NULL
    AND lower(trim(regexp_replace(COALESCE(NULLIF(event.payload->>'canonicalUrl', ''), NULLIF(event.payload->>'sourceUrl', ''), ''), '/+$', ''))) =
        lower(trim(regexp_replace(job.catalog_url, '/+$', '')))
  ORDER BY job.id, event.created_at DESC
)
UPDATE public.audit_jobs job
SET catalog_platform = snapshot.platform, catalog_id = snapshot.catalog_id, catalog_metadata = snapshot.catalog_metadata
FROM primary_catalog_snapshot snapshot
WHERE job.id = snapshot.audit_job_id
  AND (lower(COALESCE(job.catalog_metadata->>'lookupType', '')) = 'isrc' OR job.catalog_id ~* '^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$');