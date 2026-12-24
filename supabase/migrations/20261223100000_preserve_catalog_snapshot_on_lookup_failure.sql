-- Preserve the submitted primary track-level catalogue snapshot against secondary DSP and ISRC lookups.
-- Patch only the catalogue branch of the existing fenced persistence function so unrelated
-- persistence behaviour and its current analysis-version logic remain untouched.

do $$
declare
  v_definition text;
  v_old text := $old$
    when 'catalog_metadata' then
      update public.audit_jobs
      set catalog_platform = p_payload->>'platform',
          catalog_id = p_payload->>'catalogId',
          catalog_metadata = coalesce(p_payload->'raw', '{}'::jsonb)
      where id = p_job_id;
      v_event_type := 'catalog_ingestion';
      v_event_status := coalesce(p_payload->>'evidenceStatus', 'recognized');
$old$;
  v_new text := $new$
    when 'catalog_metadata' then
      if jsonb_typeof(p_payload) = 'object' then
        if NULLIF(COALESCE(
             p_payload->>'lookupType',
             p_payload->'eventPayload'->>'lookupType',
             p_payload->'raw'->>'lookupType'
           ), '') IS NULL
           AND NULLIF(v_job.catalog_url, '') IS NOT NULL
           AND lower(trim(regexp_replace(coalesce(
             nullif(p_payload->'eventPayload'->>'canonicalUrl', ''),
             nullif(p_payload->'eventPayload'->>'sourceUrl', ''),
             nullif(p_payload->>'canonicalUrl', ''),
             nullif(p_payload->>'sourceUrl', ''),
             ''
           ), '/+$', ''))) =
           lower(trim(regexp_replace(v_job.catalog_url, '/+$', '')))
           AND (
             coalesce(p_payload->>'evidenceStatus', 'recognized') = 'recognized'
             OR (
               coalesce(p_payload->>'evidenceStatus', 'recognized') = 'partial'
               AND NOT EXISTS (
                 SELECT 1
                 FROM public.audit_events prior
                 WHERE prior.audit_job_id = p_job_id
                   AND prior.event_type = 'catalog_ingestion'
                   AND prior.status = 'recognized'
                   AND NULLIF(COALESCE(
                     prior.payload->>'lookupType',
                     prior.payload->'raw'->>'lookupType'
                   ), '') IS NULL
                   AND lower(trim(regexp_replace(coalesce(
                     nullif(prior.payload->>'canonicalUrl', ''),
                     nullif(prior.payload->>'sourceUrl', ''),
                     ''
                   ), '/+$', ''))) =
                   lower(trim(regexp_replace(v_job.catalog_url, '/+$', '')))
               )
             )
           )
        then
          UPDATE public.audit_jobs
          SET catalog_platform = COALESCE(NULLIF(p_payload->>'platform', ''), catalog_platform),
              catalog_id = COALESCE(NULLIF(p_payload->>'catalogId', ''), catalog_id),
              catalog_metadata = COALESCE(NULLIF(p_payload->'raw', 'null'::jsonb), catalog_metadata),
              updated_at = now()
          WHERE id = p_job_id;
        end if;
      end if;
      v_event_type := 'catalog_ingestion';
      v_event_status := coalesce(p_payload->>'evidenceStatus', 'recognized');
$new$;
begin
  select pg_get_functiondef(
    'public.persist_fenced_audit_step(uuid, uuid, text, jsonb)'::regprocedure
  ) into v_definition;

  if position(v_new in v_definition) > 0 then
    return;
  end if;

  if position(v_old in v_definition) = 0 then
    raise exception 'Could not locate the expected catalogue persistence branch in persist_fenced_audit_step';
  end if;

  v_definition := replace(v_definition, v_old, v_new);
  execute v_definition;
end
$$;

-- Repair legacy rows where an unavailable ISRC lookup replaced the primary
-- track-level catalogue snapshot. Only the submitted catalog_url is eligible;
-- secondary DSP matches remain available in audit_events and reconciliation.
WITH primary_catalog_snapshot AS (
  SELECT DISTINCT ON (job.id)
    job.id AS audit_job_id,
    event.payload->>'platform' AS platform,
    event.payload->>'catalogId' AS catalog_id,
    COALESCE(event.payload->'raw', '{}'::jsonb) AS catalog_metadata
  FROM public.audit_jobs job
  JOIN public.audit_events event
    ON event.audit_job_id = job.id
  WHERE event.event_type = 'catalog_ingestion'
    AND COALESCE(event.payload->>'status', event.status) = 'recognized'
    AND NULLIF(COALESCE(
      event.payload->>'lookupType',
      event.payload->'raw'->>'lookupType'
    ), '') IS NULL
    AND NULLIF(job.catalog_url, '') IS NOT NULL
    AND lower(trim(regexp_replace(COALESCE(
      NULLIF(event.payload->>'canonicalUrl', ''),
      NULLIF(event.payload->>'sourceUrl', ''),
      ''
    ), '/+$', ''))) =
    lower(trim(regexp_replace(job.catalog_url, '/+$', '')))
  ORDER BY job.id, event.created_at DESC
)
UPDATE public.audit_jobs job
SET catalog_platform = snapshot.platform,
    catalog_id = snapshot.catalog_id,
    catalog_metadata = snapshot.catalog_metadata,
    updated_at = now()
FROM primary_catalog_snapshot snapshot
WHERE job.id = snapshot.audit_job_id
  AND (
    lower(COALESCE(job.catalog_metadata->>'lookupType', '')) = 'isrc'
    OR job.catalog_id ~* '^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$'
  );

