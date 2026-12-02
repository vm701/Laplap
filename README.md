# Laplap

Set a time limit for each item, run through them, and check whether you actually finished in time.

- Requirements: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- UI design reference: [docs/ui-design-v1.1.pdf](docs/ui-design-v1.1.pdf)
- Decisions: [docs/DECISIONS.md](docs/DECISIONS.md) · API: [docs/API.md](docs/API.md)

## Stack

| Area | Tech |
| --- | --- |
| Backend | Spring Boot 4.1, Spring Security, Spring Session (Redis), MyBatis, Flyway, Java 25 (Temurin) |
| Frontend | Vue 3.5 (`<script setup>`, TypeScript), Pinia 3, Vue Router, Vite 8 |
| Data | MySQL, Redis |
| Files | Local folder (`temp_file/`) in development, Oracle Object Storage in production |

## Prerequisites

- JDK 25, Node.js 26, Docker (with Compose)
- [gitleaks](https://github.com/gitleaks/gitleaks) for the pre-commit secret scan: `brew install gitleaks`

## Local development

```bash
# 1. Environment (never commit .env)
cp .env.example .env
#    Fill in DB_URL, DB_USERNAME, DB_PASSWORD, MYSQL_ROOT_PASSWORD, REDIS_PASSWORD, ...
#    Accounts and passwords go only in .env. Ports 3306 (MySQL) and 6379 (Redis) must be free.

# 2. Secret-scanning git hook (once per clone)
git config core.hooksPath .githooks

# 3. MySQL + Redis
docker compose up -d

# 4. Backend — http://localhost:8080 (profile `local`, reads ./.env, migrates the DB with Flyway)
cd backend && ./gradlew bootRun

# 5. Frontend — http://localhost:5173 (proxies /api to the backend)
cd frontend && npm install && npm run dev
```

MySQL and Redis data live in the named Docker volumes `laplap-mysql-data` and `laplap-redis-data`,
so it survives `docker compose down` and restarts.

> **Warning:** `docker compose down -v` deletes these volumes — **all local DB and Redis data is lost.**
> Use plain `docker compose down` (or `docker compose stop`) to keep the data.

Uploaded files are stored in `./temp_file` (git-ignored, created on startup). Override with `LOCAL_STORAGE_DIR`.

In development, `/_ui` shows the design tokens, dialogs and the modal stack.

## Tests

```bash
cd backend && ./gradlew test                              # JUnit 5 + Testcontainers (Docker required)
cd frontend && npm run lint && npm test && npm run build  # ESLint, Vitest, type-check + build
```

CI (`.github/workflows/ci.yml`) runs the same checks plus a gitleaks scan on every pull request.

## Contributing

`main` is protected: every change goes through a branch and a pull request, and CI must pass.

This is a personal web project.
