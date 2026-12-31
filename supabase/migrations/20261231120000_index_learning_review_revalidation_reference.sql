create index if not exists audit_revalidations_learning_review_idx
  on public.audit_revalidations(learning_review_id)
  where learning_review_id is not null;