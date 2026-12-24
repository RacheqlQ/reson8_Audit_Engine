#!/usr/bin/env bash
set -euo pipefail

: "${WORKER_FENCING_DATABASE_URL:?WORKER_FENCING_DATABASE_URL is required}"
DB="$WORKER_FENCING_DATABASE_URL"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCHEMA="$ROOT/.github/scripts/worker-fencing-schema.sql"

psql "$DB" -v ON_ERROR_STOP=1 -f "$SCHEMA"
JOB_LEGACY_CATALOG="13131313-1313-4131-8131-131313131313"
echo "Replaying exact historical migrations and the current repository migration chain"
for MIGRATION in "$ROOT"/supabase/migrations/*.sql; do
  echo "Applying $(basename "$MIGRATION")"
  if [[ "$(basename "$MIGRATION")" == "20261223100000_preserve_catalog_snapshot_on_lookup_failure.sql" ]]; then
    # Simulate the legacy production defect before the repair migration: an
    # unavailable ISRC lookup replaced the primary TIDAL catalogue snapshot.
    psql "$DB" -v ON_ERROR_STOP=1 <<'SQL'
insert into public.audit_jobs(id,source_type,catalog_url,catalog_platform,catalog_id,catalog_metadata,status)
values (
  '13131313-1313-4131-8131-131313131313',
  'dsp_link',
  'https://tidal.com/browse/track/1781812',
  'spotify',
  'USSM19902992',
  '{"lookupType":"isrc","providerStatus":"unavailable"}'::jsonb,
  'queued'
);
insert into public.audit_events(audit_job_id,event_type,status,payload)
values
  ('13131313-1313-4131-8131-131313131313','catalog_ingestion','recognized',
   '{"platform":"tidal","catalogId":"1781812","canonicalUrl":"https://tidal.com/browse/track/1781812","sourceUrl":"https://tidal.com/browse/track/1781812","status":"recognized","raw":{"title":"Human Nature"}}'::jsonb),
  ('13131313-1313-4131-8131-131313131313','catalog_ingestion','recognized',
   '{"platform":"apple_music","catalogId":"269573405","canonicalUrl":"https://music.apple.com/ng/album/human-nature/269573405","sourceUrl":"https://music.apple.com/ng/album/human-nature/269573405","status":"recognized","raw":{"title":"Human Nature Apple"}}'::jsonb),
  ('13131313-1313-4131-8131-131313131313','catalog_ingestion','unavailable',
   '{"platform":"spotify","catalogId":"USSM19902992","canonicalUrl":"https://api.spotify.com/v1/search?q=isrc%3AUSSM19902992&type=track","sourceUrl":"https://api.spotify.com/v1/search?q=isrc%3AUSSM19902992&type=track","lookupType":"isrc","status":"unavailable","raw":{"lookupType":"isrc","providerStatus":"unavailable"}}'::jsonb);
SQL
  fi
  psql "$DB" -v ON_ERROR_STOP=1 -f "$MIGRATION"
done

JOB_MAIN="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
JOB_FAIL="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
JOB_STALE="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
JOB_EXPIRED="dddddddd-dddd-4ddd-8ddd-dddddddddddd"
JOB_ROLLBACK="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
JOB_RACE="ffffffff-ffff-4fff-8fff-ffffffffffff"
JOB_ISRC_ONLY="12121212-1212-4121-8121-121212121212"

seed_job() {
  local id="$1" source_type="${2:-master}"
  if [[ "$source_type" == "dsp_link" ]]; then
    psql "$DB" -v ON_ERROR_STOP=1 -c "insert into public.audit_jobs(id,source_type,catalog_url,status) values ('$id','dsp_link','https://open.spotify.com/track/test','queued')"
  else
    psql "$DB" -v ON_ERROR_STOP=1 -c "insert into public.audit_jobs(id,source_type,source_audio_path,mime_type,catalog_url,status) values ('$id','master','ci/fixture.wav','audio/wav','https://open.spotify.com/track/test','queued')"
  fi
}
claim_job() {
  local id="$1" worker="$2"
  psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.claim_next_audit_job('$worker',180) where id='$id'"
}
rpc() {
  local id="$1" token="$2" operation="$3" payload="$4"
  psql "$DB" -v ON_ERROR_STOP=1 -c "set role service_role; select public.persist_fenced_audit_step('$id','$token','$operation','$payload'::jsonb)"
}
assert_sql() {
  local expected="$1" sql="$2" actual
  actual="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "$sql")"
  test "$actual" = "$expected" || { echo "FAIL: expected [$expected], got [$actual]"; exit 1; }
}

echo "Baseline: production-derived application tables, constraints, indexes, and RLS policies"
# Two account-owned learning tables are intentionally added by the permanent-history migration.
# Keep the original application-schema baseline stable while asserting the new tables separately.
assert_sql "tidal:1781812:Human Nature" "select catalog_platform || ':' || catalog_id || ':' || (catalog_metadata->>'title') from public.audit_jobs where id='$JOB_LEGACY_CATALOG'"
# The legacy snapshot fixture is only for migration repair assertions. Keep it
# terminal so it cannot compete with the deliberately isolated claim-race test.
psql "$DB" -v ON_ERROR_STOP=1 -c "update public.audit_jobs set status='completed', completed_at=clock_timestamp() where id='$JOB_LEGACY_CATALOG'"
assert_sql "completed" "select status from public.audit_jobs where id='$JOB_LEGACY_CATALOG'"
assert_sql "0" "select count(*) from public.audit_jobs where status='queued' or (status='processing' and lease_expires_at < clock_timestamp())"
assert_sql "10" "select count(*) from pg_tables where schemaname='public' and tablename not in ('audit_learning_reviews','audit_revalidations')"
assert_sql "2" "select count(*) from pg_tables where schemaname='public' and tablename in ('audit_learning_reviews','audit_revalidations')"
assert_sql "t" "select bool_and(c.relrowsecurity) from pg_class c where c.oid in ('public.audit_learning_reviews'::regclass,'public.audit_revalidations'::regclass)"
assert_sql "t" "select relrowsecurity from pg_class where oid='public.audit_jobs'::regclass"
assert_sql "t" "select relrowsecurity from pg_class where oid='public.recognition_results'::regclass"
assert_sql "t" "select relrowsecurity from pg_class where oid='public.audit_reports_legacy'::regclass"
assert_sql "t" "select relrowsecurity from pg_class where oid='public.audit_assessments'::regclass"
assert_sql "false:true" "select has_function_privilege('anon','public.persist_fenced_audit_step(uuid,uuid,text,jsonb)','execute')::text || ':' || has_function_privilege('service_role','public.persist_fenced_audit_step(uuid,uuid,text,jsonb)','execute')::text"
assert_sql "false:true" "select has_function_privilege('anon','public.reconcile_audit_report_reference(uuid,text,text,text)','execute')::text || ':' || has_function_privilege('service_role','public.reconcile_audit_report_reference(uuid,text,text,text)','execute')::text"

echo "Regression 1/12: concurrent claims grant the sole queued job exactly once"
seed_job "$JOB_MAIN"
psql "$DB" -At -v ON_ERROR_STOP=1 -c "select id from public.claim_next_audit_job('ci-worker-a',180)" > /tmp/worker-claim-a.txt &
PID_A=$!
psql "$DB" -At -v ON_ERROR_STOP=1 -c "select id from public.claim_next_audit_job('ci-worker-b',180)" > /tmp/worker-claim-b.txt &
PID_B=$!
wait "$PID_A"; wait "$PID_B"
CLAIM_COUNT="$(cat /tmp/worker-claim-a.txt /tmp/worker-claim-b.txt | grep -c . || true)"
test "$CLAIM_COUNT" = "1"
TOKEN_MAIN="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.audit_jobs where id='$JOB_MAIN'")"
echo "PASS: one claim only"

echo "Regression 2/12: processing_started and catalog_metadata persist with events"
rpc "$JOB_MAIN" "$TOKEN_MAIN" processing_started '{}'
rpc "$JOB_MAIN" "$TOKEN_MAIN" catalog_metadata '{"platform":"spotify","catalogId":"track-test","raw":{"title":"Fixture Track"},"evidenceStatus":"recognized","eventPayload":{"platform":"spotify","catalogId":"track-test","canonicalUrl":"https://open.spotify.com/track/test","sourceUrl":"https://open.spotify.com/track/test","status":"recognized","raw":{"title":"Fixture Track"}}}'
assert_sql "spotify:track-test" "select catalog_platform || ':' || catalog_id from public.audit_jobs where id='$JOB_MAIN'"
assert_sql "3" "select count(*) from public.audit_events where audit_job_id='$JOB_MAIN'"
# A secondary DSP match is retained as event evidence but cannot replace the submitted primary link.
rpc "$JOB_MAIN" "$TOKEN_MAIN" catalog_metadata '{"platform":"tidal","catalogId":"1781812","raw":{"title":"Human Nature"},"evidenceStatus":"recognized","eventPayload":{"platform":"tidal","catalogId":"1781812","canonicalUrl":"https://tidal.com/browse/track/1781812","sourceUrl":"https://tidal.com/browse/track/1781812","status":"recognized","raw":{"title":"Human Nature"}}}'
assert_sql "spotify:track-test" "select catalog_platform || ':' || catalog_id from public.audit_jobs where id='$JOB_MAIN'"
# A later partial provider match remains event evidence and cannot downgrade the recognized primary snapshot.
rpc "$JOB_MAIN" "$TOKEN_MAIN" catalog_metadata '{"platform":"spotify","catalogId":"partial-track","raw":{"title":"Partial replacement"},"evidenceStatus":"partial","eventPayload":{"platform":"spotify","catalogId":"partial-track","canonicalUrl":"https://open.spotify.com/track/test","sourceUrl":"https://open.spotify.com/track/test","status":"partial","raw":{"title":"Partial replacement"}}}'
assert_sql "spotify:track-test" "select catalog_platform || ':' || catalog_id from public.audit_jobs where id='$JOB_MAIN'"
rpc "$JOB_MAIN" "$TOKEN_MAIN" catalog_metadata '{"platform":"musicbrainz","catalogId":"USSM19902992","raw":{"lookupType":"isrc","providerStatus":"recognized"},"evidenceStatus":"recognized","eventPayload":{"platform":"musicbrainz","catalogId":"USSM19902992","canonicalUrl":"https://musicbrainz.org/ws/2/isrc/USSM19902992","sourceUrl":"https://musicbrainz.org/ws/2/isrc/USSM19902992","lookupType":"isrc","status":"recognized"}}'
assert_sql "spotify:track-test" "select catalog_platform || ':' || catalog_id from public.audit_jobs where id='$JOB_MAIN'"
rpc "$JOB_MAIN" "$TOKEN_MAIN" catalog_metadata '{"platform":"spotify","catalogId":"USSM19902992","raw":{"lookupType":"isrc","providerStatus":"unavailable"},"evidenceStatus":"unavailable","eventPayload":{"platform":"spotify","catalogId":"USSM19902992","canonicalUrl":"https://api.spotify.com/v1/search?q=isrc%3AUSSM19902992&type=track","sourceUrl":"https://api.spotify.com/v1/search?q=isrc%3AUSSM19902992&type=track","lookupType":"isrc","status":"unavailable"}}'
assert_sql "spotify:track-test" "select catalog_platform || ':' || catalog_id from public.audit_jobs where id='$JOB_MAIN'"
assert_sql "Fixture Track" "select catalog_metadata->>'title' from public.audit_jobs where id='$JOB_MAIN'"
# An ISRC-only recognized event must not prevent a later partial track-level result from becoming the first snapshot.
seed_job "$JOB_ISRC_ONLY" dsp_link
TOKEN_ISRC_ONLY="$(claim_job "$JOB_ISRC_ONLY" ci-isrc-only-worker)"
rpc "$JOB_ISRC_ONLY" "$TOKEN_ISRC_ONLY" catalog_metadata '{"platform":"musicbrainz","catalogId":"USSM19902992","raw":{"lookupType":"isrc","providerStatus":"recognized"},"evidenceStatus":"recognized","eventPayload":{"platform":"musicbrainz","catalogId":"USSM19902992","canonicalUrl":"https://musicbrainz.org/ws/2/isrc/USSM19902992","sourceUrl":"https://musicbrainz.org/ws/2/isrc/USSM19902992","lookupType":"isrc","status":"recognized"}}'
assert_sql "" "select coalesce(catalog_platform,'') from public.audit_jobs where id='$JOB_ISRC_ONLY'"
rpc "$JOB_ISRC_ONLY" "$TOKEN_ISRC_ONLY" catalog_metadata '{"platform":"spotify","catalogId":"partial-track","raw":{"title":"Partial track result"},"evidenceStatus":"partial","eventPayload":{"platform":"spotify","catalogId":"partial-track","canonicalUrl":"https://open.spotify.com/track/test","sourceUrl":"https://open.spotify.com/track/test","status":"partial","raw":{"title":"Partial track result"}}}'
assert_sql "spotify:partial-track" "select catalog_platform || ':' || catalog_id from public.audit_jobs where id='$JOB_ISRC_ONLY'"

echo "Regression 3/12: recognition upsert, evidence reconciliation, and Sonic DNA persistence"
rpc "$JOB_MAIN" "$TOKEN_MAIN" recognition '{"matched":true,"artist":"Fixture Artist","title":"Fixture Track","releaseDate":"2025-01-02","isrc":"NGABC2500001","rawResponse":{"provider":"audd"}}'
rpc "$JOB_MAIN" "$TOKEN_MAIN" recognition '{"matched":true,"artist":"Fixture Artist Updated","title":"Fixture Track","releaseDate":"2025-01-02","isrc":"NGABC2500001","rawResponse":{"provider":"audd","revision":2}}'
assert_sql "1:Fixture Artist Updated" "select count(*)::text || ':' || max(artist) from public.recognition_results where audit_job_id='$JOB_MAIN'"
rpc "$JOB_MAIN" "$TOKEN_MAIN" evidence '{"canonicalArtist":"Fixture Artist","canonicalTitle":"Fixture Track","releaseDate":"2025-01-02","isrc":"NGABC2500001","evidenceStatus":"verified","reconciliationStatus":"reconciled","sources":[{"provider":"audd"}]}'
assert_sql "verified" "select evidence_status from public.reconciled_tracks where audit_job_id='$JOB_MAIN'"
rpc "$JOB_MAIN" "$TOKEN_MAIN" sonic_dna '{"durationSeconds":"182.4","sampleRate":"44100","channels":"2","bpm":"126","key":"C","mode":"major","loudnessLufs":"-9.2","rmsEnergy":"0.2","dynamicRangeDb":"7.1","spectralCentroidHz":"2400","spectralBandwidthHz":"1800","spectralRolloffHz":"9000","zeroCrossingRate":"0.04","rhythmFeatures":{"status":"measured","bpm":126},"harmonicFeatures":{"status":"measured","key":"C","mode":"major"},"vocalFeatures":{"status":"not_analyzed","reason":"No vocal model configured"},"moodTags":["energetic"],"genreContext":["afrobeats"],"rawFeatures":{"fixture":true}}'
assert_sql "1:126.000:182.400" "select count(*)::text || ':' || max(bpm)::text || ':' || (select duration_seconds::text from public.audit_jobs where id='$JOB_MAIN') from public.sonic_dna where audit_job_id='$JOB_MAIN'"
assert_sql "measured:measured:not_analyzed" "select (rhythm_features->>'status') || ':' || (harmonic_features->>'status') || ':' || (vocal_features->>'status') from public.sonic_dna where audit_job_id='$JOB_MAIN'"
echo "PASS: all three persistence paths and their upsert/constraint contracts"

echo "Regression 4/12: assessment and versioned report persistence"
rpc "$JOB_MAIN" "$TOKEN_MAIN" assessment '{"model":"fixture-model","promptVersion":"test-v1","assessment":{"verdict":"promising","score":82}}'
assert_sql "promising" "select assessment->>'verdict' from public.audit_assessments where audit_job_id='$JOB_MAIN'"
rpc "$JOB_MAIN" "$TOKEN_MAIN" report '{"tier":"sample","storagePath":"ci/sample.pdf","sha256":"sample-hash"}'
rpc "$JOB_MAIN" "$TOKEN_MAIN" report '{"tier":"sample","storagePath":"ci/sample-v2.pdf","sha256":"sample-hash-v2"}'
assert_sql "1,2" "select string_agg(version::text,',' order by version) from public.audit_reports where audit_job_id='$JOB_MAIN' and tier='sample'"
echo "PASS: assessment and serialized report version allocation"

echo "Regression 5/12: lease renewal and completion clear all fencing fields"
psql "$DB" -v ON_ERROR_STOP=1 -c "set role service_role; select public.renew_audit_job_lease('$JOB_MAIN','$TOKEN_MAIN',180)"
rpc "$JOB_MAIN" "$TOKEN_MAIN" complete '{}'
assert_sql "completed:true:true:true" "select status || ':' || (claim_token is null)::text || ':' || (lease_expires_at is null)::text || ':' || (worker_id is null)::text from public.audit_jobs where id='$JOB_MAIN'"
assert_sql "audit_completed" "select event_type from public.audit_events where audit_job_id='$JOB_MAIN' order by created_at desc limit 1"

echo "Regression 6/12: fail operation atomically records failure and clears lease"
seed_job "$JOB_FAIL"
TOKEN_FAIL="$(claim_job "$JOB_FAIL" ci-fail-worker)"
rpc "$JOB_FAIL" "$TOKEN_FAIL" fail '{"message":"fixture failure"}'
assert_sql "failed:AUDIT_PROCESSING_FAILED:true:true:true" "select status || ':' || error_code || ':' || (claim_token is null)::text || ':' || (lease_expires_at is null)::text || ':' || (worker_id is null)::text from public.audit_jobs where id='$JOB_FAIL'"

echo "Regression 7/12: stale tokens, expired leases, and invalid payloads are rejected without partial writes"
seed_job "$JOB_STALE"
TOKEN_STALE="$(claim_job "$JOB_STALE" ci-stale-worker)"
if rpc "$JOB_STALE" "99999999-9999-4999-8999-999999999999" processing_started '{}' >/tmp/worker-stale-token.txt 2>&1; then
  echo "FAIL: mismatched token unexpectedly succeeded"; exit 1
fi
grep -q "AUDIT_LEASE_LOST" /tmp/worker-stale-token.txt
seed_job "$JOB_EXPIRED"
TOKEN_EXPIRED="$(claim_job "$JOB_EXPIRED" ci-expired-worker)"
psql "$DB" -v ON_ERROR_STOP=1 -c "update public.audit_jobs set lease_expires_at=clock_timestamp()-interval '5 seconds' where id='$JOB_EXPIRED'"
if rpc "$JOB_EXPIRED" "$TOKEN_EXPIRED" processing_started '{}' >/tmp/worker-expired-lease.txt 2>&1; then
  echo "FAIL: expired lease unexpectedly succeeded"; exit 1
fi
grep -q "AUDIT_LEASE_LOST" /tmp/worker-expired-lease.txt
psql "$DB" -v ON_ERROR_STOP=1 -c "update public.audit_jobs set status='failed',claim_token=null,lease_expires_at=null,worker_id=null where id='$JOB_EXPIRED'"
seed_job "$JOB_ROLLBACK"
TOKEN_ROLLBACK="$(claim_job "$JOB_ROLLBACK" ci-rollback-worker)"
BEFORE_EVENTS="$(psql "$DB" -At -c "select count(*) from public.audit_events where audit_job_id='$JOB_ROLLBACK'")"
if rpc "$JOB_ROLLBACK" "$TOKEN_ROLLBACK" recognition '{"matched":true,"releaseDate":"not-a-date"}' >/tmp/worker-rollback.txt 2>&1; then
  echo "FAIL: invalid date unexpectedly succeeded"; exit 1
fi
AFTER_EVENTS="$(psql "$DB" -At -c "select count(*) from public.audit_events where audit_job_id='$JOB_ROLLBACK'")"
test "$BEFORE_EVENTS" = "$AFTER_EVENTS"
assert_sql "0" "select count(*) from public.recognition_results where audit_job_id='$JOB_ROLLBACK'"
echo "PASS: stale/expired fencing and transaction rollback"

echo "Regression 8/12: heartbeat/completion race leaves terminal job unfenced"
seed_job "$JOB_RACE"
TOKEN_RACE="$(claim_job "$JOB_RACE" ci-race-worker)"
psql "$DB" -v ON_ERROR_STOP=1 -c "set role service_role; select public.renew_audit_job_lease('$JOB_RACE','$TOKEN_RACE',180)" >/tmp/worker-heartbeat.txt 2>&1 &
HEARTBEAT_PID=$!
rpc "$JOB_RACE" "$TOKEN_RACE" complete '{}' >/tmp/worker-complete.txt 2>&1 &
COMPLETE_PID=$!
wait "$COMPLETE_PID"
if ! wait "$HEARTBEAT_PID"; then grep -q "AUDIT_LEASE_LOST" /tmp/worker-heartbeat.txt; fi
assert_sql "completed:true:true:true" "select status || ':' || (claim_token is null)::text || ':' || (lease_expires_at is null)::text || ':' || (worker_id is null)::text from public.audit_jobs where id='$JOB_RACE'"

echo "Regression 9/12: report reconciliation waits for in-flight commit or rollback"
JOB_REPORT_COMMIT="77777777-7777-4777-8777-777777777777"
seed_job "$JOB_REPORT_COMMIT"
TOKEN_REPORT_COMMIT="$(claim_job "$JOB_REPORT_COMMIT" ci-report-commit-worker)"
test -n "$TOKEN_REPORT_COMMIT"
(
  PGAPPNAME=report-persist-commit-writer psql "$DB" -v ON_ERROR_STOP=1 <<SQL >/tmp/report-persist-commit.txt
begin;
select id from public.audit_jobs where id='$JOB_REPORT_COMMIT' for update;
insert into public.audit_reports(audit_job_id,tier,version,access_status,storage_path,sha256,content_type)
values ('$JOB_REPORT_COMMIT','sample',1,'available','ci/report-commit.pdf','commit-hash','application/pdf');
select pg_sleep(2);
commit;
SQL
) &
REPORT_COMMIT_PID=$!
for _ in $(seq 1 50); do
  COMMIT_WRITER_ACTIVE="$(psql "$DB" -qAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_stat_activity where application_name='report-persist-commit-writer' and query like '%pg_sleep(2)%' and state='active'")"
  [ "$COMMIT_WRITER_ACTIVE" = "1" ] && break
  sleep 0.1
done
test "$COMMIT_WRITER_ACTIVE" = "1"
COMMIT_RECONCILED="$(psql "$DB" -qAt -v ON_ERROR_STOP=1 -c "set role service_role; select public.reconcile_audit_report_reference('$JOB_REPORT_COMMIT','sample','ci/report-commit.pdf','commit-hash')")"
wait "$REPORT_COMMIT_PID"
test "$COMMIT_RECONCILED" = "t"

JOB_REPORT_ROLLBACK="88888888-8888-4888-8888-888888888888"
seed_job "$JOB_REPORT_ROLLBACK"
TOKEN_REPORT_ROLLBACK="$(claim_job "$JOB_REPORT_ROLLBACK" ci-report-rollback-worker)"
test -n "$TOKEN_REPORT_ROLLBACK"
(
  PGAPPNAME=report-persist-rollback-writer psql "$DB" -v ON_ERROR_STOP=1 <<SQL >/tmp/report-persist-rollback.txt
begin;
select id from public.audit_jobs where id='$JOB_REPORT_ROLLBACK' for update;
insert into public.audit_reports(audit_job_id,tier,version,access_status,storage_path,sha256,content_type)
values ('$JOB_REPORT_ROLLBACK','sample',1,'available','ci/report-rollback.pdf','rollback-hash','application/pdf');
select pg_sleep(2);
rollback;
SQL
) &
REPORT_ROLLBACK_PID=$!
for _ in $(seq 1 50); do
  ROLLBACK_WRITER_ACTIVE="$(psql "$DB" -qAt -v ON_ERROR_STOP=1 -c "select count(*) from pg_stat_activity where application_name='report-persist-rollback-writer' and query like '%pg_sleep(2)%' and state='active'")"
  [ "$ROLLBACK_WRITER_ACTIVE" = "1" ] && break
  sleep 0.1
done
test "$ROLLBACK_WRITER_ACTIVE" = "1"
ROLLBACK_RECONCILED="$(psql "$DB" -qAt -v ON_ERROR_STOP=1 -c "set role service_role; select public.reconcile_audit_report_reference('$JOB_REPORT_ROLLBACK','sample','ci/report-rollback.pdf','rollback-hash')")"
wait "$REPORT_ROLLBACK_PID"
test "$ROLLBACK_RECONCILED" = "f"
echo "PASS: reconciliation observes committed rows and rejects rolled-back rows after acquiring the job lock"


echo "Regression 10/12: combined jobs are not claimable until both source uploads are finalized"
JOB_COMBINED_AUDIO_PENDING="99999999-9999-4999-8999-999999999991"
JOB_COMBINED_DSP_PENDING="99999999-9999-4999-8999-999999999992"
JOB_COMBINED_METADATA_LINK="99999999-9999-4999-8999-999999999993"
JOB_COMBINED_EVENT_LINK="99999999-9999-4999-8999-999999999994"
psql "$DB" -v ON_ERROR_STOP=1 -c "insert into public.audit_jobs(id,source_type,catalog_url,status) values ('$JOB_COMBINED_AUDIO_PENDING','combined','https://open.spotify.com/track/combined-audio','queued')"
AUDIO_PENDING_TOKEN="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.claim_next_audit_job('ci-combined-audio-pending',180) where id='$JOB_COMBINED_AUDIO_PENDING'")"
test -z "$AUDIO_PENDING_TOKEN"
psql "$DB" -v ON_ERROR_STOP=1 -c "update public.audit_jobs set source_audio_path='ci/combined-master.wav',mime_type='audio/wav' where id='$JOB_COMBINED_AUDIO_PENDING'"
AUDIO_READY_TOKEN="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.claim_next_audit_job('ci-combined-audio-ready',180) where id='$JOB_COMBINED_AUDIO_PENDING'")"
test -n "$AUDIO_READY_TOKEN"
psql "$DB" -v ON_ERROR_STOP=1 -c "insert into public.audit_jobs(id,source_type,source_audio_path,mime_type,status) values ('$JOB_COMBINED_DSP_PENDING','combined','ci/combined-dsp-master.wav','audio/wav','queued')"
DSP_PENDING_TOKEN="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.claim_next_audit_job('ci-combined-dsp-pending',180) where id='$JOB_COMBINED_DSP_PENDING'")"
test -z "$DSP_PENDING_TOKEN"
psql "$DB" -v ON_ERROR_STOP=1 -c "update public.audit_jobs set catalog_url='https://open.spotify.com/track/combined-dsp' where id='$JOB_COMBINED_DSP_PENDING'"
DSP_READY_TOKEN="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.claim_next_audit_job('ci-combined-dsp-ready',180) where id='$JOB_COMBINED_DSP_PENDING'")"
test -n "$DSP_READY_TOKEN"
echo "PASS: neither partially finalized combined job was claimable; both became claimable after both inputs existed"

echo "Regression 11/12: combined jobs can claim a DSP link stored in catalog_metadata.submittedLinks"
psql "$DB" -v ON_ERROR_STOP=1 -c "insert into public.audit_jobs(id,source_type,source_audio_path,mime_type,catalog_metadata,status) values ('$JOB_COMBINED_METADATA_LINK','combined','ci/combined-metadata-master.wav','audio/wav','{\"submittedLinks\":[\"https://music.apple.com/ng/album/fixture/123?i=456\"]}'::jsonb,'queued')"
METADATA_LINK_TOKEN="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.claim_next_audit_job('ci-combined-metadata-link',180) where id='$JOB_COMBINED_METADATA_LINK'")"
test -n "$METADATA_LINK_TOKEN"
echo "PASS: JSONB submitted DSP link satisfies combined-source claim readiness"

echo "Regression 12/12: combined jobs can claim a DSP link recorded in catalog_links_submitted event"
psql "$DB" -v ON_ERROR_STOP=1 -c "insert into public.audit_jobs(id,source_type,source_audio_path,mime_type,status) values ('$JOB_COMBINED_EVENT_LINK','combined','ci/combined-event-master.wav','audio/wav','queued')"
psql "$DB" -v ON_ERROR_STOP=1 -c "insert into public.audit_events(audit_job_id,event_type,status,payload) values ('$JOB_COMBINED_EVENT_LINK','catalog_links_submitted','submitted','{\"submittedLinks\":[\"https://music.apple.com/ng/album/fixture/123?i=456\"]}'::jsonb)"
EVENT_LINK_TOKEN="$(psql "$DB" -At -v ON_ERROR_STOP=1 -c "select claim_token from public.claim_next_audit_job('ci-combined-event-link',180) where id='$JOB_COMBINED_EVENT_LINK'")"
test -n "$EVENT_LINK_TOKEN"
echo "PASS: catalog_links_submitted event satisfies combined-source claim readiness"

echo "All full-schema PostgreSQL 17 worker-fencing and report-persistence regressions passed."
