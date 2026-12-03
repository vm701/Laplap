# E2E coverage — REQUIREMENTS 판정표

클로드가 직접 클릭(①)·API(②)·스크립트(③)로 판정한 결과의 **최신 상태**. 실행별 상세는 `docs/e2e-runs/<실행ID>.md`,
원본 증거는 `e2e-results/<실행ID>/`(Git 제외)에 있다. 절차와 규칙은 `.claude/commands/e2e.md`.

## 전체 요약

(CROSSCUT 단계 끝에 채운다: 개수와 실패 목록(심각도순, 실행 ID 링크))

진행: SETUP 완료 · ACCOUNTS 완료([20261203-0231Z-ACCOUNTS](e2e-runs/20261203-0231Z-ACCOUNTS.md), 26/26 통과) · 다음 EDITOR.

| 결과 | 개수 |
| --- | --- |
| 통과 | 26 |
| 실패 | 0 |
| 보류 | 0 |
| 범위 밖 | 14 |
| 미검증 | 135 |

## 범례

- **단계**: SETUP → ACCOUNTS → EDITOR → PLAY → SOCIAL → CROSSCUT → HANDOFF (`/e2e <단계>`).
- **방법**: 클릭(Playwright MCP로 브라우저 조작) / API(curl·클라이언트로 직접 호출) / 스크립트(`frontend/e2e/*.spec.ts`) / 기존 테스트(백엔드·Vitest 테스트 이름에 연결).
- **결과**: 미검증 / 통과 / 실패 / 보류(요구사항 해석이 애매함) / 범위 밖.
- **메모(이력)**: 판정이 바뀌면 `실패(실행ID) → 통과(실행ID)`처럼 남긴다.
- `[요구사항 외 행]`: ID가 없는 요구사항(6장 라우팅, COM-01의 화면 폭별 확인)을 따로 판정하려고 만든 행.
- MUST가 아닌 표기(SHOULD, 결정, 표기 없음)는 ID 옆 괄호에 적었다.

## SETUP 체크리스트

| 항목 | 결과 | 마지막 실행 ID | 메모 |
| --- | --- | --- | --- |
| 시드 스크립트(`npm run seed -- --reset`) 두 번 실행해 같은 결과 | 통과 | 20261203-0136Z-SETUP | 개수·ID·알림 종류별 수가 두 번 모두 같음 |
| ③ 스크립트 스모크: 시드 계정 로그인 → `/app/laps/new` | 통과 | 20261203-0216Z-SETUP | `e2e/smoke.spec.ts` (20261203-0136Z-SETUP에서도 통과) |
| ① 클릭 스모크: 같은 흐름을 Playwright MCP로 | 통과 | 20261203-0216Z-SETUP | 미검증(20261203-0136Z-SETUP, MCP 재시작 전) → 통과(20261203-0216Z-SETUP) |

## 판정표

### ACCOUNTS (26)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| SEC-02 | ACCOUNTS | API | 쿠키 HttpOnly·SameSite=Lax, Redis 세션, prod `secure: true` | 통과 | 20261203-0231Z-ACCOUNTS |  |
| SEC-03 | ACCOUNTS | API | 토큰 없음·틀림 → 403 CSRF_INVALID, 맞으면 200 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| SEC-04 | ACCOUNTS | API | 로그인 11회째 429·계정 잠금 없음, 중복확인 31회째·가입 11회째 429, 코드 5회 오류 → 재설정만 15분 잠금 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| SEC-05 | ACCOUNTS | API+클릭 | 로그인·재설정 실패가 원인과 무관하게 같은 메시지(API·화면) | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0001-01 | ACCOUNTS | 클릭 | 로고·Home → `/` 맨 위 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0001-02 | ACCOUNTS | 클릭 | Home/Features/About, 섹션으로 부드러운 스크롤 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0001-03 | ACCOUNTS | 클릭 | 5가지 핵심 가치 카드 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0001-04 | ACCOUNTS | 클릭 | "Laplap is a personal web project." | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0001-05 | ACCOUNTS | 클릭 | "Know your time." 히어로 + Play 데모 애니메이션(스크린샷 판정) | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0001-06 | ACCOUNTS | 클릭 | 비로그인 Sign in/Sign up, 로그인 시 Open app | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0002-01 | ACCOUNTS | 클릭 | 입력 2개·Enter 제출·보기 토글 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0002-02 | ACCOUNTS | 클릭 | redirect 경로로 복귀, 없으면 /app/laps/new | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0002-03 | ACCOUNTS | 클릭+API | "Invalid username or password." | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0002-04 | ACCOUNTS | 클릭 | Forgot password? → /reset-password, Create new account → /signup | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0003-01 | ACCOUNTS | 클릭 | 입력 3개 + Create account | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0003-02 | ACCOUNTS | 클릭+API | 중복 표시·수정 시 재확인·서버 409 USERNAME_TAKEN | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0003-03 | ACCOUNTS | 클릭 | 조건별 실시간 체크, 불일치 인라인 오류 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0003-04 | ACCOUNTS | 클릭 | 형식·Copy·Download·경고·체크박스 게이트·BCrypt 저장 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0003-05 (MUST, 결정) | ACCOUNTS | 클릭 | 가입 후 /app/laps/new 자동 로그인 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0004-01 | ACCOUNTS | 클릭+API | 4개 입력 + Reset, 기존 비밀번호 칸 없음 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0004-02 | ACCOUNTS | 클릭+API | 재설정 후 다른 기기 세션 401, /signin 성공 토스트 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0004-03 | ACCOUNTS | 클릭+API | 통합 오류 + 5회 오류 잠금 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0004-04 | ACCOUNTS | 클릭+API | "Lost your security code? Contact …", 주소는 /api/meta | 통과 | 20261203-0231Z-ACCOUNTS |  |
| M0004-05 (결정) | ACCOUNTS | 클릭+API | 같은 코드로 다시 재설정 204 | 통과 | 20261203-0231Z-ACCOUNTS |  |
| ROUTE-01 [요구사항 외 행] | ACCOUNTS | 클릭 | /app/** → /signin?redirect=…, 로그인 후 복귀 | 통과 | 20261203-0231Z-ACCOUNTS | 6장 라우팅: /app/** 비로그인 → /signin, 로그인 후 원래 경로로 |
| ROUTE-02 [요구사항 외 행] | ACCOUNTS | 클릭 | 로그인 상태 /signin·/signup → /app/laps/new | 통과 | 20261203-0231Z-ACCOUNTS | 6장 라우팅: 로그인 사용자가 /signin·/signup → /app/laps/new |

### EDITOR (37)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| DEL-02 | EDITOR | 클릭 |  | 미검증 |  |  |
| DEL-04 | EDITOR | 클릭+API |  | 미검증 |  |  |
| SB-01 | EDITOR | 클릭 |  | 미검증 |  |  |
| SB-02 | EDITOR | 스크립트+클릭 |  | 미검증 |  |  |
| SB-03 | EDITOR | 클릭 |  | 미검증 |  |  |
| SB-04 | EDITOR | 클릭 |  | 미검증 |  |  |
| SB-05 | EDITOR | 클릭 |  | 미검증 |  |  |
| SB-06 | EDITOR | 클릭 |  | 미검증 |  |  |
| SB-07 | EDITOR | 클릭 |  | 미검증 |  |  |
| SB-08 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-01 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-02 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-03 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-04 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-05 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-06 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-07 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-08 | EDITOR | 클릭+스크립트 |  | 미검증 |  |  |
| M0005-09 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-10 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-11 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-12 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-13 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-14 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-15 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-16 | EDITOR | 스크립트 |  | 미검증 |  |  |
| M0005-17 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-18 | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-19 (SHOULD) | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-20 | EDITOR | 기존 테스트 |  | 미검증 |  |  |
| M0005-21 | EDITOR | 클릭+스크립트 |  | 미검증 |  |  |
| M0005-22 (MUST, 결정) | EDITOR | 클릭 |  | 미검증 |  |  |
| M0005-23 | EDITOR | API |  | 미검증 |  |  |
| M0005-24 | EDITOR | 클릭 |  | 미검증 |  |  |
| P0002-01 | EDITOR | 클릭 |  | 미검증 |  |  |
| P0002-02 | EDITOR | 클릭 |  | 미검증 |  |  |
| P0002-03 | EDITOR | 클릭 |  | 미검증 |  |  |

### PLAY (19)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| M0006-01 | PLAY | 클릭 |  | 미검증 |  |  |
| M0006-02 | PLAY | 스크립트 |  | 미검증 |  |  |
| M0006-03 | PLAY | 클릭 |  | 미검증 |  |  |
| M0006-04 | PLAY | 클릭 |  | 미검증 |  |  |
| M0006-05 (MUST, 결정) | PLAY | 스크립트 |  | 미검증 |  |  |
| M0006-06 | PLAY | 스크립트 |  | 미검증 |  |  |
| M0006-07 | PLAY | 클릭 |  | 미검증 |  |  |
| M0006-08 | PLAY | 스크립트 |  | 미검증 |  |  |
| M0006-09 | PLAY | 클릭 |  | 미검증 |  |  |
| M0006-10 | PLAY | 클릭 |  | 미검증 |  |  |
| M0006-11 | PLAY | 클릭 |  | 미검증 |  |  |
| M0006-12 | PLAY | 클릭+API |  | 미검증 |  |  |
| M0006-13 (SHOULD) | PLAY | 클릭 |  | 미검증 |  |  |
| P0001-01 | PLAY | 클릭 |  | 미검증 |  |  |
| P0001-02 | PLAY | 클릭 |  | 미검증 |  |  |
| P0001-03 | PLAY | 클릭 |  | 미검증 |  |  |
| P0001-04 | PLAY | 클릭+API |  | 미검증 |  |  |
| P0001-05 | PLAY | 클릭 |  | 미검증 |  |  |
| P0001-06 | PLAY | 클릭 |  | 미검증 |  |  |

### SOCIAL (45)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| DEL-01 | SOCIAL | API |  | 미검증 |  |  |
| DEL-03 | SOCIAL | 클릭+API |  | 미검증 |  |  |
| DEL-05 | SOCIAL | 클릭+API |  | 미검증 |  |  |
| DEL-06 | SOCIAL | 클릭 |  | 미검증 |  |  |
| M0007-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| M0007-02 | SOCIAL | 클릭 |  | 미검증 |  |  |
| M0007-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| M0007-04 | SOCIAL | 클릭+API |  | 미검증 |  |  |
| M0007-05 | SOCIAL | 클릭 |  | 미검증 |  |  |
| M0007-06 | SOCIAL | 클릭 |  | 미검증 |  |  |
| M0007-07 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0001-01 (MUST, 결정) | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0001-02 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0001-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0002-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0002-02 | SOCIAL | 클릭+API |  | 미검증 |  |  |
| C0002-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0002-04 | SOCIAL | 클릭+API |  | 미검증 |  |  |
| C0002-05 | SOCIAL | 클릭+API |  | 미검증 |  |  |
| C0002-06 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0002-07 (MUST, 결정) | SOCIAL | 클릭 |  | 미검증 |  |  |
| T-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T-02 | SOCIAL | 클릭+스크립트 |  | 미검증 |  |  |
| T-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0001-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0001-02 (MUST, 결정) | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0001-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0002-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0002-02 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0002-03 (SHOULD) | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0003-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0003-02 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0003-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0004-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0004-02 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0004-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0004-04 | SOCIAL | 클릭 |  | 미검증 |  |  |
| T0004-05 (MUST, 결정) | SOCIAL | 스크립트+클릭 |  | 미검증 |  |  |
| C0003-01 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0003-02 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0003-03 | SOCIAL | 클릭 |  | 미검증 |  |  |
| C0003-04 | SOCIAL | 클릭 |  | 미검증 |  |  |
| RT-01 | SOCIAL | 스크립트 |  | 미검증 |  |  |
| RT-02 | SOCIAL | 스크립트 |  | 미검증 |  |  |
| RT-03 | SOCIAL | 스크립트 |  | 미검증 |  |  |

### CROSSCUT (34)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| COM-01 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| COM-02 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| COM-03 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| COM-04 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| COM-05 | CROSSCUT | 클릭+기존 테스트 |  | 미검증 |  |  |
| COM-06 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| COM-07 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| COM-08 | CROSSCUT | API |  | 미검증 |  |  |
| TZ-01 | CROSSCUT | API+기존 테스트 |  | 미검증 |  |  |
| TZ-02 | CROSSCUT | API+기존 테스트 |  | 미검증 |  |  |
| TZ-03 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| TZ-04 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| TZ-05 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| SEC-01 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| SEC-06 | CROSSCUT | 클릭 |  | 미검증 |  |  |
| SEC-07 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| SEC-08 | CROSSCUT | API |  | 미검증 |  |  |
| SEC-09 | CROSSCUT | API |  | 미검증 |  |  |
| SEC-10 | CROSSCUT | API |  | 미검증 |  |  |
| DB-01 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| DB-02 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| DB-03 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| DB-04 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| DB-05 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| DB-06 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| DB-07 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| RT-05 (SHOULD) | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| TEST-01 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| TEST-02 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| TEST-03 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| TEST-04 (SHOULD) | CROSSCUT | 스크립트 |  | 미검증 |  |  |
| TEST-05 | CROSSCUT | 기존 테스트 |  | 미검증 |  |  |
| RESP-390 [요구사항 외 행] | CROSSCUT | 클릭 |  | 미검증 |  | COM-01 세부: 모바일 390px에서 주요 화면 깨짐 없음, 사이드바 드로어 |
| RESP-768 [요구사항 외 행] | CROSSCUT | 클릭 |  | 미검증 |  | COM-01 세부: 태블릿 768px에서 주요 화면 깨짐 없음 |

### 범위 밖 (M7) (14)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| RT-04 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-01 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-02 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-03 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-08 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-04 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-05 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-06 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-07 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-09 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-10 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-11 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-12 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
| INF-13 | 범위 밖 | — | M7(배포·인프라) 범위. 이번 검증 대상 아님 | 범위 밖(M7) | 20261203-0136Z-SETUP |  |
