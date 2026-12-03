# 21 — Development Plan (Phase 3: Fulfilment & Finance)

> **Last updated:** 2026-12-03 · **Branch:** `main` (check `git log -1`) ·
> **Phase in flight:** Phase 3 — **one slice landed** (GSTR-1 export, `2be832d`),
> CI run 110 green on it; the rest not started.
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
| 2 | A partial dispatch produces two invoices whose totals equal the order total | **not started** — invoicing is still one invoice per order |
| 3 | An accepted return produces a credit note that reverses the tax correctly | **done for the document** — `c5f7f3b`, reconciled to the paisa; posting to exposure/AR is not done |
| 4 | GSTR-1 export matches the invoice register to the paisa | **done** — `2be832d`; the export carries its own reconciliation |
| 5 | Reports run against a read replica; sales dashboard p95 < 2 s | **not started** — no replica exists |
| 6 | No report query appears in the primary's slow-query log | **not started** — needs 5 |
| 7 | Payment reconciliation runs nightly and reports zero unexplained differences | **not started** |

## Slices

### Landed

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

- [ ] **P3.2 — Partial invoicing.** An invoice per dispatch (or per selected
  order lines), with the sum of the invoices equal to the order total and no
  double-tax. This is exit criterion 2 and the largest money-path change in the
  phase; it needs `invoice_line` to reference the dispatched quantities, not the
  whole order. Follow the P7 patterns: pure builder, row locks, idempotency,
  DB-backed reconciliation tests.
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

1. **Check CI first, not this file.** Public run list:
   `https://api.github.com/repos/mdkhalid/ga_edif_pharma/actions/runs?per_page=5`;
   per-job: `https://api.github.com/repos/mdkhalid/ga_edif_pharma/commits/<sha>/check-runs`.
   **Run 110 at `04d8c03` is green** on *Tests + coverage*, *Build* (incl. the
   container scan), *Lint · Typecheck · Boundaries* and *Security scans*; the
   only red job is the pre-existing mobile-auth one (A4). Run 108 had the same
   shape. Do not inherit green from this file — check the newest run.
2. **Next task:** P3.2 partial invoicing. It is the only exit criterion that
   changes the money path, and it has real consumers already: the shipment lines
   from `3493943` and the credit note from `c5f7f3b`.
3. **Gates for any slice:** `npm run build:shared`, backend build then
   `openapi:generate`, `api-client:generate`, typecheck/lint/build for affected
   workspaces, `check:module-boundaries`, and — for a DB-backed change — run
   `test:all` against a real Postgres before trusting it.
4. **Commit pattern:** code first, then docs with the real SHA, then the CI
   observation. Push after each.
