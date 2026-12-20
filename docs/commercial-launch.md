# Tasally commercial launch

## Offer

Tasally Premium costs 33 EGP per month per account. Members get Groups (creation, invitations, group play and standings), Spelling Bee, Strands and Mini Crossword. The six free games are Waffle, Wordle, Connections, Numbers, Trivia and Combinations. Public leaderboards and existing profiles stay available. Existing groups and scores persist through expiry. Every group participant needs membership. The archive is outside the launch offer.

## Delivery

1. **Access and discovery.** Label paid games in the games hub, explain the offer, enforce account expiry on the server, and keep protected pages out of offline navigation caches. Apply database migration 0011 before deploying this branch. For staging, give designated test accounts a future premium_until timestamp. Sales open after checkout is operational.
2. **Daily content.** Begin with fair clues grounded in familiar situations, Strands themes that suggest a connection, and spelling racks with recognizable pangrams. Playtest a week before publishing. For future batches, add an editor-reviewed queue, dated overrides that survive regeneration, vocabulary checks and repetition limits. Review Trivia next for repetitive arithmetic and number conversions. Check Numbers for reachable targets, Connections for unambiguous categories, and Waffle for achievable swap budgets. Track completion and abandonment by game and date.
3. **Billing.** Verify Egyptian merchant eligibility, recurring EGP payment methods, settlement and fees. Integrate hosted sandbox checkout at 3,300 piastres. Verify provider notifications and match currency, amount and account before extending access. Record payment references and process each event once. Support cancellation at period end, refunds, failed renewals and account deletion. Show Arabic and English terms, receipts and expiry dates.
4. **Launch.** Move premium puzzle payloads out of public bundles before introducing exclusive paid content. Check original content and commercial rights. Test guest, active, expired and returning accounts across direct URLs, invitations, group play, result submission and offline sessions. Pilot with existing players, announce the change to group members, and verify a real purchase and refund before opening sales.
5. **Measure.** Track settled subscriptions, first renewals, paid game completion and active groups. Compare upgrade rates after a group invite and after a paid game selection. At 100 active paying members, gross monthly revenue is 3,300 EGP before fees, refunds, content and hosting costs.
