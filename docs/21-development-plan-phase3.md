# 21 — Development Plan (Phase 3: Fulfilment & Finance)

> **Last updated:** 2026-12-03 · **Branch:** `main` (check `git log -1`) ·
> **Phase in flight:** Phase 3 — **two slices landed** (GSTR-1 export `2be832d`,
> partial invoicing `bc82ce9`); the rest not started.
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
| 1 | Full order lifecycle: order → dispatch → e-way bill → delivery → ePOD → invoice, complete audit trail | **partial** — dispatch, delivery and order status propagate; e-way bill and ePOD do not exist |
| 2 | A partial dispatch produces two invoices whose totals equal the order total | **done, stated precisely** — `bc82ce9`. `order.total` is pre-tax, so the invoices' **taxable** values sum to it exactly; each invoice's own tax is internally consistent. The integration suite asserts both. |
| 3 | An accepted return produces a credit note that reverses the tax correctly | **done for the document** — `c5f7f3b`, reconciled to the paisa; posting to exposure/AR is not done |
| 4 | GSTR-1 export matches the invoice register to the paisa | **done** — `2be832d`; the export carries its own reconciliation |
| 5 | Reports run against a read replica; sales dashboard p95 < 2 s | **not started** — no replica exists |
| 6 | No report query appears in the primary's slow-query log | **not started** — needs 5 |
| 7 | Payment reconciliation runs nightly and reports zero unexplained differences | **not started** |

## Slices

### Landed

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

- [ ] **P3.3 — E-way bill + ePOD.** E-way bill number and validity on the
  shipment, proof-of-delivery capture on the delivered transition. Both are
  fields and a document; the order lifecycle (criterion 1) closes with them.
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

### Starting brief (written 2026-12-03, head `8502f68`)

Everything below is committed and pushed; the tree is clean. Pick up here.

**Where the code is.** Phase 3 lives in `backend/src/modules/reporting/` (GSTR-1:
`domain/gstr1.ts` pure builder + `application/gstr1.service.ts`),
`backend/src/modules/invoicing/` (partial invoicing:
`domain/partial-invoice.ts` pure allocator, `issueFromOrder` in
`application/invoicing.service.ts`), and `backend/src/modules/logistics/`
(shipment lines, dispatch-with-stock, `application/shipment-admin.service.ts`).
Order status propagation is `backend/src/modules/orders/application/order-fulfilment.service.ts`.

**Next slice — P3.3 e-way bill + ePOD.** Concretely:

1. Schema: add to `model Shipment` — `ewbNumber String? @map("ewb_number")` (12
   digits), `ewbValidUntil DateTime?`, `ewbGeneratedAt DateTime?`, and for ePOD
   `podReceivedBy String?`, `podSignedAt DateTime?`, `podNotes String?`. New
   migration in `backend/prisma/migrations/` (next stamp after
   `20261203020000_invoice_shipment_link`). Register nothing new in
   `tenant-scoping.extension.ts` — these are columns on `Shipment`.
2. Routes on `ShipmentsController` (`logistics:write`):
   `POST /logistics/shipments/:id/eway-bill` (lock the row, require the shipment
   dispatched, generate the number, set validity from the dispatch date) and
   `POST /logistics/shipments/:id/pod` (lock, require `DELIVERED`, record the
   receiver and signature). Both audited in-transaction, both idempotent — a
   second call returns the existing document rather than overwriting it.
3. Extend `SHIPMENT_SUMMARY_SELECT` and `ShipmentSummary` with the new fields;
   regenerate the contract and client; add the actions to the admin logistics
   workflow panel.
4. Tests: unit cases for the e-way-bill validity rule and the idempotent replay,
   plus a DB-backed spec that drives dispatch → e-way bill → delivered → ePOD and
   asserts one document per shipment. Add the receipt to `docs/00`.
5. Exit criterion 1 then reads *done* except for the audit-trail wording — every
   step writes an audit row already, so record that explicitly.

**Do not** start P3.5 (ageing) before exposure posting exists; it would report
zero for every organisation. **Do not** emit a GSTN upload file.

**Environment note.** There is no Docker daemon here. A throwaway PostgreSQL 17
cluster works: `initdb`/`pg_ctl` from `C:\Program Files\PostgreSQL\17\bin`, start
on a spare port with `-o "-p 55433"`, `DATABASE_URL=postgresql://medichain@127.0.0.1:55433/medichain?schema=public`,
then `db:migrate` and `db:seed`. Redis is absent, so the four idempotency cases
in `test:all` fail locally and only there. Remember to `pg_ctl stop` when done.

**Two traps already hit, worth not repeating.** A Prisma promise handed back from
`asTenantUser`'s callback runs *after* the tenant scope exits — await inside the
callback. And `invoice_line` is unique per `(invoice, product)`, so a fixture with
two rates on one invoice needs two products.

1. **Check CI first, not this file.** Public run list:
   `https://api.github.com/repos/mdkhalid/ga_edif_pharma/actions/runs?per_page=5`;
   per-job: `https://api.github.com/repos/mdkhalid/ga_edif_pharma/commits/<sha>/check-runs`.
   **The newest run is green** at `005068c` (and `04d8c03` before it) on *Tests +
   coverage*, *Build* (incl. the container scan), *Lint · Typecheck · Boundaries*
   and *Security scans*; the only red job is the pre-existing mobile-auth one
   (A4). Do not inherit green from this file — check the newest run.
2. **Next task:** P3.3 e-way bill + ePOD. It closes exit criterion 1 (the full
   order lifecycle) and is the smallest remaining slice: fields on `shipment`, a
   generated e-way bill number with validity, and proof-of-delivery capture on
   the delivered transition. The money path (P3.2, `bc82ce9`) and the tax
   export (P3.1, `2be832d`) are done; payment reconciliation (P3.4) is the next
   large one and needs a scheduler entry.
3. **Gates for any slice:** `npm run build:shared`, backend build then
   `openapi:generate`, `api-client:generate`, typecheck/lint/build for affected
   workspaces, `check:module-boundaries`, and — for a DB-backed change — run
   `test:all` against a real Postgres before trusting it.
4. **Commit pattern:** code first, then docs with the real SHA, then the CI
   observation. Push after each.
