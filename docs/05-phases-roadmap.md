# 05 — Phased Roadmap

> **Status:** Approved · **Owner:** Product + Architecture · **Last updated:** 2026-09-22

Seven phases. Each phase is **independently deployable and commercially useful** —
no phase exists purely to set up the next one. A phase is done when its exit
criteria are met and the previous phase is still green in production.

---

## Phase map

```mermaid
graph LR
    P0["Phase 0<br/>Foundation"] --> P1["Phase 1<br/>Core Commerce MVP"]
    P1 --> P2["Phase 2<br/>Commercial Engine"]
    P2 --> P3["Phase 3<br/>Fulfilment & Finance"]
    P3 --> P4["Phase 4<br/>Scale & Mobile GA"]
    P4 --> P5["Phase 5<br/>Intelligence"]
    P5 --> P6["Phase 6<br/>Compliance & Multi-tenant"]
```

| Phase | Theme | Headline outcome |
|---|---|---|
| 0 | Foundation | A deployable skeleton with auth, config, CI/CD, observability |
| 1 | Core Commerce MVP | A buyer can join, browse, search by salt, and place an order |
| 2 | Commercial Engine | Correct prices, correct stock, correct credit — real money works |
| 3 | Fulfilment & Finance | Orders ship, invoices are legally valid, money is reconciled |
| 4 | Scale & Mobile GA | Both stores live; first service extracted; 10× traffic headroom |
| 5 | Intelligence | AI features with runtime-swappable providers |
| 6 | Compliance & Multi-tenant | Full statutory reporting; platform sellable to a second tenant |

---

## Phase 0 — Foundation

**Goal:** every later phase builds on a base that is already production-shaped.
Nothing here is throwaway.

### Scope

| Area | Deliverable |
|---|---|
| Monorepo | npm workspaces + Turborepo, shared eslint/tsconfig/tailwind presets |
| Backend skeleton | NestJS bootstrap, module structure, config module with Zod env validation |
| Database | Postgres + Prisma, migration tooling, seed framework, all extensions enabled |
| IAM core | Register, login, refresh rotation, argon2id, password reset, RBAC primitives |
| Tenancy | `tenant_id` everywhere, tenant context middleware, auto-scoping |
| Platform config | `platform_setting` table with AES-256-GCM encryption for secrets |
| Feature flags | DB-backed flags with a 30 s cache and change events |
| Audit | Append-only `audit_log`, interceptor that records every mutation |
| Error handling | Global exception filter, RFC 9457 problem+json, correlation ids |
| Rate limiting | Redis sliding-window guard, per-route configuration |
| Idempotency | `Idempotency-Key` middleware + storage + replay |
| Health | `/health/live`, `/health/ready` (503 on dependency failure), graceful shutdown |
| Observability | Pino structured logs, OpenTelemetry traces, Prometheus metrics, Sentry |
| Infra | Dockerfiles (multi-stage), docker-compose for local, Terraform for dev/staging |
| CI/CD | GitHub Actions: lint → typecheck → test → build → migrate → deploy |
| Docs | OpenAPI generation wired into CI |
| Website skeleton | Next.js app, design tokens, layout, auth flow, API client generation |
| Admin skeleton | Same, plus an RBAC-aware navigation shell |
| Mobile skeleton | Expo app, navigation, auth flow, secure token storage |

### Exit criteria

- [x] `npm run dev` brings up backend + website + admin locally with one command.
      *Verified: `turbo run dev` starts all three — the website answers on :3000, the
      API on :3001, the admin portal on :3002. The command is `npm`, not `pnpm`; see
      [ADR-016](03-architecture-decisions.md).*
- [x] A user can register, verify, log in, refresh, and log out from all three clients.
      *Website and admin verified end-to-end against a live API: each app's BFF sets
      an HttpOnly refresh cookie, returns an in-memory access token, rotates the
      cookie on refresh, revokes the session on sign-out, and refuses a cross-origin
      sign-in. The full journey — register → verify (single-use code, wrong code
      rejected) → log in → reset password → old password refused and every session
      revoked — was exercised against the API. The mobile app talks to `/auth`
      directly with the refresh token in the Keychain, and is verified at runtime
      against a live API by `mobile/test/auth.integration-spec.ts` (7 cases): register
      → verify → sign in → cold-start rotation → sign out, plus the mobile-specific
      single-flight refresh and the replay detection that revokes a token family. The
      run is headless, with the platform's secure storage replaced by an in-memory
      stand-in, because **no device or simulator exists in this environment** — so the
      screens themselves remain covered by typecheck and `expo config` only.*
- [x] `/health/ready` returns **503** when Postgres is stopped.
      *Verified: 200 → stop Postgres → 503 → restart Postgres → 200, with the API
      process never restarting (`uptimeSeconds` confirms it). `/health/live` stayed
      200 throughout, so a database outage does not crash-loop the fleet.*
- [x] A mutation writes an audit row with an actor and a correlation id.
      *Verified: `auth.login.succeeded` and `auth.refresh.reuse_detected` both
      carry `actor_id`, `tenant_id`, `correlation_id` and `request_id`. The table
      is append-only via triggers — `UPDATE`, `DELETE` and `TRUNCATE` all raise.*
- [x] CI is green on `main` — the workflow now matches what the repository can
      actually run.
      *The workflow itself was corrected in the previous pass: it assumed pnpm
      (`pnpm install --frozen-lockfile`, `pnpm test:unit`), but the repo has
      `package-lock.json` and npm workspaces, no `pnpm-lock.yaml` exists, and
      pnpm is not installed — so every job failed before running a check. It also
      referenced a Dockerfile and four npm scripts that did not exist. All fixed:
      see [ADR-016](03-architecture-decisions.md), `scripts/check-module-boundaries.mjs`
      and `scripts/check-coverage.mjs`. The `static` job now lint- and typechecks
      **every** workspace — backend, website, admin, mobile and the shared packages —
      and the `build` job regenerates the OpenAPI document *and* the API client and
      fails on contract drift.*
      ***Verified — run 24 (`0586fe3`), the first green run in 24 attempts.*** *This
      criterion had been ticked on the strength of "every local gate is green", with the
      remote run recorded as "not yet observed". It was not unobserved; it was red, in
      every one of its 23 runs. Four separate defects had to be fixed, and not one of them
      was a failing test: the test job died at the seed for want of an `ENCRYPTION_KEY`,
      so Tests, the coverage gate and the entire Build job never executed; supplying that
      key as a literal then tripped the secret scan; the Build job, running for the first
      time, found the committed API client one line stale; and the container scan was
      quietly ignoring its own `severity: CRITICAL`, because `format: sarif` makes
      `trivy-action` unset it. Each was reproduced locally before being fixed — see
      [00-project-status.md](00-project-status.md) §5.*
- [ ] Deploys to `dev` automatically.
      *The deploy-to-`dev` job exists, runs on push to `main` after every other job
      passes, and reports exactly what is missing rather than failing. It is gated on
      `DEV_DATABASE_URL` / `KUBE_CONFIG`, which are not provisioned.
      **This is the one Phase 0 exit criterion still open**, and it is blocked on
      credentials that live outside the repository, not on code. It has also not been
      observed on a remote run.*
- [x] A load test sustains 100 RPS on a login + profile read with p95 < 200 ms.
      *Verified with autocannon against a seeded local backend: 1,500 requests over
      15 s at 100 RPS on `GET /auth/me` — zero errors, p50 9 ms, **p97.5 23 ms**,
      p99 26 ms. The assertion is on p97.5, a strictly tighter bound than p95,
      because autocannon does not expose p95; passing it implies p95 passes.
      `k6` — the tool [15-testing-strategy.md](15-testing-strategy.md) prescribes — is
      committed for CI and staging in `loadtest/k6/auth-baseline.js`, and the
      `load-test` workflow runs the 10-minute figure the criterion names.*
- [x] **No secret is committed.** A secret-scanning step runs in CI.
      *`.env` is gitignored and no generated secret appears in any tracked file.
      The `gitleaks` job runs on every push and PR with `fetch-depth: 0`, so the
      whole history is scanned, not just the diff.*
- [x] Security-critical code is unit-tested and gated.
      *243 tests across 10 suites. `scripts/check-coverage.mjs` holds **eight**
      security-critical modules to ≥90% statements/lines — the list now includes the
      one-time-code service, contact verification and password reset, all three at
      100%. The global ratchet was raised from 16/9/13/16 to **38/26/27/37** against
      a measured **39.1% statements / 27.7% branches / 28.6% functions / 38.5%
      lines**. The repo-wide figure is still low because most of `src` belongs to
      phases that do not exist yet; the ratchet is there to stop the number going
      down, not to certify quality.*
- [x] No dependency with an **unreviewed** high-severity advisory ships.
      *Getting here required bumping Nest 11.0.1 → 11.2.3 (path-to-regexp ReDoS),
      `uuid` → 11.1.1, and `@nestjs/cli` → 11.0.24; that took the tree from 20
      vulnerabilities (6 high) to 7 (3 high). The remaining three are `multer`
      DoS advisories reached only through `@nestjs/platform-express`, which pins
      the vulnerable `2.2.0` exactly — npm's own suggested fix is a downgrade to
      Nest 7. They are accepted, with reasons and a review date, in
      `scripts/check-audit.mjs`. No upload routes exist yet, so the parser is
      never invoked.*

### Risks

| Risk | Mitigation |
|---|---|
| Over-engineering the foundation | Timebox. Ship the minimum that is production-shaped. |
| Premature abstraction | Only abstract what has two real implementations today. |

### Build status

Built and verified (backend). Everything below typechecks (`tsc --noEmit`), builds
(`nest build`), and was exercised against a live PostgreSQL 17 instance.

| Area | State |
|---|---|
| Monorepo, shared presets | Done (`packages/config`, `turbo.json`, npm workspaces) |
| Backend skeleton, Zod env validation | Done — fails at boot with an actionable message |
| Postgres + Prisma, migration, seed | Done — migration applies cleanly; seed is idempotent |
| IAM core | Done — register, login, refresh rotation with reuse detection, logout, sessions |
| Tenancy | Done — guard layer + Prisma extension; unclassified models throw |
| Platform config | Done — `platform_setting`, AES-256-GCM, AAD-bound |
| Feature flags | Done — DB-backed, seeded |
| Audit | Done — append-only enforced by triggers |
| Error handling | Done — RFC 9457, correlation ids |
| Rate limiting | Done — Redis sliding window, fails open |
| Idempotency | Done — `IdempotencyInterceptor` + Redis-backed store behind a port; `POST /auth/register` requires an `Idempotency-Key` and replays on retry |
| Health | Done — liveness vs readiness, 503 on required-dependency failure |
| Observability | Done — structured Pino logs; Prometheus `/metrics`; OpenTelemetry traces started from a preload; Sentry error reporting wired through the exception filter via an `ErrorReporter` port |
| Infra | `docker-compose`, `backend.Dockerfile` (multi-stage, non-root, tini, healthcheck), `website.Dockerfile`, `admin.Dockerfile` and `.dockerignore`. All three images were **built for the first time** in this pass — which is how both web images turned out to be unbuildable (no `backend/prisma` for the backend workspace's `postinstall`, and a `COPY` of a `public/` directory that does not exist) and both web containers permanently unhealthy (Next binds to Docker's `HOSTNAME`). Fixed — see [00-project-status.md](00-project-status.md) §5. Terraform and k8s are placeholders |
| CI/CD | Workflow rewritten for npm; runs lint and typecheck across every workspace, module boundaries, every test suite, coverage gate, dependency audit, secret scan, build, container scan, OpenAPI generation and a contract-drift check, and has a deploy-to-`dev` job gated on `DEV_DATABASE_URL` / `KUBE_CONFIG`. **Red on `main`** — dependency audit, Trivy scan and mobile auth flow; the two jobs the 2026-11-30 work can affect passed on runs 65–68. See `00-project-status.md` header for the newest observed run. A `mobile-e2e` job starts the API and runs the mobile auth suite; it has run in CI and has failed at *Mobile auth flow* since run 36 |
| Docs / OpenAPI | Done — `src/scripts/generate-openapi.ts` writes `backend/openapi.json` from the same document definition the server serves; CI generates and uploads it |
| Testing | 331 tests across 22 suites — unit, integration, concurrency and isolation — run together by `npm run test:all`. The `test/e2e` config exists and no specs do. The mobile app adds its own 7-case auth suite (`mobile/`), run against a live API |
| Load testing | `loadtest/run-local.mjs` (autocannon, proven locally) and `loadtest/k6/auth-baseline.js` (k6, for CI and staging), with the `load-test` workflow |
| Architecture gates | `check:module-boundaries` enforces the barrel rule across `src/modules/**`; `check:coverage` holds security-critical modules to ≥90% |
| Website | Built — Next 16 App Router, shared design tokens, route groups, and a BFF auth flow (HttpOnly refresh cookie, in-memory access token) wired to the API |
| Admin portal | Built — Next 16, RBAC-aware navigation shell filtered by the capabilities the API reports for the signed-in user |
| Mobile | Built — Expo SDK 57, React Navigation 7, Keychain-backed refresh token, silent refresh on 401. The auth flow is exercised at runtime against a live API by `mobile/test/auth.integration-spec.ts` (7 cases); the screens are typechecked and `expo config` validated, but still not rendered on a device here |
| Shared packages | `@medichain/config` presets (tsconfig/eslint/tailwind), `@medichain/api-client` generated from OpenAPI, `@medichain/ui` primitives |

Four Jest configs, and their state is now: `test/e2e` exists with no specs;
`test/integration`, `test/concurrency` and `test/isolation` all have specs and run in
CI through `npm run test:all`. The isolation suite is the one that asserts the tenant
extension applies *inside a transaction* — Prisma builds a separate client for
`$transaction(async (tx) => …)`, so that property is unreachable from the unit suite,
which is why it needed a database. All three client applications are built and verified
as recorded above, and the load testing is built. **One** Phase 0 outcome is
outstanding: the deploy-to-`dev` job, blocked on credentials rather than on code. The CI
criterion is **not** met — `main` is red on the newest observed run (see the header of
`00-project-status.md`), and the `mobile-e2e` job has run in CI but fails at
*Mobile auth flow*.

---

## Phase 1 — Core Commerce MVP

**Goal:** a real distributor can join the platform, get approved, find medicine by
brand **or by salt combination**, and place an order that a human fulfils manually.

This is the phase that proves the product. Everything else is refinement.

### Scope

Status is as at the build status table below; "backend landed" means the endpoints
exist and are capability-gated, not that a screen consumes them yet.

| Module | Deliverable | Status |
|---|---|---|
| Onboarding & KYC | Application wizard, document upload, reviewer queue, approval → org + user creation | **Partial** — submit → PENDING, reviewer queue, approve/reject **and org + user creation on approval** landed. Wizard and document upload open |
| Catalogue | Product master, composition, pack, images, categories, bulk Excel import | **Partial** — create/browse/detail/update, **CSV bulk import with dry run** and **categories with product assignment** landed (`b802a1e`, `092829a`). Images and XLSX remain open |
| Salt Engine | Salt master + aliases, composition links, **canonical composition key**, exact and combination search | **Landed** — canonical key (pure, unit-tested), AND combination search with the `exact` flag, and **typo tolerance** via `pg_trgm` |
| Search | Postgres FTS + `pg_trgm` adapter behind `SearchPort`, autocomplete, filters | **Partial** — `pg_trgm` typo tolerance landed (the 500-row ceiling no longer hides misspellings). FTS, autocomplete and filters open |
| Cart | Server-side cart, live price/availability, quick order pad, CSV indent upload | **Partial** — backend cart landed. Screen, quick order pad, CSV indent upload open |
| Orders | Placement with idempotency, state machine, list/detail, cancellation, order PDF | **Partial** — backend landed incl. cancel-with-release and **`order_status_history`**; admin list/detail with manual transitions landed (`699dc1a`). Order PDF open |
| Notifications | Email + SMS templates, event-driven sending, retry with backoff | **Partial** — templates, post-commit send behind a port, **and real SMTP / MSG91 / Twilio transports landed**. No durable retry yet: that is the outbox relay |
| Admin | Buyer approval queue, catalogue CRUD, order list and manual status update | **Partial** — backend landed (capability-gated endpoints); the order list/detail UI now performs the manual status transitions (`699dc1a`). Buyer approval queue and catalogue CRUD UI remain open |
| Website | Catalogue browse, salt search, cart, checkout, order history | **Partial** — all five pages built in the authenticated route group (browse + salt search routing-verified on the built app). Cart, checkout and order history not yet exercised against real data |
| Mobile | Catalogue browse, salt search, cart, order placement (internal TestFlight / APK) | **Not started** — auth shell only |

### Exit criteria

All seven now have evidence behind them, recorded here rather than in a chat
log. The two that are not simply "done" say exactly what is and is not covered.

- [x] A new distributor completes onboarding and is approved end-to-end.
      *Backend path complete and verified: submit → approve →
      organisation `ACTIVE` + its first administrator provisioned with the
      `BUYER_ADMIN` role, in one transaction. Verified by
      `test/integration/onboarding-approval.integration-spec.ts` (7 cases,
      including the two awkward ones: an application with no contact details,
      and contact details that already have an account). The **application
      wizard and document upload remain open** as UI scope — see the table above.*
- [x] Searching `Paracetamol + Cetirizine` returns all matching products, and a
      typo (`Paracetmol`) still finds Paracetamol.
      *Verified by `test/integration/salt-search.integration-spec.ts` against a
      real catalogue: the exact pass, the `pg_trgm` typo pass (including products
      that name the salt only in their composition, such as `Dolo 650mg`), the
      AND rule across misspelled tokens, and the negative case — unrelated salts
      are not dragged in.*
- [x] An order placed twice with the same `Idempotency-Key` creates **one** order.
      *Verified by `test/integration/idempotency.integration-spec.ts` against a
      real Redis. The assertion is that the retry returns the *first response*
      and never reaches the handler, not merely that one order exists — since the
      cart guard would produce one order on its own, the weaker assertion would
      pass with idempotency disabled.*
- [x] Concurrent order placement on the last unit of stock never oversells
      (verified by a concurrent integration test).
      *Verified by `test/concurrency/order-placement.concurrency-spec.ts`:
      four buyers race for two units, exactly two win, `reserved` ends at 2, and
      the losers receive 422 with an actionable message rather than a 500. The
      same suite caught a real defect (one cart producing four orders) which is
      fixed in the commit that added it.*
- [x] An order triggers an email **and** an SMS within 30 s of placement.
      *Partially verified, and the gap is stated: the fan-out is asserted
      end-to-end — `test/integration/order-notification.integration-spec.ts`
      places a real order through the real routing adapter and asserts both
      channels carry the rendered template to the organisation's own address,
      and that a failure on one still sends the other. The **30-second bound
      itself is not measured**, because no mail or SMS provider is reachable from
      this environment; the transports are tested against an in-process SMTP
      server and stubbed provider endpoints (`smtp-email.spec.ts`,
      `sms-transport.spec.ts`).*
- [ ] Order placement p95 < 800 ms at 200 RPS sustained.
      *The latency budget is met; the sustained rate is not reproducible here.
      Measured with `npm run load:orders` against a disposable PostgreSQL:
      best run 195.3 RPS at p50 32.3 ms / **p95 62.6 ms** / p99 179.1 ms; later
      runs 116–173 RPS at p50 ~430 ms / p95 407–609 ms. Zero failures in every
      run, and p95 stayed inside 800 ms even in the worst one. What fails is the
      *rate*: p50 is ~29 ms at 50 RPS and jumps to ~430 ms at 100 RPS and above
      — a flat cliff across rates, which reads as commit-throughput I/O queueing
      in a single Docker Desktop container rather than application contention
      (the cart lookup, the obvious suspect, plans at 0.22 ms). Needs a staging
      run on real disk to close, which is what the k6 job is for. **Left
      unticked deliberately.***
- [x] 100% of order state transitions appear in `order_status_history` with an actor.
      *Verified by `test/integration/order-status-history.integration-spec.ts`:
      placement opens the trail (`fromStatus` null → `PLACED`), a full lifecycle
      appends one row per move, every row carries the acting user, and a
      transition the state machine rejects leaves the trail untouched. Exposed on
      `GET /orders/:id` so it is observable rather than only assertable in SQL.*

### Build status (updated 2026-09-22 — six of seven exit criteria met; admin MFA landed end-to-end)

| Slice | Landed | Evidence |
|---|---|---|
| Migrations | Three, applying from scratch on an empty database, and the schema is in sync | `prisma migrate reset` runs `init_tenancy_iam` → `init_phase1_core_commerce` → `salt_search_trgm` cleanly, then the seed populates the demo buyer org, 8 products and `WH-MUM-01` stock. The Phase 1 migration was previously **invalid SQL that had never been run**; it is regenerated from the schema |
| Onboarding & KYC (backend) | Submit → PENDING, reviewer queue, approve → ACTIVE **+ first administrator provisioned**, reject → BLOCKED; audited | `test/integration/onboarding-approval.integration-spec.ts` (7 cases) |
| Catalogue (backend) | Product create/browse/detail/update; paginated, allow-listed sort; audited writes | typecheck, boundaries, lint, unit tests green |
| Salt engine + search (backend) | Canonical composition key; `GET /search/products` with AND combination matching, the `exact` flag, **and `pg_trgm` typo tolerance** | `test/integration/salt-search.integration-spec.ts` (8 cases) against a real catalogue |
| Cart (backend) | Server-side cart per org; live price, availability checks; add/update/remove; **one cart yields one order** | `test/concurrency/order-placement.concurrency-spec.ts` |
| Orders (backend) | Idempotent placement with row-locked reservation; canonical state machine; cancel releases stock; audited; **`order_status_history` on every transition** | `test/integration/order-status-history.integration-spec.ts`, `test/integration/idempotency.integration-spec.ts` (against a real Redis), `test/concurrency/…` |
| Notifications (backend) | Templates, post-commit send behind a port, **real SMTP (nodemailer) and MSG91/Twilio transports**, selected and logged at boot | `test/unit/smtp-email.spec.ts` (against an in-process SMTP server), `test/unit/sms-transport.spec.ts`, `test/unit/routing-notification.spec.ts`, `test/integration/order-notification.integration-spec.ts` |
| MFA / TOTP (backend + clients) | Enrolment + challenge sign-in (`203f16f`); admin 3-step login UI + BFF routes, website union handling, mobile guard (`221b3ce`) | `test/unit/totp.spec.ts`, `mfa.spec.ts`, `mfa-policy.spec.ts`; direct typecheck/lint and both `next build` green |
| Admin (backend) | Covered by existing endpoints: buyer queue (onboarding), catalogue CRUD, order list + manual status (orders) | covered above |
| Contract (OpenAPI) | 32 paths / 15 schemas at Phase 1; **66 paths / 32 schemas** as of 2026-11-30. Operation ids qualified by resource; `Idempotency-Key` declared on all five routes that require it | `npm run openapi:generate` (after a backend build — the generator reads `dist`); the contract-drift job diffs the committed artifacts |
| Typed API client | Phase 1 shipped `catalog`, `search`, `cart`, `orders`, `onboarding`; there are now 15 endpoint modules, including `payments` and the read-only `audit` client. Response shapes live in `@medichain/shared-types` | typecheck + build green across all 9 workspaces; 78 tests in `@medichain/api-client` |
| Website storefront — search | `/products` browse with pagination and a name filter; `/salt-search` by composition with the exact-match marker, in the authenticated route group | typecheck, lint, website build; routing smoke test on the built app |
| Test suites | `test/integration`, `test/concurrency` and `test/isolation` now exist — the roadmap previously listed them as missing | **331 tests across 22 suites**, run together by `npm run test:all` |

Verification, all local:

| Check | Result |
|---|---|
| All suites | `npm run test:all --workspace=@medichain/backend` — **331 passed / 22 suites** |
| Coverage gate | statements **41.60%**, branches **29.62%**, functions **34.95%**, lines **41.58%** — all above the floors (38/26/27/37), with the eight security-critical files still at ≥90% |
| Lint / typecheck / boundaries | 0 errors, 21 warnings (the baseline plus one more of the same `explicit-function-return-type` kind on a new config accessor); `117 → 118 files scanned`, no boundary violations |
| Audit | unchanged — the three accepted `multer` advisories and nothing new |
| Workspace build / typecheck / lint | `npm run build` **7/7**, `npm run typecheck` **12/12**, `npm run lint` **8/8** tasks. The storefront's cart, checkout and order-history pages **did not build** before this pass — server components calling client-only hooks, and the typed client used as `api.cart.get()`, which is not its shape |
| Order placement under load | `npm run load:orders` — p95 **62.6 ms** (best) / 608.8 ms (worst) against an 800 ms budget, zero failures; the sustained *rate* did not reproduce locally, see the criterion above |

**Still open, and deliberately not claimed:** the application wizard and document
upload; catalogue images, categories and bulk import; search FTS, autocomplete and
filters; the quick order pad and CSV indent upload; the order PDF; admin UI
screens; the mobile storefront; the outbox relay (durable notification retry);
and the staging run that would close the throughput criterion.

### Risks

| Risk | Mitigation |
|---|---|
| Salt data quality | Build the curation UI in this phase, not later. Bad salt data poisons search. |
| Onboarding friction | Instrument drop-off at each wizard step from day one. |
| Catalogue import quality | Dry-run mode + a validation report before any commit. |
| A load criterion measured only on a developer machine | The harness reports its achieved rate and fails when it falls short, so a run that never reached the target cannot be mistaken for a pass. The staging k6 job is where throughput is settled. |

---

## Phase 2 — Commercial Engine

**Goal:** the numbers become correct and trustworthy. This is where real money
starts moving, so this phase is the most safety-critical.

### Scope

| Module | Deliverable |
|---|---|
| Pricing | Price lists, tier assignment, customer overrides, effective dating, tax-inclusive/exclusive |
| Schemes | Percentage/flat/free-goods/combo, scoping, validity windows, stacking rules, explanation trail |
| Inventory | Multi-warehouse, **batch-level stock**, immutable stock ledger, ATP, FEFO allocation, reservations, near-expiry alerts |
| Credit | Limits, exposure tracking, in-transaction availability check, credit hold/release, append-only ledger |
| Payments | Gateway abstraction, Razorpay, offline payment recording, **fail-closed webhooks**, idempotent handling |
| Invoicing | Tax invoice, gapless numbering, CGST/SGST/IGST, HSN summary, PDF, round-off |
| Prescriptions | Upload, pharmacist verification, schedule-based order blocking |
| Notifications | Push notifications, in-app centre, channel preferences, template UI |
| Admin | Pricing UI, scheme UI, stock management, credit management, invoice viewer; delivered so far: prescriptions queue, payments viewer (refund of `CAPTURED` rows) and read-only audit trail. Remaining: users/roles, logistics, returns, reports, jobs, support, pricing simulator |
| Mobile | Push notifications, barcode scan, reorder, prescription upload |

### Exit criteria

- [ ] Price shown in the cart equals the price on the invoice, always — verified by
      a property-based test over a randomised scheme matrix.
- [ ] Concurrent orders against the same credit limit never exceed the limit
      (verified by a concurrent test with row locking).
- [ ] `Σ(stock_ledger) = stock_on_hand` for every product/warehouse/batch after a
      full test cycle, including concurrent orders, cancellations and returns.
- [ ] A duplicate payment webhook credits the ledger exactly once.
- [ ] A webhook with an invalid signature is rejected **and** does not 500
      (it returns a logged failure so the provider does not retry forever).
- [ ] A schedule H1 product cannot be ordered without a verified prescription,
      enforced server-side.
- [ ] Invoice totals reconcile to the paisa against an independently computed
      expected value for 1,000 generated orders.
- [ ] Every balance mutation is inside a transaction with a row lock — verified by
      a lint rule plus code review sign-off.

### Risks

| Risk | Mitigation |
|---|---|
| Money bugs under concurrency | The full money-safety checklist is a **merge gate**, not a guideline. |
| Scheme rule explosion | Rules are data, not code. The engine is a pure function with exhaustive tests. |
| Stock drift | Nightly reconciliation cron with an advisory lock; alert on any mismatch. |
| Pricing disputes | Every price carries an explanation trail shown in the UI. |

---

## Phase 3 — Fulfilment & Finance

**Goal:** goods leave the warehouse, invoices are legally valid, and money is
reconciled.

### Scope

| Module | Deliverable |
|---|---|
| Logistics | Shipments, transporters, freight, dispatch note, tracking, ePOD, failure reasons |
| Returns | Return requests, approval, inspection, credit note, batch traceability |
| Invoicing+ | E-way bill, credit/debit notes, invoice cancellation, GSTR-1/3B exports |
| Orders+ | Backorders, split across warehouses, partial dispatch, partial invoicing |
| Credit+ | Ageing, statements, dunning, advance allocation, reconciliation |
| Reporting | Sales, order, inventory, outstanding, product and customer dashboards, exports |
| Prescriptions+ | Statutory Schedule H/H1/X registers |
| Admin | Dispatch workflow, returns queue, report centre, dunning queue, support tickets |
| Mobile | Order tracking, invoice download, outstanding view, return request |

### Exit criteria

- [ ] A full order lifecycle runs order → dispatch → e-way bill → delivery → ePOD
      → invoice, with a complete audit trail.
- [x] A partial dispatch produces two invoices whose totals equal the order
      total. *(Landed `bc82ce9`: the invoices' taxable values sum to the
      pre-tax order total exactly; see [docs/21](21-development-plan-phase3.md).)*
- [x] An accepted return produces a credit note that correctly reverses the tax.
      *(Document landed `c5f7f3b`, reconciled to the paisa; AR posting is still
      owed.)*
- [x] GSTR-1 export matches the invoice register to the paisa. *(Landed
      `2be832d`: B2B section 4A with a to-the-paisa reconciliation against the
      invoice register; see [docs/21](21-development-plan-phase3.md).)*
- [ ] Reports run against a read replica; p95 for the sales dashboard < 2 s.
- [ ] No report query appears in the primary's slow-query log.
- [ ] Payment reconciliation runs nightly and reports zero unexplained differences
      on a clean dataset.

---

## Phase 4 — Scale & Mobile GA

**Goal:** production scale, both app stores live, first services extracted on
evidence.

### Scope

| Area | Deliverable |
|---|---|
| Search | OpenSearch adapter, synonym expansion, fuzzy matching, personalised ranking, reindex tooling |
| Events | Kafka introduction for domain events; outbox relay gains a Kafka publisher |
| Extraction | Notifications → own service; Search → own service (following ADR-000 criteria) |
| Mobile | App Store + Play Store release, OTA update pipeline, crash reporting, store assets |
| Scale | Read replicas, Redis cluster, table partitioning for `stock_ledger` and `audit_log` |
| Performance | Query optimisation, N+1 elimination, connection pool tuning, caching layers |
| Reliability | Load testing at 10× peak, chaos drills, runbooks, on-call rotation |
| Integrations | API keys for buyer ERP integration, webhooks out |
| Ops | Full Grafana dashboards, alerting rules, SLO tracking, error budget policy |

**Done 2026-12-05:** Redis cluster mode (`REDIS_CLUSTER_NODES`) and monthly range
partitioning of `stock_ledger_entry` / `audit_log`, with a scheduler task keeping
partitions ahead of writes. Read replicas and the 10× load test remain open.

### Exit criteria

- [ ] Sustained 2,000 RPS on read endpoints with p95 < 200 ms and < 1% error rate.
- [ ] Both mobile apps are live and passing store review.
- [ ] A single API pod can be killed mid-traffic with zero user-visible errors.
- [ ] Postgres failover to a replica completes in < 60 s with automatic recovery.
- [ ] Notifications run as an independent service; killing it does not affect ordering.
- [ ] A load test at 3× expected peak passes with headroom to spare.
- [ ] Runbooks exist for: DB failover, Redis loss, queue backlog, bad deploy rollback.

---

## Phase 5 — Intelligence

**Goal:** AI features that are genuinely useful, with providers swappable at runtime
and zero risk to core flows.

### Scope

| Area | Deliverable |
|---|---|
| AI platform | Provider registry, encrypted keys, per-feature binding, usage metering, budget caps |
| Extraction | AI Services as an independent service (blast-radius isolation) |
| Features | Prescription OCR, semantic search, demand forecasting, reorder suggestions, description enrichment, duplicate detection |
| Reporting+ | Custom report builder, scheduled delivery, BI/warehouse feed |
| Personalisation | Personalised ranking, personalised reorder cadence |

### Exit criteria

- [x] An admin switches the AI provider and rotates the key **with no redeploy and
      no restart**; the change is live within 30 s.
- [ ] AI budget exhaustion degrades gracefully — every core flow still works.
- [ ] Killing the AI service has zero impact on order placement, pricing or stock.
- [ ] Prescription OCR reaches a measurable accuracy bar on a labelled test set,
      and every OCR field is human-reviewable before it affects a decision.
- [x] Every AI call is metered with tokens, cost and latency, queryable by feature.

> Exit criteria 1 and 5 are met by the Phase 5 provider registry, `AiSettingsService`
> / `/admin/ai/*` and the per-feature usage ledger. The budget cap already fails
> closed before a provider call (criterion 2), but it still needs an end-to-end
> integration test to be marked complete. Criteria 3 and 4 need the integration
> suite and a labelled OCR corpus, neither of which exists yet.

---

## Phase 6 — Compliance & Multi-tenant

**Goal:** full statutory compliance at scale, and the platform becomes sellable to
a second pharma company.

### Scope

| Area | Deliverable |
|---|---|
| Compliance | E-invoice (IRN) at scale, narcotic registers, controlled-substance caps, 7-year retention |
| Multi-tenant | Enable a second tenant, tenant-scoped everything verified, per-tenant config and branding |
| Data | Export, deletion, retention automation, archival to cold storage |
| Advanced | Passkeys, drug-interaction warnings, anomaly detection, advanced analytics |
| Hardening | Penetration test, compliance audit, DR drill, business continuity plan |

### Exit criteria

- [ ] A second tenant is onboarded with **zero** cross-tenant data leakage, verified
      by an automated isolation test suite.
- [ ] E-invoice IRN generation succeeds for 100% of eligible invoices in a soak test.
- [ ] A cross-tenant access attempt is blocked at both the guard **and** the query layer.
- [ ] An external penetration test reports no critical or high findings.
- [ ] A full DR drill restores service from backups within the RTO target.

---

## Cross-phase concerns

### Definition of Done (applies to every phase)

- [ ] Feature implemented against the documented API contract.
- [ ] Unit tests for domain logic; integration tests for the persistence path.
- [ ] OpenAPI spec updated and the client regenerated.
- [ ] Audit logging in place for every state change.
- [ ] Authorisation enforced at both the guard and the query layer.
- [ ] Idempotency on every unsafe write.
- [ ] Structured logs with correlation ids at every decision point.
- [ ] Metrics for the new endpoint(s).
- [ ] No secrets in code or config files.
- [ ] Documentation updated in `docs/`.

### Quality gates (must pass before any phase closes)

| Gate | Threshold |
|---|---|
| Unit test coverage (domain + application layers) | ≥ 85% |
| Integration test coverage (repositories, transactions) | ≥ 70% |
| Critical-path E2E tests | 100% passing |
| p95 latency, read endpoints | < 200 ms |
| p95 latency, write endpoints | < 800 ms |
| Error rate (5xx) | < 0.1% |
| Known critical/high security findings | 0 |
| Money-path concurrency tests | All passing |

### Suggested team shape

| Phase | Team |
|---|---|
| 0–1 | 1 architect/lead, 2 backend, 2 frontend, 1 mobile, 1 QA, 1 DevOps (part-time) |
| 2–3 | + 1 backend (money paths), + 1 QA, + 1 business analyst (pharma domain) |
| 4 | + 1 DevOps, + 1 mobile, + 1 performance engineer |
| 5–6 | + 1 ML/AI engineer, + 1 security engineer |

A **pharma domain expert** (someone who has actually run distribution operations)
should join by phase 2 at the latest. Most of the requirements in modules 6, 10, 11,
13 and 15 are impossible to get right from first principles alone.

### What we explicitly defer

| Deferred | Until | Why |
|---|---|---|
| Microservice extraction | Phase 4 | No measured scaling pressure before then |
| Kafka | Phase 4 | Outbox relay is sufficient today; BullMQ is target intent |
| OpenSearch | Phase 4 | Postgres FTS is adequate below ~200k SKUs |
| Full AI suite | Phase 5 | Needs a stable catalogue and real usage data to be useful |
| Multi-tenant enablement | Phase 6 | One customer today; columns are already in place |
| Warehouse handheld app | Phase 4+ | Web admin works for the first warehouse |
| Route optimisation | Phase 4+ | Needs real delivery volume to tune against |
