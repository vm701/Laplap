# Decisions

Details not fixed by `docs/REQUIREMENTS.md`, decided during implementation (one line each).
Format: `date · milestone · decision — reason`.

## M1 — Foundation

- 2026-12-02 · M1 · Spring Boot **4.1.3** (latest 4.1.x) with mybatis-spring-boot-starter 4.1.0 — matches 3장; Spring Initializr does not list MyBatis for 4.1 yet, so the starter is added by hand (it is built against Boot 4.1.0).
- 2026-12-02 · M1 · Gradle wrapper **9.9.3** with Kotlin DSL (`build.gradle.kts`) — Gradle 9.x per 3장; Kotlin DSL gives type-checked build scripts.
- 2026-12-02 · M1 · Backend package `dev.laplap`.
- 2026-12-02 · M1 · Docker images `mysql:26.10`, `redis:8.10` (exact versions from 3장) for both docker-compose and Testcontainers.
- 2026-12-02 · M1 · **Pinia 3.0.4** (latest 3.x) although 4.x exists — 3장 specifies Pinia 3.x. Vue Router 5.6 (latest, not pinned by 3장).
- 2026-12-02 · M1 · Frontend uses **TypeScript** — safer refactoring for the item-tree logic and API types; still Vue `<script setup>`.
- 2026-12-02 · M1 · TypeScript **6.0.x** (not 7.x) — typescript-eslint 8 supports TypeScript < 6.1.
- 2026-12-02 · M1 · Testing: Vitest + @vue/test-utils + jsdom; lint: ESLint 10 flat config + eslint-plugin-vue + Prettier.
- 2026-12-02 · M1 · ESLint blocks `alert/confirm/prompt` (`no-alert`, restricted globals/properties) and `v-html` — enforces 4장 규칙 2 and SEC-06 automatically.
- 2026-12-02 · M1 · Spring Security, Spring Session and Redis client are added in M2 — M1 has no endpoints that need auth, and adding Security now would lock every endpoint by default.
- 2026-12-02 · M1 · `LocalFileStorage` is active in every profile except `prod` (`@Profile("!prod")`) so tests use it too; `S3FileStorage` is `prod` only.
- 2026-12-02 · M1 · Files are served through `GET /api/files/{key}` in **all** environments (the API streams from Object Storage in prod) — the shared bucket stays private and URLs stay stable; keys are random UUIDs, so responses are cached as `immutable` for a year.
- 2026-12-02 · M1 · File keys must match `^[a-z0-9][a-z0-9-]*(/[a-z0-9][a-z0-9-]*)*\.[a-z0-9]{1,8}$` (≤ 200 chars); the local implementation additionally checks the normalized path stays inside the root — blocks `../`, absolute paths and encoded tricks.
- 2026-12-02 · M1 · S3 client uses path-style access and `WHEN_REQUIRED` checksums — OCI's S3-compatible API rejects the AWS SDK's newer default checksum headers.
- 2026-12-02 · M1 · JSON times are always written with milliseconds (`2026-11-29T01:00:00.000Z`) via a custom `Instant` serializer — matches TZ-02's example exactly.
- 2026-12-02 · M1 · UTC is forced three ways: `TimeZone.setDefault(UTC)` in the main class, `-Duser.timezone=UTC` for bootRun/tests, and JDBC `connectionTimeZone=UTC` + `forceConnectionTimeZoneToSession=true` — TZ-01 regardless of host or DB server settings.
- 2026-12-02 · M1 · Error body is `{code, message}` plus `errors: [{field, message}]` only for validation failures; unique-constraint violations map to `409 CONFLICT` (DB-05); unexpected errors never expose details.
- 2026-12-02 · M1 · Status/type columns are `VARCHAR` + `CHECK` constraints instead of MySQL `ENUM` — adding a value later is a cheap, backward-compatible migration.
- 2026-12-02 · M1 · Foreign keys are declared between tables — soft delete never removes rows, so FKs only add integrity.
- 2026-12-02 · M1 · Active-username uniqueness uses a stored generated column `active_username = IF(deleted_at IS NULL, username, NULL)` with a unique index (DB-04); case-insensitivity comes from `utf8mb4_0900_ai_ci`.
- 2026-12-02 · M1 · `play_history_items.timed_out` added to the data model — needed to show the ⏱ mark on items that auto-advanced (M0006-11).
- 2026-12-02 · M1 · Notification de-duplication (T0004-03) is enforced in M6 by application logic over the `ix_notifications_dedup` index, not a unique key — `FOLLOWEE_UPDATED` uses a 1-hour window that a unique key cannot express.
- 2026-12-02 · M1 · Local DB is the docker-compose MySQL only, on fixed ports `127.0.0.1:3306` / `127.0.0.1:6379` (bound to localhost). Data lives in named volumes `laplap-mysql-data` / `laplap-redis-data`; accounts and passwords only in `.env`.
- 2026-12-02 · M1 · Local profile loads the repository-root `.env` through `spring.config.import`; `bootRun` runs from the repository root so `./.env` and `./temp_file` resolve there.
- 2026-12-02 · M1 · Modals: one overlay stack (Pinia `overlay` store) shared by modals and dialogs, so ESC always closes the top layer only; screens open modals programmatically with `useModalStore().open(Component, props)`. URL query sync (COM-06 SHOULD) is deferred to when the first real modal screen lands (M3+).
- 2026-12-02 · M1 · `useDialog()` offers `alert`, `confirm` (Promise<boolean>), `choose` (multi-button, e.g. Save / Discard / Cancel) and `toast` — `choose` covers the three-way prompts in M0005-08 and M0005-21.
- 2026-12-02 · M1 · Development-only UI kit page at `/_ui` (not included in production builds).
- 2026-12-02 · M1 · CI: one `ci` workflow with jobs `secrets`, `backend`, `frontend` (= required checks), triggered by `pull_request` and manual `workflow_dispatch` only (not branch pushes) so each change runs once. Docs-only changes still run the jobs but skip the heavy steps, so required checks never stay pending (INF-13).
- 2026-12-02 · M1 · Secret scanning: gitleaks 8.30.1 (checksum-verified binary in CI, full history; local pre-commit hook in `.githooks/`) with extra project rules for remote JDBC hosts, sslip.io hosts, OCI endpoints and SSH key paths.
- 2026-12-02 · M1 · Branch protection on `main`: required checks `secrets`/`backend`/`frontend`, PR required with 0 approvals, **enforced for admins**, no force push or deletion — so nobody can push to `main` directly (INF-06).
