-- The 404 log is no longer kept: every unknown URL hit by a reader or a bot was a D1 write.
DROP TABLE IF EXISTS not_found_log;

-- build_jobs is now also a queue: content changes insert status 'queued' and the CMS cron (every 5 minutes) starts
-- one build for all of them. The cron looks for queued rows and for the daily ad-schedule reason on every tick,
-- so both lookups get an index instead of scanning the whole (ever-growing) table 288 times a day.
CREATE INDEX IF NOT EXISTS idx_build_jobs_status ON build_jobs(status);
CREATE INDEX IF NOT EXISTS idx_build_jobs_reason ON build_jobs(reason);
