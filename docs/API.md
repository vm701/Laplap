# Laplap API

REST + JSON under `/api`, same origin as the web app (no CORS). Endpoint list: REQUIREMENTS 11장.
This file records the concrete shapes as they are implemented.

## Conventions

- **Times** are ISO-8601 UTC strings with milliseconds: `2026-11-29T01:00:00.000Z` (TZ-02).
- **Lists** are cursor based: `?cursor=...&size=20` (default 20, max 50) and answer `{ "items": [...], "nextCursor": "..." }`.
  `nextCursor` is opaque text, `null` on the last page; a malformed cursor is `400 BAD_REQUEST`.
- **Deleted or inaccessible private resources** respond `404` (SEC-10, DEL-01).

## Errors

Every non-2xx response has the same body:

```json
{ "code": "NOT_FOUND", "message": "The resource was not found." }
```

Validation failures add the failing fields:

```json
{
  "code": "VALIDATION_FAILED",
  "message": "Some fields are invalid.",
  "errors": [{ "field": "title", "message": "size must be between 0 and 100" }]
}
```

| HTTP | code | When |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | Malformed request (bad JSON, bad parameter, invalid file key) |
| 400 | `VALIDATION_FAILED` | Bean validation failed |
| 401 | `UNAUTHORIZED` | Not signed in |
| 403 | `FORBIDDEN` | Signed in but not allowed |
| 404 | `NOT_FOUND` | Unknown path, missing, deleted or hidden resource |
| 405 | `METHOD_NOT_ALLOWED` | Wrong HTTP method |
| 409 | `CONFLICT` | Unique constraint violation and other state conflicts (DB-05) |
| 413 | `PAYLOAD_TOO_LARGE` | Upload above the limit |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Wrong content type |
| 429 | `TOO_MANY_REQUESTS` | Rate limited (SEC-04); `Retry-After` header in seconds |
| 500 | `INTERNAL_ERROR` | Unexpected error (details are never exposed) |

Feature-specific codes:

| HTTP | code | When |
| --- | --- | --- |
| 403 | `CSRF_INVALID` | Missing or stale CSRF token (the client refreshes it and retries once) |
| 401 | `INVALID_CREDENTIALS` | Sign-in failed (one message for every reason, SEC-05) |
| 409 | `USERNAME_TAKEN` | Sign-up with a username that is in use |
| 400 | `SECURITY_CODE_EXPIRED` | Sign-up without a security code in the session (session expired) |
| 400 | `INVALID_RESET` | Password reset: wrong username or security code (one message) |
| 429 | `RESET_LOCKED` | 5 wrong security codes for this username: reset blocked for 15 minutes |
| 409 | `LAP_VERSION_CONFLICT` | Lap save with a stale `version` (changed elsewhere, DB-05) |
| 400 | `LAP_TOO_MANY_ITEMS` | More than 100 items in one lap (5.5) |

The frontend client (`frontend/src/utils/api.ts`) turns these into `ApiError { status, code, message, fieldErrors }`;
network failures become `status: 0, code: "NETWORK_ERROR"`.

## Session and CSRF (SEC-02, SEC-03)

- The session is the `LAPLAP_SESSION` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS), stored in Redis, 7 days idle.
- Every response may set the `XSRF-TOKEN` cookie (readable by script). Send its value as the
  `X-XSRF-TOKEN` header on every `POST`/`PUT`/`PATCH`/`DELETE`. The token changes on sign-in, sign-up and sign-out.
- `/api/auth/**`, `/api/meta` and `GET /api/files/**` are public; every other `/api/**` answers `401 UNAUTHORIZED` without a session.

## Auth (M0002–M0004)

`User` = `{ "id": 1, "username": "alice", "profileImageUrl": null }` (`profileImageUrl` is `/api/files/...` or null).

| Method & path | Body | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/auth/security-code` | — | `200 { "code": "ABC-DEFG-HJKLM-NPQRS" }` (same code until sign-up) | 429 |
| `GET /api/auth/username-availability?username=` | — | `200 { "available": true }` | 400 `VALIDATION_FAILED`, 429 |
| `POST /api/auth/signup` | `{ username, password }` | `200 { "user": User }`, signed in | 400 `VALIDATION_FAILED` / `SECURITY_CODE_EXPIRED`, 409 `USERNAME_TAKEN`, 429 |
| `POST /api/auth/signin` | `{ username, password }` | `200 { "user": User }` | 401 `INVALID_CREDENTIALS`, 429 |
| `POST /api/auth/signout` | — | `204` (also when not signed in) | — |
| `POST /api/auth/password-reset` | `{ username, securityCode, newPassword }` | `204`; every session of that user ends | 400 `VALIDATION_FAILED` / `INVALID_RESET`, 429 `RESET_LOCKED` / `TOO_MANY_REQUESTS` |
| `GET /api/auth/me` | — | `200 { "user": User }` or `200 { "user": null }` | — |

- Usernames: 4–20 of `a-z 0-9 _`, unique case-insensitively. Passwords: 8–64 visible ASCII characters with an
  uppercase letter, a lowercase letter, a number and a symbol.
- `securityCode` ignores case, spaces and hyphens.
- Rate limits per client IP: sign-in 10/min, username check 30/min, sign-up 10/h, security code 30/min, reset 20/h.

## Laps (M0005, SB-04/05, P0002)

All lap endpoints are for the signed-in owner. Someone else's lap and a deleted lap are both `404 NOT_FOUND`
on every endpoint (SEC-10, DEL-01).

```jsonc
// Item: items are sent and returned in pre-order (1, 2, 2-1, 2-2, 3 …)
{ "key": "0b6c…uuid", "parentKey": null, "content": "Intro", "durationSec": 60,
  "bgColor": "#E3F2FF", "textColor": null }

// Lap
{ "id": 7, "title": "Interview prep", "visibility": "PRIVATE", "publishedAt": null,
  "contentUpdatedAt": "…", "createdAt": "…", "updatedAt": "…", "version": 3,
  "likeCount": 0, "commentCount": 0, "downloadCount": 0, "sourceLapId": null, "items": [Item] }

// LapSummary (lists)
{ "id": 7, "title": "…", "visibility": "PUBLISHED", "createdAt": "…", "publishedAt": "…",
  "likeCount": 0, "commentCount": 0, "downloadCount": 0 }
```

| Method & path | Body / query | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/laps/recent?from=&to=` | UTC range `[from, to)` of `createdAt`, at most 31 days | `200 { "items": [LapSummary] }` newest first | 400 |
| `GET /api/laps?title=&from=&to=&visibility=&cursor=&size=` | title: contains, case-insensitive; from/to: UTC range of `createdAt`; visibility: `PRIVATE`/`PUBLISHED` (omit for all) | `200 { items: [LapSummary], nextCursor }` newest first | 400 |
| `POST /api/laps` | `{ title, items: [Item] }` | `201 Lap` (version 0) | 400 `VALIDATION_FAILED` / `LAP_TOO_MANY_ITEMS` |
| `GET /api/laps/{id}` | — | `200 Lap` | 404 |
| `PUT /api/laps/{id}` | `{ title, version, items: [Item] }` — the whole lap | `200 Lap` | 400, 404, 409 `LAP_VERSION_CONFLICT` |
| `PATCH /api/laps/{id}/visibility` | `{ "visibility": "PUBLISHED" }` | `200 { visibility, publishedAt }` | 400, 404 |
| `DELETE /api/laps/{id}` | — | `204` | 404 |

Save rules (M0005-23, DB-05):
- Items are matched by `key` (client UUID): new keys are inserted, changed items updated, missing items soft-deleted;
  unchanged items are not written. A key deleted earlier in the same lap may come back (its row is reactivated).
- `version` must equal the stored version, otherwise `409`. A save that changes nothing keeps the version;
  any change increments it and moves `contentUpdatedAt`. Visibility changes never touch `version`.
- Title: blank → `New Lap`, at most 100 characters. Items: at most 100; `content` ≤ 500 characters;
  `durationSec` 0–359999 (99:59:59); colors `#RRGGBB` (stored upper-case) or `null`; a sub-item's `parentKey`
  must be the top-level item right above it, and sub-items cannot have sub-items (depth ≤ 2).
  Validation errors name the field, e.g. `items[2].parentKey`.
- `publishedAt` is set on every `PRIVATE → PUBLISHED` change. Likes, comments and downloads are kept when a lap
  goes back to `PRIVATE` (D-11).
- `DELETE` soft-deletes the lap with its items, play histories (+ items), comments, likes and the download records
  whose source is this lap. Notifications and a copy's own download record stay (DB-02, C0002-05).

## Plays (M0006, P0001)

Play history of the signed-in owner's own laps. Someone else's lap or play, and a deleted lap or play, are
`404 NOT_FOUND` (SEC-10, DEL-01).

```jsonc
// PlayedItem (request): one item as it was played, in play order (pre-order, M0006-04)
{ "depth": 1, "content": "Intro", "plannedSec": 60, "actualSec": 58, "result": "DONE", "timedOut": false }

// Play (response)
{ "id": 12, "lapId": 7, "status": "FINISHED", "startedAt": "…", "endedAt": "…",
  "summary": { "done": 5, "failed": 2, "empty": 1 },
  "items": [{ "label": "2-1", "depth": 2, "content": "…", "plannedSec": 30, "actualSec": 30,
              "result": null, "timedOut": true }] }
```

| Method & path | Body / query | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/laps/{id}/plays` | `{ status: "FINISHED" \| "ENDED_EARLY", startedAt, items: [PlayedItem] }` | `201 Play` | 400 `VALIDATION_FAILED` / `LAP_TOO_MANY_ITEMS`, 404 |
| `GET /api/laps/{id}/plays?cursor=&size=` | — | `200 { items: [Play], nextCursor }` newest `startedAt` first, items included | 400, 404 |
| `PATCH /api/plays/{playId}` | `{ "results": ["DONE", null, "FAILED", …] }` — one entry per item, in order | `200 Play` | 400, 404 |
| `DELETE /api/plays/{playId}` | — | `204` | 404 |

Rules:
- The play is a snapshot (P0001-04): later lap edits never change it. The server derives `label` (`3`, `3-1`)
  from order and `depth`; the first item must have depth 1.
- Items: 1–100; `depth` 1–2; `content` ≤ 500 characters; `plannedSec` 0–359999 (0 = no limit, counts up);
  `actualSec` `null` (never played) or 0–2678400; `result` `DONE` / `FAILED` / `null`; `timedOut` only for an
  item with a limit that was played.
- `endedAt` is the server time of the POST; a `startedAt` in the future is clamped to it.
- `PATCH` changes results only; times never change (M0006-11).
- `DELETE` soft-deletes the play and its items (DB-02).

## Meta

`GET /api/meta` → `200 { "supportEmail": "..." }` — public settings the web app needs before sign-in (M0004-04).

## Files (INF-08)

### `GET /api/files/{key}`

Streams a stored file. `key` looks like `profile-images/3f2a…e1.webp`.

- `200` with the file, `Cache-Control: max-age=31536000, public, immutable`, `X-Content-Type-Options: nosniff`
- `404 NOT_FOUND` if the key is invalid or the file does not exist

The DB stores keys only; responses convert a key to this URL.

## Health

`GET /actuator/health` (+ `/actuator/health/liveness`, `/actuator/health/readiness`) — used by Kubernetes probes.
