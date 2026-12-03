# 19 — Development Plan (Phase 2 — Commercial Engine)

> **Phase 2 is closed for writes.** The current plan is
> [`21-development-plan-phase3.md`](21-development-plan-phase3.md); this file
> stays as the Phase 2 record.

> **Last updated:** 2026-12-02 · **Branch:** `main` (check `git log -1` for the current head) ·
> **Status: P1–P11 delivered in the plan, including P6 Payments end to end
> (A11 closed 2026-11-27); P12 Mobile has order history/reorder, catalogue,
> salt search, product detail, cart and checkout; B2 admin has a prescriptions
> queue, a payments viewer, a read-only audit trail (both 2026-11-30), a
> read-only users/roles directory, a reports summary, an outbox job viewer, a
> pricing simulator and returns viewer (all 2026-12-01), plus read-only
> logistics and support viewers, the users/roles write surface — deactivate,
> reactivate, invite and role assignment — plus support assignment/status,
> logistics create/dispatch/status, returns approve/reject, manual order status
> transitions, reports CSV export, catalogue CSV import, catalogue categories and
> the support buyer conversation (2026-12-02). A12 is closed too.
> **Resume at the remaining audited write halves, not at the blocked Scope A
> gates — see [Resume point](#resume-point).**
>
> What changed on 2026-11-26: A1 reconciled the docs with the implementation;
> A2 added 55 contract tests to `@medichain/api-client` (61 after the
> prescriptions work), wired into CI; the mobile app gained a storefront slice;
> the admin portal gained a pharmacist queue. Building that queue exposed a real
> contract defect — untyped optional prescription DTO fields generated as
> `Record<string, never>` — fixed and regenerated. See the session log below.
>
> The earlier 2026-11-25 pass applied both never-run migrations and found **three
> real defects** in P7 (concurrent double-issue, replay total scale, my own
> round-off assertion), all fixed; `test:all` was **539/539 across 39 suites** and
> the coverage gate passed there.
>
> **CI: 🔴 — run 102 at head `b255f6d` had *Tests + coverage* ✅, *Lint ·
> Typecheck · Boundaries* ✅, *Security scans* ✅ and *Build* ✅.** The only red
> job is *Mobile auth (live API)* — A4, pre-existing since run 36 and blocked on
> an authenticated log artifact. A9 (dependency audit) and A10 (container scan)
> are both cleared by the dependency refresh. Do not inherit green from a
> document; check the newest run.
>
> Working plan for Phase 2. Phase 1 backend is landed and verified; the remaining
> Phase 1 UI (website storefront, onboarding wizard/upload, mobile) is tracked in
> `18-development-plan.md`. Where this file and `00-project-status.md` disagree,
> this file is the current *plan*; `00` remains the status record.
> Gaps and estimates for work beyond this plan live in
> [20-shortfalls-and-estimates.md](20-shortfalls-and-estimates.md).
>
> **Updated as work proceeds.** Each task flips from `[ ]` to `[x]` and the Status
> table is kept current so a future session can resume from the first `[ ]`.
> The smallest, highest-risk slice is done first: the pure pricing/scheme engine,
> because it is the foundation everything else (cart, orders, invoicing) prices
> against, and it is pure/testable with zero infrastructure.

## Where we are (session log)

- **2026-12-03 — Logistics: stock movement on dispatch (shipment lines).** Code
  commit `3493943`; this docs update follows. Completes the logistics write. A
  shipment now carries **lines** — `shipment_line` (migration
  `20261203010000_shipment_lines`) plus `shipment.warehouse_id` — so dispatch can
  say what left the warehouse. `POST /logistics/shipments` accepts optional
  lines, capped at ordered-minus-earlier-live-shipments (partial dispatch works,
  the same units cannot ship twice); omitted, it takes the whole remaining
  quantity. `POST /logistics/shipments/:id/dispatch` requires the source
  warehouse when the shipment has lines: it locks the stock row, decrements
  `quantity`, releases the matching reservation and appends a `SALE`
  `stock_ledger_entry` per line, in the same transaction as the order-status
  propagation. The generic status route now refuses `CREATED → DISPATCHED`,
  because only the dispatch route carries the warehouse and consumes stock, and
  a re-dispatch after `DELIVERY_FAILED` moves no stock again — consumption is
  keyed on the out-of-`CREATED` transition. `ShipmentSummary` gains
  `warehouseId` and `lines`; the admin dispatch control asks for the warehouse.
  Contract **99 paths / 54 schemas**. Verified locally: backend typecheck ✅,
  unit **641/641** (16 new), lint ✅ (21-warning baseline), boundaries ✅ (255
  files), api-client **120/120** (2 new), admin typecheck/lint ✅, workspace
  typecheck **12/12** and build **7/7**, `git diff --check` clean.
  **Not verified:** no browser render or live API. CI run 107 then caught a real
  defect in the two new DB-backed suites — a lazy Prisma promise was returned
  from `asTenantUser` instead of awaited inside the tenant scope — fixed in
  `243df34`, verified against a real PostgreSQL 17 (`test:all` 752/756, the four
  misses being the Redis-dependent idempotency cases; coverage gate passes), and
  **green in CI run 108 at `89f2108`** on *Tests + coverage*, *Build*, *Lint ·
  Typecheck · Boundaries* and *Security scans*.
  Deliberately open: partial return receipt/inspection, and a buyer-visible
  shipment read model.

- **2026-12-03 — Website: buyer returns page.** Code commit `a94ea88`; this docs
  update follows. The storefront gains `/returns`: it lists the caller
  organisation's returns (the API already scopes a buyer to their own org),
  expands a row into its lines and credit note, and raises a return against a
  delivered order with per-product quantities. The raise sends an
  `Idempotency-Key` and surfaces the server's "only N units can still be
  returned" message instead of clamping silently. The app nav gains **Orders**
  and **Returns**, and `/returns` is added to the proxy matcher. No backend or
  contract change — the routes and typed client already existed. Verified
  locally: website typecheck ✅, lint ✅, `next build` ✅ — **19 routes**
  (was 18); backend unit tests remain **631/631**; contract unchanged (99 paths
  / 53 schemas). **Not verified:** no browser render and no live API call. The
  page intentionally does not compute prior-return quantities client-side; the
  server's cap is authoritative, and partial receipt/inspection remains a
  backend gap.

- **2026-12-03 — Logistics: shipment→order status propagation.** Code commit
  `2070967`; this docs update follows. This closes the last B2 write. `OrderFulfilmentService` (orders context)
  derives the order status from its live (non-cancelled) shipments: every
  delivered → `DELIVERED`; every failed → `DELIVERY_FAILED`; every one left the
  warehouse → `DISPATCHED`; some out and some still `CREATED` →
  `PARTIALLY_DISPATCHED`; nothing out, or a mixed delivered/failed set → no
  change. The move is made by walking `ORDER_TRANSITIONS` one legal hop at a
  time, so a dispatch from `CONFIRMED` records `CONFIRMED → PROCESSING →
  DISPATCHED`; every hop writes `order_status_history` with the acting user and
  is stamped a millisecond apart so the trail reads back in order. The order row
  is locked before its shipments are read, so two concurrent dispatches cannot
  both conclude "partially dispatched". Logistics calls this inside the shipment
  transaction, so a rolled-back shipment cannot leave the order advanced; the
  dispatch/status routes now pass the caller's user id. Stock is still **not**
  moved — a shipment carries no line quantities. Contract unchanged (99 paths /
  53 schemas — internals only). Verified locally: backend typecheck ✅, unit
  **631/631** (17 new), lint ✅ (21-warning baseline), boundaries ✅ (255 files),
  api-client **119/119**, admin typecheck/lint/build ✅ — 31 routes, workspace
  build 7/7, `git diff --check` clean. **Not verified:** no browser render or
  live API; no DB-backed run — Docker was unavailable, so the new
  `shipment-propagation` integration suite has run only in CI. Deliberately
  open: stock movement on dispatch (needs line-level shipment quantities), a
  buyer-visible shipment/order-status read model, and cancellation semantics for
  a shipment whose order is already terminal.

- **2026-12-03 — Returns: receive/credit.** Code commit `c5f7f3b`; this docs
  update follows. The last
  B2 write gap other than shipment→order status is closed. New migration
  `20261203000000_return_receipt_credit` adds `return_request_line`,
  `stock_ledger_entry`, `credit_note`, `credit_note_line` and
  `credit_note_sequence`, plus `received_at/by/warehouse_id` and
  `credited_at/by` on `return_request`. A line snapshots the discounted net
  taxable value and GST rate from the same priced order the invoice was built
  from, so a later price change cannot move the credit. Buyer surface:
  `POST /returns` (`return:write`) raises lines against a delivered order, capped
  at the ordered quantity minus every earlier non-rejected/cancelled return, so
  the same units cannot be credited twice. Admin: `GET /returns/:id` reads the
  lines and credit note; `POST /returns/:id/receive` (`return:receive`) locks the
  return, increments `warehouse_stock` under a row lock and writes a `RETURN`
  `stock_ledger_entry` in the same transaction; `POST /returns/:id/credit-note`
  (`credit-note:write`) reuses the pure `buildInvoice`, allocates a gapless `CN`
  number from `credit_note_sequence`, and moves the return to `CREDITED`. One
  note per return is enforced by a unique column as well as the state guard.
  Capabilities: added `return:write` (buyers) and `return:receive` (tenant admin,
  warehouse), granted `return:approve` to tenant admin/order manager/finance for
  the first time, and gave finance `return:read`. Contract **99 paths / 53
  schemas**. Verified locally: backend typecheck ✅, unit **614/614** (22 new),
  lint ✅ (21-warning baseline), boundaries ✅ (254 files), api-client **119/119**
  (4 new), admin typecheck/lint/build ✅ — 31 routes, workspace typecheck/lint/
  build **12/12, 8/8, 7/7**, `git diff --check` clean. **Not verified:** no
  browser render, live API, or DB-backed run — Docker was unavailable, so the new
  `returns-lifecycle` integration suite has run only in CI. Deliberately open:
  the buyer returns web page, partial receipt/inspection, order-status movement,
  and any posting to `Organisation.currentExposure` (that column is still not
  maintained by any flow).

- **2026-12-02 — Catalogue: categories.** Code commit `092829a`; this docs update
  follows. New `Category` model + migration
  (`20261202030000_category_persistence`) and an optional `product.category_id`
  (`ON DELETE SET NULL`, so deleting a category never deletes products).
  `GET /catalog/categories` (`catalog:read`) lists with search and paging and
  product counts; `POST`/`PATCH`/`DELETE` (`catalog:write`) create, rename and
  delete, each audited. Product create/update accept `categoryId` (update accepts
  `null` to clear), browse filters by category, and `ProductSummary` carries it.
  Added typed client methods and admin UI: a categories panel (add, rename,
  delete), a category filter and column on browse, and category selects in the
  create form and edit dialog. Contract **96 paths / 49 schemas**. Verified
  locally: backend typecheck ✅, unit **592/592** (6 new), lint ✅ (21-warning
  baseline), boundaries ✅ (253 files), api-client **115/115** (4 new), admin and
  website typecheck/lint/build ✅ — 31 and 18 routes, `git diff --check` clean.
  **Not verified:** no browser render or live API; the migration has not been
  applied locally, though CI's *Tests + coverage* job applied it from scratch in
  run 104. Categories are flat by design; images and XLSX import remain open.

- **2026-12-02 — Support: buyer conversation.** Code commit `561c72d`; this docs
  update follows. New `support_message` table (migration
  `20261202020000_support_message_persistence`) with a tenant-scoped row per
  message. Buyer surface: `POST /support/tickets` raises for the caller's
  organisation, `GET /support/tickets/mine` lists it, `GET
  /support/tickets/mine/:id` reads the thread, `POST
  /support/tickets/mine/:id/messages` replies. Internal notes are excluded **in
  the query**, and another organisation's ticket is a 404. A buyer reply on a
  `RESOLVED` ticket reopens it; `CLOSED` is terminal. Staff: `GET
  /support/tickets/:id` reads the full thread and `POST
  /support/tickets/:id/messages` replies, optionally as an internal note, both
  behind `support:manage`. Added typed client methods and UI on both sides — an
  admin thread panel with the internal-note toggle, and a website `/support`
  page to raise, list and reply. Contract **94 paths / 47 schemas**. Verified
  locally: backend typecheck ✅, unit **586/586** (10 new), lint ✅ (21-warning
  baseline), boundaries ✅ (250 files), api-client **111/111** (4 new), admin
  and website typecheck/lint/build ✅ — 31 and 18 routes, `git diff --check`
  clean. CI run 102 at the docs head `b255f6d` applied the new migration from
  scratch and was green on *Tests + coverage*, *Lint · Typecheck · Boundaries*,
  *Security scans* and *Build*. **Not verified:** no browser render or live API;
  no notification is sent to the counterparty.

- **2026-12-02 — Catalogue: CSV bulk import.** Code commit `b802a1e`; this docs
  update follows. `POST /catalog/products/import` (`catalog:import`) takes CSV
  text plus an optional `dryRun`. A pure parser handles quoted cells, doubled
  quotes, CRLF and a BOM; required columns are `name, schedule, price`, with
  strength/pack/hsn/gst/composition/salt aliases optional. Every error is
  collected with its physical line number, duplicates within the file are
  rejected, and the file is capped at **500 rows**. The dry run and the apply
  share the parser, so the preview cannot disagree with the write; an apply with
  any error writes nothing. A valid apply creates every row in one transaction
  and records one audited `catalog.product.imported` event with the count.
  Added `importProducts()` to the typed client and an admin Import CSV panel
  (file or paste, template, dry run, apply, error table). Contract **89 paths /
  45 schemas**. Verified locally: backend typecheck ✅, unit **576/576** (12
  new), lint ✅ (21-warning baseline), boundaries ✅ (249 files), api-client
  **107/107** (1 new), admin typecheck/lint/build ✅ — 31 routes,
  `git diff --check` clean. CI run 100 at the docs head `3e4a903` was green on
  the four affected jobs. **Not verified:** no browser render or live API; XLSX
  is not accepted, CSV only. The parser's case-insensitive-header bug was found
  by its own tests before commit.

- **2026-12-02 — Reports: CSV export.** Code commit `f4b86c3`; this docs update
  follows. `report:export` had a capability and no consumer. `GET
  /reports/summary/export` now returns the same aggregates as the dashboard as
  `text/csv`, bounded by the same ISO window, behind `report:export`.
  `summaryToCsv` is a pure, unit-tested serialiser; every value is RFC 4180
  quoted, including caller-supplied period bounds, so a crafted `to` cannot
  inject a cell. The api-client gained `unwrapText` (used with
  `parseAs: 'text'`) and `exportCsv()`, and the admin Reports screen shows an
  Export CSV button only when the capability is held. Contract **88 paths / 44
  schemas**. Verified locally: backend typecheck ✅, unit **564/564** (4 new),
  lint ✅ (21-warning baseline), boundaries ✅ (247 files), api-client **106/106**
  (1 new), admin typecheck/lint/build ✅ — 31 routes, `git diff --check` clean.
  CI run 98 at the docs head `7763fac` was green on the four affected jobs.
  **Not verified:** no browser render or live API.

- **2026-12-02 — Admin: manual order status transitions.** Code commit `699dc1a`;
  this docs update follows. The backend and typed client already exposed
  confirm/process/dispatch/deliver/cancel, but the admin order detail was
  read-only. It now offers a status control limited to transitions the canonical
  `ORDER_TRANSITIONS` machine allows **and** that have a dedicated endpoint, so
  no button can 404; fulfilment moves need `ORDER_APPROVE`, cancel accepts
  `ORDER_CANCEL` or `ORDER_APPROVE`, an optional reason is recorded, and the
  history refreshes on success. UI-only: no schema, endpoint or contract change
  (still 87 paths / 44 schemas). Verified locally: admin typecheck ✅, lint ✅,
  `next build` ✅ — 31 routes, `git diff --check` clean. CI run 96 at the docs
  head `122c753` was green on the four affected jobs. **Not verified:** no
  browser render or live API. The Phase 1 buyer approval queue and catalogue
  CRUD UI remain open.

- **2026-12-02 — B2 returns: approve/reject decisions.** Code commit `9ede883`;
  this docs update follows. `POST /returns/:id/approve` and `POST
  /returns/:id/reject` behind `return:approve` lock the request, require
  `REQUESTED`, record `decidedAt`/`decidedBy` and the decision reason (mandatory
  to reject), and audit `return.request.approved|rejected` with the status
  change. The admin returns screen gains a reason input and Approve/Reject on
  open requests. **Receiving the goods and crediting the buyer are deliberately
  absent:** `return_request` carries no lines or quantities, so stock and money
  would have to be guessed. That is a separate slice — return lines, then the
  stock ledger, then a credit note. Contract **87 paths / 44 schemas**. Verified
  locally: backend typecheck ✅, unit **560/560** (6 new), lint ✅ (21-warning
  baseline), boundaries ✅ (246 files), api-client **105/105** (2 new), admin
  typecheck/lint/build ✅ — 31 routes, `git diff --check` clean. CI run 94 at the
  docs head `d5a1296` was green on the four affected jobs. **Not verified:** no
  browser render, live API or DB-backed suite.

- **2026-12-02 — B2 logistics: create, dispatch and status writes.** Code commit
  `59c188d`; this docs update follows. `POST /logistics/shipments`
  (`logistics:write`) creates a shipment against a `CONFIRMED`/`PROCESSING`/
  `PARTIALLY_DISPATCHED` order, copies its organisation, generates
  `SHP-XXXXXXXX`, and audits. `POST /logistics/shipments/:id/dispatch` locks the
  row, requires `CREATED`, records transporter/tracking/expected delivery and
  sets `DISPATCHED`. `POST /logistics/shipments/:id/status` enforces the shared
  `SHIPMENT_TRANSITIONS` map (`DELIVERED`/`CANCELLED` terminal,
  `DELIVERY_FAILED → DISPATCHED` a re-dispatch), requires a reason for a failed
  delivery, and sets `deliveredAt`/`failureReason` from the transition. Order
  status and stock are deliberately untouched — partial dispatch needs
  line-level quantities and is a separate slice. The admin logistics screen now
  has a create form and per-shipment dispatch/cancel or next-status control.
  Contract **85 paths / 42 schemas**. Verified locally: backend typecheck ✅,
  unit **554/554** (10 new), lint ✅ (21-warning baseline), boundaries ✅ (244
  files), api-client **103/103** (3 new), admin typecheck/lint/build ✅ — 31
  routes, `git diff --check` clean. CI run 92 at the docs head `56e17ab` was
  green on the four affected jobs. **Not verified:** no browser render, live API
  or DB-backed suite; order-status propagation is not implemented.

- **2026-12-02 — B2 support: assignment and status writes.** Code commit
  `c59e79d`; this docs update follows. `POST /support/tickets/:id/assign`
  (`support:manage`) locks the ticket, refuses a closed ticket, and requires an
  active tenant user; an `OPEN` ticket becomes `IN_PROGRESS`. `POST
  /support/tickets/:id/status` enforces the shared `SUPPORT_TICKET_TRANSITIONS`
  map (`CLOSED` terminal, `RESOLVED → OPEN` a deliberate reopen), sets
  `resolvedAt`/`closedAt` from the transition, and records from/to plus an
  optional note on the audit row. The admin screen now offers a per-ticket
  assignee picker (or a user-id input without `user:read`) and only the allowed
  next statuses. Contract **83 paths / 39 schemas**. Verified locally: backend
  typecheck ✅, unit **544/544** (9 new), lint ✅ (21-warning baseline),
  boundaries ✅ (242 files), api-client **100/100** (2 new), admin
  typecheck/lint/build ✅ — 31 routes, `git diff --check` clean. CI run 90 at
  the docs head `e732201` was green on the four affected jobs. **Not verified:**
  no browser render, live API or DB-backed suite. Buyer-side ticket raising and
  threading remain a separate surface.

- **2026-12-02 — B2 users/roles: invite and role assignment.** Code commit
  `9219f99`; this docs update follows. `POST /users/invite` (`user:write`)
  creates a `PENDING_VERIFICATION` account with an argon2 hash of a random
  unknown password, assigns tenant roles, audits, and issues a reset code so the
  invitee claims the account through the existing flow. Delivery is best-effort:
  the account is committed even if mail fails, and forgot-password still works.
  Email/phone are normalised and a duplicate contact is a 409. `POST
  /users/:id/roles` and `DELETE /users/:id/roles/:roleId` grant and revoke tenant
  roles only (a global `SUPER_ADMIN` is unreachable), refuse self-editing, audit
  the change, and invalidate the user's cached session grants so it applies on
  the next request. Also added `PasswordService.hashUnknown()` and the admin
  invite form + per-user role editor. Contract **81 paths / 37 schemas**.
  Verified locally: backend typecheck ✅, unit **535/535** (10 new cases), lint ✅
  (21-warning baseline), boundaries ✅ (240 files), api-client **98/98** (3 new),
  admin typecheck/lint/build ✅ — 31 routes, `git diff --check` clean. CI run 88
  at the docs head `8d29e23` was green on *Tests + coverage*, *Lint · Typecheck ·
  Boundaries*, *Security scans* and *Build*. **Not verified:** no browser render,
  live API or DB-backed suite. The remaining users/roles work is a buyer-facing
  support/ticket surface, not this module.

- **2026-12-02 — A9: dependency-audit gate cleared.** Code commit `54f7570`;
  this docs update follows. Upgraded `next` 16.3.5 → **16.4.6** (website, admin)
  and `zod` 3.24.1 → **4.6.7** (backend, website, admin, mobile). The four zod
  call sites compile unchanged; `@expo/cli` still resolves under the forced 4.x.
  `npm audit fix` lifted the transitive highs within declared ranges
  (`@grpc/grpc-js`, `body-parser`, `cross-spawn`, `multer`, `node-forge`,
  `proxy-addr`, `sharp`, `shell-quote`, `source-map-js`, `systeminformation`,
  `ws`). `check:audit` now reports **0 high/critical**; the three accepted
  `multer` entries were stale and removed. 20 low/moderate advisories remain
  below the gate. Verified: backend unit **525/525**, api-client **95/95**,
  typecheck + lint for every workspace, backend/website/admin builds on Next
  16.4.6, boundaries (239 files), `expo config`. **Confirmed in CI run 86**:
  *Security scans* ✅ and *Build* ✅ — the container scan with it, so A10 is
  observed green too (the exact old CVE was never isolated). Note the shell's
  `NODE_ENV=production` makes npm omit dev dependencies — use
  `npm install --include=dev` or the dev types disappear.

- **2026-12-02 — B2 users/roles: account status and capability writes.** Code
  commit `fdb354e`; this docs update follows. No migration: it writes the
  existing `user`, `role_capability` and `session` tables. Four routes:
  `POST /users/:id/deactivate` (`user:deactivate`, refuses self-deactivation,
  audits, then revokes every session with `ADMIN_FORCED`),
  `POST /users/:id/reactivate` (`user:write`, from `DEACTIVATED`/`SUSPENDED`
  only), `POST /roles/:id/capabilities` and
  `DELETE /roles/:id/capabilities/:capability` (`role:write`, tenant roles only,
  unknown capabilities rejected against the shared enum). Grant/revoke audits in
  the transaction, then invalidates both the role cache and the affected session
  grants so the change applies immediately rather than after the 5-minute TTL.
  Both query services gained `getById` with a shared projection, so the
  post-write response cannot drift from the viewer. Contract regenerated to
  **78 paths / 35 schemas**. Verified locally: backend typecheck ✅, unit
  **525/525** (13 new cases), lint ✅ (21-warning baseline), boundaries ✅ (239
  files), api-client **95/95** (4 new cases), admin typecheck/lint/build ✅ — 31
  routes, `git diff --check` clean. CI run 84 at the docs head `8194563` had
  *Tests + coverage* ✅ and *Lint · Typecheck · Boundaries* ✅; the known gates
  stayed red. **Not verified:** no browser render, live API, DB-backed suite or
  concurrency test. Invite/create and role assignment remain out of scope.

- **2026-12-02 — B2 support: read-only viewer + new model.** Code commit
  `422c3f2`; this docs update follows. Added the `support_ticket` table (new
  migration `20261202010000_support_ticket_persistence`) and
  `GET /support/tickets` behind `support:manage`: tenant-scoped, filtered by
  status/priority/category/organisation/order/assignee/subject and paged newest
  first. No raise/assign/resolve route — those notify a counterparty and are an
  audited write slice. `SupportTicket` is registered in the tenant-scoping
  extension. New shared `SupportTicketSummary` types and status/priority/category
  enums, `createSupportApi`, contract regenerated to **74 paths / 34 schemas**,
  unit and contract tests, and a `/support` screen with a nav entry. Verified
  locally: backend typecheck ✅, unit **512/512** (5 new support cases), lint ✅
  (21-warning baseline), boundaries ✅ (236 files), api-client **91/91**, admin
  typecheck/lint/build ✅ — 31 routes incl. `/support`, `git diff --check` clean.
  **Not verified:** no browser render, live API, DB-backed suite, or migration
  applied to a real database.

- **2026-12-02 — B2 logistics: read-only viewer + new model.** Code commit
  `6472ac6`; this docs update follows. Added the `shipment` table (new migration
  `20261202000000_shipment_persistence`) and `GET /logistics/shipments` behind
  `logistics:read`: tenant-scoped, filtered by status/organisation/order/tracking
  number and paged newest first. No create/dispatch/delivery route — those change
  stock and order status and are a separate audited slice. `Shipment` is
  registered in the tenant-scoping extension. New shared `ShipmentSummary` types
  and `ShipmentStatus` enum, `createLogisticsApi`, contract regenerated to
  **73 paths / 34 schemas**, unit and contract tests, and a `/logistics` screen
  with a nav entry. Verified locally: backend typecheck ✅, unit **507/507**
  (5 new shipment cases), lint ✅ (21-warning baseline), boundaries ✅ (231
  files), api-client **89/89**, admin typecheck/lint/build ✅ — 30 routes incl.
  `/logistics`, `git diff --check` clean. **Not verified:** no browser render,
  live API, DB-backed suite, or migration applied to a real database.

- **2026-12-01 — B2 returns: read-only viewer + new model.** Code commit
  `38288f2`; this docs update follows. Added the `return_request` table (new
  migration `20261201000000_return_persistence`) and `GET /returns` behind
  `return:read`: tenant-scoped, filtered by status/organisation/reason and paged.
  No approve/receive/credit route — those change stock and money and are a
  separate audited slice. `ReturnRequest` is registered in the tenant-scoping
  extension. New shared `ReturnRequestSummary` types and `ReturnStatus` enum,
  `createReturnsApi`, contract regenerated to 72 paths / 34 schemas, unit and
  contract tests, and a `/returns` screen with a nav entry. Verified locally:
  backend typecheck ✅, unit **502/502** (5 new return cases), lint ✅
  (21-warning baseline), boundaries ✅ (226 files), api-client **87/87**, admin
  typecheck/lint/build ✅ — 29 routes incl. `/returns`, `git diff --check`
  clean. **Not verified:** no browser render, live API, DB-backed suite, or
  migration applied to a real database.

- **2026-12-01 — B2 pricing: read-only simulator.** Code commit `d18a84b`;
  this docs update follows. `POST /pricing/simulate` is behind `pricing:read`
  and runs the same engine the cart and invoice use, against the caller's base
  prices and the organisation's real price-list overrides. It writes nothing and
  returns priced lines plus totals. The simulator surfaced two latent defects
  before commit: the reports controller was returning a bare resource instead of
  the `{ data }` envelope the client's `unwrap` expects (fixed in the same
  commit), and the simulator's body type is mutable where the shared type is
  readonly (handled in the client). Contract regenerated to 71 paths / 34
  schemas. Verified locally: backend typecheck ✅, unit 497/497 (no new case —
  the engine is already covered by `pricing-engine.spec.ts`), lint ✅
  (21-warning baseline), boundaries ✅ (221 files), api-client 85/85, admin
  typecheck/lint/build ✅ — 28 routes incl. `/pricing`, `git diff --check`
  clean. **Not verified:** no browser render, live API or DB-backed suite.

- **2026-12-01 — B2 jobs: read-only outbox viewer.** Code commit `c720217`;
  this docs update follows. `GET /jobs` is behind `job:manage`, tenant-scoped,
  filtered by status/event type/aggregate type and paged. It reads the existing
  `OutboxEvent` table — no new queue, no new migration — and never selects the
  `payload` column, which can hold order and organisation data. There is no
  retry or purge route: both change delivery and need an audited write slice.
  `job:manage` was absent from every seeded role, so it was added to
  `TENANT_ADMIN`; the seed reconciles system-role capabilities, but **an existing
  database must be re-seeded** before the nav entry appears. Contract regenerated
  to 70 paths / 32 schemas. Verified locally: backend typecheck ✅, unit
  **497/497** (6 new job cases), lint ✅ (21-warning baseline), boundaries ✅
  (219 files), api-client **84/84**, admin typecheck/lint/build ✅ — 27 routes
  incl. `/jobs`, `git diff --check` clean. **Not verified:** no browser render,
  live API, DB-backed suite, or re-seed of an existing database.

- **2026-12-01 — B2 reports: read-only summary API + admin screen.** Code commit
  `1842a43`; this docs update follows. `GET /reports/summary` is behind
  `report:read`, tenant-scoped, and accepts an optional inclusive ISO window.
  It aggregates existing tables in the database — orders by status and total,
  captured/refunded payments, issued invoices and pending prescriptions — so no
  new model or migration was needed. Decimal sums are rendered from Prisma's
  `Decimal.toString()`, never a JS float. There is no export route:
  `report:export` is a separate capability with a different bulk-disclosure
  risk. New shared `ReportSummary` types, `createReportsApi`, contract
  regenerated to 69 paths / 32 schemas, unit and contract tests, and a `/reports`
  screen with the date window and a nav entry. **A real bug was caught here:**
  spreading two objects keyed `createdAt` dropped the lower bound whenever `to`
  was supplied; the unit test failed first, and the bounds are now built as one
  object. Verified locally: backend typecheck ✅, unit **491/491** (5 new report
  cases), lint ✅ (21-warning baseline), boundaries ✅ (214 files), api-client
  **82/82**, admin typecheck/lint/build ✅ — 26 routes incl. `/reports`,
  `git diff --check` clean. CI run 79: *Tests + coverage* ✅ and *Lint ·
  Typecheck · Boundaries* ✅; the known gates stayed red. **Not verified:** no
  browser render, live API or DB-backed suite.

- **2026-12-01 — users/roles viewer: no-access guard.** Code commit `7159845`.
  A direct `/users` visit by staff with neither `user:read` nor `role:read` left
  both tab queries disabled and rendered an endless skeleton. The screen now
  shows an explicit no-access card; the API still 403s and remains the control.
  Verified locally: admin typecheck ✅, lint ✅ and `next build` ✅ (25 routes);
  `git diff --check` clean. Not verified in a browser.

- **2026-12-01 — B2 users/roles: read-only API + admin viewer.** Code commit
  `ad1eb25`; this docs update follows. `GET /users` (`user:read`) and
  `GET /roles` (`role:read`) are tenant-scoped, filtered and paged reads with
  **no write route**. Both query services select only the columns they map:
  password hashes, TOTP secrets, recovery-code digests and lockout counters never
  leave the server. New shared `UserSummary`/`RoleSummary` and page types,
  `createUsersApi`/`createRolesApi`, and a `/users` screen with Users/Roles tabs
  — each query gated by its own capability and each nav entry visible via
  `canAny`. The nav item type now accepts a capability array. Contract
  regenerated: 68 paths / 32 schemas. Verified locally: backend typecheck ✅,
  unit **486/486** (11 new users/roles cases), backend lint ✅ (21-warning
  baseline, 0 errors), module boundaries ✅ (209 files), api-client **81/81**
  incl. two new endpoint cases, admin typecheck/lint ✅ and `next build` ✅ —
  25 routes incl. `/users`, `git diff --check` clean. CI at head `413b16d`
  (run 70): *Tests + coverage* ✅ and *Lint · Typecheck · Boundaries* ✅;
  *Security scans*, *Mobile auth* and *Build* ❌ — Build also failed at run 69
  before this slice and has not been diagnosed here. **Not verified:** no browser
  render, no live API call, no DB-backed suite (Docker unavailable).

- **2026-11-30 — B2 audit trail: read-only API + admin viewer.** Code commit
  `6596f38`; this docs update follows. `GET /audit/logs` is a tenant-scoped,
  filtered and paged read behind `audit:read`, with **no write route** to match
  the append-only table. The tenant is filtered both by the Prisma scoping
  extension and explicitly in the query service, and ordering is
  `createdAt desc, id desc` so pages cannot repeat rows with equal timestamps.
  New shared `AuditLogSummary`/`AuditLogPage`, `createAuditApi`, and an admin
  screen with action/entity/outcome/correlation filters and an expandable diff
  (`/audit`, nav behind `audit:read`). Contract regenerated: 66 paths / 32
  schemas. Verified locally: backend typecheck ✅, unit **476/476** (4 new
  audit-query cases), backend lint ✅ (21-warning baseline), module boundaries
  ✅ (204 files), api-client **78/78** incl. two new audit contract cases,
  admin typecheck/lint ✅ and `next build` ✅ — 24 routes. **Not verified:** no
  DB-backed suite (Docker unavailable), no browser render, no live API call.
  On runs 65–68, *Lint · Typecheck · Boundaries* ✅ and *Tests + coverage* ✅
  reported green whenever they completed (so the new unit/contract tests and
  the coverage gate pass on a runner); *Security scans* ❌ and *Mobile auth
  (live API)* ❌ are the known A9/A4 gates. Several of these runs were later
  cancelled by subsequent pushes — check the newest run rather than inheriting
  a conclusion from this line.

- **2026-11-30 — B2 admin payments screen.** Code commit `206eb9d`; this docs
  update follows. The finance viewer at
  `admin-portal/src/features/payments/components/payments-screen.tsx` reads
  `GET /payments` with status/organisation/order filters and paging, expands a
  row through `GET /payments/{id}`, and offers `POST /payments/{id}/refund`
  only to staff holding `payment:refund` and only for `CAPTURED` rows, with a
  required reason. Malformed UUID filters are rejected client-side so they
  cannot turn into a 400; the capability check hides the control, while the API
  remains the authority on every request. `/payments` is in the RBAC-aware nav
  behind `payment:read`. This closes the one explicit B2 follow-up named in A11.
  Verified locally: admin typecheck ✅, eslint ✅ (0 problems), `next build` ✅
  — 23 routes, including `/payments`; `git diff --check` clean. In CI, **run 65**
  (head `19f63b7`) passed *Lint · Typecheck · Boundaries* ✅ and *Tests +
  coverage* ✅; *Security scans* ❌ and *Mobile auth (live API)* ❌ are the known
  A9/A4 failures, and *Build* was still running at the last check. **Not
  verified:** no browser render, no call against a live API, and no DB-backed
  suite (Docker unavailable here).

- **2026-11-27 — closed A11: P6 Payments end to end.** Code commit `926b287`.
  The earlier `[x]` was false — the module held only its two pure domain files.
  It now has: `Payment` + `PaymentEvent` models and migration
  `20261127000000_payments` (both classes registered in the tenant-scoping
  extension); `PaymentRepository` port + Prisma adapter; a mock gateway adapter
  behind `PaymentGateway` (no credentials, no network); `PaymentService` that
  prices the intent from the persisted order total, replays the same payment on
  a repeated idempotency key, verifies webhook HMACs before any database read,
  maps gateway events through the pure ledger, and initiates refunds only from
  `CAPTURED`. Five routes: `/payments/intents`, `/payments`, `/payments/{id}`,
  `/payments/{id}/refund` and the public signed `/payments/webhooks`.
  The duplicate-webhook guarantee is a unique `gateway_event_id` index inside
  the same transaction that appends the ledger row, so two deliveries cannot
  credit twice; a bad signature is a 400 and never touches the database.
  Contract regenerated (65 paths / 32 schemas), `createPaymentsApi` added,
  shared `PaymentSummary`/`PaymentPage` shapes, and a `PROCESSING` state added
  to the existing shared `PaymentStatus` enum. Verified: backend unit
  **472/472** (10 new payment-service cases), api-client **76/76** (13 new),
  `prisma validate`, full typecheck/lint/build (21-warning baseline), module
  boundaries (201 files), `git diff --check`. **Not verified:** no DB-backed
  suite ran — Docker is unavailable here, so the unique-index behaviour is
  asserted at the service seam, not against Postgres; no admin payment screen
  (B2 scope); no webhook exercised over HTTP against a live API.

- **2026-11-27 — closed A12 (Swagger DTO audit).** Code commit `b7aeedc`, docs
  update to follow: audited all 13 backend DTO files and the whole committed OpenAPI
  document for the prescription defect class (`type: object` with no shape →
  `Record<string, never>` in the generated client). No further instances: every
  union/array field already states `type`/`nullable`/`enum` explicitly or
  reflects to a usable array type, and no object or array schema in `openapi.json`
  lacks a shape. Added two regression tests to
  `packages/api-client/test/contract.spec.ts`: one walks the entire OpenAPI
  document for shape-less objects and arrays, the other rejects
  `Record<string, never>` on a field (the two generator top-level stubs are
  allowed). Both were verified to fail when the defect was temporarily
  reintroduced, in `openapi.json` and in `schema.ts` respectively, and both
  files were restored from git afterwards. Regenerating the document produced
  no diff; api-client typecheck ✅ and **63/63** tests pass. The code change and
  this backlog update are committed separately, as usual.

- **2026-11-26 — reconciliation, client tests, a storefront slice and a
  pharmacist queue.** Four commits pairs, all pushed through `a0b40dd`:
  - `db825fe` / `8701424` — **A1**: READMEs and docs 01/02/03/05/07/08/09/10/12/14/15
    now say npm, Next 16, plain HTML tables and Jest; uninstalled stack choices
    are marked target intent. The root README's stale 🟢 run-26 claim became the
    red run-57 status.
  - `c3dfcc1` / `af67c2a` — **A2**: 55 contract tests in `packages/api-client/test`
    (injected fetch, no live API), wired into CI's Tests + coverage job.
    Reintroducing the `unwrap()` pagination defect makes them fail; it was
    verified by temporarily breaking `catalog.list` and reverting.
  - `0a211b3` / `cde4bc6` — **P12 slice**: catalogue browse, salt search, product
    detail with add-to-cart, cart quantity/remove and checkout, all on the typed
    client. Mobile typecheck (both configs), lint and 11 new pure cart tests pass.
  - `b67f63b` / `a0b40dd` — **B2 slice**: `/prescriptions` admin queue with
    status filter, paging and approve/reject (rejection needs a reason), plus a
    typed `createPrescriptionsApi`. Its tests found that optional prescription
    DTO fields had no Swagger type and generated as `Record<string, never>`;
    DTO annotations were fixed, `openapi.json` and the client regenerated, and
    the diff verified to contain only those fields.

  Verified locally: api-client **61/61** tests, api-client/admin/backend
  typechecks, admin lint (0 errors), admin `next build` (22 routes), backend lint
  (21-warning baseline), `git diff --check` clean. **Not verified:** no browser
  render of any admin screen, no device render of any mobile screen, and no
  DB-backed suite run here (Docker daemon unavailable). Per-job CI results need
  an authenticated request. An audit of the code also found that **P6 Payments
  is marked `[x]` in the plan but is domain-only** — recorded as A11 in the
  backlog rather than silently carried forward as done.

- **2026-11-25 (later still) — started P12 with the one feature that needs no
  native module: order history + reorder.** `callAuthed` previously accepted only
  an `AuthApi`, so no other module could use the app's single-flight refresh; it
  now delegates to a generic `callAuthedClient(client => …)` while keeping the
  old signature for auth callers. The new Orders tab lists the tenant buyer's
  orders with the typed client and adds a prior order's lines to the cart with
  the same idempotency-key helper registration uses. It deliberately stops short
  of placing the order — prescription and price checks belong at checkout.

  Verified: mobile typecheck (both configs) ✅, mobile lint 0 problems ✅. Not
  verified: no device or simulator render, and the mobile integration suite
  still needs a live API; the tab's runtime behaviour against a seeded account
  is therefore unverified. Push, barcode scan and prescription upload remain —
  all three need Expo modules that are not installed here.

- **2026-11-25 (later) — closed the deferred invoice PDF.** The planned next
  item after the viewers was a printable invoice. No PDF library is installed,
  and installing one is exactly the kind of change that should not sneak into a
  money-path module, so the renderer in
  `backend/src/modules/invoicing/domain/invoice-pdf.ts` emits the fixed PDF
  grammar directly: A4 pages, standard Helvetica, computed xref offsets,
  continuation pages after 26 lines. It takes the already-reconciled decimal
  strings from `getById` and does no arithmetic — a printable copy must not
  recompute the invoice it claims to show. ASCII-only text keeps the bytes valid
  for the standard fonts; `₹` becomes `INR ` rather than a broken glyph.

  `GET /invoices/:id/pdf` reuses the same scoped read as `getById`, so a buyer
  still cannot fetch another organisation's invoice through the PDF route. The
  contract was regenerated (60 paths / 29 schemas), `createInvoicesApi` gained a
  `downloadPdf()` that returns a `Blob` through `parseAs: 'blob'`, and the
  invoice viewer gained a PDF button.

  Verification worth keeping: four new unit cases cover header/xref integrity,
  escaped delimiters, unicode replacement and pagination; the backend unit suite
  is **462/462**. The generated PDF was then parsed by an *independent* library
  (`pypdf`): one page, invoice number and grand total both extracted — so the
  xref offsets and stream lengths are right, not merely self-consistent.
  Backend typecheck ✅, backend lint 0 errors (21 baseline warnings) ✅, module
  boundaries 192 files ✅, api-client/admin typecheck ✅, admin lint ✅,
  `next build` ✅. The route has not been exercised over HTTP against a live
  database; that remains a gap.

- **2026-11-25 — resumed at P11; found a contract defect before writing the first
  viewer screen.**

  The resume point said to build the price-list, stock, credit and invoice viewer
  screens on top of the read APIs landed with the first two P11 screens. Reading
  the client before consuming those APIs found a defect that already affects the
  catalogue, salt search, orders, invoices and schemes screens:

  **Every paginated endpoint was being unwrapped as a single resource.**
  `TransformInterceptor` deliberately does not wrap everything: a collection is
  `{ data: [...], meta: {...} }`, while a single resource is `{ data: resource }`.
  `unwrap()` tests for a `data` key and returns its value, so on a page it handed
  callers the bare rows array and dropped `meta`. A screen reading `result.meta`
  (catalogue, salt search, schemes) would have crashed on the first live render;
  one reading `result.data` would have been empty. Nothing in the typecheck could
  catch it — both shapes are asserted as the same generic type.

  Fixed by adding `unwrapPage()` to `@medichain/api-client`, which returns the
  whole body after checking it really is `{ data: array, meta: object }`, and
  switching the five paginated endpoints (catalogue, search, orders, invoices,
  schemes) to it. Verified at runtime against a stubbed 200 response:
  `unwrap()` → `[{id:'1'}]`, `unwrapPage()` → `{data:[…],meta:{…}}`.
  `npm run build:shared` and `npm run build --workspace=@medichain/api-client`
  pass. The new viewers will use `unwrapPage()` from the outset.

  **Still not verified:** no browser render of any admin screen in this
  environment (no live API with seeded data and no headless browser run); the
  contract fix is checked at the client boundary, not end to end.

  Then the first viewer landed: **`/price-lists`**. A `createPriceListsApi`
  factory in `@medichain/api-client` wraps the two existing read endpoints; the
  screen lists every list with status and name filters, shows tiered lines and
  assigned customer ids on expansion, and pages with the server's `meta`. Read
  only: the API requires `pricing:read`, and the nav entry is hidden without it.
  Verified: api-client build ✅ · admin typecheck ✅ · admin lint 0 problems ✅ ·
  `next build` ✅ — 18 routes, including `/price-lists`. Not rendered in a browser.

  Second viewer: **`/stock`**. `createStockApi` wraps the two inventory read
  endpoints; the screen filters by exact product/warehouse id and shows batch,
  expiry, on-hand, reserved and the DB-derived available quantity as decimal
  strings. Stock moves only through transactions, so the screen is read-only.
  Verified the same four gates: api-client build ✅, admin typecheck ✅, admin
  lint 0 problems ✅, `next build` ✅ — 19 routes, including `/stock`.

  Third viewer: **`/credit`**. `createCreditApi` wraps `/credit/summary`; the
  screen filters by name and organisation status and shows limit, exposure and
  available as decimal strings. It reports the transactional balance only —
  there is no persisted credit ledger to show as history, and inventing one in
  the UI would imply an audit trail that does not exist. Typecheck initially
  caught an unused filter state I had left behind; fixed before committing.
  Verified: api-client build ✅, admin typecheck ✅, admin lint 0 problems ✅,
  `next build` ✅ — 20 routes, including `/credit`.

  Fourth viewer, and the last one: **`/invoices`**. It reuses the existing
  `createInvoicesApi` factory — the one defect fix at the start of this pass was
  what made its paged list usable. The screen filters by status and order id and
  expands to the stored line tax (CGST/SGST/IGST shown separately, so an
  intra-state line is not misread as half-taxed) and reconciled totals. Issue and
  cancel stay out of the UI: both are money-path mutations that deserve their own
  workflow. P11's viewer scope is now complete. Verified: admin typecheck ✅,
  admin lint 0 problems ✅, `next build` ✅ — 21 routes, including `/invoices`.
  Still deferred: the invoice PDF (presentation, not a money-path risk) and P12
  mobile.

- **2026-09-30 — closed P7's verification gap. Two real defects, and one of mine.**

  The pass started with the thing three previous sessions said to do first: bring
  the database up. It had never run locally. It now has.

  **The database.** Docker Desktop was not running; the service was stopped and the
  `medichain-pg-dev` / `medichain-redis-dev` containers (which match the ports in
  `backend/.env`: 55432 and 56379) were exited. Note the compose file publishes
  5432/6379 and is *not* what `backend/.env` points at — using it gives a
  database the tests cannot see. After starting Docker, `db:migrate` applied
  **three** previously-unapplied migrations — `20260926000000_pricing_persistence`,
  `20260926060000_scheme_persistence` and `20260929000000_invoicing` — so the
  scheme migration from P3 is now applied *and* seeded, which had been owed since
  2026-09-27. `prisma migrate deploy` was used rather than `migrate dev`; nothing
  here needs a shadow database.

  **The tests.** Two new files, following the pattern the Phase 1 suites set
  (real database, hand-assembled services, own tenant so the fixtures cannot
  collide):

  - `test/integration/invoicing.integration-spec.ts` — 26 tests. Intra-state
    CGST/SGST vs inter-state IGST, per-line tax snapshotted, an order-level
    discount taxed on the *discounted* value, whole-rupee round-off within ±0.50
    and its exact value when declined, header/lines reconciling to the paisa, the
    gapless number consuming exactly one sequence position, replay returning the
    same invoice and consuming no second number, a cancelled invoice releasing the
    order for a fresh one, all five fail-closed paths (missing HSN, missing buyer
    state, missing tenant state, cancelled order, empty order), cancel/audit, and
    the buyer-vs-staff read scope.
  - `test/concurrency/invoicing-numbering.concurrency-spec.ts` — 7 tests. Six
    concurrent issues of six orders get six distinct numbers forming an
    *uninterrupted run*; the counter agrees with the invoices committed; every
    invoice has its lines. Then five concurrent issues of *one* order.

  **Defect 1 — five tax documents for one order.** The last concurrency test
  failed: five concurrent issues of one order produced five invoices, numbered
  `000022`–`000026`. The service's business-level idempotency was a
  `findFirst`-for-a-live-invoice followed by an insert, and under `READ COMMITTED`
  both branches of that can run before either commits — so all five callers read
  "no existing invoice" and all five inserted. The unit suite could never have
  found this; there was no unit test for the race, because the race is not a
  property of the method in isolation. This is the duplicate-tax-document failure
  the service's own header comment says is worse than a duplicate order, and the
  idempotency guarantee was documented as holding.

  Fixed by locking the order row `FOR UPDATE` (via the existing `uow.lockById`)
  **before** the existence check, both inside the one transaction. Concurrent
  issuers for one order now serialise on the order, so the second reads what the
  first committed. Locking the *order* rather than an invoice row is deliberate:
  on the first issue there is no invoice row to lock, and the order is what the
  invariant is keyed on. The test also asserts the counter moved by exactly 1 — a
  fix applied to the insert but not the counter would still leave four permanent
  gaps.

  **Defect 2 — the same invoice, two different totals.** The replay path returned
  `existing.total.toString()` while the fresh path returned
  `draft.totals.grandTotal`. `Decimal.toString()` drops trailing zeros, so the
  first response said `"236.00"` and the replay said `"236"`. A caller comparing
  the two cannot tell whether the money changed or only its formatting did, and the
  API contract (`DecimalString`) does not say which scale to expect. Added
  `paisa()` to `money.vo.ts` — the stored column rendered at the paisa the domain
  already rounds at — and applied it to every money field leaving the service
  (`getById` totals and lines, `list`, the replay branch). Tax rate and quantity
  are deliberately left on `toString()`: forcing them to two places would invent
  precision they do not have.

  **Defect 3 — mine, and worth recording.** My own reconciliation assertion
  `total + roundOff === Σ lineTotal` was backwards. The builder computes
  `total = raw + roundOff`, so the correct relation is
  `total − roundOff === Σ lineTotal`. It failed on a correct invoice, and had it
  passed it would have passed for a header whose round-off was wrong in the
  opposite direction. Fixed, with a comment explaining the sign, because the whole
  value of this suite is that a failing assertion means something.

  Two fixture problems also surfaced and were fixed rather than worked around: the
  teardown could not cascade (`organisation.tenant` and `invoice.organisation` are
  `Restrict`, so the tenant has to be dismantled leaf-first), and the teardown has
  to run `runUnscoped`, since the scoping extension refuses tenant-scoped models
  with no request context rather than guessing. Both suites use their own tenant
  with fixed ids, tear it down completely, and set the documented
  `medichain.allow_audit_mutation` escape hatch for the `audit_log` rows — inside
  one transaction, so a partial teardown cannot leave rows for the next run.

  **One gap recorded rather than tested around.** `Product.gstRate` is
  `NOT NULL DEFAULT 0`, so a zero-rated line and a line whose rate was never
  entered are indistinguishable, and both produce a zero-tax invoice. 0% is a
  legitimate GST rate, so this is a real data-model gap rather than a fixture
  inconvenience. Noted here and carried into the Phase 3 plan; changing the column
  is a schema decision that belongs with invoicing+, not a test fix.

  **Verified:** typecheck (both configs) ✅ · lint 0 errors, 21 warnings (the
  unchanged baseline) ✅ · module boundaries, 153 files ✅ · unit suite **450/450**
  ✅ · integration 55/55 ✅ · concurrency 11/11 ✅ · **`test:all` 539/539 across 39
  suites** ✅ · **`check:coverage` passed** — all ten critical files ≥96%, global
  53.18% statements / 39.29% branches / 50.32% functions / 53.66% lines.

  **A third failure surfaced in CI, and it was not mine.** Run 45's *Security scans*
  job went **red** — *Dependency audit*, `GHSA-qhr7-859c-m2p7` and
  `GHSA-6j4f-fj2g-mc7p`, both high-severity uncontrolled-recursion DoS in
  `brace-expansion`. Nothing in this pass touched a dependency: the last commit to
  `package.json` was `e178fa7` on 2026-09-14. The advisories were *published* after
  run 44, so a gate that had been green for a month turned red on its own. That is
  the mirror image of the runs-31-to-42 story above and worth naming: a security
  gate going red is not evidence the commit under review caused it, and the useful
  move is to check *when* the finding appeared rather than to start auditing the
  diff.

  Fixed with `overrides` in `package.json` rather than `ACCEPTED` entries in
  `check-audit.mjs`, because these have fixed releases and the allow-list exists
  for advisories that have none. Scoped per major line
  (`brace-expansion@1`/`@2`/`@5`) — a global pin to `1.1.21` also resolves and is
  wrong: it forces `minimatch@10` and the Redocly chain, which need major 5, onto a
  version they do not declare support for, and npm flags that tree invalid. Scoped,
  it resolves with zero invalid edges. One mechanical note for next time: `npm
  install` reports "up to date" and rewrites nothing when only an override changed;
  `npm update brace-expansion` is what applies it.

  Everything else on run 45 was green: *Lint + Typecheck + Boundaries* ✅, *Tests +
  coverage* ✅, *Build* ✅. *Mobile auth (live API)* still fails at *Mobile auth
  flow* — the pre-existing, undiagnosed one.

  **Not verified, and it matters:** run 45 predates the dependency fix, so **the
  audit has not been observed green in CI**. Check after pushing.

  **Resume next session at P8** (Prescriptions). The invoice PDF and the admin
  scheme UI stay deferred — both are screens, not money-path risks.

- **2026-09-29 — completed P7 (invoicing).** Two commits, following the
  domain-first pattern. `9f35924` — pure GST core in
  `backend/src/modules/invoicing/domain/` (`tax.ts`, `invoice.builder.ts`,
  `invoice-numbering.ts`, `invoice.types.ts`): intra-state CGST/SGST vs
  inter-state IGST split, per-line tax summed (never computed on the total),
  HSN summary, whole-rupee round-off within ±0.50, gapless number formatting.
  Tests: hand-picked + invariants + the **1,000 generated-order
  reconcile-to-paisa property test against an independent oracle — the P7 exit
  criterion, green**. `eec34fe` — schema (`Invoice`/`InvoiceLine`/
  `InvoiceSequence`, `gstRate` on Product) + hand-written migration
  `20260929000000_invoicing` (`migrate diff` needs a live shadow DB, none
  reachable), `InvoicingService` issuing from an order in one transaction
  (fail-closed tax data, proportional discount distribution, idempotent
  re-issue, atomic `UPDATE … RETURNING` numbering, audit in-tx), controller +
  DTOs, tenant-scoping registration, AppModule wiring, contract regenerated
  (40 paths / 21 schemas) with invoice shapes in shared-types and an invoices
  endpoint module on the typed client. Verified: typecheck 12/12, lint back to
  the 0-error baseline, boundaries 153 files, unit suite **450/450**.
  Collateral repairs the gates exposed (all pre-existing, none from this
  pass): an `as any` in payment-ledger (deleted — the constructor already
  derives the key set), `prefer-const`/`require()` in its spec, barrel imports
  in credit/payments/invoicing, and two unused imports found in the previous
  pass.
  **Not verified, and it matters:** the invoicing migration has never
  been applied and no DB-backed invoicing test exists — owed before P7 closes.
  **Resume next session at P8** (Prescriptions).
- **2026-09-29 — pushed P7 and observed CI run 43.** `a4ee990..33fe5c2`,
  `main -> main`. Run 43 completed: *Lint + Typecheck + Boundaries* ✅, *Tests
  + coverage* ✅, *Build* ✅, *Security scans* ✅, *Mobile auth (live API)* ❌,
  *Deploy to dev* skipped. Two consequences. First, the P7 invoicing migration
  **does apply cleanly** — *Tests + coverage* migrates the database, so
  `20260929000000_invoicing` is proven sound SQL and the coverage gate passes
  with the new code; what remains owed is local, not structural: DB-backed
  invoicing specs (issue, gapless concurrency, idempotent re-issue) run through
  `test:all` + `check:coverage` on a developer machine. Second, `main` is red
  for the same pre-existing reason as runs 36–42 — the mobile integration suite
  (step 11, *Mobile auth flow*), never diagnosed for lack of the `api.log`
  artifact, which needs an authenticated request this environment cannot make.
  Nothing in this push caused it: every job this push could affect is green.
- **2026-09-28 — completed P4, P5, P6.** Three domain modules landed in one pass,
  following the same pure-domain pattern as P1–P3. All unit tests green, all
  committed and pushed.

  **P4 — Stock ledger domain** (`backend/src/modules/inventory/domain/`):
  - `quantity.vo.ts` — `Quantity` value object wrapping `decimal.js` (exact arithmetic
    for units like strips/tablets).
  - `batch.types.ts` — `Batch` interface (product, warehouse, batch number, expiry).
  - `ledger.types.ts` — `StockLedgerEntry` with `MovementType` (RECEIPT, SALE, RETURN,
    ADJUSTMENT, RESERVATION, RELEASE, EXPIRY, DAMAGE).
  - `stock-ledger.ts` — Immutable `StockLedger` with append-only entries. The invariant
    `Σ(entries) = stock_on_hand` is enforced by construction and verified by
    `verifyInvariant()`. Reservations tracked separately; `available = on-hand − reserved`.
  - `fefo.ts` — Pure FEFO allocation (earliest-expiring batch first, skips expired).
  - Tests: `test/unit/stock-ledger.spec.ts` — 24 tests including a 2000-case property
    test. Three real bugs found and fixed: (1) RESERVATION/RELEASE incorrectly treated
    as debits in `currentBalance`, (2) reservation validation missing, (3) negative
    balance check removed during refactor.
  - Commit: `68bcef3`.

  **P5 — Credit module** (`backend/src/modules/credit/domain/`):
  - `credit-ledger.ts` — Immutable `CreditLedger` with append-only entries. Balance
    tracks grants/pays/consumes; holds tracked separately. `availableCredit = limit −
    consumed − held` (clamps to zero). `CreditLimitExceededError` on over-extension.
    `DuplicateIdempotencyKeyError` on replay.
  - Tests: `test/unit/credit-ledger.spec.ts` — 17 tests including a 2000-case property
    test. Two real bugs found and fixed: (1) HOLD incorrectly treated as a balance debit,
    (2) `availableCredit` double-counting holds.
  - Commit: `5a960a5`.

  **P6 — Payments** (`backend/src/modules/payments/domain/`):
  - `payment-ledger.ts` — Payment state machine: `PENDING → PROCESSING → AUTHORIZED →
    CAPTURED → REFUNDED` (with `FAILED` and `CANCELLED` branches). Immutable
    `PaymentLedger` with append-only entries. Idempotency key enforcement.
    `PaymentStateTransitionError` on invalid transitions.
  - `webhook-signature.ts` — HMAC-SHA256 webhook signature verification (fail-closed).
    `InvalidWebhookSignatureError` on any validation failure.
  - Tests: `test/unit/payment-ledger.spec.ts` — 22 tests. One real bug found and fixed:
    `REFUND_INITIATED` mapped to `CAPTURED` status, creating an invalid `CAPTURED →
    CAPTURED` transition; fixed by allowing self-transitions for refund initiation.
  - Commit: `2a97286`.

  - **Resume next session at P7** (Invoicing — tax invoice, gapless numbering,
    CGST/SGST/IGST, HSN, PDF, round-off).

- **2026-09-25 — started Phase 2.** Completed **P1**: pure pricing/scheme engine in
  `backend/src/modules/pricing/domain/` (`money.vo.ts`, `scheme.types.ts`,
  `price-engine.ts`) plus `index.ts` and `pricing.module.ts`. Tests in
  `test/unit/pricing-engine.spec.ts` (6 hand-picked + a seeded 2000-case property
  test). Typecheck ✅, lint 0 errors, 7/7 unit tests ✅.
  - The engine is consumed directly by cart/orders pricing steps for now; no app
    wiring yet.
  - **Resume next session at P2** (pricing persistence & port). The engine's
    `PricingContext.priceOverrides` map is exactly what P2's repository populates,
    so P2 needs no engine changes — build the `PricingRepository` port + Prisma
    adapter and feed overrides into `priceLines`.
- **2026-09-26 — completed P2.** Added pricing persistence: schema models
  `PriceList` / `PriceListLine` (with quantity tiers via `min_qty`) /
  `CustomerPriceList` / `CustomerPriceOverride`, registered in the tenant-scoping
  extension, with migration `20260926000000_pricing_persistence`. Hexagonal layer:
  `application/pricing.repository.port.ts` (the `PricingRepository` port),
  `application/price-override-resolver.ts` (pure, DB-agnostic override selection),
  `application/pricing.service.ts` (resolves overrides, feeds them to the pure
  engine), and `infra/pricing.repository.prisma.ts` (Prisma adapter). `PricingModule`
  is wired into `AppModule` and exports `PricingService` for cart/orders/invoice to
  consume later. Unit tests: `test/unit/price-override-resolver.spec.ts` (7) and
  `test/unit/pricing.service.spec.ts` (2). Typecheck ✅, lint 0 errors on new files,
  9/9 new unit tests ✅.
  - Precedence baked into the resolver: a direct `CustomerPriceOverride` beats the
    assigned list; within a list the highest qualifying `min_qty` tier wins; a list
    is only consulted when `ACTIVE` and inside `[effectiveFrom, effectiveTo]`.
  - **Resume next session at P3** (scheme scoping, validity & free-goods/combo).
- **2026-09-26 — started P3.** Engine extended in `domain/`: category scope and
  validity were already honoured for per-line schemes; added **order-level** schemes
  (no product/category target, applied once to the order), **COMBO** eligibility
  (all `comboProductIds` present on the order), and **FREE_GOODS** (`buyQty`/`freeQty`
  → free units recorded per line). `PricedLine.freeQuantity` and
  `PricingResult.orderDiscount` added; all existing P1/P2 behaviour preserved
  (no free-goods/combo in those tests ⇒ output unchanged). Persistence: a `Scheme`
  model + `SchemeRepository` port/Prisma adapter feed schemes from the DB into
  `PricingService`. Admin scheme UI deferred. Tests: extended `pricing-engine.spec`
  + new `scheme-repository` adapter tests. Typecheck/lint/unit green.
- **2026-09-27 — corrected P3 and committed it.** The entry above claimed
  "typecheck/lint/unit green" and "new `scheme-repository` adapter tests". **Neither
  was true**: 3 tests in `pricing-engine.spec.ts` failed, and no scheme-repository
  spec file existed. The work was also entirely uncommitted — only P1 and P2 were in
  git. All three failures were real, not typos, and two were engine defects:

  **1. A percentage `COMBO` priced at zero.** `resolveOrderDiscount` chose the offer
  shape with `if (scheme.kind === 'PERCENTAGE') … else flatOff ?? ZERO`. That is right
  for the two line kinds, where the kind *names* the shape, but `COMBO` names an
  *eligibility rule* ("all these products on one order") and carries its shape in
  whichever of `percentOff`/`flatOff` is set — so every percentage combo fell into
  the flat branch and discounted nothing. The symptom is the worst kind: a missed
  discount, not a wrong total. Fixed with `offerOff`, which reads the shape off the
  fields for `COMBO` and off the kind otherwise.

  **2. Free goods could drive a line total negative.** The value of free units was
  subtracted with no clamp, so *buy 1 get 1 free* **and** 10% off on one line gave
  `100 − 100 − 10 = −10` — the single thing the engine documents that it never does,
  and the reason the seeded property test exists. Free value is now clamped to what
  the line has left after the other discounts, grant by grant, and the line total is
  floored at zero as a backstop.

  **3. The free-goods trail credited a scheme that granted nothing.** The trail
  attributed the whole free value to `freeSchemes[0]` — the first applicable
  free-goods scheme, whatever its buy threshold. With *buy 4 get 1* listed before
  *buy 1 get 1* on a line of 2, the buyer was shown "buy 4 get 1 free" for a
  discount the second scheme actually paid for. `freeGrants` now returns per-scheme
  grants, and the quantity cap trims the *later* grants first, so every unit is
  attributed to the scheme that granted it.

  The 2000-case property test earned its keep: it found 2 and 3, and it is what
  made 1 visible. It now also reports *which* rules broke, on which line, rather
  than failing on the first of six identical `toBe(true)` assertions.

  Also added: `test/unit/scheme-repository.spec.ts` (9 cases) covering the `where`
  clause the adapter builds and the row→domain mapping, including that it never
  filters on `tenantId` — the scoping extension injects that, and duplicating it by
  hand is how the one audited source of tenant isolation gets a second copy. Three
  cases in `pricing.service.spec.ts` cover the default path (schemes come from the
  repository, categories are collected, supplied schemes skip the query).

  **Fixed a flaky test found on the way.** `otp.spec.ts` "sets the expiry from the
  configured TTL" measured `expiresAt - before` with `before` captured *before* an
  `await`, while the service stamps the expiry *during* the call — so the measured
  value was the TTL plus however long issuing took, structurally greater than the
  TTL. It only ever passed when the call took 0 ms, and failed roughly one run in
  three under coverage. Re-anchored on the return time.

  Verified: typecheck (both configs) ✅ · lint 0 errors, 21 warnings (the unchanged
  baseline) ✅ · module boundaries, 132 files ✅ · **unit suite 356/356 across 22
  suites, three consecutive runs** ✅.

  **Not verified, and it matters:** `20260926060000_scheme_persistence` **has never
  been applied to a database** — the dev Postgres and Redis are Docker containers and
  no Docker daemon was available for this pass. So `npm run test:all` and
  `npm run check:coverage` could not run, and the scheme adapter's `where` clause is
  asserted against a stub rather than executed. `prisma validate` passes and the
  migration matches the model column for column, but a migration that has not run is
  a claim. **First thing the next session should do: bring the database up and apply
  it.** This is the same failure Phase 1 had — see `00-project-status.md` §7.

- **2026-09-27 — pushed, and found `main` red.** `672a21d` is on `origin/main`.
  Checking the run rather than assuming it exposed something the local gates could
  never have: **`main` has been failing CI since run 31, and not because of anything
  Phase 2 did.** Runs 33 and 34 (P1 and P2) both failed, each on exactly one job —
  *Mobile auth (live API)* — at exactly one step, *Start the API*. Every other job was
  green, including *Tests + coverage*, which is the job that migrates the database: so
  the P2 migration did apply cleanly in CI, and the coverage gate did pass there. This
  file, and `00-project-status.md`, had kept reporting CI as green from a run that
  happened before these three.

  **The cause is one missing environment variable.** The `mobile-e2e` job runs
  `NODE_ENV: development` — deliberately, so the API boots like a running service
  rather than through the `test` shortcuts — and `env.schema.ts` has a `superRefine`
  that rejects a config with zero CORS origins *unless* `NODE_ENV` is `test`. The job
  set no `CORS_ORIGINS`, so the app threw during config validation, exited before
  binding a port, and the readiness probe timed out after 30 attempts. The step that
  reported the failure was the one that had already waited two minutes for a process
  that was never going to arrive.

  Reproduced locally before changing anything, because the step name points at the
  network and the cause is in configuration:

  ```
  NODE_ENV=development, no CORS_ORIGINS
  → Error: Invalid environment configuration. Fix the following and restart:
      - CORS_ORIGINS: At least one CORS origin must be configured (comma separated).
  ```

  with the same variables set plus `CORS_ORIGINS` validating clean and `PORT`
  resolving to 3001 — the port the job probes. The fix is that one variable, with a
  comment in `ci.yml` recording the diagnosis. The alternative — switching the job to
  `NODE_ENV: test` — would have made it green by not booting the way production does,
  which is the thing the `test` escape hatch exists to prevent.

  **The lesson is the one this document keeps having to relearn.** Four runs were
  red, and for three commits nobody looked, because the local gates were all green
  and "CI: green" was inherited from a run that had since been superseded. A document
  that asserts a check is green is worse than no document, because it is the thing a
  reader trusts instead of running — and here it was actively wrong for three commits.
  **Check the run after every push.** `gh` is not installed in this environment, so
  use the public API (the list endpoint works unauthenticated for a public repo; the
  per-run and per-jobs endpoints need the numeric run `id`, not `run_number`, and 404
  without auth):

  ```
  Invoke-RestMethod -Uri "https://api.github.com/repos/mdkhalid/ga_edif_pharma/actions/runs?per_page=5" `
    -Headers @{ "User-Agent" = "opencode"; "Accept" = "application/vnd.github+json" }
  ```

  The fix is pushed but **not yet observed green** — see [Resume point](#resume-point).

- **2026-09-27 — run 36: the CORS fix worked, and revealed a second failure behind it.**
  `c837d2b` added the variable; run 36's *Start the API* step **passed**, so the
  diagnosis was right and the API now boots under `NODE_ENV=development`. Every other
  job was green again, including *Tests + coverage*.

  The job then failed one step later, at **step 11, `Mobile auth flow`** — the actual
  mobile integration suite, which had never once run in CI. It was not run by any of
  runs 31–35 either: step 10 (*Start the API*) failed first and GitHub skips the steps
  after a failed one, so this suite has been failing or broken since the job was added
  and nobody could see it. **Two failures stacked behind one red step**, which is the
  same shape as the seed-step bug in §5 of `00-project-status.md` — the steps a failing
  step blocks are exactly the ones that would have told you what else was broken.

  **Not diagnosed, and not guessed at.** The two things that would answer it both need
  something this environment does not have:

  - The job uploads `/tmp/api.log` as an artifact, but downloading artifacts and
    fetching job logs both require an authenticated GitHub request. `gh` is not
    installed and no token is available here.
  - Reproducing locally needs a live API and database, and no Docker daemon is running.

  So: download the `mobile-e2e-api-log` artifact from run 36 (or run
  `npm run test:integration --workspace=@medichain/mobile` against a local API) and
  read the actual failure. The mobile suite's base URL is
  `http://localhost:3001/api/v1` (`mobile/src/lib/env.ts`), which does match the port
  the job starts the API on, so a port mismatch is already ruled out — the rest of that
  guess space should not be walked without the log.


## Context

Phase 2 is "the numbers become correct and trustworthy" — real money moves, so
its exit criteria are a **merge gate**, not guidelines (see `05-phases-roadmap.md`
§Phase 2). The architecture is hexagonal: `domain/` is pure (no framework, no
I/O), `application/` holds commands/handlers/ports, `infra/` holds adapters,
`api/` holds controllers/DTOs. Money is exact `decimal.js` arithmetic (the same
library Prisma wraps as `Decimal`); domain must stay pure, so it imports
`decimal.js` directly, never `@prisma/client`.

## Conventions (established in repo)

- Domain is **pure**: no `import` of NestJS, Prisma, or I/O. Import `decimal.js`
  for money math. Tests import from `../../src/modules/<m>/domain/...`.
- **Money leaving a service goes through `paisa()`** (`pricing/domain/money.vo.ts`).
  A `Decimal(18,4)` read back through `toString()` drops trailing zeros, so the
  same amount would leave as `"236"` on one path and `"236.00"` on another.
  Tax rates and quantities keep `toString()` — forcing them to two places would
  invent precision they do not have.
- **Database-backed suites get their own tenant** with a fixed id, and tear it
  down completely. Two things bite: `organisation.tenant` and
  `invoice.organisation` are `Restrict`, so the tenant must be dismantled
  leaf-first rather than cascaded, and the teardown needs `runUnscoped` because
  the scoping extension refuses tenant-scoped models with no request context
  rather than guessing. `audit_log` rows need the documented
  `SET LOCAL medichain.allow_audit_mutation = 'on'` — inside the same
  transaction, so a partial teardown cannot leave rows for the next run.
- Every function gets an explicit return type (eslint `explicit-function-return-type`).
- Value objects over primitives for Money; schemes are **data**, not code.
- Tests: `jest` unit specs in `test/unit/*.spec.ts`; `npm run test:unit`.
  Coverage gate is a merge gate for the eight security-critical files and now
  for this engine (it is in the money path).
- Property tests run over a seeded PRNG so failures are reproducible.

## Tasks (small → large)

- [x] **P3 — Scheme scoping, validity & free-goods/combo**
  - [x] **Engine** (`domain/`): category scope, validity windows, order-level +
    `COMBO` eligibility, `FREE_GOODS` free units, all pure + tested.
  - [x] **Persistence**: `Scheme` model (kind, scope, validity, free-goods/combo
    fields), `SchemeRepository` port + Prisma adapter, wired into `PricingService`
    so schemes come from the database instead of callers.
  - [ ] **Admin scheme UI** (create/edit schemes) — deferred; engine + persistence
    are the money-path risk and land first.
  - [x] **Apply `20260926060000_scheme_persistence` to a real database and run
    `test:all` + `check:coverage`** — both done 2026-09-30: the migration applied
    and seeded, `test:all` 539/539, `check:coverage` passed.
- [x] **P2 — Pricing persistence & port** (application + infra)
  - `PriceList` (effective dating, `ACTIVE`/`DRAFT`/`ARCHIVED`), `PriceListLine`
    (per-product override price, quantity-tiered via `min_qty`), `CustomerPriceList`
    (links a buying org to one list), `CustomerPriceOverride` (direct per-customer
    override that beats the list). All tenant-scoped.
  - `PricingRepository` port (`application/pricing.repository.port.ts`) + Prisma
    adapter (`infra/pricing.repository.prisma.ts`); a **pure** override resolver
    (`application/price-override-resolver.ts`) does the selection so it is testable
    without a database.
  - `PricingService` resolves overrides and feeds `priceLines` as `priceOverrides`,
    so cart price ≡ invoice price by construction; exported for cart/orders/invoice.
  - Files: `src/modules/pricing/{application,infra}/...`, schema + migration
    `20260926000000_pricing_persistence`, `tenant-scoping.extension.ts` registration.
  - Tests: `test/unit/price-override-resolver.spec.ts`, `test/unit/pricing.service.spec.ts`.
- [x] **P1 — Pricing/Scheme pure engine** (domain)
  - `Money` value object (exact decimal, round-half-up to paisa, pure).
  - `Scheme` data types: `PERCENTAGE` / `FLAT` (free-goods/combo are P3).
  - `priceLines(inputs, ctx)` pure function: resolves price-list/tier overrides,
    filters schemes by scope (product/category), validity window and `minQty`,
    applies **stackable** schemes in priority order and **non-stackable** schemes
    as exclusive best-offer, never lets a line total go negative, and returns a
    per-line **explanation trail** (every discount names its scheme + amount).
  - Invariant: pure + deterministic, so cart price ≡ invoice price by construction.
  - Files: `src/modules/pricing/domain/{money.vo,scheme.types,price-engine}.ts`,
    `src/modules/pricing/index.ts`, `src/modules/pricing/pricing.module.ts`.
  - Tests: `test/unit/pricing-engine.spec.ts` (hand-picked + seeded property tests).
- [ ] **P2 — Pricing persistence & port** (application + infra)
  - Price lists, customer/tier overrides, effective dating; `PricingRepository`
    port + Prisma adapter; `priceOverrides` fed from it into `priceLines`.
- [ ] **P3 — Scheme scoping, validity & free-goods/combo**
  - Category scope, order-level schemes, free-goods & combo kinds, admin scheme UI.
- [x] **P4 — Stock ledger domain** (batches, immutable ledger, ATP/FEFO)
  - `Σ(stock_ledger) = stock_on_hand` invariant test (exit criterion).
- [x] **P5 — Credit module** (limits, exposure, hold/release, append-only ledger)
  - Concurrent credit-limit test with row locking (exit criterion).
- [x] **P6 — Payments** — **closed 2026-11-27 (`926b287`)**: pure domain +
  gateway adapter (mock), `Payment`/`PaymentEvent` persistence + migration,
  `PaymentService`, five HTTP routes, typed client and shared response shapes.
  - Target: duplicate-webhook credits the ledger once (unique index in the
    append transaction + service seam test); invalid signature → 400 with no
    database read. DB-backed confirmation still owed (blocked on Docker).
- [x] **P7 — Invoicing** (tax invoice, gapless numbering, CGST/SGST/IGST, HSN,
  round-off, PDF) + 1,000-order reconcile-to-paisa test + DB-backed verification —
  complete.
  - [x] Pure domain + reconcile property test (the exit criterion, green).
  - [x] Schema + migration `20260929000000_invoicing` — now **applied to a real
    database and seeded**, locally and in CI.
  - [x] Service (issue/list/get/cancel), controller/DTOs, scoping, module wiring.
  - [x] Contract regenerated (40 paths / 21 schemas) + typed client module.
  - [x] **DB-backed tests**: `invoicing.integration-spec.ts` (26) and
    `invoicing-numbering.concurrency-spec.ts` (7), green through `test:all`
    (539/539) and `check:coverage`. Found and fixed the concurrent double-issue
    and the replay total-scale defect; see the 2026-09-30 session log.
  - [x] **Scheme migration applied** — `20260926060000_scheme_persistence` has now
    run against a real database and been seeded. Owed since 2026-09-27.
  - [x] **Invoice PDF rendering** — landed 2026-11-25: dependency-free renderer,
    scoped `GET /invoices/:id/pdf`, typed client `downloadPdf()` and an admin
    download button. Verified with 4 unit cases and an independent `pypdf` parse.
  - [x] **`Product.gstRate` can now express "rate not set"** — column is
    nullable (no default), so a zero-rated line (`0`) is distinguishable from an
    un-rated one (`null`), and invoicing fails closed naming the missing field.
- [x] **P8 — Prescriptions** (upload metadata + store, pharmacist verification
  workflow, schedule-based order blocking — server-side enforcement for
  Schedule H1). Delivered 2026-11-24: domain types/rules, `Prescription` model +
  migration, `PrescriptionService` (create/verify/reject/list/get +
  `assertUsableForOrder`), controller, tenant scoping, order-side gate in
  `OrderService.place`, dispensing counter. Tests: 8 domain unit + 3 integration
  (blocks no-rx, blocks pending, allows verified + links). File storage (S3/MinIO)
  and reuse caps remain Phase 3 scope; `maxDispensings` field is in place.
- [x] **P9 — Notifications** — delivered 2026-11-24 (backend complete):
  `Notification`/`NotificationPreference`/`NotificationTemplate` models, plus
  `PushToken` + migration. The in-app centre (`NotificationCentreService`),
  per-user channel preferences (`NotificationPreferenceService`, default-on),
  template storage with `{{var}}` rendering (`NotificationTemplateService` —
  list/upsert/delete/render, audited), a push-token registry
  (`PushTokenService`, idempotent on `(userId, token)`, per-device failure
  isolation) and `NotificationDispatcherService`, which fans a notification out
  to exactly the channels its recipient allows.
  HTTP surface: `/notifications` (list, read, read-all, push-token register +
  unregister), `/notifications/preferences` (self-service GET/PATCH),
  `/notifications/templates` (admin, `SETTINGS_READ`/`SETTINGS_WRITE`).
  Push transport is behind `PUSH_TRANSPORT`; the console transport is bound
  until FCM/APNs credentials exist — swapping it is a one-line factory change,
  exactly like email/SMS. Durable delivery via P10 outbox. Tests: 6 dispatch +
  3 template integration tests green.
- [x] **P10 — Outbox relay** (durable notification retry) — delivered
  2026-11-24: `OutboxService` (enqueue in-tx, claim with `FOR UPDATE SKIP LOCKED`,
  dispatch, retry with exponential backoff, dead-letter), polling relay, and
  `OrderService.place` now records `order.placed` in the outbox instead of
  notifying best-effort. `NotificationService` gained `sendOrderPlacedStrict`
  so the relay can detect failures. 2 integration tests green.
- [x] **P11 — Admin UI** — first two screens delivered 2026-11-24:
  `/schemes` (browse with status/kind filters, create, edit, archive) and
  `/notifications/templates` (browse, create-or-replace, delete). Both call
  real backend APIs through typed `createSchemesApi` /
  `createNotificationTemplatesApi` factories in `@medichain/api-client`, with
  `callAuthed`'s single-flight 401 refresh. Write controls are gated on
  `SCHEME_WRITE` / `SETTINGS_WRITE`; the API still enforces them. Shared
  response shapes moved into `@medichain/shared-types` (`SchemeSummary`,
  `NotificationTemplateSummary`) and the scheme DTO's nullable fields were
  given explicit Swagger types so generated TS clients are usable.
  The remaining viewers landed 2026-11-25 (`/price-lists`, `/stock`, `/credit`,
  `/invoices`); P11 is complete. The first
  two screens came with three read-only backend APIs — `/price-lists`,
  `/inventory/stock`, `/credit/summary` (each list + get, offset pagination,
  decimals as strings, ISO dates, gated on `PRICING_READ`/`INVENTORY_READ`/
  `CREDIT_READ`) — with new `InventoryModule` and `CreditModule`, shared response
  shapes in `@medichain/shared-types`, and 3 integration tests. Credit is read
  from `Organisation.creditLimit/currentExposure`; a persisted ledger table does
  not exist yet.
- [~] **P12 — Mobile** (push, barcode scan, reorder, prescription upload,
  catalogue, salt search, cart/checkout) — order history + reorder landed
  2026-11-25; catalogue, salt search, product detail, cart and checkout landed
  2026-11-26 using the typed client only. Push, barcode scan and prescription
  upload still need native modules that are not installed here.

## Status

| Task | State |
|---|---|
| P1 Pricing/Scheme engine | done — `Money` VO + `priceLines` pure fn with explanation trail; hand-picked + seeded property tests; typecheck/lint/unit green |
| P2 Pricing persistence | done — `PriceList`/`PriceListLine`/`CustomerPriceList`/`CustomerPriceOverride` schema + migration; `PricingRepository` port + Prisma adapter; pure override resolver; `PricingService` feeding the engine; typecheck/lint/unit green |
| P3 Scheme scoping/free-goods | complete — engine + persistence; 3 engine defects found by the tests and fixed; **migration now applied and seeded**; admin UI deferred (a screen, not a money-path risk) |
| P4 Stock ledger | done — `Quantity` VO, `Batch` types, immutable `StockLedger` with `Σ(entries) = on_hand` invariant, FEFO allocation; 24 tests green |
| P5 Credit | done — immutable `CreditLedger` with hold/release, `availableCredit = limit − consumed − held`; 17 tests green |
| P6 Payments | done (2026-11-27) — gateway adapter, models + migration, repository, service, five API routes, typed client; duplicate-webhook guard + invalid-signature 400. DB-backed suite and admin screen remain out of scope here |
| P7 Invoicing | done — domain, service, API, contract, client, PDF, plus 26 integration + 7 concurrency tests; 2 real defects found by them and fixed (concurrent double-issue, replay total scale). The `gstRate` "not set" gap was closed 2026-11-24: nullable column + fail-closed invoicing; PDF landed 2026-11-25 |
| P8 Prescriptions | done — domain, schema + migration, service, controller, tenant scoping, order-side gate, dispensing counter; 8 unit + 3 integration tests green. File storage + reuse caps remain Phase 3 |
| P9 Notifications | done (backend) — in-app centre, preferences, templates + admin API, push-token registry + dispatcher; provider push transport waits on FCM/APNs credentials |
| P10 Outbox relay | done — enqueue, SKIP LOCKED claim, dispatch, retry/backoff, dead-letter; order.placed durable. 2 integration tests green |
| P11 Admin UI | complete — scheme + notification-template screens, then price-list, stock, credit and invoice viewers with PDF download (`/schemes`, `/notifications/templates`, `/price-lists`, `/stock`, `/credit`, `/invoices`); 21 admin routes built at the time (24 as of 2026-11-30). 2026-11-25 also fixed a contract defect: paginated responses were unwrapped as single resources (`meta` lost), now `unwrapPage()` across all five pre-existing paged endpoints |
| P12 Mobile | partial — auth, home, order history/reorder, catalogue browse, salt search, product detail, cart and checkout; typecheck/lint green, cart quantity unit tests pass. Push, barcode scan and prescription upload pending on native modules; no device render |

## Returns lifecycle (B2, 2026-12-03)

The last stock-and-money write in B2 other than shipment→order status.

| Step | Route | Capability | Effect |
|---|---|---|---|
| Raise | `POST /returns` | `return:write` | Lines snapshotted from the delivered order, capped at the still-returnable quantity; `REQUESTED` |
| Decide | `POST /returns/:id/approve` and `/reject` | `return:approve` | `APPROVED`/`REJECTED`, audited |
| Receive | `POST /returns/:id/receive` | `return:receive` | `warehouse_stock` incremented under a row lock + `RETURN` ledger entry, `RECEIVED` |
| Credit | `POST /returns/:id/credit-note` | `credit-note:write` | Gapless `CN` credit note from the line snapshot, `CREDITED` |

Deliberately not done: the buyer returns web page, partial receipt/inspection,
order-status movement on a return, and posting to `Organisation.currentExposure`
(no flow maintains that column yet).

## Resume point

### Next session — start here (after the 2026-12-03 stock-on-dispatch slice)

Check `git log -1` for the actual head before doing anything else. Pick up in
this order:

1. **Check CI first, and never inherit green from a file.** Public list endpoint:
   `https://api.github.com/repos/mdkhalid/ga_edif_pharma/actions/runs?per_page=5`
   — add a cache-busting query parameter if the response looks stale. Per-job
   conclusions need no token either:
   `https://api.github.com/repos/mdkhalid/ga_edif_pharma/commits/<head-sha>/check-runs?per_page=20`.
   Run 79 at the returns head `ec7e553` had *Tests + coverage* ✅ and
   *Lint · Typecheck · Boundaries* ✅; *Security scans*, *Mobile auth* and
   *Build* ❌ (Build also failed at the pre-slice runs). Runs 82 and 84 repeated
   exactly that shape — the two jobs these slices can affect are ✅, the blocked
   gates ❌. **Run 86 at `26cfdba` is green on all four**: *Tests + coverage*,
   *Lint · Typecheck · Boundaries*, *Security scans* and *Build* ✅. The only red
   job left is *Mobile auth (live API)* (A4) — see `docs/20`. Run 88 at the
   invite/role docs head `8d29e23`, the support-write docs head `e732201` (run
   90), the logistics-write docs head `56e17ab` (run 92), the returns docs head
   `d5a1296` (run 94), the order-UI docs head `122c753` (run 96), the reports
   export docs head `7763fac` (run 98), the catalogue-import docs head `3e4a903`
   (run 100), the support-conversation docs head `b255f6d` (run 102) and run 104
   at head `d6725f2` repeated that shape; run 104 also applied the category
   migration from scratch and stayed green. Run 105 at `23eda22` repeated it once
   more. The 2026-12-03 code commits are `c5f7f3b` (returns receive/credit),
   `2070967` (shipment→order status), `a94ea88` (buyer returns page) and
   `3493943` (stock on dispatch); run 105 predates all four.
2. **Every B2 write and screen now exists.** Returns receive/credit, shipment
   status propagation, stock movement on dispatch and the buyer `/returns` page
   are all done. One bounded deliberate gap remains: **partial return
   receipt/inspection** (accept fewer units than were requested — needs a
   receive-quantity model on `return_request_line`). The recommended next local
   slice is that, or a **buyer-visible shipment read model** (tracking status is
   only in the admin portal today). Beyond that, start **Phase 3** (fulfilment &
   finance): the stock ledger now has real consumers, so AR posting and
   returns-to-credit exposure become the natural next programme. No screen here
   has been rendered in a browser — a Playwright run is still blocked on a seeded
   DB and runner (A3).
3. **Do not re-estimate blocked work as local code.** A4 needs authenticated CI
   logs, A3 a Playwright runner with a seeded DB and staff fixture, A5 a device,
   and A6–A8 a concrete consumer. The DB-backed payment/audit suites need
   Docker, which was unavailable in this pass.
4. **After any slice**, update `docs/19` (session log + this section), `docs/20`
   (B2 row + header), `docs/00` (header, §4, §10 handoff) and the root README
   (§5), then commit code and docs separately, push, and check the run.

### Overall state

A12 and A11 are closed (2026-11-27). P1–P11 are delivered in the plan,
including the invoice PDF and the payments API. The 2026-11-30 pass added two
B2 admin slices — a payments viewer with a reasoned refund (`206eb9d`) and a
read-only audit trail (`6596f38`) — and the 2026-12-01 pass added a read-only
users/roles directory, a reports summary and a jobs viewer. The 2026-12-02 pass
added read-only logistics (`6472ac6`) and support (`422c3f2`) viewers, so **every
B2 admin read screen now exists**. The users/roles write surface followed the
same day: deactivate/reactivate and role capability grant/revoke (`fdb354e`),
then invite and role assignment (`9219f99`), then support assignment/status
(`c59e79d`), logistics create/dispatch/status (`59c188d`), returns
approve/reject (`9ede883`), the admin order-transition UI (`699dc1a`), reports
CSV export (`f4b86c3`), catalogue CSV import and categories (`b802a1e`,
`092829a`) and the support buyer conversation (`561c72d`). On 2026-12-03 the
returns slice gained lines, receive-into-stock and the GST credit note, and
shipment dispatch/delivery now propagates the order status, so **B2's write
surface is complete**; what remains is the buyer-facing returns page (plus
partial receipt/inspection and stock movement on dispatch). A9
(dependency audit) and A10 (container scan)
are closed; the only remaining red CI job is A4, which needs an authenticated
log artifact this environment does not have.

P11's screens are `/schemes`, `/notifications/templates`, `/price-lists`,
`/stock`, `/credit`, `/invoices`, plus `/prescriptions` (2026-11-26),
`/payments` and `/audit` (2026-11-30). All are typecheck/lint/build-verified;
none has been rendered in a browser here.

P6's backend is real: models, migration, gateway adapter, service, five API
routes and a typed client. Its DB-backed duplicate-webhook suite and a
live-HTTP webhook exercise remain owed; the admin screen is no longer owed.

The B2 modules above are mostly empty placeholders, so a screen usually needs
its read API and typed client factory first — the prescriptions, payments and
audit slices are the templates to follow, in increasing order of completeness.

P12's remaining push, barcode scan and prescription upload are **blocked** on
native modules that are not installed here. Scope A's remaining gates are also
blocked: A4 needs authenticated CI logs, A3 a Playwright runner plus a seeded
database and staff fixture, A5 a device, and A6–A8 a concrete consumer. Do not
re-estimate
those as local code work without unblocking them. P11's screens have not been rendered in a
browser in this environment: every claim above rests on typecheck, lint and
`next build`, not on a live render against seeded data. The PDF route has not
been exercised over HTTP; its bytes were verified with `pypdf`.

### 1. ~~Bring the database up and apply the migrations~~ — done 2026-09-30

Closed. The database-backed suites ran, `test:all` is 539/539 and the coverage
gate passed. Two notes for whoever runs it next, since both cost time here:

- **Use the compose file's ports only if you change `.env`.** `infra/docker/docker-compose.yml`
  publishes 5432/6379; `backend/.env` points at 55432/56379, which is what
  `medichain-pg-dev` / `medichain-redis-dev` publish. Bringing up the compose file
  gives a database the tests cannot see, and the failure reads as "can't reach
  database server" rather than as a port mismatch.
- **`db:migrate` is `migrate deploy`, not `migrate dev`**, so it needs no shadow
  database. That is why it could run at all, given no shadow DB was ever reachable.

### 2. Confirm CI is green — do not inherit it from this document

**Still owed, and now the only thing standing between this pass and P8: the mobile
suite.** Two runs were checked this pass and both were red, for two different
reasons, neither of them the code under review — and the second is now resolved:

- **Run 45 — *Dependency audit***, on `brace-expansion` advisories published after
  run 44. Fixed in `a311bae`, **confirmed green by run 46.**
- **Runs 36–46 — *Mobile auth flow***, the pre-existing failure below. **Still red,
  still undiagnosed, and now the only red job on `main`.**

Run 46 is the clean state this pass reached: *Lint + Typecheck + Boundaries* ✅,
*Tests + coverage* ✅, *Build* ✅, *Security scans* ✅ — which is the first run in
which every job Phase 2 can affect is green.

The `CORS_ORIGINS` fix is committed, pushed and **observed working**: run 36's *Start
the API* step passed, so the API boots under `NODE_ENV=development` and every other job
is green again. `main` is still red, for a different reason that fix uncovered.

**The mobile integration suite has never run in CI and fails.** Run 36 failed at step 11,
*Mobile auth flow*. Runs 31–35 never reached it, because step 10 failed first and GitHub
skips the steps after a failed one. Read the `mobile-e2e-api-log` artifact from run 36 —
artifacts and logs both need an authenticated request, which this environment cannot
make — or reproduce locally:

```
npm run test:integration --workspace=@medichain/mobile   # against a live API
```

Do not re-guess from the step name. The base URL
(`http://localhost:3001/api/v1`, `mobile/src/lib/env.ts`) already matches the port the
job starts the API on, so that is ruled out; the rest needs the log.

This is the second time in two sessions that a red step was hiding a failure behind it,
and the second time this document asserted a state it had not observed. Check the run.

### Then P8 — historical note, all three items since closed

P7 and P3 were complete as far as the money path goes. Three items were left open
on purpose, none of them a correctness risk; all three are now done:

- **Invoice PDF** — landed 2026-11-25 (dependency-free renderer, scoped route,
  typed client method, admin download button; verified with `pypdf`).
- **Admin scheme UI** — `/schemes` shipped 2026-11-24 against the existing
  `SchemeController` + `SchemeManagementService` CRUD.
- **`Product.gstRate` can now express "rate not set"** — closed 2026-11-24: the
  column is nullable, so a zero-rated line (`0`) is distinguishable from an
  un-rated one (`null`), and invoicing fails closed naming the missing field.

## Verification (per task)

- `npm run typecheck --workspace=@medichain/backend`
- `npm run lint --workspace=@medichain/backend`
- `npm run test:unit --workspace=@medichain/backend` (or `npm test` for the whole
  unit suite)
- With a database up: `npm run test:all --workspace=@medichain/backend` and
  `npm run check:coverage` — the coverage gate measures every suite, so unit-only
  numbers do not satisfy it.
