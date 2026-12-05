-- Record the audio decoder/analysis build that produced each new Sonic DNA result.
-- Historical rows are intentionally left untouched: their decoder implementation
-- cannot be inferred reliably from the existing audit-engine-0.2.0 label.

do $$
declare
  v_definition text;
  v_old text := 'p_job_id, ''audit-engine-0.2.0'',';
  v_new text := 'p_job_id, coalesce(nullif(p_payload->>''analysisVersion'', ''''), ''audit-engine-0.3.0''),';
begin
  select pg_get_functiondef(
    'public.persist_fenced_audit_step(uuid, uuid, text, jsonb)'::regprocedure
  ) into v_definition;

  if position('audit-engine-0.3.0' in v_definition) > 0 then
    return;
  end if;

  if position(v_old in v_definition) = 0 then
    raise exception 'Could not locate the expected Sonic DNA analysis-version literal in persist_fenced_audit_step';
  end if;

  v_definition := replace(v_definition, v_old, v_new);
  execute v_definition;
end
$$;
