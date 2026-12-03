# CHIRA OS v1.5 Vanguard — Field Ergonomics, Spatial Intelligence & Governance

Objective: deliver the v1.5 competitive-edge upgrade (Command Palette, Sunlight Mode, PostGIS spatial radar, executive multi-parcel report, field GPS proximity, voice dictation, offline storage telemetry, and Ley 29733 consent) on PostGIS 17 + Fastify 5 + React 19 PWA. Branch: `feat/chira-os-v1-5-vanguard`.
Delivery: `feature-branch-chain` (cached from v1); local work-unit commits per task (T8–T12). Test runners: `pnpm check`, `pnpm test:integration`, `pnpm test:e2e`.

## Specs

S1. "dame lluvias de ideas y que mas deseas o planicas implementar ??"
S2. "yes autorizo todo e implementa ve de forma autonoma las task deben estar bien detalladas para ser mejor el Flujo ODD"
S3. Approved scope: implement T8 through T12 in order on PostGIS 17 (forced RLS) + Fastify 5 + React 19 PWA, preserving all hexagonal boundaries in AGENTS.md, security invariants in docs/security.md, immutable submitted evidence, EXIF-stripped private photos, and strictly non-diagnostic agronomic copy.

## Tasks

T8 | S1-S3 | inline (Command Palette Cmd/Ctrl+K + Sunlight high-contrast field mode + keyboard navigation shortcuts) | done | f20400e
T9 | S1-S3 | inline (Pure Δ incidence acceleration + PostGIS ST_DWithin spatial proximity radar API + coordinator radar UI) | done | d5df295
T10 | S1-S3 | inline (Multi-parcel Executive Weekly Association Report pure derivation + printable view + /reporte-ejecutivo route) | done | aaa1398
T11 | S1-S3 | inline (Migration 007 field GPS proximity + Ley 29733 consents table + voice dictation + offline storage quota telemetry) | done | 1bb09a8
T12 | S1-S3 | inline (Ley 29733 Consent API/UI + OpenAPI contracts + live PostGIS integration + Playwright E2E + independent verifier) | done | 9494fe9

## Log

L1. Original request verbatim (2026-12-02):
yes autorizo todo e implementa ve de forma autonoma las task deben estar bien detalladas para ser mejor el Flujo ODD

L2. Baseline (2026-12-02): `feat/chira-os-v1-fullstack` at `c26df6a` (all T1–T7 + UI/UX audit + unified sidebar verified: 126/126 unit, 23/23 live PostGIS integration, 26/26 Playwright E2E). Branched `feat/chira-os-v1-5-vanguard`. Starting T8.

L3. Completion & Independent Verification (2026-12-02):

- T8 (`f20400e`), T9 (`d5df295`), T10 (`aaa1398`), T11 (`1bb09a8`), T12 (`9494fe9`) implemented and verified.
- Live PostGIS 17 migration `007` applied; `RUN_INTEGRATION=1 vitest run tests/integration` passed 7/7 files (25/25 tests).
- Playwright E2E (`playwright.workspace.config.ts`, desktop + mobile) passed 26/26 tests.
- Static & build checks: `tsc --noEmit`, `eslint .`, `depcruise` (94 modules, 237 deps, 0 violations), `prettier --check .`, `vitest run` (27/27 files, 133/133 tests), `vite build apps/web` green.
- Independent read-only verifier (`c26df6a..9494fe9`): PASS on S1, S2, S3, Migration 007 schema/RLS, hexagonal boundaries, and non-diagnostic agronomic copy; 0 blockers. Moved `ctx.events.publish` in `apps/api/src/routes/consents.ts` after transaction `COMMIT` per verifier observation.
