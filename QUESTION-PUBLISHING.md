# Question publication gate

Incident, 12 December 2026: the site served questions 97–101, but production question_versions stopped at 96. The BEFORE INSERT/UPDATE publication trigger returned "Question not published"; both swipe and tap appeared broken because they share the same save path. Five exact missing versions were registered and all 101 website question IDs and content were compared against the latest database versions.

## Required release procedure (including scheduled editorial work)

1. Read the current main-branch index.html. Extract the complete cases array and voteTraits mapping. Never reuse a story ID for different content.
2. Before publishing any changed index.html, compare every proposed question with the latest production kafadengi_private.question_versions row. Insert missing questions as version 1 with exact case JSON and choice_traits [A trait, B trait, "critical", "nuance"]. For an intentional content revision, preserve historical versions and use an explicitly reviewed new version; do not overwrite existing rows. Do not disable the trigger or relax RLS.
3. Verify the new IDs and contents, all four traits, and the publication date predicate below. The live application must not be deployed if any currently published question fails this check. Future-dated questions should remain ineligible until their intended Istanbul publication date.
4. Commit/publish the website only after the database check passes. Verify the live deployment when possible and repeat the ID/content comparison. Report failures explicitly; do not claim a successful release when the database step is unavailable.

Read-only verification (use a privileged maintenance connection, not a public client):
```sql
select distinct on (story_id)
  story_id, version, content, choice_traits,
  content->>'publishedAt' <=
    to_char(now() at time zone 'Europe/Istanbul','YYYY-MM-DD') as can_vote
from kafadengi_private.question_versions
order by story_id, version desc;
```

Compare the results against the entire proposed cases array and voteTraits. No missing IDs or content mismatches are acceptable. Check actual frontend vote saving with a dedicated test account and a physical iPhone/Safari when available. Simulated gestures alone cannot establish that production vote persistence works.

If a vote fails, check production Postgres logs for "Question not published", then the specific question version. Do not repeatedly rewrite gesture handling before distinguishing touch dispatch from a server rejection. Do not create or modify real user votes to test publication.
