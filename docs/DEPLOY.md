# Laplap 배포 가이드

요구사항: REQUIREMENTS 13장(INF-01~13). 결정 사항: `docs/DECISIONS.md`의 "M7 — Deploy".
이 문서에는 환경 값을 적지 않는다. 서버 주소, 계정, 비밀번호, 키 위치는 `docs/LOCAL.md`(Git 제외)에 있다.

## 구성

```
사용자 ─HTTPS─▶ Traefik (kube-system, 80/443) ─┬─ /     ▶ laplap-web  (nginx, Vue 빌드)
                 cert-manager (Let's Encrypt)  └─ /api  ▶ laplap-api  (Spring Boot, prod 프로필)
                                                              ├─▶ laplap-redis (StatefulSet + PVC)
                                                              ├─▶ HeatWave MySQL (VCN 사설 주소, DB laplap)
                                                              └─▶ Object Storage (main-bucket/laplap/)
```

- VM: Oracle A1(arm64) 1대, k3s 단일 노드. 프로젝트 하나 = 네임스페이스 하나(`laplap`).
- 이미지: `ghcr.io/vm701/laplap-api`, `ghcr.io/vm701/laplap-web`(비공개). 태그는 커밋 해시이고 `latest`는 쓰지 않는다.
- 파일 위치
  - `deploy/k8s/`: 앱 매니페스트. `deploy` 워크플로만 적용한다.
  - `deploy/bootstrap/`: VM 최초 세팅 스크립트와 네임스페이스 설정. 관리자 계정만 실행한다.
  - `deploy/cluster/`: 클러스터 공용 설정(ClusterIssuer, Traefik).

## 평소 배포 흐름

1. 브랜치에서 작업하고 PR을 연다. `ci`(테스트와 비밀 정보 검사)가 통과하면 merge한다.
2. merge되면 `build`가 테스트한 뒤 arm64 이미지를 GHCR에 올린다. 문서만 바뀐 경우에는 돌지 않는다. **배포는 하지 않는다.**
3. 배포는 수동으로 실행한다.
   ```bash
   gh workflow run deploy                      # main에서 마지막으로 성공한 build를 배포
   gh workflow run deploy -f tag=<커밋 해시>    # 특정 버전 배포 또는 되돌리기
   gh run watch $(gh run list --workflow deploy --limit 1 --json databaseId -q '.[0].databaseId')
   ```
   Actions 화면 → deploy → Run workflow로도 실행할 수 있다.
4. 워크플로가 하는 일:
   - 이미지가 있는지 확인한다.
   - 매니페스트를 렌더링한다(`__IMAGE_TAG__`, `__APP_DOMAIN__` 채우기).
   - `deploy` 계정으로 SSH 접속해 `kubectl apply`를 실행한다.
   - 롤아웃을 기다린다(300초). 실패하면 `rollout undo` 후 워크플로를 실패로 끝낸다.
   - `https://<APP_DOMAIN>/`과 `/api/meta`가 응답하는지 확인한다.

GitHub Actions Secret(값은 GitHub에만 있음):

| 이름 | 내용 |
|---|---|
| `VM_HOST` | VM 공인 IP |
| `VM_USER` | `deploy` |
| `VM_SSH_KEY` | deploy 전용 개인키(관리자 키 아님) |
| `VM_KNOWN_HOSTS` | VM의 SSH 호스트 키(지문 고정) |
| `APP_DOMAIN` | 서비스 주소. 도메인을 사면 이 값만 바꾸고 다시 배포한다 |

## 배포 후 확인

```bash
# 외부(Mac)에서
curl -sI https://<APP_DOMAIN>/ | head -1                 # 200
curl -s  https://<APP_DOMAIN>/api/meta -o /dev/null -w '%{http_code}\n'   # 200
curl -sI http://<APP_DOMAIN>/ | grep -i location         # https:// 로 301
echo | openssl s_client -connect <APP_DOMAIN>:443 -servername <APP_DOMAIN> 2>/dev/null | openssl x509 -noout -issuer -enddate

# VM에서 (deploy 계정이면 kubectl, 관리자 계정이면 sudo k3s kubectl)
kubectl -n laplap get pods,deploy,sts,ingress,certificate
kubectl -n laplap rollout status deploy/laplap-api
kubectl -n laplap rollout history deploy/laplap-api
```

로그는 필요한 부분만 본다:

```bash
kubectl -n laplap logs deploy/laplap-api --tail=300 | grep -E 'ERROR|WARN|Started|Flyway|Caused by'
kubectl -n laplap logs deploy/laplap-api --previous --tail=100     # 재시작된 경우 직전 로그
kubectl -n laplap describe pod <파드 이름> | sed -n '/Events:/,$p'
kubectl -n laplap get events --sort-by=.lastTimestamp | tail -20
```

Actuator(`/actuator/health`)는 Ingress로 공개하지 않는다. 클러스터 안에서 probe로만 쓴다.

## 롤백

1. **자동**: 새 파드가 300초 안에 정상이 되지 않으면 워크플로가 이전 버전으로 되돌린다.
2. **수동(권장)**: 예전 커밋 해시로 다시 배포한다. `gh workflow run deploy -f tag=<예전 커밋 해시>`
   GHCR에는 최근 이미지 10개만 남으므로 그보다 오래된 버전은 다시 빌드해야 한다.
3. **비상**(Actions를 쓸 수 없을 때): `ssh deploy@<VM> kubectl -n laplap rollout undo deploy/laplap-api`(web도 같은 방식)
- DB 마이그레이션은 앞으로만 진행한다. 롤백해도 스키마는 되돌아가지 않으므로, 옛 버전과 새 버전이 모두 동작하도록 나눠서 짠다(INF-06).

## HTTPS 인증서

- ClusterIssuer: `letsencrypt-staging`(시험용, 브라우저가 신뢰하지 않음), `letsencrypt-prod`.
- Ingress 어노테이션 `cert-manager.io/cluster-issuer`로 발급자를 고른다. 현재는 `letsencrypt-prod`다.
- 주소를 바꾸거나 발급 설정을 고칠 때:
  1. 어노테이션을 `letsencrypt-staging`으로 바꿔 배포한다. 워크플로는 staging일 때만 인증서 검증을 건너뛴다.
  2. `kubectl -n laplap get certificate,challenge`에서 Ready가 되고, 발급자가 "(STAGING)"인지 확인한다.
  3. `letsencrypt-prod`로 되돌려 다시 배포한다. 발급자가 바뀌면 cert-manager가 새로 발급받는다.
- 인증서는 cert-manager가 자동으로 갱신한다. 발급이 멈춰 있으면 `kubectl -n laplap get challenge -o yaml`의 `status.reason`을 본다.

## VM 최초 세팅 (INF-12, 한 번만)

Mac에서 관리자 계정으로 진행한다(접속 정보는 `docs/LOCAL.md`). 먼저 저장소의 `deploy/` 폴더를 VM의 `~/laplap-deploy`로 복사한다. 모든 단계는 여러 번 실행해도 결과가 같다. 값은 stdin으로만 넘기고, 명령줄이나 화면에 남기지 않는다.

| 단계 | 명령(VM에서 `sudo bash ~/laplap-deploy/bootstrap/…`) | 되돌리기 |
|---|---|---|
| 1. 방화벽 | `01-iptables.sh`: 80/443과 파드·서비스 대역(10.42/16, 10.43/16) 허용, FORWARD REJECT 제거. 실행 전에 `rules.v4`를 백업한다 | `iptables-restore < 백업` 후 백업을 `rules.v4`로 복사 |
| 2. k3s | `02-k3s.sh [버전]` | `/usr/local/bin/k3s-uninstall.sh` |
| 3. cert-manager | `echo <LE 이메일> \| … 03-cert-manager.sh <버전> ~/laplap-deploy`: ClusterIssuer와 Traefik 설정(SSE용 readTimeout, externalTrafficPolicy Local)까지 적용 | `kubectl delete -f` 같은 파일 |
| 4. 네임스페이스 | `04-namespace.sh ~/laplap-deploy`: Quota, LimitRange, NetworkPolicy, deployer RBAC | `kubectl delete ns laplap` |
| 5. deploy 계정 | Mac에서 `ssh-keygen -t ed25519 -f ~/.ssh/laplap_deploy` → `… 05-deploy-user.sh < ~/.ssh/laplap_deploy.pub` → `gh secret set`으로 위 표의 Secret 등록 | `userdel -r deploy`, `gh secret delete` |
| 6. DB | `… 06-database.sh < 값 파일`(`MYSQL_HOST`, `ADMIN_USER`, `ADMIN_PASSWORD`, `APP_PASSWORD`). 비밀번호는 HeatWave 정책상 대·소문자, 숫자, `-_.~` 중 하나를 포함해야 한다 | DB가 비어 있을 때만 `DROP USER`, `DROP DATABASE` |
| 7. Secret | `… 07-secrets.sh < 값 파일` | `kubectl -n laplap delete secret laplap-app ghcr-pull` |
| 8. 첫 배포 | `gh workflow run deploy`, 위의 확인 절차 | 위의 롤백 절차 |

`laplap` 네임스페이스의 Secret:

| Secret | 키 | 출처(`docs/LOCAL.md`) |
|---|---|---|
| `laplap-app` | `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | HeatWave 표(Laplap 접속 URL, `laplap_app`, 앱 비밀번호) |
| | `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `laplap-redis`, `6379`, Redis 표 |
| | `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET` | Object Storage 표 |
| | `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Object Storage 접근 키 파일 |
| | `APP_DOMAIN` | 도메인 표 |
| `ghcr-pull` | GHCR pull 인증 | GHCR 읽기 토큰(`read:packages`) |

Secret 값을 바꾼 뒤에는 파드를 다시 띄워야 반영된다: `kubectl -n laplap rollout restart deploy/laplap-api`(관리자 계정).
Secret에 어떤 키가 있는지는 값 없이 키 이름만 본다:

```bash
sudo k3s kubectl -n laplap get secret laplap-app -o go-template='{{range $k, $_ := .data}}{{$k}} {{end}}'
```

## 권한과 격리

- `deploy` 리눅스 계정: sudo가 없고, 비밀번호가 잠겨 있고, 키 하나만 등록되어 있다(`restrict`: 포워딩과 pty 없음).
- `deploy` 계정의 kubeconfig는 ServiceAccount `laplap/deployer`의 권한만 가진다. `laplap` 안의 워크로드, Service, Ingress, Traefik CRD만 바꿀 수 있고, Secret 읽기, Quota·NetworkPolicy·RBAC 변경, 다른 네임스페이스 접근은 할 수 없다.
- 쿠버네티스 API(6443)는 외부에 열지 않는다. 관리자 키는 GitHub에 넣지 않는다.
- NetworkPolicy: 들어오는 요청은 같은 네임스페이스와 Traefik에서 온 것만 받는다.
- 자원: 요청 메모리 2Gi, 상한 3Gi(롤링 업데이트 중 api 파드 2개를 고려한 값).
