# deploy

Everything needed to run Laplap on the k3s VM (REQUIREMENTS 13장). Procedures and checks: `docs/DEPLOY.md`.
No environment values live here: addresses, passwords and keys are passed at run time (`docs/LOCAL.md`).

- `bootstrap/` — one-time VM setup as the admin account (INF-12), each step safe to run again:
  `01-iptables.sh`, `02-k3s.sh`, `03-cert-manager.sh`, `04-namespace.sh` (+ `namespace.yaml`: quota, limits,
  network policy, deploy RBAC), `05-deploy-user.sh`, `06-database.sh`, `07-secrets.sh`.
- `cluster/` — cluster-wide settings: Let's Encrypt ClusterIssuers (staging, prod) and the Traefik settings.
- `k8s/` — the `laplap` app (Kustomize): web, api, redis, Ingress. Applied only by the `deploy` workflow.
