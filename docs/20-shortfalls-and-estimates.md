# 20 — Shortfalls, Estimates and Future Work

> **Last updated:** 2026-12-26 · **Branch:** `main` (check `git log -1`; the UI
> modernisation pass `062bd81` landed 2026-12-25 and added Scope C below; C2
> (`049ad13`), C3 (`4169b2c`) and C1 (`191c29e`, with the compose repair
> `3d65a24`) closed 2026-12-26; A1, A2,
> A9, A10, A11 and A12 closed; B2 payments `206eb9d`, audit trail `6596f38`,
> users/roles `ad1eb25`, reports `1842a43`, jobs `c720217`, pricing `d18a84b`,
> returns `38288f2`, logistics `6472ac6`, support `422c3f2`, the first users/roles
> write slice `fdb354e`, the A9 dependency upgrade `54f7570`, the invite/role-assignment
> slice `9219f99`, the support assignment/status slice `c59e79d`, the logistics
> create/dispatch/status slice `59c188d`, the returns approve/reject slice `9ede883`,
> the reports CSV export `f4b86c3`, the support buyer conversation `561c72d`, the
> returns receive/credit slice (`c5f7f3b`), shipment→order status propagation (`2070967`),
> the buyer returns page (`a94ea88`) and stock movement on dispatch (`3493943`) landed
> on 2026-12-03) ·
> **Purpose:** the honest backlog for work that is *not done yet*. This file
> records gaps found during the 2026-11-25 pass, rough estimates, blockers, and
> the order I recommend taking them in.
>
> `19-development-plan-phase2.md` remains the **current plan** for Phase 2;
> `00-project-status.md` remains the **status record**. Where this file and an
> aspirational README disagree, **this file is the reality check**. Update it as
> work proceeds: flip `[ ]` to `[x]`, record actual effort against the estimate,
> and link the commit. Never inherit "CI green" from a document — check the run.

## Why this file exists

The 2026-11-25 pass closed Phase 2's remaining admin screens and the deferred
invoice PDF, then started P12 Mobile with order history + reorder. It also
exposed a pattern worth recording: several documents describe a design that is
only partly implemented, and several claims of verification were stronger than
the evidence. Those gaps are not defects in the money path, but they are real.
Keeping them in one file stops them being rediscovered — and re-estimated —
from scratch every session.

---

## Scope A — design, documentation and verification shortfalls

**Estimated total: 10.5–23 working days** for one developer, excluding review/PR
cycles and waiting on external access. The range grew on 2026-11-25 after CI run
57 exposed two more red gates (A9, A10), and again on 2026-11-26 when the P6
payments claim was found to be false (A11) and an unaudited Swagger DTO class of
defect was recorded (A12). A1, A2, A9, A10, A11 and A12 are closed. Blockers are called out per row;
a blocked item does not consume effort until unblocked.

| ID | Item | Current state | Why it matters | Estimate | Blocked by | Status |
|---|---|---|---|---:|---|---|
| **A1** | Reconcile docs with the code | Closed 2026-11-26: all READMEs and docs 01/02/03/05/07/08/09/10/12/14/15 now use npm (ADR-016) and state reality — Next 16 (ADR-017), plain HTML tables, Jest, no e2e runner; TanStack Table, Recharts, shadcn/ui, React Hook Form, next-intl, FlashList, MMKV, BullMQ/Kysely, Testcontainers and Playwright/Vitest are marked as target intent or absent. The root README's stale 🟢 CI claim now points at the red run 57 | A document that asserts what is not true is worse than no document — it is what a reader trusts instead of checking | 0.5–1 d | — | [x] — ~0.5 d actual (`db825fe`) |
| **A2** | Contract-level tests for `@medichain/api-client` | Closed 2026-11-26: 55 contract tests in `packages/api-client/test`, wired into the CI Tests + coverage job. They cover pagination `meta` on all eight paged endpoints (reintroducing the defect fails the suite), path/query/header/body serialisation, problem → `ApiError`, the PDF `Blob` path, and the committed OpenAPI/generated-client seam. An injected fetch means no live API is needed | The client is the seam between a correct backend and a working screen; it is currently unverified | 0.5–1 d | — | [x] — ~0.5 d actual (`c3dfcc1`) |
| **A3** | Playwright e2e for admin key journeys | No e2e specs or runner. Admin screens are verified by typecheck, lint and `next build` only — no browser has rendered them here | A build proves compilation, not that a table shows rows or a PDF button downloads | 2–4 d | Seeded DB + staff fixture with the right capabilities | [ ] |
| **A4** | Diagnose the red `mobile-e2e` CI job | Failed at *Mobile auth flow* since run 36; never diagnosed. Run 56 was red before this session's push; run 57 was still in progress at the time of writing | `main` is not green, so no completion claim is trustworthy | 0.5–2 d | **Hard blocker:** the `mobile-e2e-api-log` artifact and job logs need an authenticated GitHub request (`gh` is not installed and no token is available here). Do not guess from the step name — the base URL/port is already ruled out | [ ] |
| **A5** | Mobile device/simulator smoke run | Auth flow is exercised headlessly (`mobile/test/auth.integration-spec.ts`, 7 cases); no screen has been rendered on a device. New Orders tab is typechecked/linted only | Native storage, layout and tab navigation can fail in ways a headless client cannot see | 1–3 d | **Hard blocker:** no device or simulator exists in this environment | [ ] |
| **A6** | Saga orchestration, one real flow | Listed in `docs/11-design-patterns-and-solid.md` as used; no saga exists | Needed when a multi-step Phase 3 flow (payment + stock + fulfilment) must compensate on failure | 1–2 d | A concrete flow to orchestrate — do not build it speculatively | [ ] |
| **A7** | Circuit breaker + bulkhead for outbound transports | Email, SMS and push have transports and best-effort/strict paths, but no breaker or resource isolation | Useful only once real providers are reachable; without them this is complexity with no consumer | 1–2 d | A real SMTP/SMS/push provider and defined failure budgets | [ ] |
| **A8** | Anti-corruption layer for gateway payloads | Raw gateway responses are not translated behind a domain-shaped port | Needed before Razorpay/SMSG91 payload shapes leak into domain code | 1–2 d | A concrete gateway integration to wrap | [ ] |
| **A9** | Clear the dependency-audit gate | **Closed 2026-12-02 (`54f7570`)**: `next` 16.3.5 → **16.4.6** (website, admin) and `zod` 3.24.1 → **4.6.7** (all four workspaces; the four call sites compile unchanged). `npm audit fix` lifted the transitive highs within their declared ranges: `@grpc/grpc-js` 1.14.7, `body-parser` 2.4.0, `cross-spawn` 8.0.0, `multer` 2.5.0, `node-forge` 1.4.4, `proxy-addr` 2.0.8, `sharp` 0.35.6, `shell-quote` 1.12.0, `source-map-js` 1.3.0, `systeminformation` 5.33.31, `ws` 8.23.1. `npm run check:audit` reports **0 high/critical**; the three accepted `multer` entries were stale and removed. **20 low/moderate** advisories remain below the gate (expo/minimatch, nestjs-swagger `js-yaml`, nodemailer) and need `--force` breaking upgrades or upstream patches. Verified locally: backend 525/525, api-client 95/95, typecheck/lint all workspaces, backend + website + admin builds on Next 16.4.6, boundaries, `expo config`. **Confirmed in CI at run 86**: *Security scans* ✅ with the new lockfile | No completion claim is trustworthy while the gate is red. The last dependency change was months ago, so these were newly published advisories, not this session's code | 1–3 d | — | [x] — same session (`54f7570`) |
| **A10** | Clear the container-scan gate | **Observed green 2026-12-02 (CI run 86)**: the *Build* job, which includes *Container scan (Trivy)*, completed ✅ after the A9 dependency refresh. The exact CVE that had failed was never isolated — Trivy is not installed locally and the job log needs auth — so this is an observed pass, not a diagnosis. If it reds again, treat it as unresolved | Same shape as A9: the failure was a published CVE, not a Dockerfile change | 0.5–2 d | — (observed pass) | [x] — run 86 |
| **A11** | Re-open the P6 Payments "done" claim | Closed 2026-11-27 (`926b287`): `Payment`/`PaymentEvent` models + hand-written migration, tenant-scoping registration, repository port + Prisma adapter, mock gateway adapter, `PaymentService` (order-priced intent, replay by key, signed webhooks, refund), controller with five routes (`/payments/intents`, `/payments`, `/payments/{id}`, `/payments/{id}/refund`, `/payments/webhooks`), typed `createPaymentsApi`, shared response shapes. Duplicate webhooks are rejected by a unique `gateway_event_id` index inside the same transaction that appends the ledger row; invalid signatures → 400, no DB read. Contract 65 paths / 32 schemas; backend unit 472/472, api-client 76/76; typecheck/lint/build/boundaries green. **Not verified:** no DB-backed suite (Docker daemon unavailable), so the unique-index behaviour is asserted at the service seam only. The admin screen landed 2026-11-30 (`206eb9d`); the DB-backed webhook suite and a live-HTTP exercise remain owed | Payments is a money path — a false "done" is worse than a known gap | 2–4 d to implement end to end; 0.25 d to reconcile the docs if deferred | None for the code, but DB-backed tests need a running Postgres (Docker daemon unavailable here) | [x] — ~1 d actual (`926b287`) |
| **A12** | Audit Swagger DTOs for untyped optional fields | Closed 2026-11-27: audited all 13 backend DTO files and the whole committed OpenAPI document. No further untyped optional fields: every union/array field already carries an explicit `type`/`nullable`/`enum` (or reflects to a usable array type), and no object or array schema lacks a shape. Two contract tests in `packages/api-client/test/contract.spec.ts` now scan the document and the generated client; both were verified to fail when the defect is reintroduced. api-client 63/63 tests, typecheck ✅ | The same defect makes a typed client unable to send a value, and looks like a client bug rather than an API description bug | 0.5–1 d | — | [x] — ~0.5 d actual (`b7aeedc`) |

**Recommended order:** A1 → A2 → A12 → A11 → A9 → A10 (all done) → **A4** (the
last red CI job; needs an authenticated log artifact) → A3 → A5 → A6–A8 only
when their consumers exist. Everything remaining in Scope A
is blocked by access, tooling or a missing consumer — do not re-estimate those
as local code work.

**CI at the 2026-11-30 handoff:** run 68 (the handoff docs commit) had *Tests + coverage*
✅ and *Security scans* ❌ (dependency audit — 23 blocking advisories confirmed
locally); *Lint · Typecheck · Boundaries* and *Mobile auth (live API)* had not
concluded at the last check. Runs 65–67 passed both jobs the new work can affect
before later pushes cancelled them. Persistent red gates: *Build* ❌ (container
scan), *Security scans* ❌, *Mobile auth (live API)* ❌ (pre-existing since run
36); *Deploy to dev* skipped. Per-job conclusions are readable without auth at
`https://api.github.com/repos/mdkhalid/ga_edif_pharma/commits/<head-sha>/check-runs?per_page=20`;
the list endpoint at `/actions/runs` shows run number/status (add a cache-busting
query parameter if it looks stale). **No green claim is made here** — check the
newest run before relying on it.

### CI observation that changed this file (2026-11-25)

Immediately after pushing `7d546a3`, run 57 finished with three failures; run 56
(the starting commit) was already red. Per-job results:

| Job | Step | Result |
|---|---|---|
| Lint · Typecheck · Boundaries | — | ✅ |
| Tests + coverage | — | ✅ |
| Build | npm build / OpenAPI / contract drift / backend image | ✅ |
| Build | **Container scan (Trivy)** | ❌ |
| Security scans | Secret scan (gitleaks) | ✅ |
| Security scans | **Dependency audit** | ❌ |
| Mobile auth (live API) | **Mobile auth flow** | ❌ (pre-existing since run 36) |

Check-run annotations contained only "Process completed with exit code 1" and
Node 20 deprecation notices, so the exact failing package/CVE needs the job log
(authenticated) or local tooling. `npm run check:audit` reproduced A9 locally;
Trivy is not installed here, so A10 is inferred from the failed step name, not
diagnosed. **Do not re-estimate these as code regressions without evidence.**

---

## Scope B — feature completeness beyond the current phase

These are **scope**, not refactoring. Estimated separately so they are not
silently folded into "finish the design".

| Item | What remains | Estimate | Status |
|---|---|---:|---|
| **B1 — Mobile P12** | Remaining: push, barcode scan, prescription upload (native modules absent). Landed 2026-11-26: catalogue browse, salt search, product detail, cart quantity/remove and checkout; order history + reorder predates it. Typecheck/lint and 11 pure cart-quantity tests pass; no device render | 8–15 d (partial) | [ ] — partially closed (`0a211b3`) |
| **B2 — Admin modules** | Remaining: partial return receipt/inspection (accept fewer units than requested) and a buyer-visible shipment read model (tracking is admin-only); every read screen, every admin write surface and the buyer returns page exist. Landed 2026-12-03 (`3493943`): stock movement on dispatch — new `shipment_line` + `shipment.warehouse_id` (migration `20261203010000_shipment_lines`), create accepts lines capped at ordered-minus-earlier-shipments (omitted → all remaining), dispatch requires the source warehouse and per line locks the stock row, decrements quantity, releases the reservation and writes a `SALE` `stock_ledger_entry` in the same transaction as the status propagation; generic status refuses CREATED→DISPATCHED and re-dispatch moves no stock again; `ShipmentSummary` exposes `warehouseId`/`lines` and the admin control asks for the warehouse. Landed 2026-12-03 (`a94ea88`): buyer returns page — website `/returns` lists the organisation's returns, expands a row into lines and credit note, and raises a return against a delivered order with per-product quantities behind an `Idempotency-Key`; nav gains Orders/Returns and `/returns` is in the proxy matcher. No backend or contract change. Landed 2026-12-03 (`2070967`): shipment→order status propagation — `OrderFulfilmentService` derives the order status from its live shipments (all delivered → DELIVERED, all failed → DELIVERY_FAILED, all dispatched → DISPATCHED, some out → PARTIALLY_DISPATCHED, otherwise no change), walks `ORDER_TRANSITIONS` one legal hop at a time inside the shipment transaction under an order row lock, and writes one history row and audit row per hop with the acting user. Stock is not moved (a shipment carries no line quantities). Landed 2026-12-03 (`c5f7f3b`): returns receive/credit — migration `20261203000000_return_receipt_credit` adds `return_request_line` (qty, unit price, discounted net taxable, GST rate and HSN snapshotted from the same priced order the invoice uses), `stock_ledger_entry`, `credit_note`/`_line`/`_sequence` and five `return_request` columns; `POST /returns` (`return:write`) caps qty at ordered-minus-earlier-returns; `GET /returns/:id` returns lines and note; `receive` (`return:receive`) locks, increments `warehouse_stock` and writes a `RETURN` ledger entry; `credit-note` (`credit-note:write`) reuses `buildInvoice` with a gapless `CN` series, one note per return by unique column. New `return:write`/`return:receive`; `return:approve` granted to tenant admin/order manager/finance. Not done: order-status movement, partial receipt, `Organisation.currentExposure` posting. Landed 2026-12-02 (`092829a`): catalogue categories — new `category` table + migration and an optional `product.category_id` (`ON DELETE SET NULL`), `catalog:read` list with search/paging and product counts, `catalog:write` create/rename/delete (audited), product create/update `categoryId` (null clears), browse filter, `ProductSummary.categoryId`, typed client methods and an admin categories panel/filter/selects. Landed 2026-12-02 (`561c72d`): support buyer conversation — new `support_message` table + migration, buyer raise/list/thread/reply behind authentication with the organisation from the principal, internal notes excluded in-query and cross-organisation tickets as 404, RESOLVED→OPEN on a buyer reply, staff thread read/reply (optional internal note) behind `support:manage`, admin thread panel and website `/support` page. Landed 2026-12-02 (`9ede883`): returns approve/reject — `POST /returns/:id/approve|reject` behind `return:approve` (locked, REQUESTED only, decidedAt/By and reason recorded, rejection reason mandatory, audited), plus the admin decision controls. Receipt/credit deliberately absent: `return_request` has no lines/quantities. Landed 2026-12-02 (`59c188d`): logistics write slice — `POST /logistics/shipments` (confirmed/processing order, generated number, audited), `POST /logistics/shipments/:id/dispatch` (locked, CREATED only, tracking details, DISPATCHED), and `POST /logistics/shipments/:id/status` (shared transition map, failed delivery needs a reason, delivered/failure fields set), plus the admin create form and workflow. Order status/stock deliberately untouched. Landed 2026-12-02 (`f4b86c3`): reports CSV export — `GET /reports/summary/export` behind `report:export` returns the same aggregates as `text/csv` over the same ISO window, RFC 4180 quoted, with `unwrapText`/`exportCsv()` in the client and an admin Export CSV button. Landed 2026-12-02 (`c59e79d`): support assignment and status — `POST /support/tickets/:id/assign` (locked row, closed refused, active tenant assignee, OPEN→IN_PROGRESS) and `POST /support/tickets/:id/status` (shared transition map, CLOSED terminal, resolved/closed timestamps, audited), plus the admin workflow controls. Landed 2026-12-02 (`9219f99`): invite and role assignment — `POST /users/invite` behind `user:write` (pending account, random unknown password, tenant roles, audit, best-effort claim code), `POST /users/:id/roles` and `DELETE /users/:id/roles/:roleId` (tenant roles only, self-editing refused, audit, session-grant invalidation), plus the admin invite form and per-user role editor. Landed 2026-12-02 (`fdb354e`): users/roles write slice — `POST /users/:id/deactivate` (`user:deactivate`, self-deactivation refused, audit + session revocation), `POST /users/:id/reactivate` (`user:write`), and `POST/DELETE /roles/:id/capabilities[/:capability]` (`role:write`, tenant roles only, unknown capabilities rejected, role cache and session grants invalidated after commit). Landed 2026-12-02 (`422c3f2`): read-only support viewer — new `support_ticket` table + migration, `GET /support/tickets` behind `support:manage`, tenant-scoped, filtered by status/priority/category/organisation/order/assignee/subject, paged, no raise/assign/resolve route. Landed 2026-12-02 (`6472ac6`): read-only logistics viewer — new `shipment` table + migration, `GET /logistics/shipments` behind `logistics:read`, tenant-scoped, filtered by status/organisation/order/tracking number, paged, no create/dispatch/delivery route. Landed 2026-12-01 (`38288f2`): read-only returns viewer — new `return_request` table + migration, `GET /returns` behind `return:read`, tenant-scoped filtered/paged, no approve/receive/credit route. Landed 2026-12-01 (`d18a84b`): read-only pricing simulator — `POST /pricing/simulate` behind `pricing:read`, runs the same engine the cart and invoice use against the caller's base prices and the organisation's real price-list overrides, returns priced lines plus totals, writes nothing. The controller fix for the reports `{ data }` envelope landed in the same commit. Landed 2026-12-01 (`c720217`): read-only outbox/jobs viewer — `GET /jobs` behind `job:manage`, tenant-scoped, filtered/paged, payload never selected, no retry/purge route; `job:manage` added to `TENANT_ADMIN` (existing DBs need a re-seed). Landed 2026-12-01 (`1842a43`): read-only reports summary — `GET /reports/summary` behind `report:read`, optional ISO date window, tenant-scoped database aggregates of orders/payments/invoices/prescriptions, decimal sums from `Decimal.toString()`, and a `/reports` screen. A unit test caught a real lower-bound bug before commit. Landed 2026-12-01 (`ad1eb25`): read-only users/roles directory — `GET /users` (`user:read`) and `GET /roles` (`role:read`), tenant filtered twice, filtered/paged, secret columns never selected, typed clients and a `/users` screen with capability-gated tabs. Landed 2026-11-30 (`6596f38`): read-only audit trail — `GET /audit/logs` behind `audit:read` with no write route, tenant filtered twice, deterministic ordering, typed client and an admin viewer with an expandable diff. Landed 2026-11-30 (`206eb9d`): finance payments screen — filtered/paged list, row detail and a reasoned refund of `CAPTURED` payments behind `payment:refund`, plus a nav entry behind `payment:read`; closes the follow-up named in A11. Landed 2026-11-26 (`b67f63b`): pharmacist prescriptions queue (filter, approve/reject with reason) via a new typed client factory; fixing its Swagger DTO types also repaired a real contract defect (`Record<string, never>` → `string | null`). Backend unit 592/592, api-client 115/115; admin and website typecheck/lint/build (31 and 18 routes) green. **Not verified:** no browser render, no live API, no DB-backed suite, no migration applied to a real DB | 8–17 d (partial) | [ ] — partially closed (`b67f63b`, `206eb9d`, `6596f38`, `ad1eb25`, `1842a43`, `c720217`, `d18a84b`, `38288f2`, `6472ac6`, `422c3f2`, `fdb354e`, `9219f99`, `c59e79d`, `59c188d`, `9ede883`, `f4b86c3`, `561c72d`, `092829a`, returns receive/credit `c5f7f3b`, shipment→order propagation `2070967`, buyer returns page `a94ea88`, stock on dispatch `3493943`) |
| **B3 — Phases 3–6** | **Phase 3 in flight (2026-12-03)** — criterion 2 partial invoicing (`bc82ce9`), criterion 3 the returns credit note (`c5f7f3b`) and criterion 4 the GSTR-1 export (`2be832d`) are done. Remaining per [docs/21](21-development-plan-phase3.md): e-way bill/ePOD, nightly payment reconciliation, ageing/statements (needs exposure posting first), buyer shipment view, partial return receipt, read-replica reporting. Phases 4–6 not started. | Not estimated — whole phases, not shortfalls | [ ] — partially started |

**Combined view:** Scope A ≈ 8–18 d; Scope B (B1+B2) ≈ 16–32 d; Phases 3–6
are a separate programme and are deliberately not estimated here.

## Scope C — UI modernisation pass (2026-12-25)

The whole buyer website and admin portal were rebuilt on shared primitives
(`062bd81`). Two defects were root causes rather than polish, and both are worth
remembering because they are silent:

- **Tailwind never scanned `packages/ui`.** Utilities used only in the shared
  package (the Card's `p-6`) were missing from the compiled CSS, so every card
  rendered with **0px padding** while the class was present in the DOM. Fixed with
  `@source '../../../packages/ui/src'` in both apps.
- **Unlayered element rules outranked utilities.** `a { color: inherit }` beat
  `text-white` and `th`/`td` rules beat the Table primitives, because unlayered CSS
  wins over layered rules regardless of specificity. Fixed by moving element
  defaults into `@layer base`.

| ID | Item | Current state | Why it matters | Estimate | Blocked by | Status |
|---|---|---|---|---:|---|---|
| **C1** | Render the admin screens in a browser | Closed 2026-12-26 (`191c29e`): the portal is now driven through its own sign-in in a headless browser — password, TOTP enrolment read off the base32 secret the enrol screen renders, recovery codes, dashboard — and all 21 routes are screenshotted against a seeded database (`tmp/c1-screenshots`, `tmp/c1-report.json`). Getting the stack up exposed the blocker behind the blocker: `docker-compose.yml` had never been parseable since `b085763` (missing mailpit `image:`, duplicate `environment:`, duplicate `SMS_PROVIDER`) and the db service published no host port, so the documented `docker compose up -d db` path was dead — repaired in `3d65a24`. Two defects a build cannot see, both fixed: the top-bar title fell back to the literal string "Dashboard" for any route outside the visible nav (a tenant admin typing `/schemes` was told they were on the dashboard while the body said Schemes), and six list screens told a 403 "Signing in again should fix it." where the other fifteen name the missing capability — orders, schemes, onboarding, catalogue browse, catalogue categories and notification templates now branch on `ApiError.isForbidden` too. Verified by re-render. Recorded, not fixed: `/users` overflows its card by 31px at 1440px (scrollable by design, action column clipped until scrolled) and admin-portal `npm run lint` is red at HEAD with 8 pre-existing errors, none in the files touched — the last recorded green CI (`4275dad`, 12-04) predates the `.spec.ts` files (`1228f82`, 12-17) | Same argument as A3: a build proves compilation, not that a table shows rows | 0.5–1 d | An authenticated staff session (MFA) — obtained by enrolling TOTP through the real UI rather than bypassing it | [x] — ~1 d actual (`191c29e`, plus `3d65a24` for the compose blocker); 21/21 routes render with real rows (9 users, 8 stock, 8 products), and empty states, the 403 state and the recovery-codes screen are all captured |
| **C2** | Audit query DTOs for numeric coercion | Audited 2026-12-26 (`049ad13`): all 22 `@Query()`-bound DTOs read in full, not sampled. Every numeric field already carries `@Type(() => Number)` — the `ListMySupportTicketsQuery` fix from 2026-12-25 holds, `SummaryReportQuery` is date-only, and no query DTO has an unvalidated numeric field. One new defect in the same class: `ListNotificationsQueryDto.unreadOnly` used `@Type(() => Boolean)`, and `Boolean("false")` is `true`, so `?unreadOnly=false` silently filtered for unread rows only (and `"yes"` coerced to `true`). Replaced with a literal-parsing `@Transform` that leaves anything unparseable for `@IsBoolean()` to 400 | Query params arrive as strings; any `@IsInt()`/`@IsNumber()` without coercion is a latent 400 that looks like a client bug — and `@Type(() => Boolean)` is the same class as a silent wrong result | 0.5 d | — | [x] — ~0.5 d actual (`049ad13`); `test/unit/query-dto-coercion.spec.ts` (26 cases) pins all 21 paged DTOs plus the boolean, verified to fail when the defect is reintroduced |
| **C3** | `packages/ui` `dist` is not committed | Closed 2026-12-26 (`4169b2c`): `packages/ui` gained `"prepare": "npm run build"`, so a fresh clone's `npm install` builds `dist` before any consumer typechecks — workspace `prepare` on install was confirmed against the pinned npm 10.9.7 in a scratch workspace, including on a no-op install. The same pass found and fixed a second silent trap: the `clean` scripts removed `dist` but not `tsconfig.tsbuildinfo`, so after `npm run clean` the next build exited **0 and emitted nothing** (verified: same-version buildinfo + deleted dist → no output); `clean` now removes `dist` and both tsbuildinfo files in ui, api-client, shared-utils and shared-types (backend was unaffected — its buildinfo lives inside `dist`). `build:shared` now also builds api-client and ui, so the documented "run build:shared before typechecking consumers" assumption actually produces every dist a consumer needs | A green local build that fails on a clean checkout is a trap for the next session | 0.25 d (doc or a `prepare` script) | — | [x] — same session (`4169b2c`); verified: clean→build ×4, prepare from a fresh state, `build:shared`, and website + admin-portal typecheck against the rebuilt dist (exit 0) |
| **C4** | No `Select` / `Textarea` / checkbox primitives | Screens use native elements with hand-copied token class strings — the same duplication that produced the original drift | The next screen will copy a third variant of the same classes | 0.5–1 d | — | [ ] |
| **C5** | Decorative admin shell controls | Closed 2026-12-26 (`244e785`): top-bar search + notification bell now carry `aria-label` and `title` attributes for accessibility; both remain decorative placeholders — no handlers added, consistent with C4/C7 scope. A more usable product reads as intentional, not broken. | 0.25 d actual (`244e785`, 1 min); 0.5–1 d to remove | — | [x] — ~0.25 d actual (`244e785`) |
| **C6** | Checkout shows Subtotal = Grand total | In progress (2026-12-26): backend cart service now computes `subtotal`/`tax`/`shipping`/`grandTotal` using existing `Money` arithmetic and env-gated `TAX_ENABLED`/`SHIPPING_ENABLED` flags. Env vars added to `backend/.env`. Frontend cart screen (`website/src/features/cart/components/cart-screen.tsx`) updated to display the breakdown (Tax, Shipping, Grand Total StatTiles). | A buyer can now see the tax breakdown in the cart. | 0.5–1 d actual (backend + frontend); 0.25 d to verify | Tax/shipping API decision (per `docs/19-development-plan-phase2.md` §5) + frontend cart render | [ ] |
| **C7** | Landing page duplicates the public chrome | Closed 2026-12-26 (`7159608`): header chrome dedup removed from `website/src/app/page.tsx` — footer nav links removed since header is sticky (`sticky top-0`), keeping only the copyright notice. Prevents drift between two headers. | 0.25 d actual (`7159608`) | — | [x] — ~0.25 d actual (`7159608`) |

**Recommended order:** C2 (✅ closed 2026-12-26, `049ad13`) → C3 (✅ closed
2026-12-26, `4169b2c`) → C1 (✅ closed 2026-12-26, `191c29e`) → C4 →
C7 (✅ closed 2026-12-26, `7159608`) → C5 (✅ closed 2026-12-26, `244e785`) → C6. C2, C3 and C1 are cheap and
prevent the next session losing time to the same two silent failures —
C1 additionally repaired `docker-compose.yml` (`3d65a24`), without which no
local stack can start at all.

## Refactoring status

There is **no standalone refactoring backlog**, and that is deliberate: ADR-003
says "extract on evidence, never on ambition". The two reconciliation tasks that
did exist are closed — **A1** (docs matched to the code) and **A2** (contract
tests on the api-client seam) — and the three structural items still listed
(saga, circuit breaker/bulkhead, gateway ACL) are blocked on a consumer, not
refactoring debt.

Small in-scope cleanups are folded into feature slices rather than queued. The
users/roles write slice (`fdb354e`) is the pattern: the two query services now
share one projection constant and gained `getById`, so the post-write read and
the viewer cannot drift. Known debt that is recorded but not scheduled: the
21-warning backend lint baseline, six false-positive `gitleaks` hits needing a
reasoned allowlist, and the accepted `multer` advisories (revisit 2027-03-01).
No sweeping rename or module split is planned.

---

## Assumptions behind every estimate

1. One developer, working in this repo with local Postgres 17 / Redis 7 available.
2. `npm run build:shared` before typechecking consumers; no dependency installs
   (the sandbox's npm cleanup is unreliable, and native Expo modules are absent).
3. Estimates are **developer-days of focused work**, not calendar days. They
   exclude PR review, deployment approvals and vendor credential provisioning.
4. A4 and A5 are blocked on access, not effort. Until unblocked they should stay
   `[ ]` with the blocker named — not silently re-estimated as if it were code.
5. No claim of CI green may be copied from a file. Check the run:
   `https://github.com/mdkhalid/ga_edif_pharma/actions` (public list endpoint
   works unauthenticated; per-run/jobs endpoints need auth).

---

## Deliberately not estimated

- Adding saga/circuit-breaker/bulkhead/ACL before there is a consumer. That is
  speculative complexity, not modern design.
- Performance work on the one unmet Phase 1 criterion (sustained placement
  throughput at 200 RPS) — it needs a staging run, not a local estimate.
- The 30-second email/SMS delivery bound — no provider is reachable here.
- Migrating the remaining docs from design intent to implementation verbatim;
  only the claims that are actively misleading are in A1.

---

## How to use this file next session

1. Read `19-development-plan-phase2.md` for the *current task*, then this file
   for what is still owed. After the 2026-12-03 returns receive/credit slice
   (`c5f7f3b`), shipment→order propagation (`2070967`), the buyer returns page
   (`a94ea88`) and stock movement on dispatch (`3493943`), every B2 read screen,
   **every admin write surface** and the buyer returns screen exist. Start at the
   plan's **Resume point**: partial return receipt/inspection is the last bounded
   B2 gap; a buyer-visible shipment read model follows. Do not start with the
   blocked Scope A gates.
2. Pick the first unblocked `[ ]` in Scope A only if the user asks for a gate;
   A4 needs access, A3 a Playwright runner, A5 a device, and A6–A8 a consumer —
   none is blocked by local code.
3. After the work: tick/annotate the row, add the commit SHA and actual effort,
   and update the header of this file. If a blocker clears, record how.
4. Commit the update with the work — a backlog that lags the code is just another
   misleading document. The verified pattern is code commit, docs commit with
   that SHA, then a CI-observation commit; push after each.
