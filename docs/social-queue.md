# Kafadengi social queue

- Only the dedicated Buffer organization with the verified @kafadengiapp X and TikTok channels is eligible. Never read or modify another brand's account.
- X daily at 19:30 Turkey time; TikTok on Monday, Wednesday and Friday at 20:00 Turkey time. The workflow fills up to seven upcoming calendar days, never exceeds ten active queued items per channel, and checks for existing dates, story links and equivalent captions before writing.
- Only already published editorial dilemmas from the public catalog, verified by the exact canonical public URL, are used. No account, vote, private data, or user-submitted stories are used.
- Silent 15-second original branded vertical videos: H.264/AAC, 720x1280, three stages. No third-party music or stock license required. TikTok own-business promotion and AI-assisted content disclosures are enabled.
- The existing BUFFER_API_KEY must have applicable post and asset write scopes. It is passed only to Buffer's two official endpoints, only on trusted main; PR jobs are synthetic, without secrets. Do not print or export the key.
- The free Buffer queue is the source of truth. The workflow never deletes existing posts, resumes a paused channel, forces a failed publication, overrides manually scheduled posts, or pays for an upgrade. Mutation errors are not retried blindly.
- A successful CREATED output means Buffer accepted the post, while RECEIPT and the subsequent post readback confirm scheduled status. A later sent status is the proof of actual publication; scheduled is not sent.
- Manual preview: Actions → Kafadengi social queue (X + TikTok) → Run workflow (main) → preview. Manual schedule uses the same guardrails. Disable the workflow to stop future refills; existing already-scheduled posts remain in Buffer.
- If the TikTok upload returns 403, inspect the existing key scopes and obtain narrowly scoped replacement authorization before retrying; no account secrets should be put in the repository.
