# Consolidated manual handoff (do not execute until release review)

- Configure verified Resend sender, RESEND_API_KEY, AUTH_EMAIL_FROM and AUTH_EMAIL_ORIGIN in the intended deployment environment; verify real registration/reset email delivery with dedicated test accounts.
- Confirm NEXTAUTH_SECRET is a stable random secret of at least 32 characters in each environment. Never expose it in chat or source.
- Existing unsigned guest cookies cannot safely establish ownership: retain their database rows; do not silently claim or merge them. Before release, approve the legacy guest recovery policy and communicate the session transition. Existing registered users can sign in to recover their account identity.
- Approve isolated staging database, migration rehearsal, preview configuration and final production deployment after all phases.
- No real payment tests until a sandbox or dedicated approved test flow exists.

- Confirm ADMIN_SECRET and PAYMENT_WEBHOOK_SECRET are at least 32 random characters; update the SMS relay secret in lockstep if needed. Verify Vercel trusted IP headers; non-Vercel production may opt into TRUST_PROXY_HEADERS only behind an ingress that overwrites those headers.
