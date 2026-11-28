# Tool download analytics verification — 28 November 2026

All database writes used disposable local PostgreSQL clusters. The base was the supplied project ZIP. Verification used the existing dependency lockfile, Next.js 15.5.29, Prisma 6.19.3, Linux, Python 3.12, embedded PostgreSQL 18.1, and Playwright 1.56.1 with Chromium headless shell 143. The optional geolocation dataset was simulated using the published CSV format and converted with the delivered script.

| Check | Observed result |
|---|---|
| ESLint | Zero errors. Five pre-existing warnings across the handoff script, release browser test and Admin News page. |
| Production Next.js build and TypeScript | Passed. |
| npm test | All 60 tests passed, including six new analytics suites. |
| Checker and deployment Python tests | 85 checker tests discovered, 84 passed and one private fixture skipped. All nine deployment/scheduler tests passed. |
| Existing database suites | News, workbook and audit regressions passed. Two tests needing private historical workbooks skipped. |
| Additive upgrade | Migrated from the original schema with a seeded user, published announcement and tool counter of 37. All three survived with the same values. The new event table started empty. |
| Authenticated and anonymous HTTP requests | Passed twice on Node 22 against the built application. Covered all four roles, NREN association, restrictions on pages, IP reveal, IP searches and deletion actions. |
| Concurrent access and accessibility | Five simultaneous GETs with the same per-click key produced one event and counter increment. HEAD and prefetch produced zero. Forced analytics insertion failure still returned the redirect and incremented the existing counter. |
| Combined and individual activity | Event detail, approximate location, IP masking, country/device/tool filters, server-side pagination, individual histories and confirmed deletions passed. |
| Retention and audit | Verified expiry filtering, clearing IPs, deleting expired rows, exact-IP search and audited reveal. Raw IP was absent from masked detail HTML and the search redirect URL. |
| Geolocation and device unit tests | Verified IPv4/IPv6 range boundaries, missing index, a range gap, reserved addresses, direct/spoofed forwarding, desktop, tablet, mobile, bot and unknown UA. |
| Socket integration | Served the built app with test-only Docker DNS resolution. A request from the simulated Caddy TCP peer stored the forwarded IPv6. A request from a different local TCP peer using the same header stored no IP. |
| New Admin browser workflow | Two consecutive passes on Node 22 at 390px. Clicked a Tools link and verified its actual redirect, isolated the external transfer, filtered the dashboard, opened details, navigated back, refreshed, opened individual history, confirmed deletion and checked the database. The table did not overflow the page. |
| Existing application/browser regression | The full local CI test entry point passed on Node 24 and on the final Node 22.23.5 run, including workbook, news, checker, signup, roles, real password/MFA, sign-out, responsive navigation and approval flows. An earlier Node 22 run timed out waiting for the existing Admin News deletion confirmation. Its assertion and the News module were preserved. |

No production credentials, network, server, data or hosted deployment were used. Production Caddy and Docker image builds, Windows execution, an actual current full DB-IP city dataset and the live Lightsail resource footprint were not tested. Proxy and geography tests used controlled fixtures. Run the documented post-release check against the approved production topology. Direct requests to a raw static file bypass the pre-existing Tools redirect. Supported privacy controls apply to the analytics data, with backups following the site's separate backup policy.
