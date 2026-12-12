-- Applied to production on 2026-12-12. No other tables affected.
create extension if not exists pg_cron;
select cron.schedule('kafadengi-expired-groups-v1','15 * * * *',$job$
delete from kafa_group_private.groups
where expires_at<=now()
and id in (
 select id from kafa_group_private.groups
 where expires_at<=now()
 order by expires_at limit 1000 for update skip locked
);
$job$);
-- Verify job status, not personal data:
-- select jobname,schedule,active from cron.job where jobname='kafadengi-expired-groups-v1';
-- select status,start_time,end_time from cron.job_run_details where jobid=(select jobid from cron.job where jobname='kafadengi-expired-groups-v1') order by start_time desc limit 5;
