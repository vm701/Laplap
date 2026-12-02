# Laplap API

REST + JSON under `/api`, same origin as the web app (no CORS). Endpoint list: REQUIREMENTS 11장.
This file records the concrete shapes as they are implemented.

## Conventions

- **Times** are ISO-8601 UTC strings with milliseconds: `2026-11-29T01:00:00.000Z` (TZ-02).
- **Lists** are cursor based: `?cursor=...&size=20`. (Response shape is defined with the first list endpoint in M3.)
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
