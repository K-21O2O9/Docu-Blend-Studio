-- The hourly expiry webhook was timing out at pg_net's 5-second default.
-- Keep the same job, schedule, URL and Vault-backed token; only increase its
-- HTTP request timeout so the Edge Function can complete its B2 health check
-- and bounded cleanup batch.
DO $migration$
DECLARE
  v_job_id bigint;
  v_command text;
BEGIN
  SELECT jobid, command
    INTO v_job_id, v_command
  FROM cron.job
  WHERE jobname = 'studio-expire-files'
  ORDER BY jobid
  LIMIT 1;

  IF v_job_id IS NULL THEN
    RAISE EXCEPTION 'The studio-expire-files cron job was not found; refusing to create a duplicate.';
  END IF;

  IF position('timeout_milliseconds := 120000' in v_command) = 0 THEN
    IF position('body := ''{}''::jsonb' in v_command) = 0 THEN
      RAISE EXCEPTION 'The existing studio-expire-files command did not match the expected body clause; no change was made.';
    END IF;

    v_command := replace(
      v_command,
      'body := ''{}''::jsonb',
      E'body := ''{}''::jsonb,\n      timeout_milliseconds := 120000'
    );
    PERFORM cron.alter_job(job_id => v_job_id, command => v_command);
  END IF;
END
$migration$;
