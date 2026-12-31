# Tasally release handoff

Use the exact commit on `master` for the staging preview. In Vercel, review **Settings → Git** and the deployment status first. If `master` already creates a production deployment, check which commit is currently serving traffic. Record a known-good deployment you can restore.

## 1. Reconcile the database and rehearse in staging

- In Neon, record a restore point and create a restricted staging branch. Use sanitized fixtures for guest, free, premium, and admin journeys. Give staging its own database connection. Vercel reads `DATABASE_URL_POOLED` or `DATABASE_URL`.
- Compare the production Drizzle ledger, tables, columns, constraints, and indexes with the [repository migration journal](../drizzle/meta/_journal.json). Reconcile migrations previously applied outside Drizzle, especially `0005`, `0008`, and `0009`, and verify which of `0010`–`0016` are already present. See [migration history notes](recovery/DATABASE_MIGRATIONS.md). Rehearse any pending migration and a restore on the staging branch first.
- Record historical timestamp timezone semantics and check for orphaned global leaderboard rows before adding foreign keys or converting timestamps. The existing migration history requires reconciliation before regenerating Drizzle snapshots. Treat `scripts/bootstrap-test-db.mjs` as disposable test infrastructure.
- Smoke-test registration, login, a daily result, a group result, a premium payment fixture, and account deletion using disposable staging accounts. Check for leftover linked guest rows and inspect migration errors before scheduling production changes.

## 2. Configure Vercel and Resend

- Set `NEXTAUTH_URL`, `AUTH_EMAIL_ORIGIN`, `SITE_URL`, and `NEXT_PUBLIC_SITE_URL` to the HTTPS origin for the target environment. Set each environment's `NEXTAUTH_SECRET` to a stable random secret of at least 32 characters. Preserve the existing production secret when deploying so valid session and signed guest cookies survive.
- In Resend, verify the sender domain and set `RESEND_API_KEY` and `AUTH_EMAIL_FROM` in Vercel. Use an inbox you control to register, open the verification link, set a password, and sign in. Request a reset, set a new password, and confirm expired or reused links fail. Verify links return to the expected host.
- If Google sign-in is offered, add the environment's HTTPS callback URL to the matching Google OAuth client and test it with a dedicated account. Set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and a random `ADMIN_SECRET` of at least 32 characters. Verify sign-in, logout, lockout, and session revocation. Validate trusted IP headers through the deployed ingress.
- Try a returning signed guest on the preview. Confirm the display name, results, and groups survive when the browser receives `tasally_identity_id`. Decide how support should handle older unsigned guest cookies. Those cookies cannot prove ownership. Keep their database rows and require separate ownership verification before any manual recovery.

## 3. Verify the actual checkout

- The current Premium page offers Vodafone Cash and InstaPay. Use a staging relay or approved test flow. Set server-only `PHONE_NUMBER`, `PAYMENT_WEBHOOK_SECRET` with at least 32 random characters, and `PAYMENT_ALLOWED_SENDERS` where needed. Set the same staging key on the test relay and direct it to `/api/webhooks/payment` on the staging host. See [relay setup](commercial-launch.md).
- Check a matched payment, wrong amount, rejected sender, invalid key, duplicate notification, and expired order. Verify that one valid notification grants 30 days of access and that a free account stays gated. Open Strands, Spelling Bee, and Mini Crossword with the paid fixture.
- Paymob is retained in the backend. Run its sandbox steps in the launch guide if you decide to restore that checkout option. Use the staging database for provider tests.

## 4. Resolve open findings and approve the release

- **Waffle SEC-001:** The browser no longer persists the solution in the game-save record. Offline daily play still receives the answer in its puzzle data. If ranked play must keep answers on the server, approve an online-only ranked round with offline practice. Full audit case SEC-001b remains open until the client payload changes.
- **Backend follow-up:** Verify the DATA-002/003/004 database work after reconciliation. Review DATA-007 legacy guest-row cleanup against production-shaped fixtures. Review SEC-014 per-device signed relay requests with the phone owner and SEC-015 browser origin enforcement before changing deployed integrations.
- **Engineering follow-up:** Daily result errors use the shared failure format where compatible. The duplicate-result response retains its existing message for cached offline clients. Legacy routes and remaining React pages still need a wider API migration and incremental TypeScript conversion.
- **Original audit:** Obtain the original 251-case inventory and record a result for each case in staging. The repository contains the adapted regression suite.
- In Vercel Preview, open the home page, game pages, Arabic entry pages, and `/api/health`. Run the journeys as guest, free, premium, and admin. Test PWA installation, update, offline reload, and result replay after reconnect. On actual devices, check iOS Safari with VoiceOver and Android Chrome with TalkBack. Include desktop Firefox, keyboard navigation, focus return, and announcements.
- Review the GitHub Actions run for the exact release SHA. Before production promotion, review the Waffle decision, staging evidence, restore rehearsal, and monitoring for email, payment callbacks, identity claims, and ranked result failures. For rollback, restore the known-good Vercel deployment and confirm it can use the current schema. Handle database recovery through the rehearsed Neon restore procedure if needed.
