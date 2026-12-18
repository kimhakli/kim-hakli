# Kafadengi — agent instructions

Product: Turkish mobile-first dilemmas, quick voting, Pusula cards, friend and group comparisons. Preserve approved Editorial Pop visuals, A/B presentation, existing history, scoring, theme, natural copy, and discoverable share/continue actions. No unnecessary redesign or new tracking.

Single delivery queue: [issue #7](https://github.com/kimhakli/kim-hakli/issues/7), latest evidence first. Main is the production source; use isolated candidate branches, confirm current live SHA separately, and avoid touching unrelated open PRs.

## Non-negotiable product gates
- Preserve stable story IDs, historical versions, votes, traits and Istanbul publication dates. Follow `QUESTION-PUBLISHING.md`; never bypass publication checks or RLS. No database resets or edits to real user votes.
- Keep account/group privacy, scoped authorization, invite expiry/revocation, optional analytics off by default, and intentional private-route noindex/no-referrer. Keep secrets and private paths out of build and social content. Verify public canonical URLs and 404s.
- Keep `docs/beta-regression.md`, `docs/beta-pilot.md`, `docs/auth-emails/README.md`, security/authorization notes in `docs/development/`, and the editorial/social standards. Treat historical release states/schedules as snapshots; owner-approved current changes and tracker evidence govern. Preserve existing X/TikTok queue and scheduled publication guards; no unapproved external posts or account changes.
- Run existing offline suites, build/release checks and relevant browser journeys (Chromium/WebKit, 320/390px and both themes). Verify real device sharing, email and deletion separately from synthetic fixtures; never claim current live readiness from an older commit.

## Work contract
- Read the latest tracker and its evidence comments, relevant branch HEAD, changed files and existing tests before editing. Prefer the highest actionable P0, then P1; take one outcome at a time. Keep scope small and avoid new features until release blockers are resolved.
- Define the outcome, constraints, observable acceptance checks and evidence before implementation. Choose the simplest safe implementation; challenge assumptions and investigate causes instead of blindly agreeing or repeating a failed approach.
- Continue independently on reversible, in-scope work. If blocked, try a safe alternative or finish independent work; identify the precise remaining dependency. Never substitute a different deliverable or relax a gate without approval.
- No Codex agent, new spending, paid API/model calls, new paid resources or unverified hosted CI/build usage. Use existing offline tests where possible; stop if required quota or authorization cannot be verified. No production merge, deployment, DNS/auth/storage/database mutation, publication or provider configuration change without explicit scoped approval; existing separately authorized scheduled operations retain their existing rules.
- Protect secrets, private data, historical records, existing behavior and accessibility. Use only fictional fixtures in offline/QA environments; real-account tests require a specifically authorized disposable account and safe cleanup.
- Run pertinent existing tests plus a regression for any fix. Inspect actual UI/screenshots for visual changes. Record exact candidate SHA, commands/run IDs, pass/fail counts, environment, limitations, and rollback; distinguish synthetic, browser, provider and deployed evidence. Never report missing checks as passed. No test or safety threshold reductions to obtain green.
- Finish by updating the same tracker with evidence, remaining blocker and next highest actionable item. Keep progress updates useful, not repetitive. Stop when the stated acceptance checks pass or the remaining independent work is blocked.

Reference: [OpenAI GPT-6.3 prompting guidance](https://developers.openai.com/api/docs/guides/latest-model#prompting-best-practices). These instructions are model-independent and do not change application model/API settings.
