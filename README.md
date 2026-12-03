# Pharma Distribution & Ordering Platform (working name: **MediChain**)

A multi-role B2B/B2C pharmaceutical ordering and distribution platform. Distributors,
wholesalers and retail pharmacies join the platform, browse a live catalogue, place
orders, and receive delivery from the pharma company's warehouses. Internal admin,
sales and finance teams operate the back office.

---

## 1. What this repository contains

This is a **monorepo** holding four deployable applications that communicate only
over the backend HTTP/event API:

| App | Folder | Stack | Consumers |
|---|---|---|---|
| Backend API + workers | `backend/` | NestJS 11 · TypeScript · PostgreSQL · Redis | all clients |
| Customer website | `website/` | Next.js 16 · React 19 · TypeScript | distributors, wholesalers, pharmacies |
| Admin / back-office portal | `admin-portal/` | Next.js 16 · React 19 · TypeScript | pharma staff |
| Mobile app (Android + iOS) | `mobile/` | React Native · Expo · TypeScript | field sales, buyers on the move |
| Shared packages | `packages/` | TypeScript libraries | all of the above |
| Infrastructure as code | `infra/` | Docker · Terraform · K8s | platform team |

> **Why a monorepo?** The four apps share a large amount of contract surface —
> DTOs, enums, validation schemas and a generated API client. A monorepo lets us
> change a field in one place and have the compiler tell us every client that
> broke. Deployments remain fully independent; nothing is shared at runtime.

---

## 2. Read the documentation in this order

| # | Document | What it answers |
|---|---|---|
| **00** | **[Project Status](docs/00-project-status.md)** | **What is actually built right now, verified — start here** |
| 01 | [High-Level Design](docs/01-high-level-design.md) | System shape, contexts, request flow, consistency model |
| 02 | [Tech Stack](docs/02-tech-stack.md) | Every technology choice with justification |
| 03 | [Architecture Decisions](docs/03-architecture-decisions.md) | Monolith vs microservices, DB choices, ADR log |
| 04 | [Feature Catalogue](docs/04-feature-catalog.md) | Every feature the platform needs, by module |
| 05 | [Phased Roadmap](docs/05-phases-roadmap.md) | What to build in which phase, exit criteria |
| 06 | [Database Design](docs/06-database-design.md) | PostgreSQL schema, indexes, constraints |
| 07 | [API Design](docs/07-api-design.md) | REST conventions, versioning, errors, pagination |
| 08 | [Search & Salt Engine](docs/08-search-and-salt-engine.md) | Salt-composition → medicine discovery |
| 09 | [Security & Compliance](docs/09-security-and-compliance.md) | Auth, rate limiting, pharma/GST compliance |
| 10 | [Scalability & Performance](docs/10-scalability-performance.md) | Load balancing, caching, horizontal scale |
| 11 | [Design Patterns & SOLID](docs/11-design-patterns-and-solid.md) | Every pattern used, and where |
| 12 | [Folder Structures](docs/12-folder-structures.md) | Full tree for backend, website, admin, mobile |
| 13 | [Runtime Configuration](docs/13-runtime-configuration.md) | Runtime AI provider/key switching, feature flags |
| 14 | [Deployment, DevOps & Observability](docs/14-deployment-devops-observability.md) | CI/CD, environments, monitoring |
| 15 | [Testing Strategy](docs/15-testing-strategy.md) | Test pyramid, real Postgres/Redis, coverage gates — e2e is an open gap |
| 16 | [Non-Functional Requirements](docs/16-non-functional-requirements.md) | SLOs, capacity targets, budgets |
| 17 | [Domain Model & Glossary](docs/17-domain-model-and-glossary.md) | Ubiquitous language, ER overview |
| 18 | [Development Plan — Phase 1 UI](docs/18-development-plan.md) | Remaining Phase 1 client screens |
| 19 | [Development Plan — Phase 2](docs/19-development-plan-phase2.md) | **Current plan** — where to resume |
| 20 | [Shortfalls & Future Work](docs/20-shortfalls-and-estimates.md) | Honest gaps, estimates and blockers |

---

## 3. The one-paragraph architecture summary

Start as a **modular monolith** — a single NestJS deployable composed of strictly
isolated bounded contexts that talk through in-process ports and an event bus.
Scale it horizontally behind an L7 load balancer with stateless JWT auth, Redis for
shared state, and PostgreSQL as the single source of truth. Extract contexts into
network services **only** when a real force demands it (independent scaling, a
different data store, or a separate team). Consistency is preserved by keeping one
transactional database per context, using the transactional-outbox pattern for
events, and never splitting a business invariant across two services.

This gets you microservice-grade scalability without paying the microservice
distributed-transaction tax before you have the traffic that justifies it.

---

## 4. Local development

> **Package manager: npm workspaces.** The design documents were written
> assuming pnpm; the implementation uses npm workspaces + Turborepo. See
> [ADR-016](docs/03-architecture-decisions.md#adr-016--npm-workspaces-instead-of-pnpm)
> for why, and use `npm` everywhere a doc says `pnpm`.
>
> **Reality check on the design docs.** Several target-stack choices were never
> installed: TanStack Table/Recharts/shadcn/ui, React Hook Form, next-intl,
> FlashList, MMKV, Testcontainers, Kysely, BullMQ, and Playwright/Vitest. The web
> apps use plain HTML tables and plain forms; testing is Jest (backend suites and
> the headless mobile auth suite), and there is no browser e2e runner yet. The
> versions actually pinned are in
> [ADR-017](docs/03-architecture-decisions.md#adr-017--client-apps-pin-the-current-stable-frontend-stack).
> Design docs state intent; `package.json` and
> [the backlog](docs/20-shortfalls-and-estimates.md) state reality.

```bash
# 1. Prerequisites: Node 22+, Docker Desktop

# 2. Install all workspace dependencies
npm install

# 3. Bring up Postgres, Redis, OpenSearch, MinIO, MailHog
docker compose -f infra/docker/docker-compose.yml up -d

# 4. Configure the backend
cp backend/.env.example backend/.env

# 5. Build the shared packages, then migrate + seed
npm run build:shared
npm run db:migrate
npm run db:seed

# 6. Run everything: backend + website + admin (Turborepo runs them concurrently)
npm run dev

#    ...or just the backend
npm run dev --workspace=@medichain/backend

# 7. Mobile — a separate terminal, because Metro is not a Next dev server
npm run dev:mobile
```

**What runs today:** all four applications. `npm run dev` brings up the backend API
(:3001), the customer website (:3000) and the admin portal (:3002) concurrently;
`npm run dev:mobile` starts the Expo dev server on its own. The backend foundation and
the three clients are built. The website additionally has catalogue browse, salt search,
cart, checkout and order-history screens — built and route-verified, but **not yet
exercised against real data**. The remaining client screens are Phase 1 scope; see
[§5](#5-status).

Run `npm run build:shared` before any command that typechecks or tests a consumer of
the shared packages, and `npm run api-client:generate` after a backend contract
change (CI fails on drift between the two).

| Service | URL |
|---|---|
| Backend API | http://localhost:3001/api/v1 |
| Swagger UI | http://localhost:3001/docs |
| Customer website | http://localhost:3000 |
| Admin portal | http://localhost:3002 |
| OpenSearch Dashboards | http://localhost:5601 |
| MinIO console | http://localhost:9001 |
| MailHog | http://localhost:8025 |

---

## 5. Status

🔴 **CI is red on `main` only on the mobile auth job** — at run 105 (head
`23eda22`), *Tests + coverage*, *Lint · Typecheck · Boundaries*, *Security scans*
and *Build* all passed. The dependency audit (**A9**, `54f7570`) and the
container scan (**A10**) were cleared by the dependency refresh. The one
remaining failure is *Mobile auth (live API)* (pre-existing since run 36) — see
[A4](docs/20-shortfalls-and-estimates.md). None is a
regression from this work: lint/typecheck, tests+coverage and the build have
reported green. Run 105 predates the 2026-12-03 returns slice, so it says
nothing about that migration. See
[the status file](docs/00-project-status.md) for evidence. **Do not inherit
"green" from this file** — check the newest run at
`https://api.github.com/repos/mdkhalid/ga_edif_pharma/actions/runs?per_page=5`.

**Phase 0: 9 of 10 criteria verified, 1 open.**

Outstanding, stated rather than buried:

- **The automatic deploy to `dev`** — the one open criterion. The job exists and reports
  what it is missing; there is no `dev` estate yet, so its two credentials are uncreated
  rather than merely unset.
- **The mobile app's UI** has never been rendered on a device or simulator — none exists
  in this environment. The auth flow itself is now exercised at runtime against a live
  API (`mobile/test/auth.integration-spec.ts`, 7 cases, headless, with the Keychain
  replaced by an in-memory stand-in); the screens around it are covered by typecheck and
  `expo config` only.
- **The Docker images** were built for the first time in this pass, which is how both web
  images turned out to be unbuildable and both web containers permanently unhealthy. All
  three build now, and both web images report `healthy`.
- **P6 Payments was not end to end** until 2026-11-27, despite being marked done
  in the Phase 2 plan. [A11](docs/20-shortfalls-and-estimates.md) added the
  gateway, persistence, API and typed client; A12 added two contract-test guards
  after auditing the Swagger DTOs. The admin payments screen followed on
  2026-11-30 (`206eb9d`). **Still owed:** the DB-backed duplicate-webhook suite
  (Docker unavailable here) and a live-HTTP webhook exercise.
- **The audit trail had a capability but no reader** until 2026-11-30 (`6596f38`):
  `GET /audit/logs` is read-only and tenant-scoped, with an admin viewer at
  `/audit`. No DB-backed suite, browser render or live-API call backs these screens.

What the clients implement today: the **application shell and the full auth flow** (sign
in, register, verify a contact, reset a password, silent token refresh, RBAC-aware admin
navigation), plus catalogue browse, salt search, cart, checkout, order history and a
buyer returns page (raise against a delivered order, follow approval/receipt/credit) on the
website. The admin portal has viewers for onboarding, catalogue (with CSV bulk import, categories and category filtering), orders (+ detail with manual status transitions),
price lists, schemes, stock, credit, invoices, prescriptions, **payments**, the
**audit trail**, a **users/roles** directory (invite, deactivate/reactivate, role assignment and capability grants, with audit and session revocation), a **reports** summary with CSV export and a **GSTR-1 B2B export** reconciled to the invoice register, **partial invoicing** (bill a dispatched consignment; the order's invoices sum to its taxable total exactly), an
outbox **jobs** viewer, a **pricing** simulator, a **returns** queue with the full lifecycle (line detail, approve/reject, receive-into-stock and a GST credit note), a **logistics** queue with shipment lines, create/dispatch/status whose dispatch spends stock through the ledger and moves the order status, and a **support** queue with assignment, threads and status workflow; the website has a matching **Support** page to raise and reply to tickets. None of these screens has been rendered in a browser here; every claim
rests on typecheck, lint and `next build`. See [the roadmap](docs/05-phases-roadmap.md)
and [Project Status](docs/00-project-status.md) for what was executed rather than merely
written.

**Next session: start at the "Starting brief" in the Phase 3 plan,
[docs/21-development-plan-phase3.md](docs/21-development-plan-phase3.md#resume-point).**
It names the next slice (e-way bill + ePOD), the file each Phase 3 piece lives in,
and the local-PostgreSQL recipe for the DB-backed suites. Phase 2 is closed for
writes; Phase 3 has GSTR-1 and partial invoicing done.
The B2 users/roles reader, reports summary, jobs viewer, pricing simulator and returns viewer landed on 2026-12-01; the logistics and support viewers, the users/roles write surface, support assignment/status, logistics create/dispatch/status, returns approve/reject, the buyer support conversation and catalogue categories landed on 2026-12-02, so every B2 read screen exists and users/roles, support and logistics writes are complete. On 2026-12-03 the returns slice (`c5f7f3b`) gained its line model, receive-into-stock (with a persisted stock-ledger entry) and a GST credit note, shipment dispatch/delivery propagates the order status (`2070967`), the website gained the buyer `/returns` page (`a94ea88`), and dispatch now moves stock through shipment lines (`3493943`), so **B2's writes and screens are complete**. What remains is partial return receipt/inspection and a buyer-visible shipment read model. The dependency-audit (A9) and container-scan (A10) gates are cleared; the one remaining red CI job (A4) stays blocked on
access, not local code.
