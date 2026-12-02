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
| 429 | `TOO_MANY_REQUESTS` | Rate limited (SEC-04) |
| 500 | `INTERNAL_ERROR` | Unexpected error (details are never exposed) |

Feature-specific codes (e.g. `LAP_VERSION_CONFLICT`) are added with their milestones.

The frontend client (`frontend/src/utils/api.ts`) turns these into `ApiError { status, code, message, fieldErrors }`;
network failures become `status: 0, code: "NETWORK_ERROR"`.

## Files (INF-08)

### `GET /api/files/{key}`

Streams a stored file. `key` looks like `profile-images/3f2a…e1.webp`.

- `200` with the file, `Cache-Control: max-age=31536000, public, immutable`, `X-Content-Type-Options: nosniff`
- `404 NOT_FOUND` if the key is invalid or the file does not exist

The DB stores keys only; responses convert a key to this URL.

## Health

`GET /actuator/health` (+ `/actuator/health/liveness`, `/actuator/health/readiness`) — used by Kubernetes probes.
