# [Laplap] 요구사항 정의서 (Claude Code용)

> 원본: [Laplap] 요구사항 정의 (러프 버전) + Laplap UI 설계서 v1.1 (2026-12-01)
문서 버전: v2.0 · 작성일: 2026-12-01
> 

## 0. Claude Code 작업 지침 (먼저 읽을 것)

- 이 문서가 Laplap 구현의 **단일 기준(Source of Truth)**이다. UI 설계서 PDF는 화면 구성과 흐름의 참고 자료이며, 둘이 충돌하면 이 문서를 따른다.
- 요구사항은 `ID` 단위로 관리한다. 예: `M0005-12`. 커밋 메시지와 PR 설명, 테스트 이름에 관련 ID를 적는다.
- 표기 규칙: **MUST** = 반드시 구현 / **SHOULD** = 구현 권장(시간이 부족하면 후순위) / **결정** = 원 문서에서 모호했던 부분을 이 문서에서 확정한 것.
- 이 문서에 없는 세부 사항은 **질문하지 말고 합리적으로 결정해 구현**한다. 단, 결정한 내용은 `docs/DECISIONS.md`에 한 줄씩 기록한다.
- 작업은 15장의 마일스톤 순서를 따른다. 마일스톤마다 테스트가 통과해야 다음 단계로 넘어간다.
- 4장의 절대 규칙은 어떤 경우에도 어기지 않는다.

## 1. 프로젝트 개요

- **프로젝트**: Laplap 웹 사이트 구축 (개인 웹 프로젝트)
- **한 줄 정의**: 여러 항목에 각각 제한 시간을 정하고, 실제로 그 시간 안에 끝냈는지 스스로 점검하는 서비스.
- **배경**: 발표·면접 답변에는 항상 시간 제한이 있다. 제한 시간 안에 제대로 답했는지 스스로 점검하려고 기획했다.
- **확장 용도**
    - 발표·면접 연습: 질문마다 답변 시간을 정하고, 그 안에 답을 마쳤는지 점검
    - 업무 관리: 할 일마다 목표 시간을 정하고, 그 안에 마쳤는지 점검
    - 퀴즈: 문제마다 제한 시간을 정하고, 그 안에 풀었는지 점검
- **핵심 가치**
    - 감이 아닌 기록으로 확인한다: 실제 걸린 시간을 기록해 계획과 비교한다.
    - 기록이 남는다: 랩을 실행할 때마다 항목별 결과가 히스토리에 남는다.
    - 하나의 방식으로 여러 일에 쓴다: "항목 + 제한 시간"이라는 같은 틀로 관리한다.
    - 랩을 공유한다: 잘 만든 랩을 커뮤니티에 게시하고, 다른 사람의 랩을 내려받아 바로 실행한다.
- **핵심 흐름**: 계획(랩 작성, M0005) → 실행(Play, M0006) → 회고(History, P0001) → 공유(Community, M0007)

## 2. 핵심 용어

| 용어 | 정의 |
| --- | --- |
| 항목 (Item) | 시간을 재는 최소 단위. Content(텍스트), Time(제한 시간), Background Color, Text Color를 가진다. 하위 항목을 가질 수 있다(최대 depth 2: 항목과 그 하위 항목까지). |
| 랩 (Lap) | 여러 항목을 묶은 작업 단위. 'Lap'은 '한 바퀴'라는 뜻으로, 모든 항목을 마치면 한 바퀴를 돈 것이다. |
| Play | 랩의 항목을 순서대로 타이머로 실행하는 것. 항목마다 ✓(완료) / ✕(미완료)를 기록한다. |
| 히스토리 (Play History) | Play 1회의 결과. 실행 일시, 항목별 실제 소요 시간, ✓/✕를 실행 당시 스냅샷으로 저장한다. |
| 공개 상태 (Visibility) | `PRIVATE`(나만 봄) / `PUBLISHED`(커뮤니티 게시, 좋아요·댓글·다운로드 가능). **결정**: 설계서의 '공개(PUBLIC)' 상태는 없앤다(16장 D-01). |
| 다운로드 | 게시된 타인의 랩을 내 랩으로 복사하는 것. 파일 다운로드가 아니다. |

## 3. 기술 스택

| 영역 | 기술 |
| --- | --- |
| 백엔드 | Spring Boot, MyBatis, Spring Security |
| 프론트엔드 | Vue 3 (Composition API, `<script setup>`), Pinia, Vue Router, Vite |
| DB | MySQL (OCI HeatWave, 관리형) |
| 캐시·세션·실시간 | Redis (Spring Session 세션 저장소 + Pub/Sub), SSE |
| 파일 저장 | 운영: Oracle Object Storage (S3 호환 API) / 로컬: 파일 시스템 폴더 (INF-08) |
| 인프라 | Oracle Cloud A1 (ARM64, 2 OCPU / 12GB), k3s 단일 노드, Traefik(k3s 기본, 클러스터 공용 리버스 프록시), cert-manager + Let's Encrypt, Docker |
| 배포 | GitHub Actions(PR에서 테스트, merge 후 이미지 빌드, 배포는 수동 버튼) + GHCR(이미지 저장소) |
| 비용 | 전부 무료로 운영한다(INF-13) |
| DB 마이그레이션 | Flyway (**결정**: 스키마 버전 관리용으로 추가) |

| 구분 | 버전 |
| --- | --- |
| JDK | Eclipse Temurin 25 |
| Node.js | 26 LTS |
| Spring Boot | 4.1.x |
| mybatis-spring-boot-starter | 4.1.0 |
| Gradle | 9.x |
| Vue | 3.5.x |
| Pinia | 3.x |
| Vite | 8.x |
| MySQL | 26.10 |
| Redis | 8.10 |
- 지정 버전이 서로 호환되지 않거나 구할 수 없으면 가장 가까운 안정 버전을 쓰고 `docs/DECISIONS.md`에 기록한다.
- 서버는 ARM64(A1)이므로 Docker 이미지는 `linux/arm64`로 빌드한다(필요하면 multi-arch).
- 프론트엔드 보조 라이브러리(드래그 앤 드롭, 색상 선택기, 이미지 크롭, Excel 파싱 등)는 Vue 3와 호환되고 유지보수가 활발한 것을 Claude Code가 고른다.

## 4. 절대 규칙 (MUST NOT 위반)

1. **비밀 정보를 Git에 절대 올리지 않는다.** 개인키, DB 비밀번호, Object Storage 키, 세션 시크릿 등은 모두 환경변수(로컬 `.env`, k8s Secret, GitHub Actions Secrets)로 주입한다.
    - `.gitignore`에 `.env`, `*.key`, `*.pem`, `*.p12`, `docs/LOCAL.md`, `temp_file/`을 반드시 포함한다.
    - 서버 IP, 로컬 키 파일 경로 같은 환경 정보는 `docs/LOCAL.md`에만 둔다(13장 INF-02).
    - 저장소에는 값이 빈 `.env.example`만 둔다.
    - 커밋 전 비밀 정보 유출을 막는 검사(예: gitleaks pre-commit 또는 CI 단계)를 둔다.
2. 브라우저 기본 `alert()`, `confirm()`, `prompt()`를 쓰지 않는다. 모든 알림·확인창은 Vue로 만든 컴포넌트를 쓴다(예외: `beforeunload`는 브라우저 제약상 기본 창만 가능).
3. 데이터는 물리 삭제하지 않는다. 모든 삭제는 soft delete이며, 삭제된 데이터는 어떤 조회에도 나오지 않는다(5.4).
4. 모든 테이블은 `created_at`, `updated_at`, `deleted_at` 컬럼을 가진다.
5. 시간은 서버·DB에 UTC로 저장하고, 화면에는 사용자 브라우저의 시간대로 표시한다(5.2).
6. 권한 검사는 서버에서 한다. 버튼을 숨기는 것만으로 처리하지 않는다.
7. 테스트 코드를 작성하고, 테스트가 통과하지 않으면 마일스톤을 완료로 보지 않는다.

## 5. 공통 요구사항

### 5.1 UI/UX

- **COM-01 (MUST)** 반응형 웹. 데스크톱이 기본이며 태블릿·모바일에서도 깨지지 않는다. 모바일에서 사이드바는 드로어로 바뀐다.
- **COM-02 (MUST)** UI 설계서를 그대로 따를 필요는 없다. 화면 구성과 흐름은 지키되, 디자인은 최대한 모던하고 세련되게 만들고 애니메이션(페이지·모달 전환, 리스트 이동, 호버, 카운트다운 등)을 적극 활용한다.
- **COM-03 (MUST)** 디자인은 이후 사용자가 검토·수정한다. 색·폰트·간격·반경·그림자는 디자인 토큰(CSS 변수)으로 한곳에 모아 쉽게 바꿀 수 있게 한다.
- **COM-04 (MUST)** 앱의 모든 UI 문구는 **영어**다. 사용자 입력(제목, 항목, 댓글 등)은 모든 언어와 이모지를 허용한다(DB `utf8mb4`, 한·중·일 글꼴 폴백).
- **COM-05 (MUST)** 공통 대화상자: `useDialog()` 같은 composable로 `alert`, `confirm`(Promise 반환), `toast`를 제공한다. 모든 확인·오류 안내는 이것을 쓴다.
- **COM-06 (MUST)** 팝업(P, T, C 화면)은 새 브라우저 창이 아니라 앱 안의 모달이다. **(추가, FIX2-17)** 동시에 열린 모달은 종류와 관계없이 최대 4개다. 하나 더 열면 가장 아래 모달이 닫힌다(같은 화면을 다시 열면 그 모달로 돌아가는 FIX-T0002-01 규칙은 그대로).
    - ESC 키로 가장 위의 모달을 닫는다. 배경 클릭과 X 버튼으로도 닫는다.
    - 모달 위에 모달을 열 수 있다(예: T0002 위에 C0003). 스택으로 관리한다.
    - 포커스 트랩, 열림·닫힘 애니메이션을 적용한다.
    - **SHOULD**: 모달 상태를 URL 쿼리와 동기화해 브라우저 뒤로 가기로 닫히게 한다.
- **COM-07 (MUST)** 로딩·빈 상태·오류 상태를 모든 목록 화면에 디자인한다(로딩은 가운데에서 도는 스피너. 스켈레톤 UI는 쓰지 않는다 — 2026-12-05 사용자 요청).
- **COM-08 (MUST)** 무한 스크롤 목록은 커서(keyset) 기반으로 불러온다.

### 5.2 시간대 처리

- **TZ-01 (MUST)** 서버 JVM과 DB 세션 시간대는 UTC로 고정한다. 시각 컬럼은 `DATETIME(3)`에 UTC로 저장한다.
- **TZ-02 (MUST)** API는 시각을 ISO-8601 UTC 문자열(`2026-11-29T01:00:00.000Z`)로 주고받는다. 서버 코드는 `Instant`를 쓴다.
- **TZ-03 (MUST)** 프론트는 `Intl.DateTimeFormat`으로 브라우저 시간대에 맞춰 표시한다. 한국 사용자는 KST, 미국 사용자는 해당 지역 시간으로 보인다.
- **TZ-04 (MUST)** 날짜 단위 기능(사이드바 날짜 그룹, 날짜 검색 조건)은 사용자의 로컬 날짜 기준이다. 프론트가 로컬 날짜 범위를 UTC 시각 범위로 바꿔 서버에 보낸다.
- **TZ-05** 날짜 표시 형식은 영어 UI에 맞춘다(예: `Nov 29, 2026 10:00 AM`). 경과 시간·제한 시간은 `HH:MM:SS`.

### 5.3 보안

- **SEC-01 (MUST)** 비밀번호와 보안 코드는 BCrypt(또는 Argon2)로 해시 저장한다. 평문을 저장하거나 로그에 남기지 않는다.
- **SEC-02 (MUST)** 세션 기반 인증(Spring Session + Redis). 쿠키는 `HttpOnly`, `Secure`(HTTPS 환경), `SameSite=Lax`.
    - **(추가, FIX-COM-02)** 로그인은 일정 시간이 지나면 자동으로 풀린다: 마지막 활동 후 2시간, 또는 로그인 후 24시간. 만료 후 `/app/**`에 접근하면 `/signin`으로 보내고 로그인 후 원래 경로로 돌아간다. 편집 중이던 내용은 로컬 백업(M0005-22)으로 복원할 수 있다.
- **SEC-03 (MUST)** SPA용 CSRF 보호(쿠키 기반 CSRF 토큰)를 켠다.
- **SEC-04 (MUST)** 요청 횟수 제한(Redis 기반). 일반 사용자는 걸리지 않을 만큼 넉넉하게 잡는다.
    - **계정 잠금은 하지 않는다.** 비밀번호를 여러 번 틀려도 계정을 잠그지 않는다(남이 일부러 틀려 다른 사람 계정을 잠그는 것도 막기 위함).
    - 로그인: 같은 IP에서 1분에 10회를 넘기면 잠깐 기다리게 한다(예: "Too many attempts. Please try again in a minute.").
    - 아이디 중복확인·회원가입: 같은 IP에서 과도하게 요청할 때만 제한한다(예: 중복확인 1분 30회, 회원가입 1시간 10회).
    - 비밀번호 재설정: 보안 코드가 사실상 두 번째 비밀번호이므로, 같은 아이디로 보안 코드를 5회 틀리면 15분 동안 재설정 시도만 막는다. 이때도 로그인은 그대로 할 수 있다.
- **SEC-05 (MUST)** 로그인·재설정 실패 메시지는 어느 값이 틀렸는지 드러내지 않는다(예: `Invalid username or password.`).
- **SEC-06 (MUST)** XSS 방지: 사용자 입력은 항상 텍스트로 렌더링한다. 사용자 콘텐츠에 `v-html`을 쓰지 않는다.
- **SEC-07 (MUST)** SQL 인젝션 방지: MyBatis는 `#{}`만 쓴다. 정렬 컬럼처럼 `${}`가 필요한 곳은 화이트리스트 값만 허용한다.
- **SEC-08 (MUST)** 파일 업로드는 확장자가 아니라 실제 파일 시그니처로 검사하고, 서버에서 다시 인코딩해 저장한다.
- **SEC-09 (MUST)** 보안 헤더(CSP, HSTS(HTTPS 적용 후), X-Content-Type-Options, Referrer-Policy)를 설정한다.
- **SEC-10 (MUST)** 리소스 접근 권한: 비공개 랩, 타인의 히스토리, 타인의 댓글 수정·삭제는 서버에서 소유자를 검사한다. 권한이 없는 비공개 리소스는 존재 여부를 숨기기 위해 404로 응답한다.

### 5.4 데이터·DB 정책

- **DB-01 (MUST)** 모든 테이블: `created_at`, `updated_at`, `deleted_at`(NULL이면 유효).
- **DB-02 (MUST)** Soft delete 연쇄: 1:N 관계에서 부모(1)를 soft delete하면 자식(N)도 같은 트랜잭션에서 soft delete한다.
    - Lap 삭제 → LapItem, PlayHistory, PlayHistoryItem, Comment, LapLike, 그 랩을 원본으로 하는 LapDownload
    - **예외: 다운로드한 복사본을 지워도 그 다운로드 기록(LapDownload)은 지우지 않는다**(C0002-05).
    - **예외: Notification은 연쇄 삭제하지 않는다.** 랩이나 댓글이 삭제돼도 알림은 남기고, 누르면 삭제됐다고 알려준다(5.6, T0004-03).
    - PlayHistory 삭제 → PlayHistoryItem
    - 루트 Comment 삭제 → 그 답글
- **DB-03 (MUST)** 모든 조회 쿼리에 `deleted_at IS NULL` 조건을 건다. 누락을 막기 위해 공통 SQL 조각이나 뷰를 쓰고, 테스트로 검증한다.
- **DB-04 (MUST)** Soft delete와 유니크 제약 충돌 처리: 좋아요·팔로우처럼 토글되는 관계는 새 행을 넣지 않고 기존 행의 `deleted_at`을 되돌려 재활성화한다. 아이디 같은 고유값은 활성 행 기준으로만 유일하게 한다(예: `deleted_at` 기반 생성 컬럼을 포함한 유니크 인덱스).
- **DB-05 (MUST)** 동시성
    - 랩 저장은 낙관적 잠금(`version` 컬럼). 충돌하면 409를 돌려주고, 화면은 "This lap was changed elsewhere. Reload?"를 띄운다.
    - 좋아요·다운로드·댓글 수는 비정규화 카운터로 두고 `SET like_count = like_count + 1`처럼 원자적으로 갱신한다. 관계 행 변경과 같은 트랜잭션에서 처리한다.
    - 아이디 중복, 중복 좋아요, 중복 팔로우는 DB 유니크 제약으로 최종 보장하고, 제약 위반은 409로 바꿔 응답한다.
    - 랩 저장, 다운로드 복사, 게시 상태 변경은 하나의 트랜잭션으로 처리한다.
- **DB-06 (MUST)** 인덱스: 조회 조건·정렬·커서에 쓰이는 컬럼에 인덱스를 둔다(예: `(user_id, created_at)`, `(visibility, published_at)`, 커뮤니티 정렬용 카운터 컬럼).
- **DB-07 (MUST)** 문자셋 `utf8mb4`, 정렬 `utf8mb4_0900_ai_ci`(또는 해당 버전의 기본값).

### 5.5 입력 제한 (결정)

| 대상 | 규칙 |
| --- | --- |
| Username | 4–12자 **(변경, FIX2-04: 최대 20자 → 12자, 가입·중복 확인에만 적용. 이전에 만든 13–20자 아이디는 로그인·재설정 그대로)**, 영문 소문자·숫자·밑줄(`_`). 대소문자 구분 없이 고유. 가입 후 변경 불가 |
| Password | 8–64자, 영문 대문자·소문자·숫자·특수문자를 각각 1개 이상 포함 |
| Lap 제목 | 최대 100자. 비어 있으면 `New Lap` |
| 항목 Content | 최대 500자 |
| 항목 Time | `00:00:00`–`99:59:59` |
| 한 랩의 항목 수 | 최대 100개(하위 항목 포함). 다 찬 상태에서는 `+`, 붙여넣기, Excel 가져오기를 막고 "A lap can have up to 100 items."를 알린다. 서버도 저장 시 검사한다 |
| 댓글 | 1–1000자 |
| 프로필 이미지 | 입력 파일 jpg/png/webp 최대 10MB → 브라우저에서 크롭·축소(512×512) 후 업로드. 서버 저장 한도 1MB |
| Excel 파일 | .xlsx / .csv, 최대 1MB, 최대 100행. Append로 가져올 때는 기존 항목과 합쳐 100개를 넘지 않아야 한다 |

### 5.6 삭제된 랩에 접근할 때

- **DEL-01 (MUST)** 서버는 삭제된 랩을 처음부터 없던 랩과 똑같이 404로 응답한다. 랩 조회, 저장, 게시 상태 변경, Play 기록 저장, 좋아요, 다운로드, 댓글 모두 해당한다. 예외는 알림 목록(T0004-03)뿐이다.
- **DEL-02 (MUST)** 주소를 직접 입력하거나 즐겨찾기로 삭제된 랩의 편집기(M0005)나 Play(M0006)에 들어오면 "This lap doesn't exist or has been deleted." 안내를 띄우고 새 랩 화면(`/app/laps/new`)으로 보낸다.
- **DEL-03 (MUST)** 목록을 띄워 둔 사이 삭제된 랩을 눌러 상세 모달(C0001, C0002)을 열면, 같은 안내를 띄우고 모달을 닫은 뒤 뒤에 있던 목록을 새로고침한다.
- **DEL-04 (MUST)** 랩을 편집하던 중 다른 탭이나 기기에서 그 랩이 삭제된 경우, 저장할 때 404를 받으면 작성 중인 내용을 버리지 않고 "This lap has been deleted. Save as a new lap / Discard"를 묻는다. Save as a new lap을 고르면 현재 내용으로 새 랩을 만든다.
- **DEL-05 (MUST)** 원본 랩이 삭제돼도 그 랩을 다운로드해 만든 복사본은 그대로 남는다.
- **DEL-06 (MUST)** 랩이 삭제돼도 그 랩을 가리키는 알림은 지우지 않는다. 누르면 "This lap has been deleted." 안내를 띄운다(T0004-03).

## 6. 화면 목록과 라우팅

| 화면 ID | 화면명 | 유형 | 경로(제안) |
| --- | --- | --- | --- |
| M0001 | 랜딩 | 페이지 | `/` |
| M0002 | 로그인 | 페이지 | `/signin` |
| M0003 | 회원가입 | 페이지 | `/signup` |
| M0004 | 비밀번호 재설정 | 페이지 | `/reset-password` |
| M0005 | 메인 (랩 편집기) | 페이지 | `/app/laps/new`, `/app/laps/:lapId` |
| M0006 | Play | 페이지(앱 내 전체 화면) | `/app/laps/:lapId/play` |
| M0007 | 커뮤니티 | 페이지 | `/app/community` |
| P0001 | Play 히스토리 | 모달 | M0005 위 |
| P0002 | 전체 보기 | 모달 | 사이드바 |
| T0001 | 프로필 – 내 랩 탭 | 모달(탭) | 사이드바 |
| T0002 | 프로필 – 팔로잉 탭 | 모달(탭) | T0001 |
| T0003 | 프로필 – 팔로워 탭 | 모달(탭) | T0001 |
| T0004 | 프로필 – 알림 탭 | 모달(탭) | T0001, 알림 배지 |
| C0001 | 랩 상세 (비게시) | 모달 | T0001 |
| C0002 | 랩 상세 (게시됨) | 모달 | M0007, T0001, T0004, C0003 |
| C0003 | 타인 프로필 | 모달 | M0007, C0002, T0002–T0004 |
- `/app/**`은 로그인 필요. 로그인하지 않았으면 `/signin`으로 보내고, 로그인 후 원래 경로로 돌아간다.
- 로그인한 사용자가 `/signin`, `/signup`에 오면 `/app/laps/new`(또는 최근 랩)로 보낸다.
- 화면 이동 요약:

```
M0001 ─ Sign in → M0002 ─ Sign in 성공 → M0005
      └ Sign up → M0003           ├ Forgot password? → M0004
                                  └ Create new account → M0003
M0005 ─ Play! → M0006 ─ ← → M0005
      ├ History → P0001
      ├ 사이드바: Username → T0001 / 알림 배지 → T0004 / Community → M0007 / View all → P0002
M0007 ─ 목록 → C0002 / Username → C0003
T0001 ─ 내 랩 → C0001(비게시) 또는 C0002(게시됨)
T0002, T0003 ─ 사용자 → C0003
T0004 ─ 사용자 → C0003 / 랩 → C0002
C0001, C0002 ─ Edit(내 랩) → M0005
C0002 ─ by Username(타인) → C0003
C0003 ─ 게시된 랩 → C0002
```

## 7. 화면별 요구사항 — 계정

### M0001 랜딩 페이지

- **M0001-01 (MUST)** 상단 왼쪽 `Laplap` 로고와 오른쪽 `Home` 메뉴를 누르면 랜딩 페이지로 온다.
- **M0001-02 (MUST)** 상단 메뉴: Home / Features. Features는 랜딩 안의 섹션(부드러운 스크롤)이다. **(변경, FIX-M0001-06)** About 메뉴와 섹션은 없앤다.
- **M0001-03 (MUST)** Features: 1장의 서비스 개요와 핵심 가치(시간 제한 항목, Play 타이머, 히스토리, 커뮤니티 공유, 다양한 용도)를 바탕으로 내용을 채운다. **(변경, FIX-M0001-05)** 랩의 개념과 기능이 드러나도록 랜딩 문구 전체를 짧고 읽기 쉽게 다시 쓴다.
- ~~**M0001-04**~~ **(삭제, FIX-M0001-06·07)** About 섹션과 하단 "A personal web project" 문구는 두지 않는다.
- **M0001-05 (MUST)** 히어로 영역: 설계서의 "Know your time." 콘셉트를 살린 현대적인 디자인. 문구는 자유롭게 바꿔도 된다. 사용 예시(예: 랩이 Play되는 애니메이션 데모)를 보여주면 좋다.
- **M0001-06 (MUST)** 로그인(M0002)과 회원가입(M0003)으로 가는 버튼이 있다. 로그인 상태면 "Open app" 버튼으로 대신하고, **Sign out** 버튼도 함께 둔다(FIX-M0001-08).

### M0002 로그인

- **M0002-01 (MUST)** Username, Password 입력과 Sign in 버튼. Enter로 제출한다. 비밀번호 보기 토글을 둔다.
- **M0002-02 (MUST)** 성공하면 M0005로 이동한다(로그인 전 원래 가려던 경로가 있으면 그곳으로).
- **M0002-03 (MUST)** 실패하면 통합 오류 메시지를 보여준다(SEC-05).
- **M0002-04 (MUST)** `Forgot password?` → M0004, `Create new account` → M0003.

### M0003 회원가입

- **M0003-01 (MUST)** Username, Password, Confirm password 입력과 가입 버튼.
- **M0003-02 (MUST)** 아이디 중복확인 버튼. 중복확인을 통과한 아이디만 가입할 수 있다. 확인 후 아이디를 바꾸면 다시 확인해야 한다. 서버도 가입 시점에 다시 검사한다(동시 가입 대비, DB 유니크 제약).
- **M0003-03 (MUST)** 비밀번호 규칙(5.5)을 입력 중 실시간으로 보여준다(조건별 체크 표시). Password와 Confirm이 다르면 인라인 오류.
- **M0003-04 (MUST)** 보안 코드(Security code)
    - 서비스는 이메일 등 개인정보를 저장하지 않으므로, 비밀번호 재설정은 보안 코드로만 가능하다.
    - 화면에 들어오면 서버가 `XXX-XXXX-XXXXX-XXXXX` 형식(영문 대문자+숫자, 혼동되는 문자 0/O/1/I 제외)의 코드를 만들어 세션에 임시 저장하고 화면에 보여준다.
    - Copy 버튼과 Download(.txt) 버튼을 둔다.
    - **"이 코드는 비밀번호를 재설정하는 유일한 방법이며 다시 볼 수 없으니 안전하게 보관하라"**는 안내를 눈에 띄게 표시한다(영어 문구).
    - "I have saved my security code" 체크박스를 체크해야 가입 버튼이 켜진다.
    - 가입 시 코드는 해시해서 저장한다(SEC-01).
- **M0003-05 (MUST, 결정)** 가입에 성공하면 자동 로그인 후 M0005(`/app/laps/new`)로 이동한다.

### M0004 비밀번호 재설정

- **M0004-01 (MUST)** Username, Security code, 새 Password, Confirm password 입력과 Reset 버튼. '변경'이 아니라 '재설정'이다(기존 비밀번호를 묻지 않는다). **(변경, FIX-M0004-01)** Security code 칸에는 코드 형식(M0003-04)에 맞는 문자만 들어가고, 대문자 변환과 `-` 삽입은 자동이다. 서버도 형식을 검사한다.
- **M0004-02 (MUST)** 아이디와 보안 코드가 맞으면 비밀번호를 바꾸고, 해당 사용자의 기존 세션을 모두 끊은 뒤 M0002로 이동해 성공 토스트를 띄운다.
- **M0004-03 (MUST)** 실패하면 통합 오류 메시지. 실패 횟수 제한(SEC-04).
- **M0004-04 (MUST)** 보안 코드를 잃어버린 사용자를 위해 "Lost your security code? Contact [leeinsungdev@gmail.com](mailto:leeinsungdev@gmail.com)" 안내를 표시한다. 이메일 주소는 나중에 바꿀 수 있게 설정값으로 둔다.
- **M0004-05 (결정)** 재설정 후에도 보안 코드는 그대로 유지한다.

## 8. 화면별 요구사항 — 랩 편집·실행

### 8.1 공통 레이아웃: 사이드바 (M0005, M0007과 그 위의 모달)

- **SB-01 (MUST)** 왼쪽 위: 프로필 이미지(없으면 아이디 첫 글자 아바타) + Username. 누르면 T0001을 연다. **(변경, FIX2-05)** 누르면 그 자리에 작은 메뉴가 뜬다: 1) My profile(T0001) 2) Sign out.
- **SB-02 (MUST)** Username 오른쪽에 읽지 않은 알림 수 배지(99개 초과 시 `99+`). 실시간으로 늘어난다(SSE, 12장). 누르면 T0004(알림 탭)를 연다.
- **SB-03 (MUST)** 메뉴: `+ New lap`, `Community`(→ M0007). 설계서의 '검색' 메뉴는 **없앤다**(검색은 View all에 있음).
- **SB-04 (MUST)** 랩 목록: 최근 7일 안에 만든 내 랩을 로컬 날짜별로 묶어 최신순으로 보여준다(예: `Nov 29`). 현재 열린 랩은 강조한다. 랩을 누르면 M0005에서 그 랩을 연다.
- **SB-05 (MUST)** 랩에 마우스를 올리면 `…` 버튼이 나오고, 누르면 Delete 메뉴가 있다. 삭제 전 확인 대화상자를 띄운다. 지금 열린 랩을 지우면 `/app/laps/new`로 이동한다.
- **SB-06 (MUST)** 하단 `View all` → P0002.
- **SB-07 (MUST)** 사이드바는 열고 닫을 수 있다(애니메이션, 상태는 localStorage에 기억). 모바일에서는 드로어. **(추가, FIX-M0005-03)** 데스크톱에서는 오른쪽 가장자리를 끌어 너비를 바꾼다(248–440px, 작업 영역은 최소 600px 유지, localStorage에 기억).
- **SB-08 (MUST)** 로그아웃 메뉴를 둔다(프로필 영역의 드롭다운 또는 T0001 안). **(변경, FIX-M0005-04)** `⋯` 메뉴 대신 사이드바 아래에 "Sign out" 버튼을 글자와 함께 항상 보이게 둔다. **(변경, FIX2-05)** 사이드바 아래 Sign out 칸은 없앤다. Sign out은 SB-01의 프로필 메뉴 두 번째 항목이다(아이콘은 그대로).

### 8.2 M0005 메인 페이지 (랩 편집기) — 서비스의 핵심

**상단 툴바**

- **M0005-01 (MUST)** 제목 입력란(placeholder `Make your own laps`). 별도 "Make your own laps." 문구는 두지 않는다(FIX-M0005-06).
- **M0005-02 (MUST)** `+ New lap`을 누르면 제목과 항목이 빈 새 랩 화면이 열린다. 빈 상태 안내("Add an item with + or import from Excel")를 보여준다. 새 랩은 Save 전까지 서버에 만들지 않는다.
- **M0005-03 (MUST)** Save: 항목이 없어도 저장할 수 있다. 제목이 비어 있으면 `New Lap`으로 저장한다. 단축키 `Ctrl/Cmd + S`(브라우저 기본 동작 막기).
- **M0005-04 (MUST)** Play!: 항목이 하나 이상 있어야 켜진다(없으면 비활성화 + 이유 툴팁). 저장하지 않은 변경이 있으면 "Save and play / Cancel" 확인을 띄운다.
- **M0005-05 (MUST)** 공개 상태 버튼: `Private` ↔ `Published`를 바꾼다.
    - Published로 바꿀 때 확인 대화상자를 띄운다("This lap will be shown in the Community and your followers will be notified.").
    - 상태 변경은 즉시 서버에 반영한다. 저장되지 않은 새 랩이거나 저장 안 된 변경이 있으면 먼저 저장을 요구한다.
    - Private으로 되돌리면 커뮤니티와 타인 접근에서 빠진다. 좋아요·댓글·다운로드 기록은 지우지 않고 다시 게시하면 그대로 보인다.
    - **(변경, FIX-M0005-09)** 게시된 랩을 수정·저장해도 타인이 보는 게시본은 바뀌지 않는다. 편집기의 "Update published"(재게시)를 눌러야 저장된 내용이 게시본에 반영된다. 재게시해도 좋아요·댓글·다운로드 수는 유지된다. 반영되지 않은 저장 내용이 있으면 편집기에 표시한다.
- **M0005-06 (MUST)** History → P0001. 저장된 적 없는 새 랩에서는 비활성화.
- **M0005-07 (MUST)** `+` 버튼: 새 항목 추가. 선택된 항목이 있으면 그 바로 뒤(같은 depth), 없으면 맨 끝에 추가한다. 번호는 자동으로 매긴다.
- **M0005-08 (MUST)** Excel 가져오기
    - `.xlsx`/`.csv`를 브라우저에서 파싱해 편집기에 항목으로 넣는다(아직 저장 전 상태).
    - 헤더: `number`, `content`, `time`, `background_color`, `text_color`. 색상 두 열은 선택 사항.
    - `number`로 계층을 표현한다(`1`, `2`, `2-1`, `2-2`). `time`은 `HH:MM:SS`. 색상은 `#RRGGBB`.
    - 기존 항목이 있으면 "Append / Replace / Cancel"을 묻는다.
    - 형식이 틀리면 가져오지 않고 틀린 행 번호와 이유를 목록으로 보여준다(depth 3 이상, 시간 형식 오류, 부모 번호 없음 등).
- **M0005-09 (MUST)** `?` 버튼: 마우스를 올리면 Excel 형식 설명과 양식 파일(.xlsx) 다운로드 링크를 보여준다. 단축키 목록도 함께 보여준다. **(변경, FIX-M0005-13)** 도움말은 두 개로 나눈다: Import from Excel 옆의 `?`(Excel 형식·양식 다운로드)와 단축키 표시(키보드 아이콘). 둘 다 잘리지 않게 한다. Import from Excel과 두 도움말은 스크롤을 따라오지 않고, Add item만 고정 바에 남는다(FIX-M0005-12).

**항목 카드**

- **M0005-10 (MUST)** 항목은 번호, Content, Time, Background Color, Text Color로 구성된다. Content는 여러 줄 입력(높이 자동 조절). 예: "Deploy the feature", "1-minute self introduction".
- **M0005-11 (MUST)** 번호는 순서와 계층으로 자동 계산한다(`1.`, `2.`, `3.`, `3-1.`, `3-2.`). 순서·계층이 바뀌면 즉시 다시 매긴다.
- **M0005-12 (MUST)** 하위 항목은 최대 depth 2(예: `3-1`). 하위 항목 아래에 다시 하위 항목을 둔 수 없다. 하위 항목은 들여쓰기로 보여준다. 어떤 조작(드래그, 붙여넣기, Tab, Excel 가져오기)으로도 depth 2를 넘을 수 없다. 하위 항목이 있는 항목은 다른 항목의 하위로 넣을 수 없다.
- **M0005-13 (MUST)** Time 입력: `HH:MM:SS`, 범위 `00:00:00`–`99:59:59`. 잘못된 값은 저장을 막고 인라인 오류를 표시한다.
- **M0005-14 (MUST)** Background Color / Text Color: 색상 선택기(프리셋 팔레트 + 자유 색상). 편집기 카드와 Play 화면에 적용된다. 글자와 배경의 대비가 너무 낮으면 경고를 보여주면 좋다(SHOULD).

**선택·이동·편집 (노션과 같은 조작감, 매우 부드러워야 함)**

- **M0005-15 (MUST)** 카드의 입력란 밖을 클릭하면 선택되고 하늘색으로 표시된다. `Shift+클릭` 범위 선택, `Ctrl/Cmd+클릭` 개별 추가 선택, `Esc`로 선택 해제. 마우스 드래그 박스 선택은 SHOULD.
- **M0005-16 (MUST)** 드래그 앤 드롭
    - 핸들을 잡고 끌어 순서를 바꾼다. **(변경, FIX-M0005-14)** 마우스·펜으로는 입력부와 버튼을 뺀 카드의 어느 곳이든 잡고 끌 수 있다(터치에서는 핸들만). 가로 위치로 depth를 정한다(오른쪽으로 끌면 앞 항목의 하위로 들어감).
    - 끌 때 놓일 위치와 depth를 보여주는 표시선을 그린다. depth 제한을 넘는 위치는 놓을 수 없게 표시한다.
    - 하위 항목은 부모와 함께 움직인다.
    - 끄는 중 화면 위·아래 가장자리에 가면 자동 스크롤한다.
    - 이동 애니메이션(FLIP)을 쓰고 60fps를 목표로 한다. 항목 100개(최대치)에서도 끊기지 않아야 한다.
- **M0005-17 (MUST)** 복사·붙여넣기: 선택한 항목을 `Ctrl/Cmd+C` → `Ctrl/Cmd+V`. 하위 항목도 함께 복사된다. 붙여넣기 위치는 선택된 항목 뒤(없으면 맨 끝). **(추가, FIX-M0005-15)** 카드 사이 틈을 가리키면 나오는 "Paste here"·"+ Add"로 그 자리에 붙여넣거나 새 항목을 넣을 수 있다. 번호는 자동 증가. 다른 랩으로 이동해서도 붙여넣을 수 있다(앱 내부 클립보드).
- **M0005-18 (MUST)** 삭제: 항목을 선택한 상태에서 `Backspace` 또는 `Delete`. 입력란에 커서가 있을 때는 글자 삭제로만 동작한다.
    - 삭제한 항목의 하위 항목은 지우지 않고 **한 단계씩 올라가** 삭제된 항목의 자리를 차지한다(예: `3`을 지우면 `3-1`, `3-2`가 `3`, `4`가 된다).
- **M0005-19 (SHOULD)** `Tab` / `Shift+Tab`으로 들여쓰기·내어쓰기, 방향키로 선택 이동, `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` 실행 취소·다시 실행.
- **M0005-20 (MUST)** 항목 트리 조작(추가·이동·depth 변경·복사·삭제·번호 계산)은 UI와 분리된 순수 함수 모듈로 만들고 단위 테스트한다.

**저장 정책**

- **M0005-21 (MUST)** 서버 자동 저장은 하지 않는다. 저장하지 않은 변경이 있으면 다른 화면으로 이동할 수 없고, "Save / Discard / Cancel" 대화상자를 띄운다(라우터 가드). 새로고침·탭 닫기는 `beforeunload`로 막는다.
- **M0005-22 (MUST, 결정)** 서버 부담 없는 자동 백업: 편집 중인 내용을 몇 초마다 localStorage에 임시 저장한다. 비정상 종료 후 다시 열면 "Restore unsaved changes?"를 묻는다. 저장하면 임시본을 지운다.
- **M0005-23 (MUST)** 저장은 랩 전체(제목 + 항목 트리 + `version`)를 한 번에 보낸다. 항목은 클라이언트가 만든 고유 키(UUID)를 가지며, 서버는 키 기준으로 추가·수정하고 빠진 항목은 soft delete한다. 변경되지 않은 항목은 건드리지 않는다.
- **M0005-24 (MUST)** 화면에 저장 상태를 표시한다(`Saved` / `Unsaved changes`).

### 8.3 M0006 Play 페이지

- **M0006-01 (MUST)** 브라우저 전체 화면(Fullscreen API)이 아니다. 웹사이트 안에서 사이드바를 가리고 화면 전체를 덮는 레이아웃이다.
- **M0006-02 (MUST)** 시작 전 3초 카운트다운(3 → 2 → 1) 애니메이션을 보여준다.
- **M0006-03 (MUST)** 화면은 위에서 아래로 항목 번호, Content, 타이머 순이다. 항목의 배경색·글자색을 적용한다. 진행 상황(예: 3 / 7)을 보여준다.
- **M0006-04 (MUST)** 실행 순서는 트리의 전위 순회(1, 2, 3, 3-1, 4…)다. 하위 항목이 있는 부모 항목도 자기 Time을 가진 하나의 항목으로 실행한다.
- **M0006-05 (MUST, 결정)** 타이머는 자동으로 흐르며, 남은 시간을 카운트다운으로 보여준다.
    - 남은 시간이 0이 되면 `00:00:00`을 약 1초 보여준 뒤 **자동으로 다음 항목으로 넘어간다.** 이 1초 동안 ✓/✕를 누르면 그 결과로 기록하고 바로 넘어간다. 이 1초는 실제 시간에 더하지 않는다. 그때까지 ✓/✕를 누르지 않았으면 결과는 빈 값으로 남고, 실제 시간은 제한 시간과 같게 기록한다. 빈 결과는 Finish 화면에서 ✓/✕로 고칠 수 있다(M0006-11).
    - 마지막 항목의 시간이 끝나면 Finish 화면으로 넘어간다.
    - 자동으로 넘어갈 때 짧은 시각적 전환 효과를 줘서 항목이 바뀐 걸 알 수 있게 한다(M0006-13, 소리 없음).
    - Time이 `00:00:00`인 항목은 제한 없는 항목으로 보고, 자동으로 넘어가지 않고 카운트업한다. ✓/✕나 다음 버튼으로만 넘어간다.
- **M0006-06 (MUST)** 타이머는 시작 시각 기준으로 계산한다(`setInterval` 누적 방식 금지). 탭이 비활성화돼도 오차가 1초를 넘지 않는다.
- **M0006-07 (MUST)** 재생/일시정지 버튼은 하나다. 재생 중이면 Pause 아이콘, 일시정지 중이면 Play 아이콘. `Space` 키로도 토글한다.
- **M0006-08 (MUST)** 이전/다음 버튼은 시간 건너뛰기가 아니라 **이전 항목 / 다음 항목** 이동이다.
    - 다음으로 넘기면 그 항목은 결과 없음(빈 칸)으로 남고, 그때까지의 시간이 기록된다.
    - 이전 항목으로 돌아가면 그 항목을 **처음부터 다시** 잰다. 타이머는 제한 시간 전체에서 다시 시작한다.
        - 이전에 고른 결과(✓/✕)는 **유지**한다. 다시 누르면 바뀐다. 그대로 시간이 끝나 자동으로 넘어가도 결과는 지워지지 않는다.
        - 시간은 새로 재고, 기록에는 마지막으로 재 시간이 남는다.
- **M0006-09 (MUST)** ✓ 또는 ✕를 누르면 현재 항목의 결과와 시간을 기록하고 다음 항목으로 넘어간다.
- **M0006-10 (MUST)** 오른쪽 위 ← 버튼: 중간에 끝낸다. 확인 대화상자 후 그때까지의 결과를 히스토리에 `ENDED_EARLY`로 저장하고 M0005로 돌아간다. 실행하지 않은 항목은 시간·결과 모두 빈 값. **(변경, FIX2-09)** 저장 후 바로 M0005로 가지 않고, FINISHED처럼 "Ended early" 결과 화면을 사용자가 Back으로 나갈 때까지 보여 준다. 도달하지 않은 항목은 흐리게 보이고 ✓·✕를 누를 수 없다.
- **M0006-11 (MUST)** 모든 항목을 마치면 Finish 화면을 보여준다.
    - 모든 항목의 번호, Content, 실제 시간(계획 시간과 함께, 예: `00:09:58 / 00:10:00`), ✓/✕를 목록으로 보여준다. 시간이 다 돼서 자동으로 넘어간 항목은 표시(예: ⏱ 아이콘)해서 구분한다.
    - 부모·자식 관계를 들여쓰기로 보여준다.
    - 결과(✓/✕)는 여기서 바꿀 수 있다. 같은 표시를 다시 누르면 빈 값이 된다. 시간은 바꿀 수 없다.
    - Content가 길어 줄이 늘어나면 ✓/✕와 시간은 그 행의 맨 아래 줄에 맞춘다.
    - 항목이 많으면 스크롤한다.
    - ← 버튼을 누르면 결과를 저장하고 M0005로 돌아간다.
- **M0006-12 (MUST)** 데이터 유실 방지: Finish 화면에 들어오는 순간 히스토리를 `FINISHED`로 먼저 저장하고, Finish 화면에서 결과를 바꾸면 나갈 때 수정 내용을 반영한다.
- **M0006-13 (SHOULD)** 제한 시간이 끝나 자동으로 넘어갈 때 시각 효과(화면 전환 애니메이션 등)를 준다. 남은 시간이 몇 초 안 남았을 때 타이머 색을 바꿔 미리 알려주면 좋다. **소리는 넣지 않는다.**

### 8.4 P0001 Play 히스토리 모달

- **P0001-01 (MUST)** 제목 `History of "랩 제목"`. 해당 랩의 Play 기록을 실행 일시 최신순으로 보여준다(로컬 시간대).
- **P0001-02 (MUST)** 각 기록에 상태(`Finished` / `Ended early`)와 요약(예: ✓ 5 · ✕ 2 · – 1)을 보여준다.
- **P0001-03 (MUST)** 기록을 누르면 아코디언으로 펼쳐 항목별 번호·Content·실제 시간·✓/✕를 보여준다(실제 기록 데이터).
- **P0001-04 (MUST)** 히스토리는 실행 당시 스냅샷이다. 이후 랩을 수정해도 바뀌지 않는다.
- **P0001-05 (MUST)** 기록마다 삭제 버튼(확인 대화상자 후 soft delete).
- **P0001-06 (MUST)** 기록이 없으면 빈 상태 안내. 많으면 무한 스크롤.

### 8.5 P0002 전체 보기 모달

- **P0002-01 (MUST)** 내 랩 전체를 날짜(생성일, 로컬)별로 묶어 최신순으로 보여준다. 무한 스크롤.
- **P0002-02 (MUST)** 검색 조건: 제목(부분 일치), 생성일 기간(시작–끝), 상태(`All` / `Private` / `Published`). 정렬은 날짜순만.
- **P0002-03 (MUST)** 랩을 누르면 모달을 닫고 M0005에서 그 랩을 연다.

## 9. 화면별 요구사항 — 커뮤니티·소셜

### 9.1 M0007 커뮤니티 페이지

- **M0007-01 (MUST)** `PUBLISHED` 상태인 랩만 보여준다.
- **M0007-02 (MUST)** 검색 조건: 제목(부분 일치), 게시자(아이디), 게시일 기간(시작–끝), 정렬 기준. **Search 버튼**을 추가한다(Enter로도 검색). **(변경, FIX-M0007-04)** 게시자도 아이디 일부로 찾는다(부분 일치). **(추가, FIX-M0007-01)** Reset 버튼은 처음 들어왔을 때 상태(조건 없음, Latest)로 되돌린다. **(변경, FIX-M0007-03)** 날짜는 브라우저 언어와 상관없이 `YYYY-MM-DD`로 입력·표시한다. **(변경, FIX2-13)** 달력 버튼은 브라우저 달력 대신 앱의 영어 달력을 연다(P0002도 같다).
- **M0007-03 (MUST)** 정렬 기준: 최신 게시순(기본), 좋아요순, 댓글순, 다운로드순. 같은 값이면 최신순.
- **M0007-04 (MUST)** 페이지네이션이 아니라 무한 스크롤(한 번에 20개, 커서 기반).
- **M0007-05 (MUST)** 목록 행: 게시 일시, 랩 제목, `by` 프로필 이미지 + Username, 댓글 수, 좋아요 수, 다운로드 수(아이콘과 함께).
- **M0007-06 (MUST)** Username(아바타 포함)을 누르면 C0003, 나머지 영역을 누르면 C0002.
- **M0007-07 (MUST)** 결과가 없으면 빈 상태 안내.

### 9.2 C0001 랩 상세 (비게시) — 내 랩 전용

- **C0001-01 (MUST, 결정)** 공개(PUBLIC) 상태를 없앴으므로, C0001은 **내 비공개 랩**을 T0001에서 열 때 쓰는 읽기 전용 상세다. 본인만 볼 수 있다.
- **C0001-02 (MUST)** 제목, `Private` 배지, by Username, 항목 목록(번호·Content·Time, 들여쓰기)을 보여준다. 목록이 길면 스크롤.
- **C0001-03 (MUST)** Edit 버튼 → M0005에서 그 랩을 연다(설계서의 "M0004로 이동"은 오기). **(변경, FIX-C0001-01)** C0001은 C0002와 다른 컴포넌트이며, Edit 버튼은 배지·by Username과 같은 줄 오른쪽에 둔다.

### 9.3 C0002 랩 상세 (게시됨)

- **C0002-01 (MUST)** 제목, `Published` 배지, by 프로필 이미지 + Username, 댓글·좋아요·다운로드 수, 항목 목록, 댓글 영역. 데스크톱은 항목과 댓글을 좌우 2단, 모바일은 탭 전환으로 보여준다.
- **C0002-02 (MUST)** 내 랩일 때(Case 1): Edit 버튼 → M0005. 좋아요·다운로드는 할 수 없다(버튼 비활성화, 서버도 거부). 댓글은 달 수 있다. by Username은 눌러도 이동하지 않는다.
- **C0002-03 (MUST)** 타인 랩일 때(Case 2): Edit 버튼 없음. by Username을 누르면 C0003. 좋아요와 다운로드 가능.
- **C0002-04 (MUST)** 좋아요: 누르면 +1, 다시 누르면 취소(사용자당 1회). 낙관적 UI로 즉시 반영하고 실패하면 되돌린다.
- **C0002-05 (MUST)** 다운로드 = 내 랩으로 복사
    - 제목·항목·색상을 복사해 내 `PRIVATE` 랩을 새로 만든다. 원본 랩 ID를 기록한다.
    - 다운로드 수는 사용자당 **처음 1회만** 늘어난다.
    - 복사본은 원본이 바뀌어도 자동으로 바뀌지 않는다(사용자가 직접 고칠 수 있도록).
    - 마지막 다운로드 이후 원본의 **게시본** 내용(제목·항목)이 재게시로 바뀌었으면(FIX-M0005-09) 버튼이 "Download again (updated)"로 바뀌고, 누르면 **새 복사본**을 하나 더 만든다. 이때 다운로드 수는 늘지 않는다.
    - 원본 내용이 바뀌지 않았고 내 복사본이 남아 있으면 버튼은 `Downloaded`(비활성)로 보인다.
    - **내 복사본을 지운 경우:** 살아 있는 복사본이 하나도 없으면 버튼은 다시 `Download`로 켜지고, 누르면 새 복사본을 만든다. 이미 한 번 다운로드한 사용자이므로 다운로드 수는 늘지 않는다.
    - 버튼 상태 판단 순서: ① 살아 있는 복사본이 없음 → `Download` ② 복사본이 있고 그 뒤 원본이 바뀜 → `Download again (updated)` ③ 그 외 → `Downloaded`(비활성).
    - 다운로드 기록(`lap_downloads`)은 내가 복사본을 지워도 남긴다. "처음 1회만 카운트"를 판단하는 근거이기 때문이다. 이 기록이 없으면 다운로드→삭제를 반복해 다운로드 수를 부풀릴 수 있다.
    - 복사 후 "Saved to your laps" 토스트와 바로 열기 링크를 보여준다.
- **C0002-06 (MUST)** 댓글
    - 입력란과 Post 버튼으로 댓글을 단다. **(변경, FIX-C0002-03)** 입력란에 placeholder를 두지 않는다. **(변경, FIX-C0002-02)** 브라우저 기본 크기 조절 표시 대신 디자인에 맞춘 grip으로 높이를 조절한다(수정 입력란도 같다).
    - **(변경, FIX-C0002-04)** Reply를 누르면 위쪽 입력란으로 이동하지 않고, 그 댓글 바로 아래에 답글 입력란이 열린다("Replying to @username", Reply / Cancel). 한 번에 하나만 열린다.
    - 구조는 2단계: 댓글과 그 답글. 답글에 다시 답하면 같은 댓글 아래에 답글로 달리고, 앞에 `@username` 멘션이 자동으로 붙는다. 더 깊어지지 않는다.
    - 댓글은 최신순이며, 페이지 번호 없이 **무한 스크롤**로 불러온다. 댓글 영역을 끝까지 내리면 다음 10개를 이어서 불러온다(커서 기반).
    - 답글은 각 댓글 아래에 오래된 순으로 보여준다. 답글이 많으면(예: 3개 초과) 처음에는 일부만 보이고 "View N more replies"를 누르면 펼친다.
    - 내가 댓글을 달면 목록을 다시 불러오지 않고 맨 위에 바로 추가한다.
    - 각 댓글: 프로필 이미지, Username(누르면 C0003, 본인 제외), 작성 시각, 내용.
    - 본인 댓글만 Edit / Delete할 수 있다. 수정하면 `(edited)`와 수정 시각을 표시한다. 삭제는 확인 대화상자 후 soft delete(답글도 함께 삭제, DB-02).
- **C0002-07 (MUST, 결정)** 다운로드한 랩의 게시와 출처 표시
    - 다운로드한 복사본은 일반 랩과 똑같이 고치고 게시할 수 있다. 내용이 원본과 같아도 게시를 막지 않는다.
    - 복사본(`source_lap_id`가 있는 랩)은 상세 화면(C0001, C0002)의 by Username 옆에 출처를 표시한다. 예: `Based on "11/29 업무" by @alice`
        - 원본 제목을 누르면 원본의 C0002, `@alice`를 누르면 C0003을 연다.
        - 원본이 삭제됐거나 비공개로 바뀌었으면 링크 없이 `Based on a lap that's no longer available`만 표시한다.
        - 복사본을 다시 다운로드한 경우(복사본의 복사본)는 바로 위 원본 하나만 표시한다.
    - 복사본의 좋아요·댓글·다운로드 수는 원본과 따로 센다.
    - **(추가, FIX-C0002-01)** 편집기(M0005)에서도 다운로드한 랩의 출처를 같은 규칙으로 보여준다.
    - 원작자에게 보내는 알림은 지금은 만들지 않는다(나중에 추가 가능).

### 9.4 T0001–T0004 프로필 모달 (공통)

- **T-01 (MUST)** 상단: 프로필 이미지, Username, `Following N | Followers N`. 숫자를 누르면 해당 탭으로 바꾼다.
- **T-02 (MUST)** 프로필 이미지 변경(edit)
    - 이미지를 고르면 크롭 편집기가 열린다. 마우스(터치) 드래그로 위치를 옮기고, 휠·슬라이더로 확대·축소해 원형 영역을 정한다.
    - 브라우저에서 512×512로 잘라 압축(WebP 또는 JPEG)한 뒤 업로드한다. 서버는 1MB 초과를 거부하고, 다시 인코딩해 파일 저장소(운영: Object Storage, 로컬: `temp_file`, INF-08)에 무작위 키로 저장한다. 이전 이미지는 삭제 처리한다.
- **T-03 (MUST)** 탭: My laps / Following / Followers / Notifications. 탭 전환 애니메이션.

### 9.5 T0001 내 랩 탭

- **T0001-01 (MUST)** 내 랩 전체(비공개 포함)를 상태 배지와 함께 보여준다. 무한 스크롤.
- **T0001-02 (MUST, 결정)** 정렬: 최신순(기본), 오래된순, 상태순(Published 먼저). 좋아요·댓글·다운로드 수는 게시된 랩만 함께 표시한다.
- **T0001-03 (MUST)** 비공개 랩을 누르면 C0001, 게시된 랩을 누르면 C0002.

### 9.6 T0002 팔로잉 탭

- **T0002-01 (MUST)** 내가 팔로우하는 사용자 목록(프로필 이미지 + Username). 무한 스크롤.
- **T0002-02 (MUST)** 행이나 Username을 누르면 C0003.
- **T0002-03 (SHOULD)** 행 오른쪽에 Unfollow 버튼.

### 9.7 T0003 팔로워 탭

- **T0003-01 (MUST)** 나를 팔로우하는 사용자 목록. 무한 스크롤.
- **T0003-02 (MUST)** 각 행 오른쪽에 맞팔로우 버튼: 아직 팔로우하지 않았으면 `Follow back`, 이미 팔로우 중이면 `Following`(누르면 언팔로우 확인).
- **T0003-03 (MUST)** 행이나 Username을 누르면 C0003.

### 9.8 T0004 알림 탭

- **T0004-01 (MUST)** 실제 알림을 최신순으로 보여준다. 무한 스크롤. 읽지 않은 알림은 강조한다.
- **T0004-02 (MUST)** 알림 종류(결정)

| 타입 | 발생 조건 | 문구 예 |
| --- | --- | --- |
| `FOLLOWEE_PUBLISHED` | 내가 팔로우한 사람이 랩을 게시 | `@alice published @Interview prep.` |
| `FOLLOWEE_UPDATED` | 내가 팔로우한 사람이 게시된 랩의 수정 내용을 재게시(FIX-M0005-09) | `@alice updated @Interview prep.` |
| `LAP_COMMENTED` | 내 랩에 댓글 또는 답글이 달림 | `@bob commented on your lap @Nov 29 tasks.` (댓글 미리보기 포함) |
| `COMMENT_REPLIED` | 내 댓글에 답글이 달리거나 댓글에서 나를 멘션함 | `@bob replied to your comment on @Nov 29 tasks.` (미리보기 포함) |
| `LAP_LIKED` | 내 랩에 좋아요 | `@carol liked your lap @Nov 29 tasks.` |
| `NEW_FOLLOWER` | 누군가 나를 팔로우 | `@dave started following you.` |
- **T0004-03 (MUST)** 알림 규칙
    - 자기 행동으로는 알림을 만들지 않는다.
    - 중복 방지: `LAP_LIKED`와 `NEW_FOLLOWER`는 같은 사용자·대상 조합당 한 번만 만든다(취소 후 다시 해도 새로 만들지 않음). `FOLLOWEE_UPDATED`는 같은 랩에 대해 1시간에 한 번만 만든다.
    - 랩이 삭제돼도 알림은 지우지 않고 목록에 그대로 둔다. 누르면 "This lap has been deleted." 안내를 띄운다(화면 이동 없음). 알림은 그때 읽음 처리한다.
    - 비공개로 바뀐 랩을 가리키는 알림도 남기고, 누르면 "This lap is no longer available." 안내를 띄운다.
    - 삭제된 댓글을 가리키는 알림은 남기되, 댓글 미리보기 자리에 "This comment has been deleted."를 보여준다.
    - 알림 목록 API는 알림마다 대상 랩의 상태(`AVAILABLE` / `DELETED` / `UNAVAILABLE`)를 함께 내려주고, 화면은 이 값으로 안내 문구를 고른다. 랩 내용 자체는 내려주지 않는다.
    - 랩 삭제는 알림을 만들지 않는다.
- **T0004-04 (MUST)** `@username`을 누르면 C0003, `@랩 제목`을 누르면 C0002.
- **T0004-05 (MUST, 결정)** 알림 탭을 열면 읽지 않은 알림을 **자동으로 전부 읽음 처리**하고 사이드바 배지를 없앤다. "Mark all as read" 같은 버튼은 두지 않는다.
    - 이번에 새로 본 알림은 알림 탭을 나갈 때까지 강조 표시를 유지해서, 무엇이 새 알림이었는지 알 수 있게 한다.
    - 알림 탭을 보고 있는 동안 실시간으로 들어온 알림은 목록 맨 위에 추가하고 바로 읽음 처리한다(배지는 올라가지 않음).

### 9.9 C0003 타인 프로필

- **C0003-01 (MUST)** 프로필 이미지, Username, `Following N | Followers N`.
- **C0003-02 (MUST)** Follow 버튼. 이미 팔로우 중이면 `Unfollow`로 보인다. 누르면 숫자까지 즉시 반영한다. 자기 자신은 팔로우할 수 없다.
- **C0003-03 (MUST)** 그 사용자의 게시된 랩 목록(날짜별, 최신순, 무한 스크롤). 누르면 C0002.
- **C0003-04 (MUST)** 내 Username을 눌러 C0003이 열리는 경우는 T0001을 대신 연다.

## 10. 데이터 모델 (초안)

모든 테이블에 `created_at`, `updated_at`, `deleted_at`이 있다(아래 표에서는 생략). PK는 `BIGINT AUTO_INCREMENT`.

| 테이블 | 주요 컬럼 | 제약·비고 |
| --- | --- | --- |
| `users` | id, username, password_hash, security_code_hash, profile_image_key | username 활성 행 기준 유니크. 이메일 없음 |
| `laps` | id, user_id, title, visibility(`PRIVATE`/`PUBLISHED`), published_at, content_updated_at, like_count, comment_count, download_count, source_lap_id, version | content_updated_at = 제목·항목이 바뀐 시각(카운터 변경과 구분). source_lap_id = 다운로드 원본 |
| `lap_items` | id, lap_id, item_key(UUID), parent_item_key, sort_order, depth(1–2), content, duration_sec, bg_color, text_color | (lap_id, item_key) 유니크 |
| `play_histories` | id, lap_id, user_id, status(`FINISHED`/`ENDED_EARLY`), started_at, ended_at |  |
| `play_history_items` | id, history_id, label(예: `3-1`), depth, sort_order, content, planned_sec, actual_sec(NULL 가능), result(`DONE`/`FAILED`/NULL) | 실행 당시 스냅샷 |
| `comments` | id, lap_id, user_id, parent_id, mentioned_user_id, content, edited_at | parent_id가 있으면 답글(2단계까지) |
| `lap_likes` | id, lap_id, user_id | (lap_id, user_id) 유니크, 재활성화 방식 |
| `lap_downloads` | id, source_lap_id, user_id, copied_lap_id, downloaded_at | 처음 다운로드 여부와 "원본 수정됨" 판단에 사용 |
| `follows` | id, follower_id, followee_id | (follower_id, followee_id) 유니크, 재활성화 방식 |
| `notifications` | id, recipient_id, type, actor_id, lap_id, comment_id, is_read | (recipient_id, id) 인덱스 |

## 11. API 가이드 (제안)

REST + JSON, 기본 경로 `/api`. 오류 응답은 공통 형식 `{ "code": "LAP_VERSION_CONFLICT", "message": "..." }`. 목록은 모두 커서 기반(`?cursor=...&size=20`)으로 응답한다. 세부 형태는 Claude Code가 정하고 `docs/API.md`에 정리한다.

```jsx
# 인증
GET    /api/auth/security-code          # 회원가입용 보안 코드 발급(세션 임시 저장)
GET    /api/auth/username-availability?username=
POST   /api/auth/signup
POST   /api/auth/signin
POST   /api/auth/signout
POST   /api/auth/password-reset
GET    /api/auth/me

# 랩
GET    /api/laps/recent?from=&to=        # 사이드바(최근 7일)
GET    /api/laps?title=&from=&to=&visibility=&sort=&cursor=   # 전체 보기, 내 랩 탭
POST   /api/laps
GET    /api/laps/{id}
PUT    /api/laps/{id}                    # 제목 + 항목 트리 + version 전체 저장
PATCH  /api/laps/{id}/visibility
DELETE /api/laps/{id}

# Play 히스토리
POST   /api/laps/{id}/plays
PATCH  /api/plays/{playId}               # Finish 화면에서 결과 수정
GET    /api/laps/{id}/plays?cursor=
DELETE /api/plays/{playId}

# 커뮤니티·반응
GET    /api/community/laps?title=&publisher=&from=&to=&sort=&cursor=
PUT    /api/laps/{id}/like  |  DELETE /api/laps/{id}/like
POST   /api/laps/{id}/download
GET    /api/laps/{id}/comments?cursor=
POST   /api/laps/{id}/comments
PATCH  /api/comments/{commentId}
DELETE /api/comments/{commentId}

# 사용자·팔로우
GET    /api/users/{username}
GET    /api/users/{username}/laps?cursor=
PUT    /api/users/{username}/follow  |  DELETE /api/users/{username}/follow
GET    /api/me/following?cursor=
GET    /api/me/followers?cursor=
PUT    /api/me/profile-image

# 알림
GET    /api/notifications?cursor=
GET    /api/notifications/unread-count
POST   /api/notifications/read           # 전부 읽음 처리(알림 탭을 열 때)
GET    /api/notifications/stream         # SSE
```

## 12. 실시간 알림 설계

- **RT-01 (MUST)** 알림은 원인 작업과 같은 트랜잭션에서 DB에 저장하고, 커밋 후 Redis 채널(예: `notify:{userId}`)로 발행한다.
- **RT-02 (MUST)** 모든 앱 인스턴스는 Redis를 구독하고, 해당 사용자의 SSE 연결로 이벤트(`unread-count`, `notification`)를 보낸다. 파드가 여러 개여도 동작해야 한다.
- **RT-03 (MUST)** SSE는 25초마다 heartbeat를 보낸다. 클라이언트는 끊기면 자동 재연결하고, 재연결 후 읽지 않은 수를 다시 조회한다.
- **RT-04 (MUST)** Ingress(Traefik)에서 SSE 응답이 버퍼링되거나 타임아웃으로 끊기지 않게 설정한다.
- **RT-05 (SHOULD)** 팔로워가 많은 사용자의 게시 알림은 비동기로 나눠 만든다.

## 13. 인프라·배포

- **INF-01 (MUST)** 저장소: `https://github.com/vm701/Laplap.git`. 모노레포 구조 제안:

```jsx
Laplap/
├── backend/            # Spring Boot (Gradle)
├── frontend/           # Vue 3 + Vite
├── deploy/
│   ├── bootstrap/      # VM 초기 세팅 스크립트·절차 (INF-12, 여러 번 실행해도 안전하게)
│   ├── cluster/        # 클러스터 공용 설정: cert-manager 발급기(ClusterIssuer) 등
│   └── k8s/            # laplap 네임스페이스 매니페스트 (Kustomize)
├── docker-compose.yml  # 로컬 개발: MySQL, Redis
├── temp_file/          # 로컬 파일 저장 폴더 (Git 제외, .gitignore 대상)
├── .github/workflows/
├── docs/               # DECISIONS.md, API.md, DEPLOY.md
│   └── LOCAL.md        # 서버 IP·키 경로 등 (Git 제외, .gitignore 대상)
├── .env.example
└── CLAUDE.md           # 짧게: 핵심 규칙 + 실행/테스트 명령 + "요구사항은 docs/REQUIREMENTS.md". 요구사항 내용을 옮겨 적지 않는다
```

- **INF-02 (MUST)** 서버: Oracle Cloud A1(ARM64) VM, k3s 단일 노드.
    - 서버 IP, SSH 키 경로, 접속 사용자명 등 환경 정보는 `docs/LOCAL.md`에 있다. 이 파일은 Git에 올리지 않는다(`.gitignore` 대상). 로컬 작업 시 이 파일을 읽어서 쓴다.
    - `docs/LOCAL.md`의 값(IP, 경로 등)을 저장소에 커밋되는 파일(코드, 매니페스트, 워크플로, 다른 문서, 커밋 메시지)에 옮겨 적지 않는다. 필요한 곳은 환경변수나 GitHub Actions Secret(예: `VM_HOST`, `VM_USER`, `VM_SSH_KEY`, `VM_KNOWN_HOSTS`)으로 참조한다.
    - 관리자 계정(`ubuntu`)은 VM 세팅에만 쓰고, 자동 배포는 전용 `deploy` 계정으로 한다(INF-06, INF-12).
    - SSH 키 파일을 저장소에 복사하거나 키 내용을 어디에도 적지 않는다.
- **INF-03 (MUST)** Object Storage 접근 키 파일의 위치는 `docs/LOCAL.md`에 있다. 값은 환경변수(`S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`)로만 주입한다. S3 호환 클라이언트는 path-style 접근을 쓴다.
- **INF-08 (MUST)** 파일 저장소 추상화와 로컬 파일 저장
    - 파일 저장은 `FileStorage` 같은 인터페이스 뒤에 두고, 구현체를 두 개 만든다: 로컬용 `LocalFileStorage`, 운영용 `S3FileStorage`.
    - Spring 프로필로 고른다: `local` 프로필은 로컬 폴더, `prod` 프로필은 Object Storage. 업무 코드는 어느 저장소인지 몰라야 한다.
    - 로컬 저장 폴더는 환경변수 `LOCAL_STORAGE_DIR`로 받는다. 기본값은 저장소 루트의 `./temp_file`이다. 실제 경로는 `docs/LOCAL.md`에 있다.
    - `temp_file/`은 저장소 안에 있지만 Git에 올리지 않는다(`.gitignore` 대상). 폴더가 없으면 앱 시작 시 만든다.
    - 로컬에서는 저장된 파일을 백엔드가 `/api/files/**` 같은 경로로 내려준다. 요청된 파일 키가 저장 폴더 밖을 가리키지 못하게 막는다(`../` 같은 경로 조작 차단).
    - 파일 키 형식(예: `profile-images/{uuid}.webp`)은 로컬과 운영이 같다. DB에는 URL이 아니라 키만 저장하고, 응답할 때 환경에 맞는 URL로 바꾼다.
- **INF-04 (MUST)** 리버스 프록시·주소·HTTPS
    - VM의 80/443은 클러스터 공용 Traefik(k3s 기본)만 받는다. VM에 nginx 등 별도 프록시를 두지 않는다.
    - 프로젝트는 자기 네임스페이스에 Ingress를 만들고, Traefik이 도메인(Host)으로 프로젝트를 구분해 보낸다.
    - Laplap은 같은 도메인에서 `/`는 web, `/api`는 api로 보낸다. CORS를 열 필요가 없게 한다.
    - 주소는 설정값(`APP_DOMAIN`)으로만 받는다. 도메인을 사기 전에는 [sslip.io](http://sslip.io) 주소(값은 `docs/LOCAL.md`)를 테스트용으로 쓰고, 도메인을 사면 이 값만 바꾼다. 코드·매니페스트에 주소를 직접 적지 않는다.
    - cert-manager의 클러스터 공용 발급기(ClusterIssuer, Let's Encrypt HTTP-01)로 인증서를 자동 발급·갱신한다. 시험용(staging) 발급기도 만들어, 설정을 확인할 때는 그것으로 먼저 시험한다.
    - HTTPS는 [sslip.io](http://sslip.io) 주소에서도 처음부터 적용한다. HTTP → HTTPS 리다이렉트, HSTS, Secure 쿠키.
- **INF-05 (MUST)** DB·Redis·파일 저장소 (프로젝트별 분리)
    - HeatWave MySQL은 하나를 여러 프로젝트가 같이 쓴다. 프로젝트마다 전용 데이터베이스와 전용 계정을 둔다. Laplap은 DB `laplap`, 계정 `laplap_app`(접속 허용 `10.0.0.%`, 권한은 `laplap.*`에만).
    - `admin` 계정은 프로젝트 DB·계정을 만들 때만 쓴다. 앱이 `admin`으로 접속하지 않는다.
    - 앱은 VCN 사설 주소로 HeatWave에 접속한다. 접속 정보는 `laplap` 네임스페이스의 Secret에만 둔다.
    - Redis는 프로젝트마다 따로 둔다. Laplap Redis는 `laplap` 네임스페이스 안에서 StatefulSet + PVC(k3s 기본 local-path)로 실행하고 비밀번호를 건다.
    - Object Storage는 `main-bucket`을 같이 쓰고, Laplap 파일은 `laplap/` 경로(prefix) 아래에만 저장한다.
- **INF-06 (MUST)** GitHub Actions 배포 (PR → merge → 수동 배포 버튼)
    - 저장소는 공개로 두고, `main`은 브랜치 보호 규칙으로 직접 push를 막는다. 모든 변경은 브랜치 → PR → merge로만 들어간다.
        - 필수 조건: CI(테스트 + 비밀 정보 검사) 통과. 혼자 개발하므로 리뷰 승인 수는 0으로 둔다.
        - 저장소가 비어 있을 때의 첫 push는 `main`으로 하고, 그 직후 브랜치 보호 규칙을 켜다(`gh`로 설정 가능).
    - 워크플로는 세 개로 나눈다.
        - `ci`: PR과 브랜치 push에서 테스트와 비밀 정보 검사만 한다.
        - `build`: `main`에 merge되면 테스트 후 이미지를 빌드해 GHCR에 올린다. **배포는 하지 않는다.**
        - `deploy`: 수동 실행(`workflow_dispatch`)으로만 돈다. Actions 화면의 Run workflow 버튼으로 실행하며, 배포할 이미지 태그(커밋 해시)를 입력받는다. 비워 두면 `main`의 최신 빌드를 배포한다. 예전 태그를 넣으면 그 버전으로 되돌릴 수 있다.
    - 문서(`docs/**`, `*.md`)만 바뀐 변경에서는 `build`를 실행하지 않는다.
    - 배포 후 확인 단계까지 통과해야 성공이다. 앞 단계가 실패하면 멈추고 다음 단계로 가지 않는다.
    - 빌드: jar와 Vue 빌드는 일반(x86) 러너에서 하고, arm64 기본 이미지에 결과물만 복사해 `linux/arm64` 이미지를 만든다(느린 에뮬레이션 빌드 피하기).
    - 이미지는 GHCR에 올리고 태그는 커밋 해시다. `latest` 태그로 배포하지 않는다. 오래된 이미지는 최근 10개만 남기고 정리한다.
    - 배포: `deploy` 계정으로 VM에 SSH 접속해 `laplap` 네임스페이스에 새 이미지를 적용한다. 사용하는 Secret: `VM_HOST`, `VM_USER`, `VM_SSH_KEY`(deploy 전용 키), `VM_KNOWN_HOSTS`(서버 지문 고정). 관리자(`ubuntu`) 키는 GitHub에 넣지 않는다.
    - 무중단: 롤링 업데이트 `maxSurge 1`, `maxUnavailable 0`. Spring Actuator health를 readiness/liveness probe로 쓴다.
    - 확인·복구: 정해진 시간 안에 새 파드가 정상이 되지 않으면 이전 버전으로 되돌리고 워크플로를 실패로 끝낸다.
    - 배포는 한 번에 하나씩만 실행한다(concurrency).
    - DB 변경: 배포 중 옛 버전과 새 버전이 잠깐 같이 돈다. Flyway 마이그레이션은 옛 버전이 깨지지 않게 나눠 짠다(예: 컨럼 추가 → 코드 전환 → 다음 배포에서 삭제).
    - Claude Code의 Git·배포 규칙
        - `main`에 직접 push하지 않는다. 작업 단위로 브랜치를 만들고 PR을 연다(`gh pr create`). PR 설명에 관련 요구사항 ID를 적는다.
        - PR merge는 사용자가 하거나, 사용자가 허락했을 때만 Claude Code가 한다(`gh pr merge`).
        - 배포는 사용자가 명시적으로 요청할 때만 실행한다(예: "배포해줘"). 이때 Claude Code는 `gh workflow run deploy`로 배포 워크플로를 실행하고 결과를 확인해 알린다.
        - VM에 직접 접속해 `kubectl`로 앱을 배포하는 것은 최초 세팅(INF-12)과 장애 복구 때만 하고, 그 외에는 항상 `deploy` 워크플로를 거친다.
- **INF-07 (MUST)** 로컬 개발 환경은 `docker compose up`과 백엔드·프론트 실행 명령 몇 개로 바로 띄울 수 있어야 한다. 방법은 `README.md`와 `CLAUDE.md`에 적는다.
- **INF-09 (MUST)** 쿠버네티스 구성과 프로젝트 격리
    - 이 VM에는 여러 프로젝트가 올라간다. 프로젝트 하나 = 네임스페이스 하나. Laplap은 `laplap`.
    - k3s 단일 노드. 쿠버네티스 API(6443)는 외부에 열지 않고, kubeconfig를 VM 밖으로 꺼내지 않는다. 배포는 VM 안에서 `kubectl`로 한다.
    - 클러스터 공용: Traefik(`kube-system`), cert-manager(`cert-manager`). 프로젝트는 이것들을 고치지 않는다.
    - 프로젝트 네임스페이스마다 다음을 둔다.
        - ResourceQuota와 LimitRange: 한 프로젝트가 VM 자원을 독차지하지 못하게 한다.
        - NetworkPolicy: 기본은 들어오는 트래픽 차단. 같은 네임스페이스와 Traefik에서 오는 요청만 허용한다.
        - Secret: DB·Redis·Object Storage 접속 정보와 GHCR 이미지 pull 인증 정보(읽기 전용 토큰).
        - RBAC: 배포용 ServiceAccount는 자기 네임스페이스에서만 배포할 수 있다. `deploy` 계정의 kubeconfig는 이 권한만 가진다.
    - 앱 컨테이너는 JVM 시간대를 UTC로 명시한다(`-Duser.timezone=UTC`). VM의 시간대 설정과 무관하게 동작해야 한다.
- **INF-10 (MUST)** Laplap 워크로드 (`laplap` 네임스페이스)

| 이름 | 종류 | 역할 | 개수 | 메모리(요청/상한) |
| --- | --- | --- | --- | --- |
| laplap-web | Deployment | nginx로 Vue 빌드 결과 서빙 (`/`), SPA 경로는 `index.html`로 | 1 | 32Mi / 64Mi |
| laplap-api | Deployment | Spring Boot (`/api`) | 1 (구조상 2개 이상으로 늘려도 동작해야 함) | 512Mi / 1Gi |
| laplap-redis | StatefulSet + PVC | 세션 저장소, 알림 Pub/Sub | 1 | 64Mi / 256Mi |
- api는 JVM 메모리를 컨테이너 상한에 맞춘다(예: `-XX:MaxRAMPercentage=75`).
- api 파드는 디스크를 쓰지 않는다. 파일은 운영에서 Object Storage에 저장한다(INF-08).
- `laplap` 네임스페이스 자원 상한은 메모리 2Gi 안팎으로 잡는다. VM(2 OCPU / 12GB)을 다른 프로젝트와 나눠 쓰기 때문이다.
- **INF-11 (MUST)** SSE 연결이 Traefik에서 끊기지 않게 타임아웃과 버퍼링을 설정한다(RT-04).
- **INF-12 (MUST)** VM 초기 세팅
    - 사용자가 요청할 때 Claude Code가 사용자의 Mac 터미널에서 관리자 계정(`docs/LOCAL.md`)으로 VM에 접속해 진행한다.
    - 절차와 스크립트는 `deploy/bootstrap/`에 남긴다. 여러 번 실행해도 같은 결과가 나오게 만든다. IP·비밀번호 같은 값은 스크립트에 적지 않고 실행할 때 받는다.
    - 순서
        1. 오라클 Ubuntu 기본 iptables의 FORWARD 거부 규칙 때문에 파드 통신이 막히지 않게 정리한다. 80/443 허용을 확인한다.
        2. k3s를 설치한다(Traefik 포함).
        3. cert-manager를 설치하고 ClusterIssuer(staging, prod)를 만든다.
        4. `laplap` 네임스페이스와 ResourceQuota·LimitRange·NetworkPolicy·RBAC를 만든다.
        5. `deploy` 리눅스 계정(sudo 없음)과 전용 SSH 키를 만든다. kubeconfig는 `laplap` 권한만 준다. 이 계정과 키는 Claude Code가 직접 만든다. 개인키와 서버 지문은 사용자 Mac의 GitHub CLI(`gh secret set`)로 GitHub Secret에 등록하고, 로컬에 남긴 개인키 파일의 위치는 `docs/LOCAL.md`에 적는다. `gh`가 설치·로그인되어 있지 않으면 그때만 사용자에게 로그인을 요청한다.
        6. HeatWave에 `admin`으로 접속해 `laplap` DB와 `laplap_app` 계정을 만든다. 비밀번호는 강한 값을 생성해 k8s Secret과 `docs/LOCAL.md`에만 둔다.
        7. `laplap` Secret(DB, Redis, Object Storage, GHCR pull)을 만든다.
        8. 첫 배포를 하고 HTTPS 접속을 확인한다. 첫 배포도 Claude Code가 `deploy` 워크플로를 실행하는 방식으로 해서, 자동 배포 경로가 끝까지 동작하는지 함께 검증한다. 워크플로가 아직 준비되지 않았으면 관리자 계정으로 직접 배포해 확인한 뒤 워크플로를 맞춘다.
    - 사용자에게 권한다: SSH 22번을 사용자 IP로만 열기(OCI 보안 목록). 단 GitHub Actions도 SSH로 배포하므로, 제한하면 배포 경로를 함께 고려해야 한다.
- **INF-13 (MUST)** 무료 운영
    - 모든 구성은 무료로 유지한다: OCI Always Free(A1 VM, HeatWave, Object Storage), k3s·Traefik·cert-manager·Let's Encrypt·[sslip.io](http://sslip.io), GHCR(현재 무료), GitHub Actions 무료 사용 시간.
    - 유료가 될 수 있는 OCI 자원(추가 Block Volume, 무료 한도를 넘는 Load Balancer 등)을 만들지 않는다. 필요하면 먼저 사용자에게 묻는다.
    - GitHub Actions는 문서만 바뀐 push에서 돌지 않게 하고, 캐시를 써서 실행 시간을 줄인다.

## 14. 테스트

- **TEST-01 (MUST)** 백엔드: JUnit 5 + Spring Boot Test. DB·Redis 연동 테스트는 Testcontainers(MySQL, Redis)를 쓴다.
- **TEST-02 (MUST)** 반드시 테스트할 도메인 규칙
    - 회원가입 검증, 보안 코드 해시·재설정, 로그인·재설정 횟수 제한
    - 랩 저장(항목 upsert, 빠진 항목 soft delete, version 충돌 409)
    - soft delete 연쇄와 삭제된 데이터 미조회
    - 공개 상태별 접근 권한(타인의 비공개 랩 404)
    - 다운로드 규칙(첫 다운로드만 카운트, 원본 수정 후 재다운로드)
    - 좋아요·팔로우 동시 요청 시 카운터 정합성(동시성 테스트)
    - 알림 생성 규칙(자기 행동 제외, 중복 방지)
- **TEST-03 (MUST)** 프론트: Vitest. 항목 트리 순수 함수(이동·depth 제한·삭제 시 하위 승격·복사·번호 계산), Play 타이머 로직, 시간대 변환 유틸을 단위 테스트한다.
- **TEST-04 (SHOULD)** Playwright E2E: 가입 → 랩 작성 → Play → 히스토리 확인 → 게시 → 다른 계정으로 좋아요·댓글·다운로드.
- **TEST-05 (MUST)** CI에서 모든 테스트가 통과해야 배포한다.

## 15. 구현 순서 (마일스톤)

각 마일스톤 완료 조건: 관련 요구사항 ID 구현 + 테스트 통과 + `docs/` 갱신 + 커밋.

1. **M1 기반 구축**: 모노레포, Gradle·Vite 프로젝트, docker-compose(MySQL·Redis), 파일 저장소 추상화와 로컬 파일 저장(INF-08), Flyway 초기 스키마, 공통 오류 형식, 디자인 토큰, `useDialog`, 모달 스택, CI(테스트 + 비밀 정보 검사), 첫 push 후 `main` 브랜치 보호 설정(INF-06), `.gitignore`, `.env.example`, `CLAUDE.md`
2. **M2 계정**: M0001–M0004, 세션·CSRF·횟수 제한, 라우터 가드
3. **M3 랩 편집기**: 사이드바(SB-*), M0005 전체(트리 조작, 드래그 앤 드롭, 키보드, Excel), P0002
4. **M4 Play·히스토리**: M0006, P0001
5. **M5 커뮤니티**: 게시 상태, M0007, C0001, C0002(좋아요·다운로드·댓글)
6. **M6 소셜·알림**: T0001–T0004, C0003, 프로필 이미지, 팔로우, 알림 + SSE
7. **M7 배포**: VM 초기 세팅(INF-12, 사용자 요청 시), `laplap` 네임스페이스 매니페스트(INF-09, INF-10), Traefik Ingress·cert-manager(INF-04), GitHub Actions 자동 배포(INF-06), `docs/DEPLOY.md`
    - 사용자가 먼저 요청하면 M7의 VM 세팅과 배포 파이프라인을 앞당겨 진행할 수 있다(초기 화면만 있는 상태로도 배포 가능하게).

## 16. 결정 사항 기록

원 문서(러프 버전, UI 설계서)에서 모호하거나 충돌하던 내용을 다음처럼 확정했다.

| ID | 내용 |
| --- | --- |
| D-01 | '공개(PUBLIC)' 상태를 없애고 `PRIVATE` / `PUBLISHED` 두 가지만 둔다(러프 버전 '기타'). C0001은 내 비공개 랩 상세로 쓰고, C0003에는 게시된 랩만 보인다. |
| D-02 | C0001·C0002의 "수정하기 → M0004"는 오기이며 M0005로 이동한다. |
| D-03 | 앱 UI가 영어이므로 기본 제목은 '새 랩' 대신 `New Lap`. |
| D-04 | Play 타이머는 카운트다운이며, 0이 되면 결과 없이 자동으로 다음 항목으로 넘어간다. 빈 결과는 Finish 화면에서 고친다. `00:00:00` 항목은 제한 없이 카운트업. 0이 된 뒤 약 1초 멈췄다가 넘어간다. |
| D-05 | 이전/다음은 항목 이동이다. 이전 항목으로 돌아가면 그 항목의 시간을 처음부터 다시 재고, 이전 결과(✓/✕)는 유지한다. |
| D-06 | 부모 항목도 자기 시간을 가지며 전위 순회 순서로 실행된다. |
| D-07 | 항목 삭제 시 하위 항목은 한 단계씩 올라간다. |
| D-08 | 서버 자동 저장 대신 localStorage 임시 백업으로 서버 부담 없이 유실을 막는다. |
| D-09 | Excel은 브라우저에서 파싱하며, 기존 항목이 있으면 추가/교체를 고른다. |
| D-10 | 사이드바와 전체 보기의 날짜 기준은 랩 생성일(사용자 로컬 날짜). |
| D-11 | 게시 상태 변경은 저장과 별개로 즉시 반영한다. 게시를 취소해도 반응 데이터는 유지한다. **(변경, FIX-M0005-09)** 게시된 랩의 수정은 저장만으로 보이지 않고 재게시로 반영한다. |
| D-12 | 댓글은 2단계(댓글 + 답글, @멘션). 댓글은 최신순 무한 스크롤(10개씩), 답글은 오래된 순. 러프 버전의 댓글 페이지네이션은 쓰지 않는다. |
| D-13 | 알림 6종과 중복 방지 규칙(9.8). 새 팔로워 알림을 추가했다. |
| D-14 | 프로필 이미지는 브라우저에서 512×512로 크롭·압축해 올리고, 서버 저장 한도는 1MB. |
| D-15 | 가입 성공 시 자동 로그인. 비밀번호 재설정 후 보안 코드는 유지. |
| D-16 | 내 랩 탭은 비공개 랩도 보여주며, 정렬은 최신순·오래된순·상태순. |
| D-17 | 사이드바의 검색 메뉴는 없앤다. |
| D-18 | DB 마이그레이션 도구로 Flyway를 추가한다. |
| D-19 | 로컬 개발에서는 업로드 파일을 Object Storage 대신 저장소 안 `temp_file/` 폴더에 저장한다(Git 제외). MinIO는 쓰지 않는다. |
| D-20 | VM 사양은 2 OCPU / 12GB 그대로 쓴다. 여러 프로젝트를 네임스페이스로 나눠 올린다. |
| D-21 | 리버스 프록시는 k3s 기본 Traefik 하나를 모든 프로젝트가 공유한다. VM에 별도 nginx를 두지 않는다. |
| D-22 | 도메인 구입 전에는 [sslip.io](http://sslip.io) 주소를 테스트용으로 쓴다. 주소는 설정값으로만 바꾼다. |
| D-23 | 배포는 GitHub Actions의 수동 배포 버튼(`workflow_dispatch`)으로만 한다. merge되면 이미지만 빌드한다. 이미지는 GHCR, 배포는 `deploy` 전용 계정 SSH로 한다. 쿠버네티스 API는 외부에 열지 않는다. |
| D-24 | HeatWave는 하나를 공유하되 프로젝트별 DB와 전용 계정을 둔다. `admin`은 앱에서 쓰지 않는다. Redis는 프로젝트별로 따로 둔다. |
| D-25 | 모든 구성은 무료로 유지한다. 유료 자원이 필요하면 사용자에게 먼저 묻는다. |
| D-26 | 항목의 최대 depth는 러프 버전·설계서의 4에서 2로 줄인다(항목 + 하위 항목). |
| D-28 | 한 랩의 항목은 하위 항목을 포함해 최대 100개. 필요하면 나중에 늘린다. |
| D-29 | 다운로드한 랩은 자유롭게 고치고 게시할 수 있고, 상세 화면에 원본 출처(Based on ...)를 표시한다. 복사본을 지워도 다운로드 기록은 남기고, 다시 받을 수 있다(다운로드 수는 늘지 않음). |
| D-27 | GitHub 저장소는 공개로 두고 `main`을 보호한다(PR + CI 통과 필수). Claude Code는 브랜치·PR로 작업하고, 배포는 사용자가 요청할 때만 실행한다. |

## 17. 사용자 확인 필요 (작업을 막지 않음)

- [ ]  도메인 구입 후 `docs/LOCAL.md`에 기입 — 그 전까지는 [sslip.io](http://sslip.io) 주소로 테스트
- [ ]  VM 세팅 전 Mac의 GitHub CLI(`gh`) 로그인 확인 — Claude Code가 GitHub Secret(`VM_HOST`, `VM_USER`, `VM_SSH_KEY`, `VM_KNOWN_HOSTS`)을 직접 등록하는 데 필요
- [ ]  GitHub 저장소 `vm701/Laplap`이 공개로 되어 있는지 확인(D-27)
- [ ]  16장의 결정 사항 중 바꾸고 싶은 것이 있는지 검토