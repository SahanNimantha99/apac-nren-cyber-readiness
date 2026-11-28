# Tool download analytics change log

The base is the uploaded apac-nren-cyber-readiness-main(1)(1).zip. Extract the overlay at the directory containing package.json. There are no file deletions or renames.

| Project path | Change |
|---|---|
| package.json | Adds the new analytics unit suite to the existing test command. |
| prisma/schema.prisma | Adds ToolAccess and the user/tool relations. |
| prisma/migrations/20261128090000_tool_download_analytics/migration.sql | Creates the event table, retention and reporting indexes, and optional foreign keys. |
| src/app/(public)/tools/page.tsx | Gives each rendered tool link a one-use interaction identifier for replay deduplication. |
| src/components/ToolRequestLink.tsx | Refreshes the interaction identifier for clicks while retaining native link behavior and no-JavaScript access. |
| src/app/tools/[slug]/download/route.ts | Resolves the existing destination, records qualifying requests, and excludes HEAD and speculative navigation. |
| src/instrumentation.ts | Registers Node-only request and retention hooks. |
| src/lib/download-analytics/peer.ts | Shares bounded, response-scoped socket metadata with the route. |
| src/lib/download-analytics/network.ts | Validates socket peer and public IP, handles IPv4/IPv6, and masks addresses. |
| src/lib/download-analytics/geo.ts | Reads a matching local city range from the disk-backed index. |
| scripts/prepare-tool-geolocation.py | Streams DB-IP City Lite CSV.GZ into an atomically replaced local index. |
| src/lib/download-analytics/policy.ts | Reads opt-in and retention settings from existing private storage. |
| src/lib/download-analytics/request.ts | Classifies navigations, browser, OS and device using existing request information. |
| src/lib/download-analytics/record.ts | Snapshots identity and tool metadata and commits the event and counter together. |
| src/lib/download-analytics/runtime.ts | Captures the actual socket peer and schedules automatic cleanup. |
| src/lib/download-analytics/query.ts | Validates dashboard parameters and builds database filters and page boundaries. |
| src/app/portal/(app)/layout.tsx | Adds the Admin-only navigation entry. |
| src/app/portal/(app)/admin/download-analytics/page.tsx | Implements the overview, combined event list, event details, registered-user search and individual histories. |
| src/app/portal/(app)/admin/download-analytics/actions.ts | Authorizes and audits IP searches and confirmed record erasure. |
| src/app/portal/(app)/admin/download-analytics/reveal/route.ts | Authorizes same-origin IP reveal requests, checks expiry and commits an audit entry before disclosure. |
| src/app/portal/(app)/admin/download-analytics/loading.tsx | Provides the loading state. |
| src/app/portal/(app)/admin/download-analytics/error.tsx | Provides a recoverable dashboard error state. |
| src/app/(public)/privacy/page.tsx | Publishes the tool-access privacy notice. |
| src/components/SiteFooter.tsx | Links the public notice. |
| src/lib/help-content.ts | Links the notice from the existing privacy and security guidance. |
| tests/download-analytics.test.ts | Exercises proxy trust, IP masks, request and device classification, local geolocation and query boundaries. |
| tests/tool-analytics-fixture.mjs | Sets up and cleans synthetic accounts and tools in the guarded local test database. |
| tests/http-tool-analytics.mjs | Tests redirects, concurrent requests, authorization, server actions, retention and persistence against the built app. |
| tests/browser-tool-analytics.mjs | Exercises a Tools-page click and the Admin workflow at mobile width, including history navigation and erasure. |
| docs/TOOL-DOWNLOAD-ANALYTICS.md | Windows and Ubuntu setup, migration, activation, data preparation, maintenance, privacy, rollback and test commands. |
| docs/TOOL-ANALYTICS-TESTS.md | Records the observed test results, environment and verification limits. |
| docs/TOOL-ANALYTICS-CHANGELOG.md | Lists the complete overlay. |

## CI/CD and deployment-related files

The new additive Prisma migration runs through the existing migration stage. The only change to an existing CI entry point is the package.json test list. The new Python conversion script can run on a workstation. Configuration and optional city data use the existing storage volume. The archive contains no workflow, deployment script, Compose, Caddy, Docker image, backup, SSH or GHCR changes.
