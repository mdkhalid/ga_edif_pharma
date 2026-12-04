# 21 — Development Plan (Phase 3: Fulfilment & Finance)

> **Last updated:** 2026-12-04 · **Branch:** `main` (check `git log -1`) ·
> **Phase in flight:** Phase 3 — **three slices landed** (GSTR-1 `2be832d`,
> partial invoicing `bc82ce9`, e-way bill + ePOD `ba9e0af`); the rest not started.
>
> This is the working plan for Phase 3. [docs/05](05-phases-roadmap.md) holds the
> phase definition; [docs/00](00-project-status.md) holds what has actually been
> verified; [docs/20](20-shortfalls-and-estimates.md) holds estimates and
> blockers. Where this file and `docs/00` disagree, `docs/00` is more current.

## Goal

Goods leave the warehouse, invoices are legally valid, and money is reconciled.

## Exit criteria and where they stand

| # | Criterion | State |
|---|---|---|
| 1 | Full order lifecycle: order → dispatch → e-way bill → delivery → ePOD → invoice, complete audit trail | **done** — `ba9e0af` closes the last gap: one e-way bill and one POD per consignment, both audited and idempotent. Dispatch, delivery and order-status propagation landed earlier (`3493943`, `2070967`); invoicing is `bc82ce9`. |
| 2 | A partial dispatch produces two invoices whose totals equal the order total | **done, stated precisely** — `bc82ce9`. `order.total` is pre-tax, so the invoices' **taxable** values sum to it exactly; each invoice's own tax is internally consistent. The integration suite asserts both. |
| 3 | An accepted return produces a credit note that reverses the tax correctly | **done for the document** — `c5f7f3b`, reconciled to the paisa; posting to exposure/AR is not done |
| 4 | GSTR-1 export matches the invoice register to the paisa | **done** — `2be832d`; the export carries its own reconciliation |
| 5 | Reports run against a read replica; sales dashboard p95 < 2 s | **not started** — no replica exists |
| 6 | No report query appears in the primary's slow-query log | **not started** — needs 5 |
| 7 | Payment reconciliation runs nightly and reports zero unexplained differences | **not started** |

## Slices

### Landed

- [x] **P3.3 — E-way bill + ePOD** (`ba9e0af`). Six columns on `shipment` (no new
  table): `ewb_number`, `ewb_generated_at`, `ewb_valid_until`, `pod_received_by`,
  `pod_signed_at`, `pod_notes`. `POST /logistics/shipments/:id/eway-bill`
  (`logistics:write`) generates a 12-digit document for a consignment that has
  left the warehouse but is not delivered; `POST .../pod` captures the receiver
  on `DELIVERED`. Both lock the shipment, audit in-transaction and replay the
  existing document on a repeat call — one document per consignment, verified
  under a real two-call race against PostgreSQL. The number is a local stand-in
  for NIC's portal number and the window is one flat day from dispatch: the
  floor of the real distance-based rule, because no consignment carries a
  distance. Admin logistics panel captures and displays both. **Not done:** NIC
  integration, distance-based validity extensions, a GSTN filable EWB file.
- [x] **P3.2 — Partial invoicing** (`bc82ce9`). `IssueInvoiceDto.lines` makes an
  invoice partial; omitted, it bills whatever remains, so the original
  whole-order call is unchanged and still idempotent. `shipmentId` ties an
  invoice to a consignment and makes a re-issue replay it. `allocatePartialInvoice`
  is pure: each slice is proportional to what is still uninvoiced, the final
  slice takes the exact remainder, and the order discount is distributed over
  the whole order — so the invoices always sum to the order's post-discount
  taxable total. Already-invoiced quantities are read back from `invoice_line`;
  cancelled invoices release them. New `invoice.shipment_id` migration. The
  admin logistics screen bills a dispatched shipment's own lines. **Not done:**
  partial *dispatch notes* (the shipment's own paperwork), and per-invoice PDF
  tests with a discount split.
- [x] **P3.1 — GSTR-1 B2B export** (`2be832d`). `GET /reports/gstr1` and
  `/reports/gstr1/export` behind `report:read` / `report:export`. One 4A row per
  invoice × rate, built from `invoice_line`; the register side is summed from the
  invoice header, and the two are compared to the paisa. Round-off rides the last
  rate row; cancelled invoices are excluded; a buyer without a GSTIN is counted
  rather than blanked. Typed client + admin panel showing the reconciliation.
  **Deliberately not a GSTN upload file:** it covers section 4A, not the sections
  this system has no data for (exports, B2C small, credit/debit-note sections,
  amendments). The reconciliation is what makes the claim checkable.

### Next, in recommended order

- [ ] **P3.4 — Payment reconciliation (nightly).** Match `payment_event` against
  invoices and report unexplained differences. Needs a scheduler entry and a
  reconciliation report; the outbox relay is the precedent for a background loop
  with an advisory lock.
- [ ] **P3.5 — Credit ageing and statements.** Ageing buckets from
  `Organisation.currentExposure` and invoices; a statement export. **Prerequisite:**
  nothing currently maintains `currentExposure` — posting to it (orders,
  payments, credit notes) must land first or the ageing is fiction.
- [ ] **P3.6 — Buyer-visible shipment read model** (carried from B2). Tracking
  status is admin-only today; the buyer storefront has no shipment view.
- [ ] **P3.7 — Partial return receipt/inspection** (carried from B2). Accept
  fewer units than requested; needs a receive-quantity model on
  `return_request_line`. The admin returns screen and the buyer page already
  exist.

### Blocked / not local

- **Read replica and p95 reporting** (criteria 5–6) need infrastructure, not code.
- **GSTN upload format** needs the sections above and a schema decision; do not
  emit a file that looks filable while omitting them.
- **GSTR-3B** depends on GSTR-1 plus the credit/debit-note sections.

## Resume point

### Starting brief (written 2026-12-04, head `ba9e0af`)

Everything below is committed and pushed; the tree is clean. Pick up here.

**Where the code is.** Phase 3 lives in `backend/src/modules/reporting/` (GSTR-1:
`domain/gstr1.ts` pure builder + `application/gstr1.service.ts`),
`backend/src/modules/invoicing/` (partial invoicing:
`domain/partial-invoice.ts` pure allocator, `issueFromOrder` in
`application/invoicing.service.ts`), `backend/src/modules/logistics/`
(shipment lines, dispatch-with-stock, e-way bill/POD in
`application/shipment-admin.service.ts` and the pure rules in
`domain/eway-bill.ts`), and `backend/src/modules/orders/application/order-fulfilment.service.ts`
(order-status propagation).

**Next slice — P3.4 nightly payment reconciliation.** Concretely:

1. Read `backend/src/modules/payments/domain/payment-ledger.ts` first: the event
   types (`INTENT_CREATED`, `GATEWAY_CAPTURED`, `WEBHOOK_RECEIVED`, `REFUND_*`)
   and `PaymentStatus` decide what "matched" means. Reconciliation is a pure
   matcher over `payment_event` and the invoice register — a captured payment
   with no invoice, an invoice with no captured payment, and a paid amount that
   differs from the invoice total are the three difference classes worth
   reporting to the paisa.
2. Add a reconciliation report behind `report:read` in `reporting/`, reusing the
   `docs/21` GSTR-1 pattern (pure builder → query service → controller →
   regenerate contract/client → admin screen). A nightly loop should use
   `UnitOfWork.withAdvisoryLock` — the same primitive the outbox relay uses —
   so two pods cannot double-run it. **Do not** invent money movement: this
   slice reports differences, it does not post them.
3. Extend `docs/00` with the receipt and mark criterion 7 done only if the
   report really reports zero unexplained differences against seeded data.

**Do not** start P3.5 (ageing) before exposure posting exists; it would report
zero for every organisation. **Do not** emit a GSTN upload file.

**Environment note.** There is no Docker daemon here, but a throwaway PostgreSQL
17 cluster works and was used for the 2026-12-04 receipt: `initdb`/`pg_ctl` from
`C:\Program Files\PostgreSQL\17\bin`, data dir under the approved temp folder,
start on a spare port with `-o "-p 55433"`, then set
`DATABASE_URL=postgresql://medichain@127.0.0.1:55433/medichain?schema=public`
and run `db:migrate` and `db:seed`. Redis is absent, so the four idempotency
cases in `test:all` fail locally and only there. Remember to `pg_ctl stop` when
done. (The `backend/.env` URL points at 55432, where no server is running — set
`DATABASE_URL` explicitly; real environment variables win over `.env` in the
test support loader.)

**Traps already hit, worth not repeating.** A Prisma promise handed back from
`asTenantUser`'s callback runs *after* the tenant scope exits — await inside the
callback. `invoice_line` is unique per `(invoice, product)`, so a fixture with
two rates on one invoice needs two products. A generated document number must be
computed **once** and reused for both the row and its audit metadata; drawing it
twice produces a trail that disagrees with the document. The EWB rule deliberately
uses a flat one-day window from dispatch (no distance is modelled anywhere) — do
not present it as a complete NIC calculation.

1. **Check CI first, not this file.** Public run list:
   `https://api.github.com/repos/mdkhalid/ga_edif_pharma/actions/runs?per_page=5`;
   per-job: `https://api.github.com/repos/mdkhalid/ga_edif_pharma/commits/<sha>/check-runs`.
   The last observed runs were 115 (code head `ba9e0af`) and 116 (docs head
   `b6ae9af`): *Tests + coverage*, *Build*, *Lint · Typecheck · Boundaries* and
   *Security scans* green; aggregate *CI complete* and the pre-existing mobile
   auth (A4) red. Do not inherit green from this file — check the newest run.
2. **Next task:** P3.4 nightly payment reconciliation. It closes exit criterion
   7 and is the next large slice: a pure matcher over `payment_event` and the
   invoice register, a read-only report, and a scheduler loop under an advisory
   lock. The order lifecycle (criterion 1) now closes with `ba9e0af`; the money
   path (`bc82ce9`) and tax export (`2be832d`) are done.
3. **Gates for any slice:** `npm run build:shared`, backend build then
   `openapi:generate`, `api-client:generate`, typecheck/lint/build for affected
   workspaces, `check:module-boundaries`, and — for a DB-backed change — run
   `test:all` against a real Postgres before trusting it.
4. **Commit pattern:** code first, then docs with the real SHA, then the CI
   observation. Push after each.
