# Tasally Phases 4 and 5

## Phase 4

| Plan items | Implementation and local evidence |
| --- | --- |
| PERF-002, PERF-003 | Wordle loads its puzzle module when the board opens and keeps the dictionary out of the normal online path. Tailwind scans application sources. Production smoke tests enforce budgets of 260 KiB JavaScript and 30 KiB CSS, measured with gzip on the initial home assets. |
| SEO-001–SEO-008, QA-005 | The production build serves a static 1200×630 share image and uses the configured site origin for canonical URLs. The three translated pairs publish reciprocal language alternates. Premium has its own canonical URL and sitemap entry. The sitemap contains public destinations and omits synthetic modification timestamps. Robots and the sitemap share the route inventory. Google verification uses the deployment setting. |
| PWA-001–PWA-003 | The manifests reference a real wide screenshot, share the app identifier, support any orientation, and provide localized language and direction. Apple home-screen metadata uses a 180×180 icon. The mobile home menu and desktop header provide an install entry when supported. |
| PWA-004, QA-007 | A waiting service worker prompts for an update. The accepting tab reloads when the new worker controls it. Other tabs can reload when ready, with the prior build assets retained during the transition. The worker tests exercise the offline queue and explicit activation. |
| ENH-001, DATA-005 | Home structured data uses one graph. The archive derives its missing Cairo date ranges from published puzzle records. Historical puzzles were preserved. |
| SEC-012 | Production removes `unsafe-eval` from its enforced script policy. The nonce policy runs in report-only mode. Hosted Vercel and production Netlify builds retain HTTPS upgrades. Local HTTP production tests load their assets over HTTP. |

## Phase 5

Wordle checks online guesses on the server and uses the same dictionary for ranked verification. Cached offline assets can support local validation. If the dictionary has never been cached, an offline browser may need to reconnect to check a guess.

Premium shows the transfer range before sign-in and preserves the originating destination through checkout. An active member can continue directly to that destination. The browser suite covers expired and rejected cash-order fixtures, confirmation, duplicate receipts, Premium access, group creation, profile identity, and the public leaderboard. The game checks use published puzzle fixtures to play and save all three Premium games through the browser.

Strands now accepts published three-letter theme entries. Its runtime catalog had excluded 89 of the 365 supported daily puzzles under the previous four-letter minimum. The regression test checks that the full supported catalog is playable without editing historical puzzles.

## Release verification

The browser suite supports Chromium, Firefox, and WebKit in CI. Approved staging accounts and the payment-provider sandbox, physical iOS and Android installation, and screen-reader checks are still needed for release sign-off.

The local production build and all 25 production smoke routes passed. Initial home JavaScript measured 245,949 bytes gzip and CSS measured 26,870 bytes gzip. The 22 required audit checks and seven isolated database tests passed. Chromium completed and saved all three Premium games, then verified the authenticated profile, group, public leaderboard, and service-worker update journeys.

WebKit verified guest pricing, sign-in return, and entry to all three Premium games. The Cloud shell prevented Firefox from initializing its process sandbox, so the Firefox run remains for CI or staging.
