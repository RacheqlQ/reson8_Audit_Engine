-- Keep Supabase Storage intake aligned with the deterministic, in-process codec set.
-- AAC/M4A and OGG/Opus remain rejected until a commercially permissive decoder is adopted.
update storage.buckets
set allowed_mime_types = array[
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
  'audio/x-flac',
  'audio/aiff',
  'audio/x-aiff',
  'audio/caf',
  'audio/x-caf',
  'audio/basic',
  'audio/au',
  'audio/x-au'
]::text[]
where id = 'audit-audio';
