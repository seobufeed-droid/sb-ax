# 서부AX 회사 서버 연결 안내

> **지금 운영 방식 (2026-12): Vercel 서버**
> - 서버 코드: `api/ax.js` (Vercel Functions). 화면의 `config.js` 가 `apiBase: '/api/ax'` 로 이 서버를 씁니다.
> - 저장소: Vercel Blob **비공개** 스토어 `seobuax-data` (서울 icn1). 툴 목록·사용자·리포트 목록은 `data/*.json`, 올린 파일은 `files/<id>` 에 저장. 로그인한 임직원만 받을 수 있습니다.
> - 로그인: `AX_ACCESS_CODE`(사내 접속코드) + @sbfeed.co.kr 메일. `RESEND_API_KEY`·`AX_MAIL_FROM`(예: `서부AX <noreply@feedsol.co.kr>`)을 넣으면 메일 인증코드 방식으로 바뀝니다.
> - 관리자: `AX_ADMINS` 에 메일을 쉼표로. 관리자는 `GET /users`, `PUT /users/:email`(역할·팀·사용 중지)을 쓸 수 있습니다. 직원은 `POST /auth/profile {name, team}` 으로 내 이름·팀을 정합니다.
> - 파일 한도: Vercel 함수 요청 한도 때문에 파일당 4MB.
> - 상태 확인: `GET /api/ax/health`
> - 아래 API 표와 권한 규칙은 그대로입니다. 사내 서버로 옮길 때는 같은 API를 구현하고 `config.js` 의 `apiBase` 만 바꾸면 됩니다.

서부AX 화면(index.html)은 그대로 두고, **`config.js`의 `apiBase`에 회사 서버 주소를 넣으면** 로그인과 툴 허브 수정이 회사 서버로 연결됩니다.
`apiBase`가 비어 있으면 시연 모드입니다. 시연 모드에서는 인증 코드에 아무 6자리나 넣어도 되고, 수정 내용은 각자 브라우저에만 저장됩니다.

```js
// config.js
window.SEOBU_AX = { apiBase: 'https://ax-api.sbfeed.co.kr/v1', emailDomain: 'sbfeed.co.kr' };
```

## 로그인 흐름 (비밀번호 없음)
1. 직원이 회사 이메일 아이디를 넣습니다. 화면이 `@sbfeed.co.kr`을 붙여 보냅니다.
2. 서버가 6자리 코드를 사내 메일로 보냅니다. 코드는 10분 동안 유효하고, 5번 틀리면 폐기합니다.
3. 직원이 코드를 넣으면 서버가 로그인 토큰을 줍니다. 화면은 이후 모든 수정 요청에 `Authorization: Bearer <토큰>`을 붙입니다.

## API

| 요청 | 로그인 | 보내는 값 | 받는 값 |
|---|---|---|---|
| `POST /auth/code` | 불필요 | `{ email }` | `{ ok: true }` (메일 발송) |
| `POST /auth/verify` | 불필요 | `{ email, code }` | `{ token, user: { email, name, team, role } }` |
| `POST /auth/logout` | 필요 | – | 204 |
| `GET /auth/me` | 필요 | – | `{ email, name, team, role }` |
| `GET /tools` | 불필요 | – | `[Tool]` |
| `POST /tools` | editor 이상 | `{ tool, note }` | 만든 `Tool` |
| `PUT /tools/:id` | editor 이상 | `{ tool, note }` | 바뀐 `Tool` |
| `DELETE /tools/:id` | admin 또는 만든 사람 | `{ note }` | 204 |
| `GET /tools/:id/history` | 필요 | – | 최근 10건 `[{ at, by, act, chg[], note }]` |
| `POST /tools/:id/files` | editor 이상 | `multipart/form-data` (`file`) | 바뀐 `Tool` (같은 이름·HTML은 새 버전으로 교체) |
| `DELETE /tools/:id/files/:fileId` | editor 이상 | – | 바뀐 `Tool` |
| `GET /files/:fileId` | 필요 | – | 파일 내용 (첨부 다운로드) |
| `GET /reports?month=2026-11` | 필요 | – | `{ "마케팅팀": [{ id, name, size, ver, at, by }] }` (최신 버전이 앞) |
| `POST /reports/:month/:team` | 같은 팀 또는 admin | `multipart/form-data` (`file`, .html) | 그 달 전체 목록 |
| `GET /reports/file/:id` | 필요 | – | 리포트 HTML (첨부 다운로드) |
| `GET /ops` | 불필요 | – | `{ "2026-12-03": { status: ok·warn·stop, rate, prod, memo, ship, shipL, shipP, trucks, by } }` |
| `POST /ops` | editor 이상 | `{ d, status, rate, prod, memo, ship, shipL, shipP, trucks }` | 갱신된 전체 |
| `GET /indicators/manual` | 불필요 | – | `{ pig: [{d, v, src, by}], egg_l: [...], broiler: [...], spent: [...] }` |
| `POST /indicators/manual` | editor 이상 | `{ d: "2026-12-03", src, values: { pig: 5210, egg_l: 182 } }` | 갱신된 전체 목록 |

에러는 `{ message: "화면에 보여 줄 한국어 문장" }`으로 주세요. 401을 받으면 화면이 로그아웃 처리합니다.

`Tool` 모양 (화면이 쓰는 짧은 이름 그대로):

```json
{ "id": "seed-1", "n": "툴 이름", "x": "무엇을 해결하나", "g": ["마케팅"], "s": "아이디어|PoC|시범|정착",
  "p": 75, "h": 40, "m": "만든 곳", "u": 12, "f": 0, "teams": ["마케팅팀"] , "url": "https://...",
  "createdBy": "hong@sbfeed.co.kr", "upd": { "by": "hong@sbfeed.co.kr", "at": "2026-12-03T02:00:00Z" } }
```
`teams`에 `"전사"`를 넣으면 전사 공통 툴로 보입니다.

`files`는 툴에 붙은 파일 목록입니다: `[{ "id", "name", "size", "ext", "kind": "app|doc", "ver", "at", "by" }]`.
- `kind: "app"` — HTML 파일. 툴 허브의 '열기'가 이 화면을 엽니다. 툴마다 하나이고, 새로 올리면 버전이 올라갑니다.
- `kind: "doc"` — 엑셀(xlsx·xls·xlsm·csv), PPT(pptx·ppt), 워드(docx·doc), 한글(hwp·hwpx), PDF. 같은 이름이면 새 버전으로 교체됩니다.

## 파일 업로드 보안
- 확장자 화이트리스트와 파일당 20MB 제한을 서버에서 다시 확인합니다.
- 직원이 올린 HTML은 서부AX와 같은 주소에서 직접 열리면 안 됩니다. 화면은 `sandbox` iframe(같은 출처 권한 없음)으로 열고, 서버는 `Content-Security-Policy: sandbox`, `Content-Disposition: attachment`로 내려보냅니다.
- 가능하면 업로드 파일은 백신 검사 후 저장하고, 이전 버전은 보관해 되돌릴 수 있게 합니다.

## 서버가 꼭 지켜야 할 것
- `@sbfeed.co.kr` 메일만 받고, 퇴사자는 `ax_user.active = false`로 막습니다.
- 권한 확인은 **서버에서** 합니다. 화면의 버튼 숨김은 편의일 뿐입니다.
- 코드·토큰은 해시로만 저장하고, 코드 요청은 이메일당 10분에 3번으로 제한합니다.
- CORS는 서부AX 화면 주소(예: `https://sb-ax.vercel.app` 또는 사내 도메인)만 허용합니다.
- 수정·삭제는 모두 `ax_tool_log`에 남기고, 삭제는 표시만 해서 복구할 수 있게 합니다.
- 비밀값(메일 계정, DB 비밀번호)은 서버 환경변수에만 둡니다. `config.js`는 공개 저장소에 올라갑니다.

## 파일
- `schema.sql` – 테이블 5개 (임직원, 인증 코드, 세션, 툴, 수정 이력)
- `seed-tools.json` – 지금 툴 허브에 있는 29개 툴. 처음 DB에 넣을 때 씁니다.
- `reference-server.mjs` – 위 API를 그대로 구현한 참고 서버 (Node 18+, 외부 패키지 없음). 메일 대신 콘솔에 코드를 찍고, `data.json`에 저장합니다.

```bash
AX_ORIGIN=http://localhost:5173 AX_SECRET=긴임의문자열 node server/reference-server.mjs
```

## 오늘의 시장 지표 (홈)
- 환율(원/달러·유로·100엔·위안), 국제 곡물(옥수수·대두박·대두·소맥, CBOT 선물), WTI 원유는 `api/indicators.js`(Vercel)가 공개 시세를 받아 자동으로 보여 줍니다. API 키가 필요 없고 30분 캐시됩니다.
- 양돈·양계 산지 시세(돼지 지육 경락가, 계란 산지 특란, 육계 생계, 산란 노계)는 공개 자동 연동이 없어 로그인한 담당자가 홈의 '시세 입력'으로 매일 입력합니다.
- 나중에 자동화하려면: 공공데이터포털에서 '축산물품질평가원_축산물경락가격정보'(돼지 경락가) 인증키를 받아 서버에서 매일 받아 `POST /indicators/manual`로 넣으면 됩니다. 계란·육계 산지가는 대한양계협회 고시를 기준으로 합니다.

## 오늘의 공장 · 출고 (홈)
- 공장 가동 상태(정상·주의·정지 → 신호등 초록·노랑·빨강), 가동률, 생산량, 메모와 사료 출고량(양계·양돈·벌크차 대수)을 생산·출고 담당자가 매일 입력합니다.
- ERP나 생산 시스템에서 바로 가져오려면, 매일 마감 후 `POST /ops`로 같은 값을 넣는 배치를 만들면 됩니다.

## 월간 마감 리포트
- 부서 담당자가 매달 마감 대시보드(HTML)를 올리면, 전 직원이 '월간 리포트' 메뉴에서 대시보드로 봅니다.
- 기본 화면은 지난달 마감이고, 제출 마감은 다음 달 5일입니다 (`index.html`의 `RP_DUE`).
- `ax_user.team`이 조직도 팀명과 같아야 내 팀 칸에 올릴 수 있습니다. 관리자는 모든 팀에 올릴 수 있습니다.
- 다시 올리면 새 버전이 되고, 이전 버전도 보관해 화면에서 골라 볼 수 있습니다.
