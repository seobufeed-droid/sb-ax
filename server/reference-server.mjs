// 서부AX 회사 서버 참고 구현 (Node 18+, 외부 패키지 없음)
// - 회사 서버 담당자가 API 모양과 권한 규칙을 확인하기 위한 예시입니다. 운영에는 사내 DB·메일 서버로 바꿔 쓰세요.
// - 실행:  AX_ORIGIN=https://sb-ax.vercel.app AX_SECRET=아무긴문자열 node server/reference-server.mjs
// - 인증 메일 대신 서버 콘솔에 코드를 출력합니다. 데이터는 server/data.json 에 저장됩니다.
import http from 'node:http';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';

const PORT = +process.env.PORT || 8787;
const ORIGIN = process.env.AX_ORIGIN || 'http://localhost:5173';   // 서부AX 화면 주소만 허용
const DOMAIN = process.env.AX_DOMAIN || 'sbfeed.co.kr';
const SECRET = process.env.AX_SECRET || randomBytes(16).toString('hex');
const FILE = new URL('./data.json', import.meta.url);
const H = s => createHash('sha256').update(s + SECRET).digest('hex');

// users: 로그인 허용 명단. 비어 있으면 회사 도메인 메일 누구나 editor 로 들어옵니다.
let db = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { users: {}, codes: {}, sessions: {}, tools: [], log: [] };
const SEED = new URL('./seed-tools.json', import.meta.url);
if (!db.tools.length && existsSync(SEED)) db.tools = JSON.parse(readFileSync(SEED, 'utf8'));   // 처음 한 번: 지금 툴 허브 목록으로 시작
const UP = new URL('./uploads/', import.meta.url); mkdirSync(UP, { recursive: true });
const EXT = { html: 'HTML', htm: 'HTML', xlsx: '엑셀', xls: '엑셀', xlsm: '엑셀', csv: '엑셀', pptx: 'PPT', ppt: 'PPT', docx: '워드', doc: '워드', hwp: '한글', hwpx: '한글', pdf: 'PDF' };
const MAXF = 20 * 1024 * 1024;
const readBuf = req => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > MAXF + 1e5) { no(new Error('big')); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });
// multipart/form-data 에서 첫 번째 파일 하나만 꺼냅니다 (외부 패키지 없이)
const multipart = (buf, ct) => { const m = (ct || '').match(/boundary=(?:"([^"]+)"|([^;]+))/); if (!m) return null; const b = Buffer.from('--' + (m[1] || m[2]));
  let i = buf.indexOf(b); while (i !== -1) { const s = i + b.length + 2, he = buf.indexOf('\r\n\r\n', s); if (he < 0) break; const head = buf.slice(s, he).toString('utf8'), nx = buf.indexOf(b, he); if (nx < 0) break;
    const fn = head.match(/filename="([^"]*)"/); if (fn) return { name: fn[1].split(/[\\/]/).pop(), data: buf.slice(he + 4, nx - 2) }; i = nx; } return null; };
const persist = () => writeFileSync(FILE, JSON.stringify(db, null, 1));

const send = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Vary': 'Origin' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};
const err = (res, code, message) => send(res, code, { message });
const body = req => new Promise(r => { let s = ''; req.on('data', c => { s += c; if (s.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch { r({}); } }); });
const who = req => { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); const s = t && db.sessions[H(t)];
  if (!s || s.exp < Date.now()) return null; const u = db.users[s.email]; return u && u.active !== false ? u : null; };

const STAGES = ['아이디어', 'PoC', '시범', '정착'];
const clean = t => ({ n: String(t.n || '').trim().slice(0, 40), x: String(t.x || '').trim().slice(0, 200),
  g: (Array.isArray(t.g) ? t.g : []).map(String).slice(0, 10), s: STAGES.includes(t.s) ? t.s : 'PoC',
  p: Math.max(0, Math.min(100, +t.p || 0)), h: Math.max(0, +t.h || 0), m: String(t.m || '').slice(0, 40),
  u: Math.max(0, +t.u || 0), f: t.f ? 1 : 0, teams: (Array.isArray(t.teams) ? t.teams : []).map(String).slice(0, 30),
  url: /^https?:\/\/\S+$/.test(t.url || '') ? t.url : '' });
const FL = { n: '이름', x: '설명', s: '단계', p: '진척률', h: '절감 시간', m: '만든 곳', u: '사용자', url: '주소', g: '부서', teams: '보일 팀', f: '현장 제작' };
const log = (tool, act, by, note, before) => db.log.push({ id: tool.id, n: tool.n, act, by, note: String(note || '').slice(0, 100), at: new Date().toISOString(),
  chg: before ? Object.keys(FL).filter(k => JSON.stringify(before[k]) !== JSON.stringify(tool[k])).map(k => FL[k]) : [act] });
const rate = {};   // 인증 코드 요청 제한: 이메일당 10분에 3번
const limited = k => { const now = Date.now(); rate[k] = (rate[k] || []).filter(t => now - t < 6e5); if (rate[k].length >= 3) return true; rate[k].push(now); return false; };

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, 'http://x'), p = url.pathname.replace(/^\/v1/, '');
  try {
    if (p === '/auth/code' && req.method === 'POST') {
      const { email = '' } = await body(req), e = String(email).toLowerCase().trim();
      if (!new RegExp(`^[a-z0-9._-]+@${DOMAIN.replace('.', '\\.')}$`).test(e)) return err(res, 400, `@${DOMAIN} 메일만 로그인할 수 있습니다`);
      if (limited(e)) return err(res, 429, '잠시 후 다시 시도해 주세요');
      if (Object.keys(db.users).length && !db.users[e]) return send(res, 200, { ok: true });   // 명단에 없어도 같은 응답 (계정 존재 여부 숨김)
      if (!db.users[e]) db.users[e] = { email: e, name: e.split('@')[0], team: '', role: 'editor', active: true };
      const code = String(randomInt(0, 1e6)).padStart(6, '0');
      db.codes[e] = { h: H(code), exp: Date.now() + 6e5, tries: 0 }; persist();
      console.log(`[인증 코드] ${e} → ${code}   (운영 시 사내 메일로 발송)`);
      return send(res, 200, { ok: true });
    }
    if (p === '/auth/verify' && req.method === 'POST') {
      const { email = '', code = '' } = await body(req), e = String(email).toLowerCase(), c = db.codes[e];
      if (!c || c.exp < Date.now() || c.tries >= 5) return err(res, 400, '인증 코드가 만료되었습니다. 다시 받아 주세요');
      if (c.h !== H(String(code))) { c.tries++; persist(); return err(res, 400, '인증 코드가 맞지 않습니다'); }
      delete db.codes[e]; const token = randomBytes(32).toString('hex');
      db.sessions[H(token)] = { email: e, exp: Date.now() + 12 * 36e5 }; persist();
      const u = db.users[e]; return send(res, 200, { token, user: { email: u.email, name: u.name, team: u.team, role: u.role } });
    }
    if (p === '/auth/logout' && req.method === 'POST') { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); delete db.sessions[H(t)]; persist(); return send(res, 204); }
    if (p === '/auth/me') { const u = who(req); return u ? send(res, 200, { email: u.email, name: u.name, team: u.team, role: u.role }) : err(res, 401, '로그인이 필요합니다'); }

    // 파일 받기 (로그인 필요). 직원이 올린 HTML이 서버 주소에서 실행되지 않도록 sandbox CSP로 내려보냅니다.
    const fm = p.match(/^\/files\/([\w-]+)$/);
    if (fm && req.method === 'GET') {
      const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다');
      const meta = db.tools.flatMap(t => t.files || []).find(f => f.id === fm[1]); const path = new URL(fm[1], UP);
      if (!meta || !existsSync(path)) return err(res, 404, '파일이 없습니다');
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`, 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': 'sandbox', 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Credentials': 'true', 'Vary': 'Origin' });
      return res.end(readFileSync(path));
    }
    const um = p.match(/^\/tools\/([^/]+)\/files(?:\/([\w-]+))?$/);
    if (um) {
      const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다'); if (u.role === 'viewer') return err(res, 403, '수정 권한이 없습니다');
      const t = db.tools.find(x => x.id === decodeURIComponent(um[1]) && !x.deleted); if (!t) return err(res, 404, '없는 툴입니다');
      const stamp = { by: u.email, at: new Date().toISOString() };
      if (req.method === 'POST' && !um[2]) {
        let f; try { f = multipart(await readBuf(req), req.headers['content-type']); } catch { return err(res, 413, '파일이 20MB를 넘습니다'); }
        if (!f || !f.data.length) return err(res, 400, '파일이 없습니다');
        const ext = (f.name.split('.').pop() || '').toLowerCase(); if (!EXT[ext]) return err(res, 400, 'HTML·엑셀·PPT·워드·한글·PDF만 올릴 수 있습니다');
        if (f.data.length > MAXF) return err(res, 413, '파일이 20MB를 넘습니다');
        const kind = ext === 'html' || ext === 'htm' ? 'app' : 'doc', fs = t.files || [], prev = fs.find(x => kind === 'app' ? x.kind === 'app' : x.name === f.name);
        const meta = { id: 'f' + Date.now().toString(36) + randomBytes(3).toString('hex'), name: f.name.slice(0, 120), size: f.data.length, ext, kind, ver: prev ? prev.ver + 1 : 1, ...stamp };
        writeFileSync(new URL(meta.id, UP), f.data);
        if (prev) try { unlinkSync(new URL(prev.id, UP)); } catch {}   // 운영에서는 이전 버전을 보관해도 됩니다
        t.files = [meta, ...fs.filter(x => x !== prev)]; t.upd = stamp;
        db.log.push({ id: t.id, n: t.n, act: '파일', by: u.email, note: (prev ? '새 버전 ' : '추가 ') + meta.name, at: stamp.at, chg: ['파일: ' + meta.name] }); persist();
        return send(res, 200, t);
      }
      if (req.method === 'DELETE' && um[2]) {
        const f = (t.files || []).find(x => x.id === um[2]); if (!f) return err(res, 404, '파일이 없습니다');
        t.files = t.files.filter(x => x !== f); try { unlinkSync(new URL(f.id, UP)); } catch {}
        db.log.push({ id: t.id, n: t.n, act: '파일', by: u.email, note: '삭제 ' + f.name, at: stamp.at, chg: ['파일 삭제: ' + f.name] }); persist();
        return send(res, 200, t);
      }
    }
    // 월간 마감 리포트 (부서 담당자가 HTML 업로드). 보기·받기는 로그인 필요, 올리기는 같은 팀 또는 admin
    if (p === '/reports' && req.method === 'GET') {
      const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다');
      const ym = url.searchParams.get('month') || ''; if (!/^\d{4}-\d{2}$/.test(ym)) return err(res, 400, '월을 확인해 주세요');
      db.reports = db.reports || {}; return send(res, 200, db.reports[ym] || {});
    }
    const rf = p.match(/^\/reports\/file\/([\w-]+)$/);
    if (rf && req.method === 'GET') {
      const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다');
      const meta = Object.values(db.reports || {}).flatMap(m => Object.values(m).flat()).find(f => f.id === rf[1]), path = new URL(rf[1], UP);
      if (!meta || !existsSync(path)) return err(res, 404, '파일이 없습니다');
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox', 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Credentials': 'true', 'Vary': 'Origin' });
      return res.end(readFileSync(path));
    }
    const ru = p.match(/^\/reports\/(\d{4}-\d{2})\/([^/]+)$/);
    if (ru && req.method === 'POST') {
      const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다');
      const ym = ru[1], team = decodeURIComponent(ru[2]);
      if (u.role !== 'admin' && u.team && u.team !== team) return err(res, 403, '내 팀 리포트만 올릴 수 있습니다');
      let f; try { f = multipart(await readBuf(req), req.headers['content-type']); } catch { return err(res, 413, '파일이 20MB를 넘습니다'); }
      if (!f || !f.data.length) return err(res, 400, '파일이 없습니다');
      if (!/\.html?$/i.test(f.name)) return err(res, 400, 'HTML 파일만 올릴 수 있습니다');
      db.reports = db.reports || {}; const M = db.reports[ym] || (db.reports[ym] = {}), L = M[team] || [];
      const meta = { id: 'r' + Date.now().toString(36) + randomBytes(3).toString('hex'), name: f.name.slice(0, 120), size: f.data.length, ver: (L[0] ? L[0].ver : 0) + 1, at: new Date().toISOString(), by: u.email };
      writeFileSync(new URL(meta.id, UP), f.data); M[team] = [meta, ...L]; persist();   // 이전 버전도 보관
      return send(res, 200, M);
    }
    // 공장 가동 · 사료 출고 (생산·출고 담당자 매일 입력). 읽기는 누구나, 쓰기는 editor 이상
    if (p === '/ops') {
      db.ops = db.ops || {};
      if (req.method === 'GET') return send(res, 200, db.ops);
      if (req.method === 'POST') {
        const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다'); if (u.role === 'viewer') return err(res, 403, '입력 권한이 없습니다');
        const b = await body(req), d = String(b.d || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return err(res, 400, '기준일을 확인해 주세요');
        const n = v => v == null || v === '' ? null : (isFinite(+v) && +v >= 0 ? +v : null);
        db.ops[d] = { status: ['ok', 'warn', 'stop'].includes(b.status) ? b.status : 'ok', rate: n(b.rate), prod: n(b.prod), memo: String(b.memo || '').slice(0, 60),
          ship: n(b.ship), trucks: n(b.trucks), shipL: n(b.shipL), shipP: n(b.shipP), by: u.email };
        const ks = Object.keys(db.ops).sort(); ks.slice(0, -400).forEach(k => delete db.ops[k]);
        persist(); return send(res, 200, db.ops);
      }
    }
    // 양돈·양계 산지 시세 (담당자 매일 입력). 읽기는 누구나, 쓰기는 editor 이상
    if (p === '/indicators/manual') {
      db.ind = db.ind || {};
      if (req.method === 'GET') return send(res, 200, db.ind);
      if (req.method === 'POST') {
        const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다'); if (u.role === 'viewer') return err(res, 403, '입력 권한이 없습니다');
        const b = await body(req), d = String(b.d || ''), ok = ['pig', 'egg_l', 'broiler', 'spent'];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return err(res, 400, '기준일을 확인해 주세요');
        for (const [k, v] of Object.entries(b.values || {})) {
          if (!ok.includes(k) || !(+v > 0 && +v < 1e7)) continue;
          db.ind[k] = (db.ind[k] || []).filter(x => x.d !== d); db.ind[k].push({ d, v: +v, src: String(b.src || '').slice(0, 60), by: u.email });
          db.ind[k].sort((a, c) => a.d.localeCompare(c.d)); db.ind[k] = db.ind[k].slice(-400);
        }
        persist(); return send(res, 200, db.ind);
      }
    }
    if (p === '/tools' && req.method === 'GET') return send(res, 200, db.tools.filter(t => !t.deleted).map(({ deleted, ...t }) => t));
    const m = p.match(/^\/tools(?:\/([^/]+))?(\/history)?$/);
    if (m) {
      const u = who(req); if (!u) return err(res, 401, '로그인이 필요합니다');
      const id = m[1] && decodeURIComponent(m[1]), cur = id && db.tools.find(t => t.id === id && !t.deleted);
      if (m[2]) return cur ? send(res, 200, db.log.filter(l => l.id === id).slice(-10).reverse()) : err(res, 404, '없는 툴입니다');
      if (u.role === 'viewer') return err(res, 403, '수정 권한이 없습니다');
      const b = await body(req), stamp = { by: u.email, at: new Date().toISOString() };
      if (req.method === 'POST' && !id) {
        const t = { id: 't' + Date.now().toString(36), ...clean(b.tool || {}), createdBy: u.email, upd: stamp };
        if (!t.n || !t.x) return err(res, 400, '이름과 설명은 꼭 넣어 주세요');
        if (db.tools.some(x => !x.deleted && x.n === t.n)) return err(res, 409, '같은 이름의 툴이 이미 있습니다');
        db.tools.unshift(t); log(t, '추가', u.email, b.note); persist(); return send(res, 201, t);
      }
      if (!cur) return err(res, 404, '없는 툴입니다');
      if (req.method === 'PUT') {
        const before = { ...cur }, nt = { ...cur, ...clean(b.tool || {}), upd: stamp };
        if (!nt.n || !nt.x) return err(res, 400, '이름과 설명은 꼭 넣어 주세요');
        if (db.tools.some(x => !x.deleted && x.n === nt.n && x.id !== id)) return err(res, 409, '같은 이름의 툴이 이미 있습니다');
        Object.assign(cur, nt); log(cur, '수정', u.email, b.note, before); persist(); return send(res, 200, cur);
      }
      if (req.method === 'DELETE') {
        if (u.role !== 'admin' && cur.createdBy !== u.email) return err(res, 403, '삭제는 관리자나 만든 사람만 할 수 있습니다');
        cur.deleted = true; cur.upd = stamp; log(cur, '삭제', u.email, b.note); persist(); return send(res, 204);
      }
    }
    err(res, 404, '없는 주소입니다');
  } catch (e) { console.error(e); err(res, 500, '서버 오류'); }
}).listen(PORT, () => console.log(`서부AX 참고 서버: http://localhost:${PORT}  (허용 화면 주소 ${ORIGIN})`));
