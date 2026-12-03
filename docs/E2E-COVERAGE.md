# E2E coverage — REQUIREMENTS 판정표

클로드가 직접 클릭(①)·API(②)·스크립트(③)로 판정한 결과의 **최신 상태**. 실행별 상세는 `docs/e2e-runs/<실행ID>.md`,
원본 증거는 `e2e-results/<실행ID>/`(Git 제외)에 있다. 절차와 규칙은 `.claude/commands/e2e.md`.

## 전체 요약

CROSSCUT까지 마친 결과(2026-12-03, 마지막 실행 [20261203-0537Z-CROSSCUT](e2e-runs/20261203-0537Z-CROSSCUT.md)). MUST/SHOULD ID 175행(요구사항 외 행 2개 포함).

| 결과 | 개수 |
| --- | --- |
| 통과 | 153 |
| 실패 | 7 |
| 보류 | 1 |
| 범위 밖 | 14 |
| 미검증 | 0 |

실패 목록(심각도순):

| 심각도 | ID | 내용 | 실행 |
| --- | --- | --- | --- |
| 중 | T0004-03, DEL-06 | 남의 랩을 가리키는 팔로워 알림이 그 랩을 비공개로 바꾸거나 삭제한 뒤 '사라진 랩'으로 표시되지 않고 누를 수 없음 | [20261203-0335Z-SOCIAL](e2e-runs/20261203-0335Z-SOCIAL.md) |
| 중 | M0005-14 | 색상 선택기 팝오버가 아래 카드에 가려 일부 프리셋을 고를 수 없음(z-index 쌓임 맥락) | [20261203-0242Z-EDITOR](e2e-runs/20261203-0242Z-EDITOR.md) |
| 하 | COM-01, RESP-390, RESP-768 | My laps(T0001)의 긴 제목 행이 768·390px에서 ellipsis 없이 모달 밖으로 넘침(나머지 화면·드로어는 정상) | [20261203-0537Z-CROSSCUT](e2e-runs/20261203-0537Z-CROSSCUT.md) |
| 하 | C0003-02 | 팔로우 중인 사용자의 버튼 문구가 `Unfollow`가 아님 | [20261203-0335Z-SOCIAL](e2e-runs/20261203-0335Z-SOCIAL.md) |

보류: TEST-05 — CI는 PR마다 모든 테스트를 돌리고 M1–M6 모두 통과했지만, 배포 파이프라인이 M7이라 '통과해야 배포' 연결은 아직 확인할 대상이 없다.

진행: SETUP · ACCOUNTS · EDITOR · PLAY · SOCIAL · CROSSCUT 완료 · 다음 HANDOFF(또는 `/e2e FIX <ID…>`).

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
| DEL-02 | EDITOR | 클릭 | 편집기·Play 직접 입력 → 안내 → `/app/laps/new` | 통과 | 20261203-0242Z-EDITOR |  |
| DEL-04 | EDITOR | 스크립트+API | 저장 시 404 → "Save as a new lap / Discard", 새 랩에 내용 보존 | 통과 | 20261203-0242Z-EDITOR |  |
| SB-01 | EDITOR | 클릭 | 아바타 첫 글자 + Username, 클릭 → T0001(`?m=me.laps`) | 통과 | 20261203-0242Z-EDITOR |  |
| SB-02 | EDITOR | 스크립트+클릭 | 다른 계정 팔로우 → 새로고침 없이 배지 +1씩(SSE), 129개 → `99+`, 클릭 → 알림 탭 | 통과 | 20261203-0242Z-EDITOR |  |
| SB-03 | EDITOR | 클릭 | 메뉴 `New lap`·`Community`만, 검색 메뉴 없음 | 통과 | 20261203-0242Z-EDITOR |  |
| SB-04 | EDITOR | 클릭 | 최근 7일 로컬 날짜 그룹·최신순이 API와 일치(8일 전 제외), 현재 랩 `aria-current`+강조 | 통과 | 20261203-0242Z-EDITOR |  |
| SB-05 | EDITOR | 클릭 | 마우스 오버 `…` → Delete, 확인 대화상자, 열린 랩 삭제 시 `/app/laps/new` | 통과 | 20261203-0242Z-EDITOR |  |
| SB-06 | EDITOR | 클릭 | `View all` → P0002 | 통과 | 20261203-0242Z-EDITOR |  |
| SB-07 | EDITOR | 클릭 | 열기 ~250ms 애니메이션, localStorage 기억(새로고침 유지), 390px 드로어(이동 시 닫힘) | 통과 | 20261203-0242Z-EDITOR |  |
| SB-08 | EDITOR | 클릭 | `More` → `Sign out` → `/signin`, 보호 경로 차단 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-01 | EDITOR | 클릭 | placeholder `Type Title` + "Make your own laps." | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-02 | EDITOR | 클릭+API | 빈 새 랩 + 빈 상태 안내, Discard 시 서버에 안 만들어짐 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-03 | EDITOR | 클릭 | `Cmd+S`(기본 동작 막음)로 저장, 빈 제목 → `New Lap`, 항목 0개 저장 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-04 | EDITOR | 클릭 | 항목 없으면 비활성+툴팁, 변경 있으면 "Save and play / Cancel" | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-05 | EDITOR | 클릭+API | 먼저 저장 요구 → 게시 확인 문구 → 즉시 반영, 비공개 시 타인 404·좋아요 유지·재게시 복원 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-06 | EDITOR | 클릭 | 새 랩 비활성, 저장 후 P0001 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-07 | EDITOR | 클릭 | 선택 뒤 같은 depth, 없으면 끝, 번호 자동 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-08 | EDITOR | 클릭+스크립트 | csv/xlsx 파싱, Append/Replace/Cancel, 행 번호별 오류 목록, 1MB·100행·합계 100개 제한 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-09 | EDITOR | 클릭 | `?` 오버 → 형식 설명·양식 .xlsx 다운로드·단축키 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-10 | EDITOR | 클릭 | 번호·Content·Time·색 2개, 여러 줄 자동 높이 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-11 | EDITOR | 클릭 | 조작마다 `1.`·`2-1.` 즉시 재계산 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-12 | EDITOR | 클릭 | Tab·드래그·서버 모두 depth 2 제한, 자식 있는 항목은 하위 불가 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-13 | EDITOR | 클릭 | 잘못된 시간 인라인 오류 + 저장 차단, `99:59:59`까지 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-14 | EDITOR | 클릭 | 선택기 기능·대비 경고는 있으나 팝오버가 아래 카드에 가려 일부 프리셋 클릭 불가 | 실패 | 20261203-0242Z-EDITOR | 실패 상세: e2e-runs/20261203-0242Z-EDITOR.md (z-index 쌓임 맥락) |
| M0005-15 | EDITOR | 클릭 | 클릭 선택(하늘색)·Shift 범위·Cmd 추가·Esc 해제 (드래그 박스 SHOULD 미구현) | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-16 | EDITOR | 스크립트 | 순서·하위·블록 이동, 표시선(불가 시 빨강), 자동 스크롤, 100개 드래그 평균 16.67ms | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-17 | EDITOR | 클릭 | 하위 포함 복사, 선택 뒤/끝 붙여넣기, 다른 랩에 붙여넣기, 100개에서 차단 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-18 | EDITOR | 클릭 | 입력란에선 글자만, 하위 항목 한 단계 승격(요구사항 예시와 일치) | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-19 (SHOULD) | EDITOR | 클릭 | Tab/Shift+Tab, ↑↓, Cmd+Z/Shift+Z | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-20 | EDITOR | 기존 테스트 | `itemTree.spec.ts` 25개 통과(이번 실행) | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-21 | EDITOR | 클릭+스크립트 | 라우터 가드 Save/Discard/Cancel, 변경 있을 때만 beforeunload | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-22 (MUST, 결정) | EDITOR | 클릭 | localStorage 백업 → "Restore unsaved changes?" → 저장 시 삭제 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-23 | EDITOR | API | 키 기준 upsert, 빠진 항목 soft delete, 안 바뀐 항목 `updated_at` 유지, 409·400 | 통과 | 20261203-0242Z-EDITOR |  |
| M0005-24 | EDITOR | 클릭 | `Not saved yet`/`Unsaved changes`/`Saved` | 통과 | 20261203-0242Z-EDITOR |  |
| P0002-01 | EDITOR | 클릭 | 생성일(로컬) 그룹 최신순, 커서 무한 스크롤 | 통과 | 20261203-0242Z-EDITOR |  |
| P0002-02 | EDITOR | 클릭 | 제목 부분 일치·기간(로컬→UTC)·상태 필터, 결과 없음 안내 | 통과 | 20261203-0242Z-EDITOR |  |
| P0002-03 | EDITOR | 클릭 | 모달 닫고 그 랩 열기 | 통과 | 20261203-0242Z-EDITOR |  |

### PLAY (19)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| M0006-01 | PLAY | 스크립트+클릭 | fixed 레이어가 뷰포트 전체, fullscreenElement=null, 사이드바를 덮음 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-02 | PLAY | 스크립트+클릭 | 3→2→1(가짜 시계), enter/leave 전환(실시간) | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-03 | PLAY | 스크립트 | 번호→Content→타이머 순, 항목 배경·글자색, 진행 n / N | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-04 | PLAY | 스크립트 | 1→2→2-1→3→4 전위 순회, 부모도 자기 시간 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-05 (MUST, 결정) | PLAY | 스크립트 | 00:00:00 약 1초 후 자동 이동(결과 빈 값, 1초 미가산), 그 1초의 ✕ 기록, 0초 항목 카운트업 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-06 | PLAY | 스크립트+기존 테스트 | fastForward 45s 정확, 실시간 숨김 8초 후 오차 0.33초, setInterval 없음; Vitest playSession | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-07 | PLAY | 스크립트 | Pause/Resume 버튼 하나, Space 토글, 정지 중 시간 고정 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-08 | PLAY | 스크립트 | Prev=이전 항목 전체 시간부터, ✓ 유지(시간 종료 후도), Next=빈 결과+시간 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-09 | PLAY | 스크립트 | ✓/✕ 기록 후 즉시 다음 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-10 | PLAY | 스크립트+클릭 | 앱 확인 대화상자(타이머 정지) 후 ENDED_EARLY 저장·M0005 복귀, 미실행 항목 빈 값 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-11 | PLAY | 스크립트 | 실제/계획 시간, ⏱, 들여쓰기, 결과 토글·해제, 긴 행 하단 정렬, 30개 스크롤, Back | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-12 | PLAY | 스크립트+기존 테스트 | Finish 진입 시 POST FINISHED, 수정은 Back에서 PATCH | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| M0006-13 (SHOULD) | PLAY | 스크립트+클릭 | 경고색(≤5초), grace 펄스, flash+슬라이드, 오디오 0회 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| P0001-01 | PLAY | 클릭+API | 제목·최신순·Asia/Seoul 표시가 API UTC와 일치(sd_maker 22개) | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| P0001-02 | PLAY | 클릭 | Finished/Ended early + ✓·✕·– 요약 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| P0001-03 | PLAY | 클릭 | 아코디언에 번호·Content·실제/계획 시간·결과 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| P0001-04 | PLAY | 스크립트+기존 테스트 | 랩 수정 후에도 API·모달 모두 원래 스냅샷 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| P0001-05 | PLAY | 스크립트 | 앱 확인 대화상자, DELETE 204, DB deleted_at, 재삭제 404 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |
| P0001-06 | PLAY | 스크립트+클릭 | 빈 상태 문구, 20→25 무한 스크롤 | 통과 | 20261203-0315Z-PLAY | 미검증 → 통과(20261203-0315Z-PLAY) |

### SOCIAL (45)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| DEL-01 | SOCIAL | API | 삭제 랩 12개 엔드포인트 404, 없는 ID와 본문 동일 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| DEL-03 | SOCIAL | 스크립트 | 커뮤니티·T0001에서 삭제된 랩 클릭 → 안내, 모달 없음, 목록 재요청 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| DEL-05 | SOCIAL | API | 원본 삭제 후 복사본 200(sourceLapId 유지), source available:false | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| DEL-06 | SOCIAL | 스크립트 | 소유자 알림은 안내 정상; 팔로워 알림은 "a lap" 일반 텍스트라 누를 수 없음 | 실패 | 20261203-0335Z-SOCIAL | 미검증 → 실패(20261203-0335Z-SOCIAL) — 실패 상세: e2e-runs/20261203-0335Z-SOCIAL.md |
| M0007-01 | SOCIAL | API+기존 테스트 | PUBLISHED만 노출(비공개·게시 취소 제외) | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| M0007-02 | SOCIAL | 스크립트+API | Enter·Search 버튼, 제목 부분·게시자(@허용)·기간 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| M0007-03 | SOCIAL | API+스크립트 | 4정렬 전체 41개 순서·동률 최신순, 라디오 문구 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| M0007-04 | SOCIAL | 스크립트+API | 첫 20개 → cursor 20개씩, 중복 없음 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| M0007-05 | SOCIAL | 스크립트 | 시각·제목·by 아바타+이름·3가지 수+아이콘 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| M0007-06 | SOCIAL | 스크립트 | 이름 → C0003, 나머지 → C0002 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| M0007-07 | SOCIAL | 스크립트 | "No published laps match your search." + Clear filters | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0001-01 (MUST, 결정) | SOCIAL | API+스크립트 | 소유자 200, 타인 404, 읽기 전용 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0001-02 | SOCIAL | 스크립트 | Private 배지·by·번호·들여쓰기·모달 내 스크롤 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0001-03 | SOCIAL | 스크립트 | Edit → /app/laps/{id} | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0002-01 | SOCIAL | 스크립트 | 1440 좌우 2단, 390 Items/Comments 탭 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0002-02 | SOCIAL | 스크립트+API | Edit, 좋아요·다운로드 비활성+403 OWN_LAP, 댓글 가능 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0002-03 | SOCIAL | 스크립트 | Edit 없음, by 이름 → C0003 스택 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0002-04 | SOCIAL | 스크립트+API | 응답 전 반영, 500이면 되돌림+토스트, 멱등·행 1개 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0002-05 | SOCIAL | 스크립트+API | PRIVATE 복사·수 1회·Download again (updated)·Downloaded·토스트+Open | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0002-06 | SOCIAL | 스크립트+API | 10개씩 커서, 즉시 맨 위, 답글의 답글 @멘션, View N more, edited, 확인 후 삭제(답글 포함) | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0002-07 (MUST, 결정) | SOCIAL | 스크립트+API | 복사본 게시, Based on 링크(C0002/C0003), 바로 위만, 사라지면 문구 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T-01 | SOCIAL | 스크립트 | 헤더 이미지·이름·Following N \| Followers N, 숫자 → 탭 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T-02 | SOCIAL | 스크립트 | 크롭(드래그·슬라이더), 512×512 JPEG, 새 키·이전 키 404, 6.7MB 413 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T-03 | SOCIAL | 스크립트 | 탭 4개 문구, slide 전환 클래스 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0001-01 | SOCIAL | 스크립트 | 배지, sd_maker 20 → +14 커서 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0001-02 (MUST, 결정) | SOCIAL | API+스크립트 | LATEST/OLDEST/STATUS, 수는 게시 랩만 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0001-03 | SOCIAL | 스크립트 | 비공개 → C0001, 게시 → C0002 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0002-01 | SOCIAL | 스크립트 | sd_maker 20 → +5 커서 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0002-02 | SOCIAL | 스크립트 | 행 → C0003 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0002-03 (SHOULD) | SOCIAL | 스크립트 | Unfollow 버튼, 즉시 Follow로 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0003-01 | SOCIAL | 스크립트 | sd_star 20 → +7 커서 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0003-02 | SOCIAL | 스크립트 | Follow back ↔ Following, 앱 확인 후 언팔로우 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0003-03 | SOCIAL | 스크립트 | 행 → C0003 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0004-01 | SOCIAL | 스크립트+클릭+기존 테스트 | 미읽음 강조, 최신순, ① 200행 커서 스크롤 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0004-02 | SOCIAL | API+스크립트 | 6종 생성, 문구 일치 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0004-03 | SOCIAL | API+스크립트 | 규칙·상태값·삭제 댓글 문구는 통과; 남의 랩이 비공개·삭제되면 누를 수 없어 안내 없음 | 실패 | 20261203-0335Z-SOCIAL | 미검증 → 실패(20261203-0335Z-SOCIAL) — 실패 상세: e2e-runs/20261203-0335Z-SOCIAL.md |
| T0004-04 | SOCIAL | 스크립트 | @user → C0003, @랩 → C0002 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| T0004-05 (MUST, 결정) | SOCIAL | 스크립트+클릭 | 두 탭 배지 실시간, 열면 전부 읽음·강조 유지, 열린 동안 맨 위·즉시 읽음 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0003-01 | SOCIAL | 스크립트 | 아바타·이름·Following \| Followers | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0003-02 | SOCIAL | 스크립트+API | 숫자 즉시 반영·자기 팔로우 400은 통과; 팔로우 중 문구가 Unfollow 아닌 Following | 실패 | 20261203-0335Z-SOCIAL | 미검증 → 실패(20261203-0335Z-SOCIAL) — 실패 상세: e2e-runs/20261203-0335Z-SOCIAL.md |
| C0003-03 | SOCIAL | 스크립트+클릭 | 로컬 날짜별 최신순, C0002, sd_maker 20 → +7 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| C0003-04 | SOCIAL | 스크립트 | 내 이름 → T0001(?m=me.laps) | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| RT-01 | SOCIAL | API+스크립트+기존 테스트 | 응답 직후 DB 행, 커밋 후 Redis 발행 관찰 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| RT-02 | SOCIAL | 스크립트+기존 테스트 | 두 탭 동시 갱신, redis-cli PUBLISH → 브라우저 이벤트 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |
| RT-03 | SOCIAL | API+스크립트 | 24.4초 heartbeat, 끊김 후 재연결·배지 재동기화 | 통과 | 20261203-0335Z-SOCIAL | 미검증 → 통과(20261203-0335Z-SOCIAL) |

### CROSSCUT (34)

| ID | 단계 | 방법 | 근거 | 결과 | 마지막 실행 ID | 메모(이력) |
| --- | --- | --- | --- | --- | --- | --- |
| COM-01 | CROSSCUT | 클릭(스크린샷) | 1440/768/390에서 9개 주요 화면, 모바일 사이드바는 드로어. My laps(T0001)의 긴 제목 행이 768·390에서 모달 밖으로 넘쳐 잘림(RESP-390/768) | 실패 | 20261203-0537Z-CROSSCUT | 미검증 → 실패(20261203-0537Z-CROSSCUT) |
| COM-02 | CROSSCUT | 클릭(스크린샷) | 기준: 화면 구성·흐름이 6장과 일치, 토큰 기반 색·간격, 모달·페이지 전환·리스트·호버 애니메이션 존재(getAnimations로 확인). 1440 스크린샷에서 깨짐 없음 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| COM-03 | CROSSCUT | 코드 | tokens.css 한 파일에 color 43·font 14·space 10·radius 5·shadow 5 + duration/ease 변수. 컴포넌트의 하드코딩 색은 13곳(랜딩 데모 창 점 3개, 색 배경 위 흰 글자, 크롭 오버레이 등 장식용)뿐 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| COM-04 | CROSSCUT | 클릭 | 비로그인 5화면·로그인 10화면의 UI 문구·placeholder·aria-label에 한중일 문자 0(브라우저 locale ko-KR에서도 영어), 한·중·일·이모지 입력이 저장·표시됨, CJK 글꼴 폴백 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| COM-05 | CROSSCUT | 클릭+기존 테스트 | 삭제 확인이 앱 모달(Cancel/Delete), 네이티브 대화상자 0; useDialog.spec 통과, ESLint no-alert 규칙(lint 통과) | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| COM-06 | CROSSCUT | 클릭 | T0002 위 C0003 스택(URL ?m=lap.34~user.sd_star), ESC는 맨 위만 닫음, 배경 클릭·X·뒤로 가기로 닫힘, Tab 30회 포커스 이탈 0, 열림·닫힘 전환 애니메이션, 딥링크로 열림 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| COM-07 | CROSSCUT | 클릭 | 목록 10곳(사이드바·커뮤니티·My laps·Following·Followers·Notifications·프로필 랩·댓글·히스토리·All laps) 모두 빈 상태 문구·스켈레톤(지연 주입)·오류+Try again(500 주입) | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| COM-08 | CROSSCUT | API | My laps 20+5, 댓글 10+2, 커뮤니티 11페이지 220행 중복·누락 없음, 페이지 사이에 새 행을 넣어도 반복 없음(keyset), 잘못된 커서 400 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TZ-01 | CROSSCUT | SQL+기존 테스트 | DB global/session +00:00, 앱 테이블 시각 컬럼 37개 모두 DATETIME(3), JVM TimeZone.setDefault(UTC)+connectionTimeZone UTC; SchemaConventionsTest.sessionTimeZoneIsUtc_TZ01 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TZ-02 | CROSSCUT | API | 8개 API 응답의 시각 필드 전부 …T…:…:….sssZ, +09:00 입력 → 같은 순간 Z로 반환 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TZ-03 | CROSSCUT | 스크립트+기존 테스트 | 같은 랩(publishedAt 05:54Z)이 Seoul 'Dec 3, 2026 2:54 PM' / LA 'Dec 2, 2026 9:54 PM'; time.spec 'shows the same instant in the viewer time zone' 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TZ-04 | CROSSCUT | 스크립트+기존 테스트 | 사이드바 그룹 Seoul 'Dec 3' / LA 'Dec 2', 최근 7일 요청 from/to가 각 시간대 자정(15:00Z / 08:00Z), 커뮤니티 날짜 검색 하루 → [로컬 자정, 다음 자정) UTC; time.spec localDateRangeToUtc 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TZ-05 | CROSSCUT | 클릭 | Asia/Seoul·locale ko-KR에서도 'Dec 3, 2026 2:43 PM', 항목 시간 '00:01:00', Play 남은 시간 '00:00:24 of 00:01:00' | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| SEC-01 | CROSSCUT | 기존 테스트+SQL+코드 | AuthFlowTest.signUpStoresOnlyHashes_SEC01 통과, users 36행 password·security_code 해시 모두 BCrypt($2a/$2b, 60자), 로그 문에 비밀번호·코드 없음 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| SEC-06 | CROSSCUT | 클릭+코드 | <img onerror>·<script>·<svg onload>·{{ }} 제목·항목·댓글이 에디터·사이드바·커뮤니티·상세 모달에 글자 그대로 표시, window.__xss 없음, 주입 요소 0; frontend/src에 v-html·innerHTML 0 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| SEC-07 | CROSSCUT | 코드+기존 테스트 | mapper XML 7개·Java에 `${` 0건, 정렬은 enum <choose> 화이트리스트; MapperSoftDeleteTest 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| SEC-08 | CROSSCUT | API | 텍스트·SVG·ELF·잘린 PNG를 .png/.jpg로 올리면 415, 진짜 PNG를 .gif·octet-stream으로 올리면 200 → 저장본은 JPEG(ffd8ff)로 재인코딩, PNG 메타데이터 제거 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| SEC-09 | CROSSCUT | API+기존 테스트 | API 응답에 CSP·X-Content-Type-Options: nosniff·Referrer-Policy·X-Frame-Options; HSTS는 HTTPS에서만(로컬 HTTP라 없음, DECISIONS M2); SecurityRulesTest.securityHeaders_SEC09 통과. SPA HTML 헤더는 M7 서빙 위치에서 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| SEC-10 | CROSSCUT | API+기존 테스트 | 타인 비공개 랩 10개 호출·타인 Play 수정·삭제 모두 404(없는 ID와 본문 동일), 타인 댓글 수정·삭제 404 COMMENT_NOT_FOUND, 비로그인 401; LapAccessTest.someoneElsesLapIs404_SEC10 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| DB-01 | CROSSCUT | SQL+기존 테스트 | 앱 테이블 10개 모두 created_at·updated_at·deleted_at(flyway_schema_history는 Flyway 관리 테이블이라 제외); SchemaConventionsTest.everyTableHasTimestampColumnsWithMillis_DB01 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| DB-02 | CROSSCUT | 기존 테스트 | LapDeleteCascadeTest.deleteCascadesToEverythingUnderTheLap_DB02, deletingACopyKeepsItsDownloadRecord_C0002_05 통과 (이번 실행 ./gradlew test 168/168) | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| DB-03 | CROSSCUT | 기존 테스트 | MapperSoftDeleteTest.everyStatementFiltersSoftDeletedRows 통과(모든 mapper 문 검사) | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| DB-04 | CROSSCUT | 기존 테스트+SQL | users.active_username 생성 컬럼(IF(deleted_at IS NULL, username, NULL)) 유니크; LikeTest·FollowTest 재활성화(같은 행), SchemaConventionsTest DB04 2개, LapSaveTest.keyOfDeletedItemCanComeBack_DB04 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| DB-05 | CROSSCUT | 기존 테스트 | LapSaveTest.staleVersionIsConflict_DB05, LikeTest·FollowTest·DownloadTest 동시성 테스트, AuthFlowTest.duplicateUsernameIsRejected_M0003_02_DB05 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| DB-06 | CROSSCUT | SQL | laps (user_id,created_at,id)·(visibility,published_at,id)·카운터 정렬 3개, follows·comments·notifications·play_histories 목록·커서 인덱스 존재 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| DB-07 | CROSSCUT | SQL+기존 테스트 | 스키마·11개 테이블 utf8mb4/utf8mb4_0900_ai_ci, utf8mb4 아닌 문자 컬럼 0; SchemaConventionsTest.everyTableUsesUtf8mb4_DB07 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| RT-05 (SHOULD) | CROSSCUT | 기존 테스트 | FollowerFanOutTest.manyFollowersAreNotifiedAsynchronouslyInBatches_RT05 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TEST-01 | CROSSCUT | 기존 테스트 | JUnit 5 + Spring Boot Test, TestcontainersConfiguration(MySQL·Redis)을 23개 테스트 클래스가 사용; 이번 실행 168/168 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TEST-02 | CROSSCUT | 기존 테스트 | 7개 규칙 모두 테스트 존재: AuthFlowTest·reset/SEC04 테스트·AuthRateLimitTest, LapSaveTest, LapDeleteCascadeTest·MapperSoftDeleteTest, LapAccessTest, DownloadTest, Like/Follow 동시성, NotificationRulesTest; 168/168 통과 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TEST-03 | CROSSCUT | 기존 테스트 | Vitest 25파일 200개 통과: itemTree.spec(이동·depth 제한·삭제 시 승격·복사·번호), playSession.spec(타이머), time.spec(시간대 변환) | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TEST-04 (SHOULD) | CROSSCUT | 스크립트 | e2e/crosscut.spec.ts 'TEST-04 …': UI로 가입 → 랩 작성·저장 → Play(✓✓) → 히스토리 → 게시 → 다른 계정이 좋아요·댓글·다운로드, API로 FINISHED·카운트 1/1/1 확인 | 통과 | 20261203-0537Z-CROSSCUT | 미검증 → 통과(20261203-0537Z-CROSSCUT) |
| TEST-05 | CROSSCUT | 기존 테스트+CI 설정 | ci.yml이 PR마다 backend(./gradlew test)·frontend(lint·test) 잡을 돌리고 M1–M6 PR 실행 모두 success. 배포 파이프라인은 M7이라 '통과해야 배포' 연결은 아직 확인할 대상이 없음 | 보류 | 20261203-0537Z-CROSSCUT | 미검증 → 보류(20261203-0537Z-CROSSCUT) |
| RESP-390 [요구사항 외 행] | CROSSCUT | 클릭(스크린샷) | 9화면에서 페이지 가로 스크롤 없음, 사이드바 드로어(Open menu로 열고 링크 누르면 닫힘). 그러나 프로필 My laps(T0001)에서 긴 제목 행이 ellipsis 없이 모달 밖으로 넘쳐 잘림(행 너비 480px > 390px; 날짜·카운터는 ≤640px에서 의도적으로 숨김) | 실패 | 20261203-0537Z-CROSSCUT | COM-01 세부: 모바일 390px에서 주요 화면 깨짐 없음, 사이드바 드로어; 미검증 → 실패(20261203-0537Z-CROSSCUT) |
| RESP-768 [요구사항 외 행] | CROSSCUT | 클릭(스크린샷) | 9화면 페이지 가로 스크롤 없음, 드로어 동작. 프로필 My laps(T0001)에서 긴 제목 행은 ellipsis가 적용되지 않아 날짜가 모달 밖으로 잘림(행 772px > 768px) | 실패 | 20261203-0537Z-CROSSCUT | COM-01 세부: 태블릿 768px에서 주요 화면 깨짐 없음; 미검증 → 실패(20261203-0537Z-CROSSCUT) |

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
