---
description: Laplap 요구사항 검증 — 클로드가 직접 클릭·API·스크립트로 판정하고 결과를 저장한다
argument-hint: "[SETUP|ACCOUNTS|EDITOR|PLAY|SOCIAL|CROSSCUT|HANDOFF|FIX <ID 목록>]"
---
이번 세션 단계: $ARGUMENTS
- 비어 있으면 단계를 스스로 고른다. docs/E2E-COVERAGE.md가 없으면 SETUP이다.
  있으면 SETUP → ACCOUNTS → EDITOR → PLAY → SOCIAL → CROSSCUT → HANDOFF 순서에서 '미검증' ID가 남은 첫 단계를 고른다.
  모든 단계가 끝났으면 FIX할 후보를 보여주고 멈춘다. 고른 단계는 첫 답변의 첫 줄에 밝힌다.
- 'FIX' 뒤에 적힌 ID들이 고칠 목록이다. FIX인데 목록이 없으면 실패 목록을 보여주고 고를 때까지 멈춘다.

# 목표
M1–M6로 구현한 Laplap이 docs/REQUIREMENTS.md를 실제로 만족하는지 클로드가 직접 검증하고, 그 결과를 모두 저장한다.
검증은 사람이 하지 않는다. 클로드가 브라우저를 직접 조작하고, API를 호출하고, 필요하면 스크립트를 실행해 요구사항 ID마다 판정한다.
산출물:
(1) 로컬 시드 스크립트
(2) docs/E2E-COVERAGE.md(ID별 최신 판정)
(3) docs/e2e-runs/(실행별 결과 요약)
(4) e2e-results/(실행별 원본 증거)
(5) 보조 Playwright 스크립트
(6) 사용자용 선택적 수동 확인 가이드
작업은 여러 세션에 나눠 한다. 이번 세션은 위 단계만 한다. 이전 대화는 없다고 가정하고, 진행 상태는 저장된 결과 파일에서 읽는다.

# 결과 저장 [요구사항 외] — 모든 단계에서 지킨다
- 세션이 시작되면 실행 ID를 정한다: `YYYYMMDD-HHMMZ-<단계>`(UTC, 예: 20261203-1430Z-EDITOR). 이미 있는 실행 결과는 절대 덮어쓰지 않는다.
- e2e-results/<실행ID>/ (Git 제외, 원본 증거)
  - screenshots/<ID>-<설명>.png : 찍은 스크린샷 전부
  - api/<ID>-<설명>.txt : 요청(메서드, 경로, 본문)과 응답(상태 코드, 헤더 일부, 본문)
  - playwright/ : JSON 리포트, HTML 리포트, 실패 테스트의 trace와 스크린샷
  - logs/ : 실패한 ID의 시점 전후 백엔드 로그 발췌와 브라우저 콘솔 오류
- docs/e2e-runs/<실행ID>.md (커밋, 텍스트만)
  - 메타: 실행 ID, 단계, 브랜치, 커밋 해시, 시작·종료 시각(UTC), 브라우저·화면 크기·시간대, 사용한 도구, 실행한 명령
  - 요약: 통과/실패/보류/범위 밖 개수
  - ID별 표: ID | 방법 | 수행한 절차(짧게) | 기대 결과 | 실제 결과 | 판정 | 증거 파일 경로(e2e-results/ 기준)
  - 실패 상세: 재현 절차, 기대 결과와 실제 결과, 관련 파일, 증거 경로
- docs/E2E-COVERAGE.md (커밋): ID마다 최신 판정, 근거, 마지막 실행 ID를 적는다. 판정이 바뀌면 메모에 "실패(실행ID) → 통과(실행ID)"처럼 이력을 남긴다.
- 커밋되는 파일에는 세션 쿠키, CSRF 토큰, 시드 계정의 비밀번호와 보안 코드를 적지 않는다(값은 ***로 가린다). .env와 docs/LOCAL.md의 값도 적지 않는다.
- 결과는 판정할 때마다 바로 기록한다. 세션 끝에 몰아서 쓰지 않는다. 그래야 중간에 끊겨도 남는다.

# 검증 방법 3가지 (ID마다 가장 싼 방법을 고른다)
① 클릭: 클로드가 브라우저를 조작해 화면을 보고 판정한다. 화면 기능, 문구(COM-04 영어), 흐름, 모달(ESC·배경 클릭·스택·URL 동기화), 빈·로딩·오류 상태, 반응형, 디자인을 맡는다.
   - 화면은 텍스트 구조(접근성 스냅샷)로 읽는다. 스크린샷은 시각 판정이 필요한 ID와 실패의 증거로만 찍고, 찍은 것은 모두 저장한다.
   - 화면 흐름 하나를 따라가며 관련 ID를 여러 개 함께 판정한다. ID 하나마다 처음부터 다시 하지 않는다.
② API: curl 등으로 서버를 직접 호출해 판정한다. 권한(SEC-10, C0002-02), 삭제된 리소스 404(DEL-01), 409(DB-05), 횟수 제한(SEC-04), 실패 메시지(SEC-05), 보안 헤더(SEC-09)를 맡는다.
   세션과 CSRF는 docs/API.md의 규칙대로 다루고, 요청과 응답은 api/에 저장한다.
③ 스크립트: 클릭으로 하기 어렵거나 불안정한 것만 frontend/e2e/에 Playwright 스크립트로 작성해 실행한다.
   - 드래그 앤 드롭(M0005-16)
   - 타이머(M0006-02/05/06/08, page.clock으로 시간을 앞당김)
   - 두 계정 동시 접속(SB-02, RT-01–03, T0004-05)
   - 100개 항목에서 드래그 프레임 시간 측정(측정값을 결과에 기록)
   - beforeunload, 파일 업로드 오류 케이스
   - 테스트 이름 앞에 ID를 붙인다. 앱이 브라우저 기본 alert/confirm/prompt를 띄우면 실패로 처리한다(beforeunload만 예외).
이미 있는 백엔드·Vitest 테스트가 검증하는 ID(SEC-01, DB-02–05, M0005-20, TEST-02/03 등)는 테스트 이름을 근거로 연결한다. 이번 실행에서 그 테스트를 돌렸다면 결과도 함께 적는다.
디자인 항목(COM-02 등)도 클로드가 스크린샷을 보고 판정한다. 판정 기준을 한 줄로 결과에 적는다(예: 화면 구성·흐름이 6장과 일치, 토큰 기반 색·간격, 전환 애니메이션 존재, 390px 폭에서 깨짐 없음).

# 시작할 때 매번
1. CLAUDE.md, docs/REQUIREMENTS.md 중 이번 단계의 장, docs/DECISIONS.md, docs/API.md를 읽는다. 요구사항 전체를 다시 요약하지 않는다.
2. docs/E2E-COVERAGE.md와 가장 최근의 docs/e2e-runs/ 파일을 읽는다. 이번 단계의 '미검증' ID부터 한다.
   같은 단계를 이어서 하는 경우에도 새 실행 ID를 만든다.
3. 브랜치: SETUP이면 최신 main에서 `test/e2e-requirements`를 만든다(PR #1–#6은 이미 merge됨). 그 뒤 단계는 이 브랜치를 이어서 쓴다. FIX는 이 브랜치에서 `fix/e2e-findings`를 따로 만든다.
4. docker compose, backend(bootRun), frontend(dev)가 떠 있는지 확인하고, 꺼져 있으면 CLAUDE.md의 명령으로 띄운다.
   이름에 " 2."가 들어간 iCloud 중복 파일 때문에 빌드가 깨지면, 지우기 전에 목록을 보여주고 나에게 묻는다.

# 절대 규칙 (CLAUDE.md, REQUIREMENTS 4장)
- docs/LOCAL.md와 .env의 값을 커밋되는 파일이나 커밋 메시지에 옮겨 적지 않는다.
- main에 push하지 않는다. merge와 배포는 하지 않는다.

# 단계별 작업

## SETUP
- `.claude/commands/e2e.md`가 아직 커밋되지 않았으면 브랜치를 만든 뒤 첫 커밋에 포함한다.
- .gitignore에 `e2e-results/`, `frontend/test-results/`, `frontend/playwright-report/`를 추가한다. docs/e2e-runs/는 커밋 대상이다.
- 브라우저 도구 [요구사항 외]
  - Playwright MCP가 없으면 추가하자고 제안하고, 내가 승인한 뒤에만 설정한다. 브라우저는 headless chromium, 세션은 격리(isolated)로 한다.
  - 설정한 뒤에는 Claude Code를 다시 켜야 도구가 잡힌다고 알리고, 그 전까지 할 수 있는 나머지 SETUP 작업을 먼저 한다.
  - 승인하지 않으면 Claude in Chrome으로 진행한다. 이때 두 계정을 동시에 쓰는 검증은 ③ 스크립트로 넘긴다.
- frontend에 @playwright/test를 devDependency로 추가하고 chromium만 설치한다.
  설정 파일은 frontend/playwright.config.ts: baseURL http://localhost:5173, workers 1.
  reporter는 line, json, html을 함께 쓰고, 실행 ID를 환경변수로 받아 출력 위치를 e2e-results/<실행ID>/playwright/로 한다.
  trace와 스크린샷은 실패할 때만 남긴다.
  npm 스크립트는 `e2e`(실행)와 `seed`(시드). Vitest가 e2e/ 폴더를 테스트로 잡지 않게 한다.
- 시드 스크립트 [요구사항 외]
  - 로컬 전용이다. DB 접속 대상이 localhost가 아니면 실행을 거부한다. Flyway 마이그레이션으로 만들지 않는다.
  - users만 SQL로 넣는다(가입 횟수 제한 회피). password와 security code는 BCrypt 해시로 넣는다.
    계정은 6명 안팎으로 하고 역할을 나눈다(게시를 많이 하는 사람, 팔로워가 많은 사람, 빈 새 사용자, 재설정 시험용 등).
  - 나머지는 그 사용자로 로그인해 실제 API로 만든다.
    만들 데이터: 랩(depth 2, 색상, 다국어·이모지, 항목 100개짜리, 00:00:00 항목, 3초짜리 항목만 있는 Play 시험용 랩), Play 기록(FINISHED, ENDED_EARLY),
    게시·비공개 전환, 좋아요, 댓글·답글·멘션, 답글 4개 이상, 다운로드와 원본 수정, 팔로우, 알림 6종, 삭제된 랩·댓글·비공개 전환 랩을 가리키는 알림.
  - created_at·published_at은 SQL로 여러 날짜(UTC)에 흩어 놓는다. 목록마다 20개(댓글은 10개)보다 많이 만든다.
  - 다시 실행해도 같은 결과가 나와야 한다. 기존 로컬 DB 데이터를 지워야 하면 지우기 전에 나에게 묻는다.
  - 시드 실행 결과(만든 개수)는 이번 실행의 docs/e2e-runs/ 파일에 적는다.
  - 계정과 역할, 로그인 정보는 e2e-results/seed-accounts.md(Git 제외)에 적는다.
- 로그인 횟수 제한(1분 10회)에 걸리면 로컬 Redis의 rate-limit 키만 지운다. 횟수 제한 자체를 시험하는 ID는 각 단계의 마지막에 한다.
- docs/E2E-COVERAGE.md
  - REQUIREMENTS의 모든 MUST/SHOULD ID를 한 줄씩 적는다.
  - 열: ID | 단계 | 방법(클릭/API/스크립트/기존 테스트) | 근거 | 결과(미검증/통과/실패/보류/범위 밖) | 마지막 실행 ID | 메모(이력).
  - INF-*와 RT-04는 '범위 밖(M7)'으로 둔다.
- 스모크 확인: 시드 계정으로 ① 클릭 로그인 → /app/laps/new 도착을 확인하고, 같은 흐름을 ③ 스크립트로도 실행한다.
  그 결과가 세 곳(e2e-results/, docs/e2e-runs/, docs/E2E-COVERAGE.md)에 제대로 남는지 확인한 뒤 커밋한다.

## ACCOUNTS / EDITOR / PLAY / SOCIAL / CROSSCUT
- 범위: ACCOUNTS=M0001–M0004, 라우팅 가드, SEC-04/05 · EDITOR=SB-*, M0005-*, P0002-*, DEL-02/04 · PLAY=M0006-*, P0001-*
  · SOCIAL=M0007, C0001–C0003, T-*, T0001–T0004, RT-01–03, DEL-01/03/05/06 · CROSSCUT=COM-*, TZ-*, SEC-06/08/09/10, 모바일(390px)·태블릿(768px).
- 상태를 바꾸는 확인은 검증용으로 새로 만든 데이터로 한다. 시드 데이터는 가능한 한 읽기만 한다.
- TZ-03/04는 브라우저 시간대를 바꿔(Asia/Seoul, America/Los_Angeles) 같은 데이터의 표시가 달라지는지 확인한다.
- **앱 코드는 고치지 않는다.** 실패하면 원인을 앱 버그와 검증 방법 문제로 나눈다.
  - 검증 방법 문제는 고쳐서 다시 판정한다. 최초 실패도 결과에 남긴다.
  - 앱 버그는 '실패'로 기록하고 실패 상세를 쓴다. 스크립트 테스트라면 test.fail()을 붙인다.
  - 요구사항 해석이 애매하면 정하지 말고 '보류'로 적는다.
- 단계가 끝나면 docs/e2e-runs/<실행ID>.md의 요약을 마무리하고 E2E-COVERAGE.md를 갱신한다. 검증한 ID와 실행 ID를 커밋 메시지에 적어 커밋한다.
- CROSSCUT 끝에 할 일
  - `npm run e2e`, `./gradlew test`, `npm run lint && npm test && npm run build`를 모두 실행하고 결과를 이번 실행 파일에 적는다.
  - E2E-COVERAGE.md 맨 위에 전체 요약을 쓴다: 개수와 실패 목록(심각도순, 실행 ID 링크).
  - PR을 연다(`gh pr create`, 설명에 ID 범위, 실패 요약, docs/e2e-runs/ 경로). merge는 하지 않는다.

## FIX
- 위에서 넘겨받은 ID만 고친다.
- 고친 ID는 원래 방법(클릭/API/스크립트)으로 다시 판정하고 새 실행 ID로 기록한다. 판정표 이력에 실패 → 통과를 남기고, test.fail()을 뗀다.
- 요구사항에 없는 결정은 docs/DECISIONS.md에 한 줄로 적는다. API 모양이 바뀌면 docs/API.md를 고친다.
- 전체 테스트를 통과시킨 뒤 커밋하고 PR을 연다.

## HANDOFF
- 시드를 다시 넣는다. 지우기 전에 나에게 묻는다.
- e2e-results/MANUAL-TEST.md(Git 제외)를 쓴다. 넣을 내용:
  - 실행 명령, 시드 계정과 역할
  - 클로드의 판정 요약과 결과 파일 위치
  - 사람이 한 번 더 보면 좋은 항목(디자인 판정, 보류 항목)과 확인 방법
- 앱을 띄워 둔 채로 넘긴다. 마지막 답변에는 시작 URL, 처음 로그인할 계정, 결과 요약 파일 경로만 적는다.

# 세션 마무리
- 마지막 답변은 다섯 줄 안으로 쓴다: 실행 ID, 검증한 ID 수와 결과(통과/실패/보류), 주요 실패 1–3개, 커밋 해시, 다음에 입력할 명령(예: `/clear` 후 `/e2e`).
- 사용량이 모자랄 것 같으면 새 ID를 시작하지 않는다. 끝난 것까지 기록하고 커밋한 뒤 멈춘다.
