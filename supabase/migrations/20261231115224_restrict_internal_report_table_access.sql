-- Report and assessment records are internal server-side data.
revoke all on table public.audit_reports from anon, authenticated;
revoke all on table public.audit_assessments from anon, authenticated;
grant select, insert, update, delete on table public.audit_reports to service_role;
grant select, insert, update, delete on table public.audit_assessments to service_role;