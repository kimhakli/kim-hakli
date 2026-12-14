# Production authorization and expiry verification — 2026-12-14

Baseline: 6bb29ba deployment successful; previous full browser audit and regression at 290da34 passed.

## Production checks
- Five latest scheduled group cleanup runs (15:15–19:15 UTC) succeeded, each DELETE 0. Hourly job at minute 15 is active. A separate isolated fixture confirmed expired group deletion cascades to members and leaves a valid group intact; no real expired rows were deleted for testing.
- The first database regression used four synthetic identities inside a rolled-back subtransaction. It checked own and cross-account privacy reads, own and cross-account vote reads/updates, identity-spoofed inserts, completed invitation owner/recipient/outsider access, non-owner revoke denial, expired invitation/group denial, group member result vs outsider join-only response, outsider list/leave isolation, non-admin dashboard denial and expiry cascade. All assertions passed.
- The attached manual SQL regression exercises the actual v2 invitation RPCs with three more synthetic identities: nine-answer creation and finish gates, owner self-completion denial, aggregate 8/10 completion, repeat denial, recipient revoke denial, outsider result/history denial, owner result and revoke. All assertions passed. Both tests rolled back their fixtures; independent marker lookup confirmed zero synthetic accounts. SQL role simulation does not test real Auth tokens or mobile sessions.
- Security advisors: no ERROR findings reported; 25 no-policy INFO findings are consistent with intentionally inaccessible relations, not a reason to add broad policies. Public aggregate vote_totals is intentional; authenticated invite/admin endpoints require function-level authorization. Cron tables have SELECT grants but neither client role has USAGE on cron schema. Guest account policies are intentional with ownership predicates.
- Leaked password protection is disabled. Supabase docs specify Pro or higher: https://supabase.com/docs/guides/auth/password-security . Plan entitlement was not exposed by the connected project metadata; no upgrade or auth settings change made. Existing account UI already handles weak_password errors.
- Remaining gates: verify end-to-end real Auth session handling (including verified non-admin, recovery and deletion), owner-approved privacy notice, physical mobile/WhatsApp sharing tests, controlled consenting-adult pilot. Keep ads off.

No application code, story content, existing user rows or production grants changed in this review.
