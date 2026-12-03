-- 서부AX 툴 허브 · 로그인 테이블 (PostgreSQL 기준, MySQL/MSSQL도 같은 구조로 만들면 됩니다)

-- 로그인할 수 있는 임직원. 회사 이메일(@sbfeed.co.kr)만 등록합니다.
CREATE TABLE ax_user (
  email       VARCHAR(120) PRIMARY KEY,          -- 예: hong@sbfeed.co.kr
  name        VARCHAR(40)  NOT NULL,
  team        VARCHAR(40),                       -- 예: 마케팅팀
  role        VARCHAR(10)  NOT NULL DEFAULT 'editor',  -- viewer | editor | admin
  active      BOOLEAN      NOT NULL DEFAULT TRUE, -- 퇴사·휴직 시 FALSE
  created_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- 메일로 보낸 6자리 인증 코드 (해시로 저장, 10분 유효, 5회 틀리면 폐기)
CREATE TABLE ax_login_code (
  email       VARCHAR(120) NOT NULL REFERENCES ax_user(email),
  code_hash   CHAR(64)     NOT NULL,             -- SHA-256(code + 서버 비밀값)
  expires_at  TIMESTAMP    NOT NULL,
  tries       INT          NOT NULL DEFAULT 0,
  created_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- 로그인 세션 (토큰도 해시로 저장)
CREATE TABLE ax_session (
  token_hash  CHAR(64)     PRIMARY KEY,
  email       VARCHAR(120) NOT NULL REFERENCES ax_user(email),
  expires_at  TIMESTAMP    NOT NULL,             -- 권장 12시간
  created_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- 툴 허브에 보이는 툴
CREATE TABLE ax_tool (
  id          VARCHAR(40)  PRIMARY KEY,
  name        VARCHAR(40)  NOT NULL UNIQUE,      -- n
  summary     VARCHAR(200) NOT NULL,             -- x
  depts       TEXT         NOT NULL DEFAULT '[]',-- g: ["마케팅","영업"] (JSON)
  stage       VARCHAR(10)  NOT NULL,             -- s: 아이디어 | PoC | 시범 | 정착
  progress    INT          NOT NULL DEFAULT 0,   -- p: 0~100
  hours_saved INT          NOT NULL DEFAULT 0,   -- h: 월 절감 시간
  maker       VARCHAR(40),                       -- m
  weekly_users INT         NOT NULL DEFAULT 0,   -- u
  field_made  BOOLEAN      NOT NULL DEFAULT FALSE,-- f
  teams       TEXT         NOT NULL DEFAULT '[]',-- teams: ["마케팅팀"] 또는 ["전사"] (JSON)
  url         VARCHAR(300),
  created_by  VARCHAR(120) REFERENCES ax_user(email),
  updated_by  VARCHAR(120) REFERENCES ax_user(email),
  updated_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
  deleted     BOOLEAN      NOT NULL DEFAULT FALSE -- 삭제는 표시만 (복구 가능)
);

-- 수정 이력 (누가 언제 무엇을 바꿨는지)
CREATE TABLE ax_tool_log (
  seq         BIGSERIAL    PRIMARY KEY,
  tool_id     VARCHAR(40)  NOT NULL,
  tool_name   VARCHAR(40),
  action      VARCHAR(10)  NOT NULL,             -- 추가 | 수정 | 삭제
  changed     TEXT,                              -- ["단계","진척률"] (JSON)
  note        VARCHAR(100),
  by_email    VARCHAR(120) NOT NULL,
  at          TIMESTAMP    NOT NULL DEFAULT NOW(),
  before_json TEXT,
  after_json  TEXT
);
CREATE INDEX ax_tool_log_tool ON ax_tool_log(tool_id, at DESC);

-- 툴에 붙은 파일 (HTML 툴 화면, 엑셀·PPT·워드·한글·PDF 자료)
CREATE TABLE ax_tool_file (
  id          VARCHAR(40)  PRIMARY KEY,
  tool_id     VARCHAR(40)  NOT NULL REFERENCES ax_tool(id),
  name        VARCHAR(120) NOT NULL,
  ext         VARCHAR(8)   NOT NULL,          -- html, xlsx, pptx, docx, hwp, hwpx, pdf ...
  kind        VARCHAR(4)   NOT NULL,          -- app(HTML 툴 화면) | doc(자료)
  size_bytes  INT          NOT NULL,          -- 최대 20MB
  ver         INT          NOT NULL DEFAULT 1,
  storage_key VARCHAR(200) NOT NULL,          -- 파일 서버/스토리지 경로
  current     BOOLEAN      NOT NULL DEFAULT TRUE, -- 이전 버전은 FALSE로 보관
  uploaded_by VARCHAR(120) NOT NULL REFERENCES ax_user(email),
  uploaded_at TIMESTAMP    NOT NULL DEFAULT NOW()
);
CREATE INDEX ax_tool_file_tool ON ax_tool_file(tool_id, current);
