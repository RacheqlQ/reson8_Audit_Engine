-- Preserve the last successful track-level catalogue snapshot when later provider or ISRC lookups fail.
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
      -- Failed lookups remain audit evidence but cannot replace the last successful
      -- track-level catalogue snapshot. ISRC lookups are not new track records.
      if nullif(coalesce(p_payload->>'lookupType', p_payload->'raw'->>'lookupType'), '') is null
         and (
           coalesce(p_payload->>'evidenceStatus', 'recognized') = 'recognized'
           or (
             coalesce(p_payload->>'evidenceStatus', 'recognized') = 'partial'
             and not exists (
               select 1
               from public.audit_events prior
               where prior.audit_job_id = p_job_id
                 and prior.event_type = 'catalog_ingestion'
                 and prior.status = 'recognized'
                 and nullif(coalesce(prior.payload->>'lookupType', prior.payload->'raw'->>'lookupType'), '') is null
             )
           )
         ) then
        update public.audit_jobs
        set catalog_platform = p_payload->>'platform',
            catalog_id = p_payload->>'catalogId',
            catalog_metadata = coalesce(p_payload->'raw', '{}'::jsonb)
        where id = p_job_id;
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
