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
- 2026-12-02 · M1 · Notification de-duplication (T0004-03) is enforced in M6 by application logic over the `ix_notifications_dedup` index, not a unique key — `FOLLOWEE_UPDATED` uses a 1-hour window that a unique key cannot express. *(Changed in M6: a unique key on a generated `dedup_key` for the once-only types; see M6.)*
- 2026-12-02 · M1 · Local DB is the docker-compose MySQL only, on fixed ports `127.0.0.1:3306` / `127.0.0.1:6379` (bound to localhost). Data lives in named volumes `laplap-mysql-data` / `laplap-redis-data`; accounts and passwords only in `.env`.
- 2026-12-02 · M1 · Local profile loads the repository-root `.env` through `spring.config.import`; `bootRun` runs from the repository root so `./.env` and `./temp_file` resolve there.
- 2026-12-02 · M1 · Modals: one overlay stack (Pinia `overlay` store) shared by modals and dialogs, so ESC always closes the top layer only; screens open modals programmatically with `useModalStore().open(Component, props)`. URL query sync (COM-06 SHOULD) is deferred to when the first real modal screen lands (M3+).
- 2026-12-02 · M1 · `useDialog()` offers `alert`, `confirm` (Promise<boolean>), `choose` (multi-button, e.g. Save / Discard / Cancel) and `toast` — `choose` covers the three-way prompts in M0005-08 and M0005-21.
- 2026-12-02 · M1 · Development-only UI kit page at `/_ui` (not included in production builds).
- 2026-12-02 · M1 · CI: one `ci` workflow with jobs `secrets`, `backend`, `frontend` (= required checks), triggered by `pull_request` and manual `workflow_dispatch` only (not branch pushes) so each change runs once. Docs-only changes still run the jobs but skip the heavy steps, so required checks never stay pending (INF-13).
- 2026-12-02 · M1 · Secret scanning: gitleaks 8.30.1 (checksum-verified binary in CI, full history; local pre-commit hook in `.githooks/`) with extra project rules for remote JDBC hosts, sslip.io hosts, OCI endpoints and SSH key paths.
- 2026-12-02 · M1 · Branch protection on `main`: required checks `secrets`/`backend`/`frontend`, PR required with 0 approvals, **enforced for admins**, no force push or deletion — so nobody can push to `main` directly (INF-06).

## M2 — Accounts

- 2026-12-02 · M2 · Sessions: Spring Session on Redis with `repository-type: indexed`, namespace `laplap:session`, idle timeout **7 days** — indexed sessions can be found by principal name, which a password reset needs to sign out every device (M0004-02).
- 2026-12-02 · M2 · Session cookie `LAPLAP_SESSION`: `HttpOnly`, `SameSite=Lax`, `Secure` in prod. Set with a `DefaultCookieSerializerCustomizer` — Boot applies `server.servlet.session.cookie.*` to Spring Session only with an embedded server, so tests would otherwise see a different cookie.
- 2026-12-02 · M2 · Principal name = **username** (immutable, 5.5). The session stores `AuthUser(id, username)` only; the password hash is erased after authentication.
- 2026-12-02 · M2 · Sign-in, sign-up and sign-out are JSON endpoints in `AuthController` (no form login / HTTP basic / Spring logout filter). The session id changes on every sign-in/sign-up (session fixation) and the CSRF token is rotated on sign-in, sign-up and sign-out.
- 2026-12-02 · M2 · CSRF: Spring Security `csrf.spa()` with `CookieCsrfTokenRepository` (`XSRF-TOKEN` cookie → `X-XSRF-TOKEN` header); a filter touches the token on every request so the cookie always exists. A bad token is `403 CSRF_INVALID`; the client fetches a new token and retries once.
- 2026-12-02 · M2 · `GET /api/auth/me` returns `200 {"user": null}` when signed out instead of `401` — the SPA calls it on every start, and 401 noise on public pages helps nobody. Other protected endpoints return `401 UNAUTHORIZED`.
- 2026-12-02 · M2 · Public API paths: `/api/auth/**`, `/api/meta`, `GET /api/files/**`; every other `/api/**` needs a session.
- 2026-12-02 · M2 · Sign-up security code: 17 characters from `A–Z` + `2–9` without `0/O/1/I` (32 symbols, 85 bits), grouped 3-4-5-5. It stays in the session until sign-up succeeds, so reloading the page shows the **same** code (a code already saved stays valid). Reset input ignores case, spaces and hyphens.
- 2026-12-02 · M2 · Passwords allow visible ASCII only (no spaces) — keeps every 8–64 character password inside BCrypt's 72-byte limit; "symbol" = ASCII punctuation. BCrypt cost 10 for passwords and security codes.
- 2026-12-02 · M2 · Unknown usernames still cost one BCrypt check (sign-in via `DaoAuthenticationProvider`, reset via a dummy hash) so timing does not reveal which usernames exist (SEC-05).
- 2026-12-02 · M2 · Rate limits (Redis fixed windows, per client IP, `429` + `Retry-After`): sign-in 10/min, username check 30/min, sign-up 10/h, security code 30/min, password reset 20/h. Reset lock: 5 wrong codes for one username → reset blocked 15 min from the 5th failure; sign-in is never locked (SEC-04).
- 2026-12-02 · M2 · Client IP = `request.getRemoteAddr()`; in prod `forward-headers-strategy: framework` takes it from `X-Forwarded-For`, which Traefik overwrites by default (clients cannot spoof it). Keep Traefik's `forwardedHeaders.insecure` off.
- 2026-12-02 · M2 · Security headers from Spring Security: CSP (`default-src 'self'`, inline styles allowed for Vue transitions), `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`; HSTS only on HTTPS requests (SEC-09). The SPA's own HTML gets its headers where it is served (M7).
- 2026-12-02 · M2 · Support email for M0004-04 comes from `GET /api/meta` (`app.support-email`, env `SUPPORT_EMAIL`), so it changes without a frontend build.
- 2026-12-02 · M2 · Frontend: usernames are lowercased while typing; `?redirect=` after sign-in accepts only in-app paths (`/…`, not `//`, not `/signin`/`/signup`); a `401 UNAUTHORIZED` from any API call signs the store out and sends `/app/**` pages to `/signin`.
- 2026-12-02 · M2 · Until the editor exists (M3), the `/app` placeholder shows "Signed in as … · Sign out" so the account flow can be tried end to end.
- 2026-12-02 · M2 · Mapper rule test: every `<select>`/`<update>` in `mapper/**/*.xml` must contain `deleted_at IS NULL`, `<delete>` and `${}` are forbidden; an intentional exception is marked `<!-- soft-delete: exempt -->` (DB-03, SEC-07).

## M3 — Lap editor

- 2026-12-02 · M3 · `PATCH /api/laps/{id}/visibility` is built in M3 because the Private/Published button is part of M0005; follower notifications are added in M6.
- 2026-12-02 · M3 · `published_at` is set on every PRIVATE → PUBLISHED change (re-publishing moves the lap to the top of "latest"); visibility changes do not bump `version`, so an open editor never gets a 409 for them.
- 2026-12-02 · M3 · A save that changes nothing keeps `version` and `content_updated_at`; only real title/item changes count as a content update (C0002-05 "updated" check).
- 2026-12-02 · M3 · Items travel as a pre-ordered list with `parentKey`; the server derives `sort_order` and `depth` and rejects a sub-item that is not right under its parent. New keys are inserted with `ON DUPLICATE KEY UPDATE … deleted_at = NULL`, so undo after save can bring back a soft-deleted key (DB-04).
- 2026-12-02 · M3 · Lengths (title 100, content 500) count Unicode code points on both sides, matching MySQL `VARCHAR` characters; the browser trims over-long input instead of using `maxlength` (which counts UTF-16 units).
- 2026-12-02 · M3 · List cursor = base64url of `createdAtMillis:id` (keyset over `(created_at DESC, id DESC)`); page size default 20, max 50. Title search escapes `% _ !` and uses `LIKE … ESCAPE '!'`.
- 2026-12-02 · M3 · Sidebar asks `GET /api/laps/recent` for the last 7 local days (local midnight 6 days ago → local midnight tomorrow, converted to UTC, TZ-04); the server caps the range at 31 days.
- 2026-12-02 · M3 · Drag and drop is our own pointer-events code (no library): SortableJS-style libraries cannot project a drop depth from the horizontal offset. Dragged cards stay in place (dimmed) so the other cards never move during a drag; the drop depth is clamped by the neighbors (`projectDrop`) and the marker turns red where a block with sub-items would become a sub-item.
- 2026-12-02 · M3 · Animations of structural changes use a small FLIP helper (transform only) triggered only when the order/parent structure changes, not on typing.
- 2026-12-02 · M3 · Keyboard: Tab / Shift+Tab nest only **selected** cards; inside an input Tab keeps moving focus (accessibility). Outdent works like a bulleted list: following siblings become sub-items of the outdented item. Clicking into a field clears the card selection (like Notion). Undo/redo is the editor's own when no field is focused; typing in one field within 1 s is one undo step.
- 2026-12-02 · M3 · Copy/paste uses an in-app clipboard (Pinia), so it works across laps but not across browser tabs. A sub-item copied alone pastes as a top-level item; a block pasted after a sub-item goes after that parent's block (depth ≤ 2).
- 2026-12-02 · M3 · Time input accepts `HH:MM:SS`, `H:MM:SS`, `MM:SS` and `SS` and shows `HH:MM:SS` on blur; invalid text blocks Save with an inline error.
- 2026-12-02 · M3 · Color picker: 18 presets + the system color picker + hex field + "Default" (null = card default). Low-contrast warning below 3:1 (WCAG large text).
- 2026-12-02 · M3 · Excel: `read-excel-file` (.xlsx), `papaparse` (.csv) and `write-excel-file` (template) — small, maintained, loaded lazily only when used (the npm `xlsx` package is outdated). Excel time cells (day fractions or 1899-12-30 dates) are converted to seconds; sub-item rows may appear anywhere after their parent and are grouped under it; nothing is imported if any row is invalid.
- 2026-12-02 · M3 · Local backup: `localStorage["laplap:backup:{userId}:{lapId|new}"]`, written 3 s after the last change while unsaved and flushed on `beforeunload`; removed on save or Discard. Restoring keeps the backup's `version`, so a lap changed elsewhere meanwhile gives the usual 409.
- 2026-12-02 · M3 · After the first save a new lap moves to `/app/laps/{id}` without reloading (selection and undo are kept).
- 2026-12-02 · M3 · Until M4/M6 (History and Play replaced in M4): History shows a "coming with Play" toast, Play! saves and opens the M4 placeholder, the profile area opens a menu with Sign out only (T0001 and the unread badge come in M6).
- 2026-12-02 · M3 · Deferred SHOULDs: drag-box selection (M0005-15) and modal ↔ URL query sync (COM-06) — the latter is planned with the stacked profile modals in M6.
- 2026-12-02 · M3 · Desktop sidebar open/closed is stored in `localStorage["laplap:sidebar-open"]`; below 900 px the sidebar is a drawer that closes on navigation.

## M4 — Play and history

- 2026-12-02 · M4 · The client sends the snapshot of what was actually played (depth, content, planned/actual time, result, timed-out); the server checks ownership and limits and derives the number labels itself — the history is exactly what was on screen even if the lap is edited in another tab meanwhile (P0001-04).
- 2026-12-02 · M4 · `POST /api/laps/{id}/plays` locks the lap row (`FOR UPDATE`) so a play cannot be added while that lap's delete cascade runs (DB-02).
- 2026-12-02 · M4 · `PATCH /api/plays/{id}` takes the results of all items as one ordered array (length must match) and never changes times (M0006-11).
- 2026-12-02 · M4 · The history list returns every play with its items and a ✓/✕/– summary — the accordion opens instantly and no detail endpoint is needed (≤ 20 plays × 100 items per page).
- 2026-12-02 · M4 · Timer = pure `PlaySession` (`lib/playSession.ts`) fed with `performance.now()`; the screen runs on `requestAnimationFrame`, re-renders only when the shown second changes and moves the progress bar directly on the DOM (M0006-06).
- 2026-12-02 · M4 · The 1-second 00:00:00 grace is measured on the play clock: pausing freezes it. A background tab catches up on return; each next item starts exactly when the previous one ran out, so no time is lost.
- 2026-12-02 · M4 · ⏱ (`timedOut`) means the time limit ran out on the item — set on auto-advance and also when ✓/✕/Next is pressed during the grace second (actual time = limit).
- 2026-12-02 · M4 · Recorded times are whole seconds rounded down; the countdown shows the remaining seconds rounded up, so the two always add up.
- 2026-12-02 · M4 · Prev records the current item's time so far (like Next, result kept) before restarting the previous item; Prev on the first item restarts it. Next/Prev while paused stays paused.
- 2026-12-02 · M4 · Leaving during the 3-2-1 countdown saves nothing (nothing was played). Leaving the play any other way (browser back, a link) asks the same "End this play?" as ← and saves ENDED_EARLY; the timer pauses while the question is open.
- 2026-12-02 · M4 · If saving fails, the user can retry or leave without saving; staying shows the Finish screen with a retry. A lap deleted during the play (404) is announced and the user goes to `/app/laps/new`.
- 2026-12-02 · M4 · Keyboard on the Play screen: Space = play/pause, ← / → = previous/next item (ignored while a button has keyboard focus, so that button keeps its own keys). Buttons do not take focus on mouse click.
- 2026-12-02 · M4 · The timer turns to the warning color in the last 5 seconds and pulses red during the grace second; auto-advance flashes the screen and slides the next item in (M0006-13, no sound). The whole stage takes the item's background and text colors.
- 2026-12-02 · M4 · Screen Wake Lock keeps the display on during a play where the browser supports it (ignored otherwise).
- 2026-12-02 · M4 · History opened over the editor: if the lap was deleted elsewhere the modal closes with "This lap has been deleted."; the editor stays so unsaved edits still go through DEL-04 on Save.

## M5 — Community

- 2026-12-02 · M5 · No new migration: the M1 schema already had the counters, `source_lap_id`, `lap_likes`, `lap_downloads`, `comments` and the community sort indexes.
- 2026-12-02 · M5 · Detail modals use their own `GET /api/laps/{id}/detail` (owner or published) — the editor's `GET /api/laps/{id}` stays owner-only, so someone else's published lap can never be opened in the editor.
- 2026-12-02 · M5 · Community `sort` is `LATEST|LIKES|COMMENTS|DOWNLOADS`, chosen with `<choose>` (no `${}`); counter sorts page with a `RankCursor` (count, published_at, id), ties fall back to newest published (M0007-03).
- 2026-12-02 · M5 · `publisher` is an exact username match (case-insensitive by collation, leading `@` ignored); the published range filters `published_at` (latest publish).
- 2026-12-02 · M5 · Every reaction (like, download, comment write) locks the lap row first with `FOR UPDATE`, then touches relation rows and counters — one lock order shared with the delete cascade, so no deadlocks and exact counters (DB-05).
- 2026-12-02 · M5 · Like = reactivate (`UPDATE … deleted_at = NULL`) or `INSERT IGNORE` on the unique key; the counter moves only when a row really changed, so repeated PUT/DELETE are idempotent.
- 2026-12-02 · M5 · Like/download of your own lap is `403 OWN_LAP`; of a private or deleted lap `404`. Downloading in the `Downloaded` state is `409 ALREADY_DOWNLOADED` (the server enforces the disabled button).
- 2026-12-02 · M5 · "Original changed" = `content_updated_at` later than the user's latest `downloaded_at`; reactions and visibility changes never count as a change. A copy gets new item keys.
- 2026-12-02 · M5 · Comments exist only on published laps (C0001 has none); listing, posting, editing and deleting on a private or deleted lap is `404`. They come back when the lap is published again (D-11).
- 2026-12-02 · M5 · A mention is stored as `mentioned_user_id` and sent as `mentionedUsername`, not written into `content`; the client prints `@username` in front. Answering yourself adds no mention.
- 2026-12-02 · M5 · Comment content is trimmed, then 1–1000 code points. `comment_count` counts roots and replies; deleting a root subtracts it and its replies.
- 2026-12-02 · M5 · Roots are ordered by `id` (creation order) and come 10 per page with their first 3 replies and a `repliesCursor`; "View N more replies" loads the rest (up to 50 per request).
- 2026-12-02 · M5 · One modal (`LapDetailModal`) renders C0001 (my private lap: items + Edit) and C0002 (published: stats, like, download, comments side by side; tabs below 760 px). It is opened with `useLapDetail().openLap()` (M6: `useAppModals()`) so a detail can stack another (the original of a copy).
- 2026-12-02 · M5 · Community filters apply on Search / Enter (M0007-02); the sort applies at once. Rows update their counters from the open detail modal; a lap gone meanwhile triggers DEL-03 and reloads the list.
- 2026-12-02 · M5 · After a download the toast "Saved to your laps" has an Open action, and the button shows "Open my copy" next to `Downloaded`; the sidebar reloads because the copy is a new lap of today.
- 2026-12-02 · M5 · *(Done in M6.)* Until M6, usernames (C0003) show a "Profiles are coming soon" toast; C0001 is reachable from M6's My laps tab (T0001); notifications for comments, replies and likes are added in M6.

## M6 — Social and notifications

- 2026-12-03 · M6 · C0002-05 (user's choice): "changed since download" compares with the newest **live** copy; deleting the newest copy falls back to the next live one. Whether a download is the first (counted) one still uses every record, deleted copies included.
- 2026-12-03 · M6 · DEL-03 for comments: the lap is checked (and locked) first, so a deleted or private lap is `NOT_FOUND` even for its cascaded comments; a live lap with a deleted, missing or someone else's comment is `COMMENT_NOT_FOUND`. The client drops that comment with a toast and keeps the draft; only `NOT_FOUND` closes the lap.
- 2026-12-03 · M6 · Notification de-duplication: a stored generated column `dedup_key` (type, recipient, actor, lap) for `LAP_LIKED`, `NEW_FOLLOWER` and `FOLLOWEE_PUBLISHED` with a unique key, written with `INSERT IGNORE`, so concurrent requests cannot create two (DB-05). Other types have NULL keys. `FOLLOWEE_UPDATED`'s one-per-hour window is checked while the lap row is locked by the save.
- 2026-12-03 · M6 · `FOLLOWEE_PUBLISHED` is sent once per lap and follower: unpublishing and publishing again does not notify again (no spam).
- 2026-12-03 · M6 · Replies notify the root's author and the mentioned user with `COMMENT_REPLIED`; the lap owner gets `LAP_COMMENTED` for every comment and reply unless they already get `COMMENT_REPLIED` for it. Own actions never notify.
- 2026-12-03 · M6 · RT-05: up to 1000 followers (`app.notifications.fan-out-sync-limit`) are notified in the action's transaction with one `INSERT … SELECT`; above that, after the commit in batches of 500 (`batch-size`) by `follower_id`, each batch in its own transaction.
- 2026-12-03 · M6 · A notification names a lap only when the recipient can see it (published) or owns it; otherwise `title` is null and the web app says "a lap". Lap content is never included. Comment previews are 120 code points.
- 2026-12-03 · M6 · Follower and following numbers are `COUNT`s over indexes (no counter columns). Lists are ordered by the new `follows.followed_at`, set on every (re)follow; follow writes lock the followee's user row so concurrent follows give one row and one notification.
- 2026-12-03 · M6 · Profile images are re-encoded by the server as 512×512 JPEG (q 0.85, center square) under a new key; the JDK has no WebP codec, so the server takes JPEG/PNG only and the browser converts WebP while cropping. The old file is deleted after commit (the new one on rollback). 1 MB, 64–2048 px, 30 changes per hour. The size is also checked in the service because MockMvc skips the multipart limit.
- 2026-12-03 · M6 · SSE: one stream per tab, 30-minute timeout, 25-second heartbeat, at most 8 connections per user (the oldest is closed). After commit the server publishes the notification id (or `read`) on Redis `laplap:notify:{userId}`; every instance subscribes to `laplap:notify:*` and sends `notification` + `unread-count` to its own connections, so badges on other devices follow along. The first `unread-count` goes only to the new connection. Traefik settings for streaming come with the M7 manifests (RT-04).
- 2026-12-03 · M6 · The client reconnects SSE itself (exponential backoff up to 30 s) only when the browser gives up, and re-reads the unread count on every (re)connection.
- 2026-12-03 · M6 · COM-06: the open profile and lap modals are in `?m=kind.value~…` (`me.<tab>`, `lap.<id>`, `user.<name>`; T/C modals only, at most 8). Opening pushes a history entry; closing goes back over our own entry, or replaces when the stack came from a link; a profile tab change replaces. A modal opened from a link has no list callbacks. Pages are keyed by path, not full path, so `?m=` changes never remount a screen, and the editor's unsaved-changes guard ignores them.
- 2026-12-03 · M6 · Sidebar: the avatar and username open T0001 (SB-01), a bell with the unread badge (`99+`, pops when it grows) opens T0004 (SB-02), and Sign out moved into a `⋯` menu.
- 2026-12-03 · M6 · T0001 sorts `LATEST | OLDEST | STATUS`; status order is Published first, then newest. Opening T0004 marks everything read; the rows that were unread stay highlighted until the tab is left, and notifications that arrive while it is open are added on top and read at once.
- 2026-12-03 · M6 · C0003 groups published laps by the local date of `publishedAt`. Follow / Unfollow there is optimistic; in T0003 "Following" asks before unfollowing, in T0002 Unfollow does not.

## E2E fixes

- 2026-12-03 · FIX · T0004-03/DEL-06: a lap the recipient can no longer see is still a pressable "a lap" (no title), so it can say "This lap has been deleted." / "This lap is no longer available."
- 2026-12-03 · FIX · C0003-02: the follow button reads `Unfollow` (user-minus icon) while following, without `aria-pressed` since the label itself changes; T0003 keeps its `Following` button.
- 2026-12-03 · FIX · M0005-14: an item card lifts itself to `z-index: 2` while one of its color panels is open (above later cards' controls, below the sticky toolbar at 3).
- 2026-12-03 · FIX · COM-01: profile lists and C0003 use a `minmax(0, 1fr)` grid column so long titles ellipsize; list row buttons fill the row, so the whole row is pressable.

## Improvements (docs/IMPROVEMENTS.md)

- 2026-12-04 · IMP · FIX-T0002-01 / FIX-T0003-01 (재량): every profile and lap modal opens through `useModalStore().openRouted()`. If the same screen (`user.<name>`, `lap.<id>`; my profile on any tab) is already in the stack, nothing new is stacked: the modals above it close and my profile switches to the asked tab. This covers every path at once (M0007, T0001–T0004, C0002 by Username / Based on, comment authors, notifications) because they all go through `useAppModals()`. Safety net: never more than 8 routed modals (the URL limit); past that the top one is replaced. — Going back to the screen the user already saw matches what they expect and keeps history clean; replacing every modal of the same kind would lose the way back to a list, and a bare depth cap would still let the loop repeat until the cap.
- 2026-12-04 · IMP · COM-06 history for the above: history entries carry how many modal pushes in a row led to them (`laplapModal: n`); when several modals close at once the app goes back over that many entries (`router.go(-n)`), so Back never re-opens a closed duplicate. A closing that reaches below our own pushes (stack from a link) still replaces.
- 2026-12-04 · IMP · FIX-M0005-09 (재량) data: `laps.title` + `lap_items` stay the owner's working copy; the published copy is `laps.published_title / published_version / published_content_at` + a new `lap_published_items` table (same shape as `lap_items`, soft delete, V3 migration backfills laps that were already published). — The lap keeps one id, so likes, comments, downloads, notifications and URLs need no change; a separate table keeps the published items queryable and soft-deletable like the rest.
- 2026-12-04 · IMP · FIX-M0005-09 (재량) trigger: publishing (`PRIVATE → PUBLISHED`) copies the saved content; for a lap that is already published the editor shows "Saved changes aren't in the Community yet" with an **Update published** button (`POST /api/laps/{id}/republish`, with a confirm dialog). Unsaved edits must be saved first. — An explicit button next to the Published state is clearer than re-pressing Publish, which today means "make it public".
- 2026-12-04 · IMP · FIX-M0005-09: what others see is always the published copy — community list, title search, C0002 (also the owner's own C0002, so it shows exactly what others see), downloads, "Based on" and notification titles. "Download again (updated)" compares with `published_content_at`, which moves only when a publish/re-publish changes the title or items. `FOLLOWEE_UPDATED` is sent on re-publish (still at most once an hour per lap), no longer on save; `FOLLOWEE_PUBLISHED` stays once per lap and follower.
- 2026-12-04 · IMP · FIX-M0005-11 (재량) toolbar: a small Private/Published button (and the re-publish notice) sits above the title; the title is next; then one fixed row with the save status on the left and History · Save · **Play!** on the right. Play! is larger, bold and lifted with a brand shadow so it reads as the main action. — Follows the user's example; the buttons no longer share a wrapping row with the title, so typing never moves them (FIX-M0005-05).
- 2026-12-04 · IMP · FIX-M0005-10: only History and Play! in the editor drop the `not-allowed` cursor (still faded and unclickable); other disabled buttons keep the global style because the issue named only these.
- 2026-12-04 · IMP · FIX-M0005-07: the red dotted underline in the photo is the browser's spell check; the title input has `spellcheck="false"`.
- 2026-12-04 · IMP · FIX-C0002-01: `GET /api/laps/{id}` returns `source` (same shape and rules as LapDetail's, C0002-07); the editor shows `Based on "title" by @user` under the title, with the same links as C0002.
- 2026-12-04 · IMP · FIX-COM-02 (값 결정): a sign-in ends after **2 hours without activity** or **24 hours after signing in**, whichever comes first (`app.session.idle-timeout`, `app.session.max-lifetime`; Spring Session's own timeout is 24h as the outer bound). — 2 h of idle covers a long Play or editing session that saves now and then; the 24 h cap guarantees a sign-in never lasts indefinitely even on a tab that stays busy.
- 2026-12-04 · IMP · FIX-COM-02: `SessionExpiryFilter` (before the security context is read) keeps `signedInAt` / `lastActivityAt` in the session and invalidates it when either limit passes, so the request continues signed out (401 → `/signin?redirect=`). The notification stream (SSE and its reconnects) and the web app's session check (`X-Session-Check: passive`) do not count as activity — otherwise an open tab would never expire.
- 2026-12-04 · IMP · FIX-COM-02: the web app checks the session passively every 5 minutes and when the tab becomes visible, so an expiry shows even while the user only types. When a sign-in ends by itself the editor writes its local backup at once (not after the 3-second debounce) and skips the "Leave this lap?" question; after signing in again the user lands on the same lap and gets "Restore unsaved changes?". A normal Sign out keeps its existing Save / Discard question.
