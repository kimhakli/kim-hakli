-- Applied to Kafadengi production on 2026-12-14; no data modifications.
-- The current app uses public.secure_votes and public.vote_totals().
-- Legacy clients that use public.votes must migrate; do not restore broad grants.
revoke all privileges on table public.votes from anon, authenticated, public;

-- Verify without selecting user records.
select role_name, has_table_privilege(role_name,'public.votes','SELECT') as legacy_select,
       has_table_privilege(role_name,'public.votes','INSERT') as legacy_insert,
       has_table_privilege(role_name,'public.votes','UPDATE') as legacy_update,
       has_any_column_privilege(role_name,'public.votes','SELECT') as legacy_column_select,
       has_table_privilege(role_name,'public.secure_votes','SELECT') as secure_select,
       has_column_privilege(role_name,'public.privacy_requests','request_kind','INSERT') as privacy_insert,
       has_function_privilege(role_name,'public.vote_totals()','EXECUTE') as totals_execute
from (values ('anon'),('authenticated')) r(role_name);
