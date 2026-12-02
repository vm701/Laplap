# Laplap — Claude Code notes

Requirements live in `docs/REQUIREMENTS.md` (source of truth). Do not copy them here.
Decisions not covered there go to `docs/DECISIONS.md`, one line each. API shapes go to `docs/API.md`.

## Hard rules (REQUIREMENTS 4장)
- Never commit secrets or environment values. `docs/LOCAL.md`, `.env`, keys and `temp_file/` are git-ignored.
  Never copy values from `docs/LOCAL.md` into committed files or commit messages.
- No `alert()` / `confirm()` / `prompt()` — use `useDialog()` (ESLint enforces it).
- Soft delete only; every query filters `deleted_at IS NULL`. Every table has `created_at`, `updated_at`, `deleted_at`.
- Store UTC, display in the browser time zone. Check permissions on the server.
- A milestone is done only when its tests pass.

## Git
- Never push to `main`. Branch → PR (`gh pr create`) with requirement IDs in the description.
- Merge and deploy only when the user says so.
- Enable the secret-scanning hook once per clone: `git config core.hooksPath .githooks` (needs `brew install gitleaks`).

## Run locally
```bash
cp .env.example .env            # fill in values (see docs/LOCAL.md)
docker compose up -d            # MySQL + Redis
cd backend && ./gradlew bootRun # http://localhost:8080 (profile: local, reads ../.env)
cd frontend && npm install && npm run dev  # http://localhost:5173, /api is proxied to :8080
```

## Test
```bash
cd backend && ./gradlew test                              # needs Docker (Testcontainers)
cd frontend && npm run lint && npm test && npm run build
```

## Layout
- `backend/` Spring Boot (Gradle, package `dev.laplap`), Flyway migrations in `src/main/resources/db/migration`
- `frontend/` Vue 3 + Vite + TypeScript; tokens in `src/styles/tokens.css`; dev UI kit at `/_ui`
- `deploy/` bootstrap scripts and k8s manifests (M7)
