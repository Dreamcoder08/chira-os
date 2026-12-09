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
T13 | S3 | inline (Runtime-only Dockerfile copy + Trivy 0.77.0 hardening) | done | 5b462d3
T14 | S3 | inline (Vite 8 Rolldown vendor chunking + React.lazy secondary views for rural 3G) | done | 3f522d6
T15 | S3 | inline (S3/Cloudflare R2 endpoint config with HTTPS production guard + contract tests) | done | cbb0e99
T16 | S3 | inline (Dec 2026 security patches: fastify 5.12.8, @fastify/multipart 10.1.9, better-auth 1.7.30 lockstep, @aws-sdk/client-s3 3.1158.0, PostGIS 17-3.7-alpine, node:24-bookworm-slim, pnpm/action-setup v5.0.0 + independent verifier) | done | 2d956bd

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

L4. Dec 2026 Security & Supply-Chain Hardening T16 (2026-12-08):

- Applied exact pins without bypassing `minimumReleaseAge`: `fastify@5.12.8` (CVE-2026-120216), `@fastify/multipart@10.1.9` (`@fastify/busboy` CVE-2026-135275), `better-auth@1.7.30` + `@better-auth/drizzle-adapter@1.7.30` (lockstep), `@aws-sdk/client-s3@3.1158.0`, `postgis/postgis:17-3.7-alpine` (PG 17.12 / CVE-2026-6460), `node:24-bookworm-slim` digest bump, and `pnpm/action-setup` v5.0.0 SHA pin.
- Verification: `tsc --noEmit`, `eslint .`, `depcruise` (94 modules, 237 deps, 0 violations), `prettier --check .`, `vitest run` (27/27 files, 138/138 tests), `vite build apps/web`, `pnpm security:deps` (0 high/critical), OpenAPI contract diff (0 drift).
- Independent verifier (`t16-verifier`, High Risk item 5): PASS, 0 blockers. Note: live Docker/PostGIS/Trivy and GitHub Actions verification runs on push to CI.
