# deploy

Filled in during milestone M7 (REQUIREMENTS 13장).

- `bootstrap/` — idempotent VM setup scripts (INF-12). Environment values are passed at run time, never written here.
- `cluster/` — cluster-wide settings such as the cert-manager ClusterIssuers.
- `k8s/` — `laplap` namespace manifests (Kustomize).
