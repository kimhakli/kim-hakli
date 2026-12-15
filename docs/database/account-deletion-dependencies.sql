-- Read-only companion to account-deletion-regression.sql.
-- Run after schema changes. Changes to this list require a data-retention review.
-- Covers application foreign keys to auth.users and the two shared-data paths
-- through groups and discovery interests. Does not exercise Auth or read user rows.
do $test$
declare
    differences jsonb;
begin
    with expected(source_table, source_columns, target_table, target_columns, delete_action) as (
        values
            ('kafa_group_private.groups', 'owner_id', 'auth.users', 'id', 'c'),
            ('kafa_group_private.members', 'user_id', 'auth.users', 'id', 'c'),
            ('kafa_group_private.members', 'group_id', 'kafa_group_private.groups', 'id', 'c'),
            ('kafadengi_private.admin_accounts', 'user_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.admin_review_audit', 'admin_id', 'auth.users', 'id', 'n'),
            ('kafadengi_private.beta_feedback', 'user_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_blocks', 'blocked', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_blocks', 'blocker', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_daily_answers', 'recipient, sender', 'kafadengi_private.discovery_interests', 'sender, recipient', 'c'),
            ('kafadengi_private.discovery_daily_answers', 'sender, recipient', 'kafadengi_private.discovery_interests', 'sender, recipient', 'c'),
            ('kafadengi_private.discovery_greetings', 'recipient, sender', 'kafadengi_private.discovery_interests', 'sender, recipient', 'c'),
            ('kafadengi_private.discovery_greetings', 'sender, recipient', 'kafadengi_private.discovery_interests', 'sender, recipient', 'c'),
            ('kafadengi_private.discovery_interests', 'recipient', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_interests', 'sender', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_notification_reads', 'user_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_profiles', 'user_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_reports', 'reported', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_reports', 'reporter', 'auth.users', 'id', 'c'),
            ('kafadengi_private.discovery_suspensions', 'user_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.portrait_history', 'voter_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.region_profiles', 'user_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.story_submissions', 'author_id', 'auth.users', 'id', 'c'),
            ('kafadengi_private.vote_history', 'voter_id', 'auth.users', 'id', 'c'),
            ('public.kafa_invites', 'owner_id', 'auth.users', 'id', 'c'),
            ('public.kafa_invites', 'recipient_id', 'auth.users', 'id', 'c'),
            ('public.optional_usage_days', 'user_id', 'auth.users', 'id', 'c'),
            ('public.privacy_requests', 'user_id', 'auth.users', 'id', 'c'),
            ('public.secure_votes', 'voter_id', 'auth.users', 'id', 'c')
    ),
    observed(source_table, source_columns, target_table, target_columns, delete_action) as (
        select format('%I.%I', source_schema.nspname, source.relname),
               source_keys.names,
               format('%I.%I', target_schema.nspname, target.relname),
               target_keys.names,
               case when fk.convalidated then fk.confdeltype::text else 'unvalidated' end
        from pg_catalog.pg_constraint fk
        join pg_catalog.pg_class source on source.oid = fk.conrelid
        join pg_catalog.pg_namespace source_schema on source_schema.oid = source.relnamespace
        join pg_catalog.pg_class target on target.oid = fk.confrelid
        join pg_catalog.pg_namespace target_schema on target_schema.oid = target.relnamespace
        cross join lateral (
            select string_agg(a.attname::text, ', ' order by key.position) as names
            from unnest(fk.conkey) with ordinality as key(attribute_number, position)
            join pg_catalog.pg_attribute a
              on a.attrelid = source.oid and a.attnum = key.attribute_number
        ) source_keys
        cross join lateral (
            select string_agg(a.attname::text, ', ' order by key.position) as names
            from unnest(fk.confkey) with ordinality as key(attribute_number, position)
            join pg_catalog.pg_attribute a
              on a.attrelid = target.oid and a.attnum = key.attribute_number
        ) target_keys
        where fk.contype = 'f'
          and source_schema.nspname in ('public', 'kafadengi_private', 'kafa_group_private')
          and fk.confrelid in (
              'auth.users'::regclass,
              'kafa_group_private.groups'::regclass,
              'kafadengi_private.discovery_interests'::regclass
          )
    ),
    missing as (select * from expected except all select * from observed),
    unexpected as (select * from observed except all select * from expected)
    select jsonb_build_object(
        'missing', (select coalesce(jsonb_agg(to_jsonb(missing)), '[]'::jsonb) from missing),
        'unexpected', (select coalesce(jsonb_agg(to_jsonb(unexpected)), '[]'::jsonb) from unexpected)
    ) into differences;

    if differences->'missing' <> '[]'::jsonb or differences->'unexpected' <> '[]'::jsonb then
        raise exception 'Account deletion dependencies changed: %', differences
            using hint = 'Review the changed foreign key or deletion rule before updating this baseline.';
    end if;
end
$test$;
