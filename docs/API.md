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
| 403 | `OWN_LAP` | Like or download of your own lap (C0002-02) |
| 409 | `ALREADY_DOWNLOADED` | Download while a live copy of the current content exists (C0002-05) |
| 404 | `COMMENT_NOT_FOUND` | The lap is there but the comment (or the one replied to) was deleted or is not yours (DEL-03) |
| 400 | `CANNOT_FOLLOW_SELF` | Follow or unfollow of yourself |

The frontend client (`frontend/src/utils/api.ts`) turns these into `ApiError { status, code, message, fieldErrors }`;
network failures become `status: 0, code: "NETWORK_ERROR"`.

## Session and CSRF (SEC-02, SEC-03)

- The session is the `LAPLAP_SESSION` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS), stored in Redis.
- A sign-in ends 2 hours after the last request or 24 hours after signing in (FIX-COM-02); the next request is
  signed out (`401` on `/api/**`, `user: null` on `/api/auth/me`). `GET /api/notifications/stream` and requests with
  the header `X-Session-Check: passive` do not count as activity.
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

- Usernames: 4–12 of `a-z 0-9 _` for sign-up and the availability check (FIX2-04); sign-in and reset still accept the older 4–20, unique case-insensitively. Passwords: 8–64 visible ASCII characters with an
  uppercase letter, a lowercase letter, a number and a symbol.
- `securityCode` must have the shape `XXX-XXXX-XXXXX-XXXXX` (letters in either case); anything else is `400 VALIDATION_FAILED` on `securityCode` and does not count as a failed attempt (FIX-M0004-01).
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
  "likeCount": 0, "commentCount": 0, "downloadCount": 0, "sourceLapId": null,
  "source": null,                    // a copy: { available, lapId, title, username } as in LapDetail (FIX-C0002-01)
  "hasUnpublishedChanges": false,    // published and saved changes not re-published yet (FIX-M0005-09)
  "items": [Item] }

// LapSummary (lists)
{ "id": 7, "title": "…", "visibility": "PUBLISHED", "createdAt": "…", "publishedAt": "…",
  "likeCount": 0, "commentCount": 0, "downloadCount": 0 }
```

| Method & path | Body / query | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/laps/recent?from=&to=` | UTC range `[from, to)` of `createdAt`, at most 31 days | `200 { "items": [LapSummary] }` newest first | 400 |
| `GET /api/laps?title=&from=&to=&visibility=&sort=&cursor=&size=` | title: contains, case-insensitive; from/to: UTC range of `createdAt`; visibility: `PRIVATE`/`PUBLISHED` (omit for all); sort: `LATEST` (default), `OLDEST`, `STATUS` (published first, then newest; T0001-02) | `200 { items: [LapSummary], nextCursor }` | 400 |
| `POST /api/laps` | `{ title, items: [Item] }` | `201 Lap` (version 0) | 400 `VALIDATION_FAILED` / `LAP_TOO_MANY_ITEMS` |
| `GET /api/laps/{id}` | — | `200 Lap` | 404 |
| `PUT /api/laps/{id}` | `{ title, version, items: [Item] }` — the whole lap | `200 Lap` | 400, 404, 409 `LAP_VERSION_CONFLICT` |
| `PATCH /api/laps/{id}/visibility` | `{ "visibility": "PUBLISHED" }` | `200 { visibility, publishedAt }` | 400, 404 |
| `POST /api/laps/{id}/republish` | — | `200 Lap` | 404, 409 `LAP_NOT_PUBLISHED` |
| `DELETE /api/laps/{id}` | — | `204` | 404 |

Published copy (FIX-M0005-09):
- A lap is the owner's **working copy**; a published lap also has a **published copy** (title + items) that everyone
  else sees: community list and search, detail (C0002, the owner's view too), downloads, "Based on" and
  notification titles. Saving changes only the working copy.
- `PRIVATE → PUBLISHED` and `POST …/republish` copy the working copy over the published copy. The lap id stays, so
  likes, comments and downloads stay. Re-publishing sends `FOLLOWEE_UPDATED` (at most hourly) only when what others
  see changed; with nothing new it does nothing.
- A private lap (C0001, owner only) shows the working copy.

Save rules (M0005-23, DB-05):
- Items are matched by `key` (client UUID): new keys are inserted, changed items updated, missing items soft-deleted;
  unchanged items are not written. A key deleted earlier in the same lap may come back (its row is reactivated).
- `version` must equal the stored version, otherwise `409`. A save that changes nothing keeps the version;
  any change increments it and moves `contentUpdatedAt`. Visibility changes never touch `version`. Saving a
  published lap sets `hasUnpublishedChanges` and does not notify anyone.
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

## Community (M0007, C0001, C0002)

Every endpoint needs a session. A lap the caller may not see (someone else's private lap) and a deleted lap are
`404 NOT_FOUND`, exactly like a lap that never existed (SEC-10, DEL-01).

```jsonc
// UserRef
{ "username": "alice", "profileImageUrl": "/api/files/profile-images/….webp" }   // null without an image

// CommunityLap (list row, M0007-05)
{ "id": 7, "title": "Interview prep", "publishedAt": "…", "author": UserRef,
  "likeCount": 3, "commentCount": 5, "downloadCount": 1 }

// LapDetail (C0001 / C0002)
{ "id": 7, "title": "…", "visibility": "PUBLISHED", "publishedAt": "…", "createdAt": "…", "contentUpdatedAt": "…",
  "author": UserRef, "mine": false, "likeCount": 3, "commentCount": 5, "downloadCount": 1,
  "liked": true,                                                      // always false for my own lap
  "download": { "state": "DOWNLOAD" | "DOWNLOAD_AGAIN" | "DOWNLOADED", "copyLapId": 31 },  // null for my own lap
  "source": { "available": true, "lapId": 3, "title": "11/29 tasks", "username": "alice" }, // null unless a copy
  "items": [{ "key": "…", "parentKey": null, "content": "…", "durationSec": 60, "bgColor": null, "textColor": null }] }
```

| Method & path | Body / query | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/community/laps` | `title`, `publisher`, `from`, `to`, `sort=LATEST\|LIKES\|COMMENTS\|DOWNLOADS`, `cursor`, `size` | `200 { items: [CommunityLap], nextCursor }` | 400 |
| `GET /api/laps/{id}/detail` | — | `200 LapDetail` | 404 |
| `PUT /api/laps/{id}/like` | — | `200 { liked: true, likeCount }` | 403 `OWN_LAP`, 404 |
| `DELETE /api/laps/{id}/like` | — | `200 { liked: false, likeCount }` | 403 `OWN_LAP`, 404 |
| `POST /api/laps/{id}/download` | — | `201 { copiedLapId, downloadCount, downloadState }` | 403 `OWN_LAP`, 404, 409 `ALREADY_DOWNLOADED` |

Rules:
- List: `PUBLISHED` laps only (M0007-01). `title` is a case-insensitive substring; `publisher` is a
  case-insensitive substring of the username too (FIX-M0007-04; a leading `@` is ignored; `%`, `_` and `!` match
  literally); `from`/`to` are a half-open UTC range of `publishedAt` (TZ-04). Order is
  the counter (when sorted by one), then `publishedAt`, then `id`, all descending (M0007-03). Default size 20.
- Detail: the owner sees any of their laps; others see published laps only.
- `source` points at the lap right above (C0002-07). When it was deleted or is private: `{ "available": false }`
  with the other fields `null`.
- Like: idempotent; the counter moves only when the like really changed. A like is one row per user and lap
  that is reactivated, never duplicated (DB-04).
- Download (C0002-05): copies the published title, items and colors into a new `PRIVATE` lap of the caller with
  `sourceLapId` set and new item keys. `downloadCount` grows only on the caller's first download of that lap.
  `state` is `DOWNLOAD` when no live copy exists, `DOWNLOAD_AGAIN` when the **published** title or items changed
  (by a re-publish) after the newest **live** copy was made, otherwise `DOWNLOADED` (and `POST` answers 409). Download records stay when a copy
  is deleted, so deleting copies never counts a download twice; but once the newest copy is deleted, the next
  newest live copy is the one compared.

## Comments (C0002-06)

Only on published laps (anything else is `404`). Two levels: a reply to a reply is stored under the same root
and mentions the author of the reply it answers.

```jsonc
// Comment
{ "id": 9, "parentId": null, "author": UserRef, "mentionedUsername": null, "content": "Great lap",
  "createdAt": "…", "editedAt": null, "mine": false,
  "replyCount": 5, "replies": [Comment, Comment, Comment], "repliesCursor": "…" }  // the last three: roots only
```

| Method & path | Body / query | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/laps/{id}/comments?cursor=&size=` | — | `200 { items: [Comment], nextCursor }` roots newest first, 10 by default | 400, 404 |
| `GET /api/comments/{id}/replies?cursor=&size=` | `cursor` = the root's `repliesCursor` | `200 { items: [Comment], nextCursor }` oldest first | 400, 404 |
| `POST /api/laps/{id}/comments` | `{ "content": "…", "parentId": 9 }` (`parentId` optional) | `201 Comment` | 400 `VALIDATION_FAILED`, 404 |
| `PATCH /api/comments/{id}` | `{ "content": "…" }` | `200 Comment` (without replies) | 400, 404 |
| `DELETE /api/comments/{id}` | — | `204` | 404 |

Rules:
- `content` is trimmed and must be 1–1000 characters (code points, 5.5).
- Each root carries its first 3 replies (oldest first), `replyCount` and, when more exist, `repliesCursor`.
- `mentionedUsername` is not part of `content`; the client shows it as `@username` in front. No mention when
  people answer themselves.
- Only the author may edit or delete. Editing sets `editedAt`. Deleting a root also deletes its replies (DB-02).
- 404s tell the lap and the comment apart (DEL-03): the lap is checked first, so a deleted or private lap is
  `NOT_FOUND` (also for its comments deleted with it); a lap that is there with a deleted comment — editing,
  deleting or replying to it, or listing its replies — is `COMMENT_NOT_FOUND`, as is someone else's comment.
- `commentCount` on the lap counts roots and replies.

## Profiles and follows (C0003, T0001–T0003, M6)

```jsonc
// Profile — `me` is true for my own username (the web app opens T0001 instead, C0003-04)
{ "username": "alice", "profileImageUrl": null, "followingCount": 3, "followerCount": 12,
  "following": true, "me": false }

// FollowState — my state towards that user and that user's numbers
{ "following": true, "followerCount": 13, "followingCount": 3 }

// FollowRow — `following`: I follow this user (Follow back / Following in T0003)
{ "user": UserRef, "following": false, "followedAt": "…" }
```

| Method & path | Body / query | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/users/{username}` | — | `200 Profile` | 404 |
| `GET /api/users/{username}/laps?cursor=&size=` | — | `200 { items: [CommunityLap], nextCursor }` published laps, newest `publishedAt` first | 400, 404 |
| `PUT /api/users/{username}/follow` | — | `200 FollowState` (idempotent) | 400 `CANNOT_FOLLOW_SELF`, 404 |
| `DELETE /api/users/{username}/follow` | — | `200 FollowState` (idempotent) | 400 `CANNOT_FOLLOW_SELF`, 404 |
| `GET /api/me/following?cursor=&size=` | — | `200 { items: [FollowRow], nextCursor }` newest follow first | 400 |
| `GET /api/me/followers?cursor=&size=` | — | `200 { items: [FollowRow], nextCursor }` newest follow first | 400 |
| `PUT /api/me/profile-image` | multipart `file` | `200 { user: User }` | 400, 413, 415, 429 |

- Page size: 20 by default, at most 50.
- A follow is one row per pair that is reactivated (DB-04); `followedAt` is the latest (re)follow. Following
  creates `NEW_FOLLOWER` only when the follow really started.
- Profile image (T-02, SEC-08): at most 1 MB; the bytes must be JPEG or PNG (else `415`), 64–2048 px a side. The
  server crops it to a centered square and re-encodes it as a 512×512 JPEG under a new key; the old file is
  removed after the change is committed. 30 changes per user per hour (`429`). The web app crops in the browser
  and uploads a JPEG.

## Notifications (T0004, SB-02, 12장)

```jsonc
// Notification. `lap.state` is for me: AVAILABLE (published, or mine), DELETED, UNAVAILABLE (private now).
// `lap.title` is null unless the lap is AVAILABLE or mine. `comment` only on LAP_COMMENTED / COMMENT_REPLIED:
// `preview` is at most 120 characters (+ "…"), null when the comment was deleted.
{ "id": 41, "type": "COMMENT_REPLIED", "createdAt": "…", "read": false, "actor": UserRef,
  "lap": { "id": 7, "title": "Interview prep", "state": "AVAILABLE" },
  "comment": { "preview": "Thanks!", "deleted": false } }
```

Types: `FOLLOWEE_PUBLISHED`, `FOLLOWEE_UPDATED`, `LAP_COMMENTED`, `COMMENT_REPLIED`, `LAP_LIKED`, `NEW_FOLLOWER`.

| Method & path | Body / query | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/notifications?cursor=&size=` | — | `200 { items: [Notification], nextCursor }` newest first | 400 |
| `GET /api/notifications/unread-count` | — | `200 { "count": 3 }` | — |
| `POST /api/notifications/read` | — | `204`; every notification of mine is read | — |
| `GET /api/notifications/stream` | `Accept: text/event-stream` | `200` Server-Sent Events | 401 |

When they are made (in the transaction of the action, RT-01; never for your own actions):
- `FOLLOWEE_PUBLISHED`: a lap goes `PRIVATE → PUBLISHED`; to every follower, once per lap and follower.
- `FOLLOWEE_UPDATED`: a published lap's title or items change; to every follower, at most once per lap per hour.
- `LAP_COMMENTED`: a comment or reply on my lap. `COMMENT_REPLIED`: a reply in my thread (I wrote the root) or
  mentioning me; when I am also the lap's owner I get only `COMMENT_REPLIED`.
- `LAP_LIKED`: once per user and lap, however often they like again. `NEW_FOLLOWER`: once per follower.
- With more than 1000 followers (`app.notifications.fan-out-sync-limit`) follower notifications are made after
  the commit, 500 at a time (RT-05).

Stream (RT-02, RT-03): events `unread-count` (`{ "count": n }`, first event of every connection and after every
change) and `notification` (`Notification`); a `:heartbeat` comment every 25 s; the server ends a connection
after 30 minutes and the browser reconnects. Headers: `Cache-Control: no-store`, `X-Accel-Buffering: no`.
Events go through Redis channel `laplap:notify:{userId}`, so any instance can serve the connection.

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
