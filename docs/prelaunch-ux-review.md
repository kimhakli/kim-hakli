# Prelaunch UX review — 2026-12-12
Source-level review of homepage, cards, friend/group flows, navigation, privacy and build allowlist. Live site inaccessible to web tool. No device or independent human test; no WCAG conformance claim.

## Fixed
- Concise first-screen promise and visible guest/privacy note; reduced duplicate progress/labels.
- Clear WhatsApp link vs image sharing; values and peer off by default; retry and continue actions; disable image sharing until PNG ready.
- Friend flow: enabled route to remaining questions; retry; result card before details.
- Group: personal score list, full matrix on demand, edit details without discarding answers, clear stale results.
- Accessibility: pressed semantics, focus target, bottom safe area, reduced motion.
- Ignore delayed vote responses when session owner changes.

## Outstanding release gates
- Verify actual deployment. Real iOS Safari, Android Chrome and WhatsApp in-app browser smoke tests: first 4 answers, reload, image sharing/download, 10-answer invite, 3-person group, back navigation, retry, dark theme, screen reader.
- Privacy notice lacks controller identity, legal bases, specific retention and international transfer conditions. Complete with owner-approved details before public launch. Confirm age eligibility, data rights operations and regular group expiry cleanup. Ads remain off.
- Verify live invitation permissions and deletion using isolated accounts; no real user votes created in this review.
- Pilot with 5–10 consenting adults; no claim of virality.

References: https://www.w3.org/TR/WCAG22/ and https://www.nngroup.com/articles/progressive-disclosure/.
