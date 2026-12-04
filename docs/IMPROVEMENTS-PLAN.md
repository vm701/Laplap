# IMPROVEMENTS 작업 계획

기준: `docs/IMPROVEMENTS.md`. 묶음마다 브랜치 → 테스트 통과 → PR. 브랜치는 앞 묶음 위에 이어서 만든다(스택). merge는 묶음 순서대로.

## P0 설계 결정

### FIX-T0002-01 · FIX-T0003-01 — 모달 스택 반복 방지
- 원인: `useAppModals`의 open 함수가 중복 검사 없이 `modals.open()`으로 계속 쌓고, URL 동기화가 열 때마다 history를 push한다. `MAX_ROUTED_MODALS = 8`은 URL을 읽을 때만 적용된다.
- 방법: **이미 스택에 있는 화면(같은 `kind.value`)을 다시 열면 새로 쌓지 않고 그 모달까지 되돌아간다**(위의 모달을 닫음). 내 프로필(`me`)은 탭만 바꾼다.
- 여러 개를 한 번에 닫을 때, 앱이 push한 history만큼 `router.go(-n)`으로 되돌린다(history state에 push 깊이를 기록). 그래서 브라우저 뒤로 가기가 닫힌 모달을 다시 열지 않는다.
- 안전망: 서로 다른 화면을 계속 열어도 라우팅 모달은 `MAX_ROUTED_MODALS`를 넘지 않는다. 넘으면 맨 위 모달을 교체한다.
- 결과: 프로필 → 랩 → 프로필 → 랩을 반복해도 스택은 최대 2단(+시작 모달)이고 URL 길이도 그대로다.

### FIX-M0005-09 — 게시본/작업본 분리와 재게시
- 데이터: `laps`가 작업본이다. 게시본 스냅샷은 새 테이블 `lap_published_items`와 `laps.published_title`, `laps.published_version`, `laps.published_content_at` 컬럼에 둔다. `laps.id`가 그대로라 좋아요·댓글·다운로드 수는 유지된다.
- 트리거: Private → Published로 게시할 때, 그리고 새 엔드포인트 `POST /api/laps/{id}/republish`(편집기의 "Update published" 버튼)를 누를 때 작업본을 게시본으로 복사한다. 저장만 하면 게시본은 바뀌지 않는다.
- 표시: `LapView.hasUnpublishedChanges` = 게시 중이고 `version ≠ published_version`. 편집기에 "Unpublished changes" 표시와 Update 버튼을 둔다.
- 타인이 보는 모든 것은 게시본 기준이다. 상세(C0002), 커뮤니티 목록 제목, 다운로드 복사, "Based on" 제목, 알림 제목이 해당한다. 작성자 본인의 C0002도 "남에게 보이는 모습"으로 게시본을 보여준다.
- 다운로드 "Download again (updated)"는 `published_content_at` 기준이고, `FOLLOWEE_UPDATED`는 재게시 시점에 보낸다(1시간 중복 방지는 유지).
- 마이그레이션 V3: 이미 게시된 랩은 현재 내용으로 게시본을 채운다.

### FIX-COM-02 — 로그인 자동 만료
- 마지막 활동 후 **2시간** 동안 요청이 없으면 만료되고, 로그인 후 **24시간**이 지나면 무조건 만료된다.
- 서버 필터가 세션 속성(`loginAt`, `lastActivityAt`)으로 판단한다. SSE 연결과 재연결은 활동으로 치지 않는다.
- Spring Session timeout도 2시간으로 맞춘다. 만료 시 401 → 기존 규칙대로 `/signin?redirect=`로 이동한다.

## 작업 목록

### 1. 모달 스택 (P0) — `fix/p0-modal-stack`
- [x] FIX-T0002-01
- [x] FIX-T0003-01

### 2. 재게시·편집기 툴바 (P0) — `fix/p0-republish`
- [x] FIX-M0005-09
- [x] FIX-M0005-11
- [x] FIX-M0005-05
- [x] FIX-M0005-06
- [x] FIX-M0005-07
- [x] FIX-M0005-10
- [x] FIX-C0002-01

### 3. 세션 만료 (P0) — `fix/p0-session-expiry`
- [x] FIX-COM-02

### 4. 랜딩·계정 화면 (P0 높이 포함) — `fix/landing-auth`
- [x] FIX-M0001-04
- [x] FIX-M0003-03
- [x] FIX-M0003-05
- [x] FIX-M0001-01
- [x] FIX-M0001-02
- [x] FIX-M0001-03
- [x] FIX-M0001-05
- [x] FIX-M0001-06
- [x] FIX-M0001-07
- [x] FIX-M0001-08
- [x] FIX-M0002-01
- [x] FIX-M0002-02
- [x] FIX-M0002-03
- [x] FIX-M0003-01
- [x] FIX-M0003-02
- [x] FIX-M0003-04
- [x] FIX-M0003-06
- [x] FIX-M0003-07
- [x] FIX-M0003-08
- [x] FIX-M0003-09

### 5. 입력 형식·포커스 (공통 입력) — `fix/inputs`
- [x] FIX-COM-01
- [x] FIX-M0005-17
- [x] FIX-M0005-20
- [x] FIX-M0005-21
- [x] FIX-M0004-01

### 6. 항목 편집 — `fix/editor-items`
- [x] FIX-M0005-08
- [x] FIX-M0005-12
- [x] FIX-M0005-13
- [x] FIX-M0005-14
- [x] FIX-M0005-15
- [x] FIX-M0005-18
- [x] FIX-M0005-19
- [x] FIX-M0005-22
- [x] FIX-M0005-16

### 7. 사이드바 — `fix/sidebar`
- [x] FIX-M0005-01
- [x] FIX-M0005-02
- [x] FIX-M0005-03
- [x] FIX-M0005-04

### 8. Play·히스토리 — `fix/play`
- [ ] FIX-M0006-01
- [ ] FIX-M0006-02
- [ ] FIX-M0006-03
- [ ] FIX-M0006-04
- [ ] FIX-M0006-05
- [ ] FIX-M0006-06
- [ ] FIX-P0001-01
- [ ] FIX-P0001-02

### 9. 목록·검색·전환 — `fix/lists`
- [ ] FIX-M0007-01
- [ ] FIX-M0007-02
- [ ] FIX-M0007-03
- [ ] FIX-M0007-04
- [ ] FIX-P0002-01
- [ ] FIX-P0002-02
- [ ] FIX-P0002-03
- [ ] FIX-T0001-01
- [ ] FIX-T0001-02
- [ ] FIX-C0003-01
- [ ] FIX-T0004-01
- [ ] FIX-COM-03

### 10. 랩 상세·댓글 — `fix/lap-detail`
- [ ] FIX-C0001-01
- [ ] FIX-C0002-02
- [ ] FIX-C0002-03
- [ ] FIX-C0002-04

## 문서 갱신 (각 묶음에서 함께)
- `docs/REQUIREMENTS.md`: IMPROVEMENTS 7장의 항목을 고친다.
- `docs/DECISIONS.md`: 재량 항목에서 고른 방법을 적는다.
- `docs/API.md`: 재게시 엔드포인트와 응답 필드를 적는다.
