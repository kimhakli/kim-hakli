# Google indexing remediation — review candidate, not deployed

## Findings (Search Console, 17 December)
- The two noindex examples are `/grup` and `/grup.html`. Keep the group page's deliberate noindex and no-referrer directives, and keep it out of the sitemap. Noindex is not an access-control boundary; the existing Supabase authorization remains unchanged.
- Google reported 80 alternate-canonical paths, 15 redirects and 3 crawled-but-unindexed paths; the archived report contained malformed nested paths. For example `/37/ikilem/63/ikilem/65/` displayed the homepage with further relative links.
- The old generated public dilemma pages immediately navigated to the homepage. The submitted sitemap was processed, but its latest coverage report showed only one submitted URL indexed; discovery does not guarantee indexing.

## Candidate scope
- Publish a top-level branded, noindex, no-referrer `404.html` in Cloudflare Pages output. Unmatched paths must no longer fall back to the app. See [Cloudflare route matching](https://developers.cloudflare.com/pages/configuration/serving-pages/) for its documented behavior.
- Normalize root HTML navigation and asset URLs in the **Cloudflare build**, and align privacy/contact canonical links with the extensionless public paths. Keep existing aliases working and exclude group, admin, arbitrary paths and future dilemma previews from the sitemap.
- Keep each published dilemma's existing public static title, story, choices and social preview on its own URL. A visible “İkilemi cevapla” link opens the existing app for the correct dilemma. This is one additional tap for people following a shared dilemma URL; it avoids an unconditional search-indexing redirect.
- Preserve only the existing allowlisted campaign tags; remove unexpected query data and fragments from the landing URL with history replacement rather than navigating. Do not pass them to the application or add analytics. The public CTA also works without JavaScript.
- The checked-in legacy GitHub Pages story preview files and generator remain compatible with old project-subpath hosting; the Cloudflare build is the scope of this remediation. No changes to voting, matching, group authorization, account/recovery, editorial catalog, databases, main branch or production settings.

## Verification (candidate)
```sh
for test in tests/*.test.cjs; do node "$test" || exit 1; done
node scripts/test-beta.mjs
node scripts/build-pages.cjs
node tests/release-check.cjs
node tests/seo-browser.cjs
node tests/browser-journeys.cjs
node tests/browser-ui.cjs
```

The local HTTP test exercises the actual build using a small **model** of Cloudflare's documented static route matching (not an edge deployment). Browser tests use the existing synthetic Supabase client and block all non-local network requests. Chromium/WebKit binaries and axe-core are required for the corresponding existing tests; if unavailable, do not claim browser verification.

## Release gate — separate explicit approval
1. Before deployment, run the browser suites against the candidate, including invitation and recovery regression. Require clean main/branch comparison and no production settings changes.
2. After separately approved deployment, request real HTTP status and canonical/meta/header checks for root, canonical and old alias for privacy/contact, both group variants, known invalid nested paths, a missing asset and a representative sample of all published dilemma URLs. Assert actual 404 for wrong paths and no global noindex.
3. Check real mobile share flow (WhatsApp/in-app browser), invitation hash, password recovery, and verify sitemap has unique canonical-only URLs. Keep the group and admin excluded. Review the deployment diff and roll back if any navigation or auth regression.
4. With separate approval, use Google URL Inspection and optionally request indexing on a representative set of public pages. Do not validate the intentional group noindex as a defect. Monitor canonical/redirect and indexed-page reports after recrawl; no guarantee of ranking or indexing.

Local result (17 December): all nine offline suites, the beta suite and release checks passed. The build included 92 published stories and 95 sitemap URLs; all 95 returned 200 and 32 malformed/private/missing/future paths returned 404 in the local model. The new Chromium test was attempted but could not launch because the installed Playwright package had no browser binary. The browser regression/release gate is pending; no production verification was claimed.

No CI run, deploy, Search Console validation or request was initiated by the local tests.
