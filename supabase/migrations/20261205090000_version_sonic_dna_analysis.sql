-- Record the audio decoder/analysis build that produced each new Sonic DNA result.
-- Historical rows are intentionally left untouched: their decoder implementation
-- cannot be inferred reliably from the existing audit-engine-0.2.0 label.

do $$
declare
  v_definition text;
  v_old text;
  v_new text := 'coalesce(nullif(p_payload->>''analysisVersion'', ''''), ''audit-engine-0.3.0'')';
begin
  select pg_get_functiondef(
    'public.persist_fenced_audit_step(uuid, uuid, text, jsonb)'::regprocedure
  ) into v_definition;

  if position('audit-engine-0.3.0' in v_definition) > 0 then
    return;
  end if;

  -- Earlier migration histories may still define 0.1.0, while deployed
  -- databases already run 0.2.0. Upgrade either known literal; do not rewrite
  -- historical rows or silently accept an unknown function definition.
  if position('''audit-engine-0.2.0''' in v_definition) > 0 then
    v_old := '''audit-engine-0.2.0''';
  elsif position('''audit-engine-0.1.0''' in v_definition) > 0 then
    v_old := '''audit-engine-0.1.0''';
  else
    raise exception 'Could not locate a supported Sonic DNA analysis-version literal in persist_fenced_audit_step';
  end if;

  v_definition := replace(v_definition, v_old, v_new);
  execute v_definition;
end
$$;
