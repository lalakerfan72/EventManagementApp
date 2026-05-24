# Architecture Overview - Event Management App

## 1) Purpose and Scope

This document describes the current architecture of the Event Management App so engineers can quickly understand system boundaries, data flow, and operational constraints.

### Intended audience
- Engineers onboarding to the project
- Contributors making backend, frontend, or schema changes
- Maintainers planning production hardening work

### In scope
- Current-state architecture of the React client, Express API, and PostgreSQL data layer
- API and data model boundaries
- Runtime configuration, testing strategy, and operational considerations

### Out of scope
- Detailed UI/UX design guidelines
- Product roadmap and feature prioritization
- Infrastructure-as-code and production deployment automation (not currently implemented)

## 2) System Context

The system is a single-repository web application composed of:
- A React + Vite client (`client`)
- A Node.js + Express REST API (`server`)
- A PostgreSQL database (`databaseScripts` defines schema and seed)

```mermaid
flowchart LR
  user[UserBrowser] --> client[ReactViteClient]
  client -->|"HTTP /api"| api[ExpressApi]
  api --> db[(PostgreSQL)]
  db --> api
  api --> client
```

### Runtime defaults
- Client dev server: `http://localhost:5173`
- API server: `http://localhost:3001`
- API base path: `/api/*`
- Client-to-API in development uses Vite proxy configuration.

## 3) Architectural Style and Key Decisions

### Architectural style
- Monorepo with npm workspaces (`client`, `server`)
- Single-page frontend and single REST backend service
- Relational persistence in PostgreSQL

### Key decisions and tradeoffs
- **Direct SQL via `pg` instead of an ORM**
  - Pros: explicit SQL, predictable queries, fewer abstractions.
  - Tradeoff: more manual query maintenance and schema evolution work.
- **Server-side transaction handling for event writes**
  - Event create/update and lineup (`event_artists`) writes happen in explicit DB transactions.
- **Schema compatibility fallbacks in API**
  - API detects alternative PK column names (`id` vs `*_id`) and optional event columns.
  - Tradeoff: extra complexity in route logic, but better resilience across DB variants.
- **Simple REST over microservices**
  - Easier local development and lower operational overhead for current scope.

## 4) Repository and Component Breakdown

### Root
- `package.json` orchestrates workspace scripts (`dev`, `build`, `start`) and uses `concurrently`.

### Frontend (`client`)
- `client/src/App.jsx` contains the primary SPA UI composition and feature views:
  - Home
  - Manage Events
  - Manage Artists
  - Manage Venues
  - Yearly Summary
- Uses browser `fetch()` to call backend endpoints under `/api`.
- `client/vite.config.js` proxies `/api` to `http://localhost:3001` for both dev and preview.

### Backend (`server`)
- `server/index.js` defines Express app, middleware, and all REST endpoints.
- `server/db.js` centralizes PostgreSQL `Pool` creation using `DATABASE_URL`.
- Uses `cors`, `dotenv`, and `express.json()` middleware.

### Database scripts (`databaseScripts`)
- Declarative SQL schema and seed scripts:
  - `venues.sql`
  - `artists.sql`
  - `events.sql`
  - `event_artists.sql`
  - `seed.sql`

## 5) Runtime View and Request Flows

### Flow A: List/filter events
1. Client builds query params (`start_date`, `end_date`, `venue_ids`).
2. `GET /api/events` applies filters and joins `venues`.
3. API returns normalized event rows with venue name and optional URLs.
4. Client renders list and detail dialogs.

### Flow B: Create event with lineup
1. Client submits `POST /api/events` payload with event fields and `artist_ids`.
2. API opens DB transaction:
   - Inserts row in `events`
   - Inserts lineup rows in `event_artists` (unnest UUID array)
3. API commits transaction and returns event id; on error it rolls back.

### Flow C: Edit event and replace lineup
1. Client submits `PUT /api/events/:id`.
2. API transaction updates event row, deletes old lineup rows, inserts replacement lineup.
3. API commits; errors trigger rollback.

### Flow D: Yearly summary
1. Client calls `GET /api/summary/yearly`.
2. API aggregates by event year and also returns total venue/artist table counts.
3. Client displays yearly table plus global totals.

## 6) Data Architecture

### Core entities
- `venues`
  - `id` UUID PK
  - `name` text
- `artists`
  - `id` UUID PK
  - `name` text
- `events`
  - `id` UUID PK
  - `venue_id` FK to `venues(id)` with `ON DELETE CASCADE`
  - `title`, `event_date`, `faceBook_url`, `flyer_url`
- `event_artists`
  - `id` UUID PK
  - `event_id` FK to `events(id)` with `ON DELETE CASCADE`
  - `artist_id` FK to `artists(id)` with `ON DELETE CASCADE`
  - `inserted_at` for lineup ordering

### Relationship model
- One venue hosts many events
- One event has many lineup entries (`event_artists`)
- One artist can appear in many events through `event_artists`

### Deletion and integrity behavior
- API prevents deleting venues/artists when linked rows still exist (returns `409`).
- Deleting an event removes linked lineup rows through FK cascade.
- Ordering in event lineup is preserved by `inserted_at` (with safe fallbacks).

## 7) API Architecture

### Endpoint groups
- Health
  - `GET /api/health`
- Venues
  - `GET /api/venues`
  - `POST /api/venues`
  - `GET /api/venues/:id/events`
  - `DELETE /api/venues/:id`
- Artists
  - `GET /api/artists`
  - `POST /api/artists`
  - `GET /api/artists/:id/events`
  - `DELETE /api/artists/:id`
- Events
  - `GET /api/events`
  - `GET /api/events/:id`
  - `POST /api/events`
  - `PUT /api/events/:id`
  - `DELETE /api/events/:id`
- Summary
  - `GET /api/summary/yearly`

### API conventions
- JSON request/response bodies
- Standard HTTP status patterns (`200`, `201`, `204`, `400`, `404`, `409`, `500`)
- Error payloads typically include `error` and sometimes `detail`
- Date/range and venue filtering for event listing via query params

## 8) Configuration and Environment

### Required environment variables (`server/.env`)
- `DATABASE_URL`: PostgreSQL connection string
- `PORT`: API listening port (default `3001`)
- `CORS_ORIGINS`: comma-separated allowed origins (default includes `http://localhost:5173`)

### Workspace scripts (root)
- `npm run dev`: runs server + client concurrently
- `npm run build`: builds client workspace
- `npm run start`: starts server workspace in non-watch mode

## 9) Security and Reliability Considerations

### Current safeguards
- CORS allowlist enforcement
- Input presence checks for required fields in create/update routes
- Parameterized SQL queries reduce SQL injection risk
- Transactions for multi-step event writes protect consistency

### Current risks / limitations
- Validation is mostly minimal (shape/content validation is limited).
- No authentication/authorization layer.
- No explicit rate limiting or request throttling.
- No structured observability stack (metrics/tracing); logging is primarily console-based.

## 10) Testing and Quality Strategy

### Current testing approach
- Backend route tests use Vitest + Supertest.
- DB is mocked at pool/client level to isolate route logic.
- Test coverage includes:
  - health endpoint
  - venues/artists/events route behavior
  - yearly summary mapping
  - transaction rollback paths for event writes
  - POST/DELETE routes: validation and failure paths only (no success-path create/delete tests)

### Not currently covered
- Frontend unit/component tests
- End-to-end integration tests (client + API + real DB)
- Migration regression tests for schema evolution

## 11) Deployment and Operations

### Current operational model
- Local-first development and manual startup from npm workspace scripts.
- Database setup is manual via SQL scripts in `databaseScripts`.

### Missing production artifacts
- No container definitions (`Dockerfile`, `docker-compose`)
- No CI/CD workflow files in repository
- No infrastructure provisioning manifests

### Recommended next operational steps
1. Add CI pipeline for lint/test on pull requests.
2. Add container baseline (API + client static hosting + Postgres service for local parity).
3. Add environment-specific configuration strategy and secret management.
4. Add structured logging and health/readiness instrumentation.

## 12) Known Limitations and Technical Debt

- API route module is a single large file (`server/index.js`), which can slow maintainability.
- Schema compatibility fallback logic increases route complexity.
- Frontend state and data fetching are centralized in a large `App.jsx` file.
- No dedicated shared API contract schema (e.g., OpenAPI or runtime validation schemas).

## 13) Glossary

- **Lineup**: ordered list of artist performance slots attached to an event.
- **DJ slot / artist entry**: one row in `event_artists`.
- **Workspace**: npm monorepo package (`client` or `server`).

## 14) Document Maintenance

- Keep this document updated when changing:
  - API endpoints or route behavior
  - Data model relationships or constraints
  - Runtime/deployment model or major dependencies
- Suggested review cadence: update in any PR that introduces architecture-affecting changes.
