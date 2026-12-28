# Tasally Premium launch

## Current checkout: Vodafone Cash and InstaPay

The public `/premium` page currently offers Vodafone Cash and InstaPay only. Premium access lasts 30 days. Each order reserves a unique amount from 32.01 to 32.99 EGP for 30 minutes; the payer must send that exact amount for automatic matching.

Set `PAYMENT_WEBHOOK_SECRET` and `PHONE_NUMBER` as server-only Vercel environment variables. Configure MacroDroid on the phone that receives payment SMS notifications:

- Trigger: **SMS Received**, any number, any content.
- Action: **HTTP Request**, `POST` to `https://YOUR-DOMAIN/api/webhooks/payment`.
- Content type: `application/json`.
- Header: `x-api-key` with the same `PAYMENT_WEBHOOK_SECRET`.
- Body:

  ```json
  {
    "sender": "{sms_number}",
    "rawMessage": "{sms_message}"
  }
  ```

Use MacroDroid's Magic Text picker for the SMS values. Deploy and verify the webhook route before enabling the macro. The receiving phone must remain online for notification forwarding; test with a non-production payment before launch.

## Retained Paymob integration (not currently offered on checkout)

The Paymob backend and its setup notes remain in the repository, but the current `/premium` page does not expose Paymob checkout. Do not treat the Paymob sandbox/live steps below as an active launch path unless the checkout UI is deliberately re-enabled and verified.

## What players buy

Groups, Strands, Spelling Bee and Mini Crossword are included with Premium. Each participant in a private group needs membership. Waffle, Wordle, Connections, Numbers, Trivia and Combinations are free. Visitors can discover the offer on the home page, on a locked feature, or after completing a free game. Archive access is outside the offer.

## Connect Paymob Egypt

1. Enable recurring card payments with Paymob for your Egyptian merchant account. Obtain a 3DS integration for the initial payment and the recurring integration for the plan. Confirm actual settlement terms and fees with Paymob.
2. Create an active EGP plan for **3300 piastres every 30 days** with no trial or finite deduction limit. Configure the initial 3DS charge to cover the first period and verify the first renewal date in the sandbox. Set both the plan webhook and the integration processed callback to **https://YOUR-DOMAIN/api/billing/paymob**. Paymob must be able to reach this public HTTPS endpoint. The app checks plan amount, frequency, webhook URL and active status before issuing a checkout.
3. Put these entries in a private environment file for local development and in the hosting service’s server-side environment settings for deployment. The application reads them at runtime. Use matching sandbox credentials first.

| Setting | Value |
| --- | --- |
| SITE_URL | Public HTTPS origin of this Tasally deployment |
| PAYMOB_API_KEY | Merchant API key for subscription management and transaction inquiry |
| PAYMOB_SECRET_KEY | Intention API secret key |
| PAYMOB_PUBLIC_KEY | Hosted checkout public key |
| PAYMOB_HMAC_SECRET | Merchant callback verification secret |
| PAYMOB_INTEGRATION_ID | Numeric initial 3DS card integration ID |
| PAYMOB_SUBSCRIPTION_PLAN_ID | Numeric ID of the 33 EGP recurring plan |

4. Set the existing PostgreSQL and NextAuth configuration, including DATABASE_URL, NEXTAUTH_SECRET and NEXTAUTH_URL. From the release checkout run `npm ci`, `npm run db:migrate` and `npm run build`. Apply migrations against the intended DB before switching application traffic. On an existing installation originally provisioned with schema push, check its Drizzle migration history before applying historical migrations.
5. On the sandbox deployment, sign in, start checkout, verify 33 EGP on the hosted page, and complete a Paymob test-card purchase. Return to Premium and use **Check payment status** if the callback is delayed. Verify the receipt, access from a second device, first renewal date, declined renewal, cancellation and full refund. Use the original Paymob transaction reference for support and refunds. Issue refunds through the merchant dashboard. The app reconciles the resulting notification.
6. Switch the complete credential set to live mode after merchant approval, commercial content review and successful sandbox settlement checks. Use one controlled purchase and refund to verify the live integration before announcing availability.

The subscription page states the price, renewal interval and cancellation terms in English and Egyptian Arabic. Cancelling switches off future deductions and preserves the paid period. A failed payment grants no new access. A full refund or void reverses the corresponding paid period. A partial refund appears in payment history and preserves access. The application never stores card numbers. Sandbox and live environments should use separate databases.

[Paymob subscription setup](https://developers.paymob.com/paymob-docs/subscription/create-subscription) · [Subscription callbacks](https://developers.paymob.com/paymob-docs/subscription/hmac-calculation-for-subscription-callback) · [Hosted checkout](https://developers.paymob.com/paymob-docs/developers/checkout-experiences/unified-checkout-redirection)

## Content and verification

The checked-in calendar runs from 25 November 2026 through 24 November 2027. Every scheduled daily Trivia set includes a question about Egypt. Numbers has a contextual target, and Combinations uses familiar word fragments from eight settings, including an Aswan felucca, an Egyptian bakery and a Delta textile workshop. Featured boards and clues bring Egyptian content into the other six games. Egypt-specific changes are applied during normal generation by the two Egypt editorial modules in scripts/puzzle-gen.

Use `npm run validate:puzzles` after content changes. It checks all nine games for 365 days, including valid crossword crossings, reachable Numbers targets, Waffle moves, Strands paths and unique quiz questions. Run `npx tsx --test tests/*.test.*` for application tests. To include the provider-fixture integration test, set TASALLY_TEST_DATABASE_URL to a **disposable migrated PostgreSQL database**. Before extending the calendar, playtest the English wording, difficulty, variety and Egyptian references with local players. Technical validation cannot assess how fun a puzzle feels.

Member puzzle pages check access on the server. Only the selected board is sent to the player. Keeping unreleased editorial material confidential also requires a private content source since this Git repository is public.

## Measuring revenue and retention

The admin dashboard shows active paying accounts and the value of payments collected in the last 30 days after recorded refunds on those payments. For support, a member can read their recent Paymob references on the Premium page. To compare checkout outcomes by entry point, run the following read-only query on the reporting database.

```sql
SELECT o.source, count(DISTINCT o.id) AS checkouts,
       count(DISTINCT o.id) FILTER (WHERE p.transaction_id IS NOT NULL AND NOT p.reversed) AS paid_orders
FROM billing_orders o LEFT JOIN billing_payments p ON p.order_id = o.id
WHERE o.created_at >= now() - interval '30 days'
GROUP BY o.source;
```

Compare first renewals for each signup cohort after its first 30 days, and ask members who cancel whether they used Groups or the daily games. At 100 paid renewals, gross receipts are 3,300 EGP. Subtract processor fees, applicable taxes, refunds, content costs and hosting to measure profit. Divide monthly fixed costs by positive contribution per subscriber to calculate break-even membership.
