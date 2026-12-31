// 서부AX 서버 (Vercel Functions + Vercel Blob 비공개 스토어)
// 주소: /api/ax/<경로>  (vercel.json rewrite 가 /api/ax?__p=<경로> 로 넘깁니다)
// API 모양과 권한 규칙은 server/README.md 와 같습니다.
//
// 환경 변수 (Vercel → Project → Settings → Environment Variables)
//   BLOB_READ_WRITE_TOKEN  Blob 스토어 연결 시 자동 생성
//   AX_SECRET              로그인 토큰 서명용 긴 임의 문자열 (필수)
//   AX_ACCESS_CODE         사내 접속코드. 메일 발송을 설정하기 전까지 이 코드로 로그인합니다
//   AX_ADMINS              관리자 메일 (쉼표 구분)
//   AX_DOMAIN              로그인 허용 메일 도메인 (기본 sbfeed.co.kr)
//   RESEND_API_KEY, AX_MAIL_FROM  설정하면 메일 인증코드 방식으로 바뀝니다 (예: 서부AX <noreply@feedsol.co.kr>)
import { createHmac, randomBytes, randomInt, timingSafeEqual, createHash } from 'node:crypto';
import { getJSON, putJSON, putFile, getFile, delFile } from './_lib/store.js';
import SEED from './_lib/seed.js';
import * as SALES from '../sales-core.js';
import * as SLIP from '../slip-core.js';

const DOMAIN = (process.env.AX_DOMAIN || 'sbfeed.co.kr').toLowerCase();
const SECRET = process.env.AX_SECRET || '';
const ACCESS = process.env.AX_ACCESS_CODE || '';
const ADMINS = (process.env.AX_ADMINS || '').toLowerCase().split(/[,\s]+/).filter(Boolean);
const MAIL = process.env.RESEND_API_KEY && process.env.AX_MAIL_FROM;
const MAXF = 4.4 * 1024 * 1024;   // Vercel 함수 요청 한도(4.5MB) 안쪽
const SESSION_H = 24 * 14;        // 로그인 유지 14일

const EXT = { html: 'HTML', htm: 'HTML', xlsx: '엑셀', xls: '엑셀', xlsm: '엑셀', csv: '엑셀', pptx: 'PPT', ppt: 'PPT', docx: '워드', doc: '워드', hwp: '한글', hwpx: '한글', pdf: 'PDF' };
const STAGES = ['아이디어', 'PoC', '시범', '정착'];

class HttpErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const E = (code, msg) => { throw new HttpErr(code, msg); };
const H = s => createHash('sha256').update(String(s) + SECRET).digest('hex');
const now = () => new Date().toISOString();
const uid = p => p + Date.now().toString(36) + randomBytes(4).toString('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// ---- 토큰 (서버에 세션을 두지 않는 서명 토큰) ----
const b64 = s => Buffer.from(s).toString('base64url');
const sign = s => createHmac('sha256', SECRET).update(s).digest('base64url');
const makeToken = email => { const p = b64(JSON.stringify({ e: email, x: Date.now() + SESSION_H * 36e5, n: randomBytes(6).toString('hex') })); return p + '.' + sign(p); };
const readToken = t => { const [p, s] = String(t || '').split('.'); if (!p || !s || !safeEq(sign(p), s)) return null; try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.x > Date.now() ? o : null; } catch { return null; } };

const pub = u => ({ email: u.email, name: u.name, team: u.team || '', role: u.role, srole: u.srole || '', srep: u.srep || '', sdealer: u.sdealer || '', slip: u.slip || '' });
async function who(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  const o = readToken(t); if (!o) return null;
  const users = await getJSON('users', {}); const u = users[o.e];
  if (!u || u.active === false) return null;
  if (ADMINS.includes(u.email)) u.role = 'admin';
  return u;
}
const need = async req => (await who(req)) || E(401, '로그인이 필요합니다');
const editor = u => { if (u.role === 'viewer') E(403, '수정 권한이 없습니다'); return u; };

// ---- 요청 읽기 ----
const rawBody = req => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > MAXF + 2e5) { no(new HttpErr(413, '파일이 4MB를 넘습니다')); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });
async function json(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const b = await rawBody(req); try { return JSON.parse(b.toString('utf8') || '{}'); } catch { return {}; }
}
async function multipart(req) {
  const ct = req.headers['content-type'] || '', m = ct.match(/boundary=(?:"([^"]+)"|([^;]+))/); if (!m) return null;
  const buf = await rawBody(req), b = Buffer.from('--' + (m[1] || m[2]));
  let i = buf.indexOf(b);
  while (i !== -1) {
    const s = i + b.length + 2, he = buf.indexOf('\r\n\r\n', s); if (he < 0) break;
    const head = buf.slice(s, he).toString('utf8'), nx = buf.indexOf(b, he); if (nx < 0) break;
    const fn = head.match(/filename\*?=(?:UTF-8'')?"?([^";\r\n]*)"?/i);
    if (fn) { let name = fn[1]; try { name = decodeURIComponent(name); } catch {} return { name: name.split(/[\\/]/).pop(), data: buf.slice(he + 4, nx - 2) }; }
    i = nx;
  }
  return null;
}

// ---- 응답 ----
const send = (res, code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(body === undefined ? '' : JSON.stringify(body)); };
const sendFile = (res, buf, name) => {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', 'sandbox');
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(buf);
};

// ---- 메일 ----
async function mailCode(to, code) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.AX_MAIL_FROM, to: [to], subject: `[서부AX] 로그인 인증 코드 ${code}`,
      text: `서부AX 로그인 인증 코드: ${code}\n\n10분 안에 입력해 주세요. 직접 요청하지 않았다면 이 메일은 무시하세요.`,
      html: `<div style="font-family:sans-serif;font-size:15px;color:#191c22"><p>서부AX 로그인 인증 코드</p><p style="font-size:30px;font-weight:800;letter-spacing:6px;color:#12358f">${code}</p><p style="color:#5b6270">10분 안에 입력해 주세요. 직접 요청하지 않았다면 이 메일은 무시하세요.</p></div>` })
  });
  if (!r.ok) E(502, '메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요');
}

// ---- 툴 ----
const clean = t => ({ n: String(t.n || '').trim().slice(0, 40), x: String(t.x || '').trim().slice(0, 200),
  g: (Array.isArray(t.g) ? t.g : []).map(String).slice(0, 10), s: STAGES.includes(t.s) ? t.s : 'PoC',
  p: Math.max(0, Math.min(100, +t.p || 0)), h: Math.max(0, +t.h || 0), m: String(t.m || '').slice(0, 40),
  u: Math.max(0, +t.u || 0), f: t.f ? 1 : 0, teams: Array.isArray(t.teams) ? t.teams.map(String).slice(0, 30) : null,
  url: /^https?:\/\/\S+$/.test(t.url || '') ? t.url : '' });
const FL = { n: '이름', x: '설명', s: '단계', p: '진척률', h: '절감 시간', m: '만든 곳', u: '사용자', url: '주소', g: '부서', teams: '보일 팀', f: '현장 제작' };
const loadTools = async () => { let t = await getJSON('tools', null); if (!t) { t = SEED.map(x => ({ ...x })); await putJSON('tools', t); } return t; };
async function addLog(entry) { const L = await getJSON('toollog', []); L.push(entry); await putJSON('toollog', L.slice(-2000)); }

// ---- 전표 증빙 읽기 (Gemini → 실패 시 Claude) ----
const kstDay = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const RPROMPT = `이 이미지는 한국의 영수증·카드전표·세금계산서·계산서·현금영수증 중 하나다. 보이는 값만 읽어 JSON 하나로 답한다. 추측하지 말고 안 보이면 빈 문자열이나 0.
{"doc":"법인카드|세금계산서|계산서|현금영수증|간이영수증 중 하나(카드 매출전표는 법인카드)","date":"YYYY-MM-DD","time":"HH:MM","vendor":"가맹점·공급자 상호","bizno":"공급자 사업자번호 숫자 10자리","supply":공급가액 숫자,"vat":부가세 숫자,"total":합계 숫자,"item":"주요 품목 한 줄","approval":"카드 승인번호","tax":"과세|면세"}`;
async function readReceipt(buf, mime) {
  const data = buf.toString('base64'), gk = process.env.GEMINI_API_KEY, ak = process.env.ANTHROPIC_API_KEY; let txt = '', via = '';
  if (gk) for (const m of [process.env.GEMINI_MODEL_FLASH || 'gemini-3.5-flash', 'gemini-flash-latest']) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${gk}`, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data } }, { text: RPROMPT }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }) });
      if (!r.ok) continue; const j = await r.json(); txt = (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join(''); if (txt) { via = 'Gemini'; break; }
    } catch {}
  }
  if (!txt && ak && mime !== 'image/heic') {
    try {
      const blk = mime === 'application/pdf' ? { type: 'document', source: { type: 'base64', media_type: mime, data } } : { type: 'image', source: { type: 'base64', media_type: mime, data } };
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': ak, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5', max_tokens: 800, messages: [{ role: 'user', content: [blk, { type: 'text', text: RPROMPT + '\nJSON만 답한다.' }] }] }) });
      if (r.ok) { const j = await r.json(); txt = (j.content || []).map(x => x.text || '').join(''); via = 'Claude'; }
    } catch {}
  }
  if (!txt) E(502, 'AI가 증빙을 읽지 못했습니다. 직접 입력해 주세요');
  let o = {}; try { o = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)); } catch { E(502, 'AI 답을 해석하지 못했습니다. 직접 입력해 주세요'); }
  const n = v => Math.max(0, Math.round(+String(v || 0).replace(/[^\d.-]/g, '') || 0));
  let supply = n(o.supply), vat = n(o.vat); const tot = n(o.total), tax = o.tax === '면세' ? '면세' : '과세';
  if (!supply && tot) { if (tax === '과세') { supply = Math.round(tot / 1.1); vat = tot - supply; } else supply = tot; }
  return { via, doc: SLIP.DOCS.includes(o.doc) ? o.doc : '', date: /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : '', time: /^\d{1,2}:\d{2}$/.test(o.time || '') ? o.time : '',
    vendor: String(o.vendor || '').slice(0, 60), bizno: String(o.bizno || '').replace(/\D/g, '').slice(0, 10), supply, vat, tax, item: String(o.item || '').slice(0, 120), approval: String(o.approval || '').replace(/[^\dA-Za-z]/g, '').slice(0, 20) };
}

// ---- 라우터 ----
async function route(req, res, p, q) {
  const M = req.method;

  if (p === '/health') return send(res, 200, { ok: true, storage: process.env.BLOB_READ_WRITE_TOKEN ? 'blob' : (process.env.AX_LOCAL_DIR ? 'local' : 'none'), auth: MAIL ? 'mail' : (ACCESS ? 'access' : 'off') });

  // 로그인
  if (p === '/auth/code' && M === 'POST') {
    const { email = '' } = await json(req), e = String(email).toLowerCase().trim();
    if (!new RegExp(`^[a-z0-9._-]{2,40}@${DOMAIN.replace(/\./g, '\\.')}$`).test(e)) E(400, `@${DOMAIN} 메일만 로그인할 수 있습니다`);
    const codes = await getJSON('codes', {}), c = codes[e] || {}, t = Date.now();
    c.req = (c.req || []).filter(x => t - x < 6e5); if (c.req.length >= 3) E(429, '잠시 후 다시 시도해 주세요');
    c.req.push(t);
    if (MAIL) {
      const code = String(randomInt(0, 1e6)).padStart(6, '0');
      Object.assign(c, { h: H(code), exp: t + 6e5, tries: 0 }); codes[e] = c; await putJSON('codes', codes);
      await mailCode(e, code); return send(res, 200, { ok: true, mode: 'mail' });
    }
    if (!ACCESS) E(503, '로그인 설정이 아직 끝나지 않았습니다. AX 전략본부에 문의해 주세요');
    codes[e] = c; await putJSON('codes', codes);
    return send(res, 200, { ok: true, mode: 'access' });
  }
  if (p === '/auth/verify' && M === 'POST') {
    const b = await json(req), e = String(b.email || '').toLowerCase().trim(), code = String(b.code || '').trim();
    if (!new RegExp(`^[a-z0-9._-]{2,40}@${DOMAIN.replace(/\./g, '\\.')}$`).test(e)) E(400, `@${DOMAIN} 메일만 로그인할 수 있습니다`);
    const codes = await getJSON('codes', {}), c = codes[e] || {}, t = Date.now();
    if (c.lock && c.lock > t) E(429, '여러 번 틀려 15분 동안 막혔습니다. 잠시 후 다시 시도해 주세요');
    let ok;
    if (MAIL) { if (!c.h || c.exp < t) E(400, '인증 코드가 만료되었습니다. 다시 받아 주세요'); ok = safeEq(c.h, H(code)); }
    else { if (!ACCESS) E(503, '로그인 설정이 아직 끝나지 않았습니다'); ok = safeEq(code.toUpperCase(), ACCESS.toUpperCase()); }
    if (!ok) { c.tries = (c.tries || 0) + 1; if (c.tries >= 5) { c.lock = t + 9e5; c.tries = 0; } codes[e] = c; await putJSON('codes', codes); E(400, MAIL ? '인증 코드가 맞지 않습니다' : '사내 접속코드가 맞지 않습니다'); }
    delete codes[e]; await putJSON('codes', codes);
    const users = await getJSON('users', {});
    if (users[e] && users[e].active === false) E(403, '사용이 중지된 계정입니다');
    const u = users[e] || (users[e] = { email: e, name: e.split('@')[0], team: '', role: 'editor', active: true, since: now() });
    if (ADMINS.includes(e)) u.role = 'admin';
    u.last = now(); await putJSON('users', users);
    return send(res, 200, { token: makeToken(e), user: pub(u) });
  }
  if (p === '/auth/logout' && M === 'POST') return send(res, 204);
  if (p === '/auth/me') return send(res, 200, pub(await need(req)));
  if (p === '/auth/profile' && M === 'POST') {   // 내 이름·팀 설정
    const u = await need(req), b = await json(req), users = await getJSON('users', {}), me = users[u.email];
    if (b.name) me.name = String(b.name).trim().slice(0, 20);
    if (b.team !== undefined) me.team = String(b.team).trim().slice(0, 30);
    await putJSON('users', users); return send(res, 200, pub(me));
  }
  if (p === '/users' && M === 'GET') {   // 관리자: 사용자 목록
    const u = await need(req); if (u.role !== 'admin') E(403, '관리자만 볼 수 있습니다');
    return send(res, 200, Object.values(await getJSON('users', {})).map(x => ({ ...pub(x), active: x.active !== false, last: x.last || '' })));
  }
  const usm = p.match(/^\/users\/([^/]+)$/);
  if (usm && M === 'PUT') {   // 관리자: 역할·팀·사용 중지
    const u = await need(req); if (u.role !== 'admin') E(403, '관리자만 바꿀 수 있습니다');
    const users = await getJSON('users', {}), t = users[decodeURIComponent(usm[1]).toLowerCase()]; if (!t) E(404, '없는 사용자입니다');
    const b = await json(req);
    if (['admin', 'editor', 'viewer'].includes(b.role)) t.role = b.role;
    if (b.team !== undefined) t.team = String(b.team).slice(0, 30);
    if (b.name) t.name = String(b.name).slice(0, 20);
    if (b.active !== undefined) t.active = !!b.active;
    if (b.srole !== undefined) t.srole = ['rep', 'mgr', 'mkt', 'dealer', ''].includes(b.srole) ? b.srole : '';
    if (b.srep !== undefined) t.srep = String(b.srep).slice(0, 20);
    if (b.sdealer !== undefined) t.sdealer = String(b.sdealer).slice(0, 20);
    if (b.slip !== undefined) t.slip = b.slip === 'acct' ? 'acct' : '';
    await putJSON('users', users); return send(res, 200, { ...pub(t), active: t.active !== false });
  }

  // 툴 첨부 파일 받기
  const fm = p.match(/^\/files\/([\w-]+)$/);
  if (fm && M === 'GET') {
    await need(req);
    const tools = await loadTools(), meta = tools.flatMap(t => t.files || []).find(f => f.id === fm[1]);
    const buf = meta && await getFile(meta.id); if (!buf) E(404, '파일이 없습니다');
    return sendFile(res, buf, meta.name);
  }
  // 툴 첨부 올리기·지우기
  const um = p.match(/^\/tools\/([^/]+)\/files(?:\/([\w-]+))?$/);
  if (um) {
    const u = editor(await need(req));
    const tools = await loadTools(), t = tools.find(x => x.id === decodeURIComponent(um[1]) && !x.deleted); if (!t) E(404, '없는 툴입니다');
    const stamp = { by: u.email, at: now() };
    if (M === 'POST' && !um[2]) {
      const f = await multipart(req); if (!f || !f.data.length) E(400, '파일이 없습니다');
      const ext = (f.name.split('.').pop() || '').toLowerCase(); if (!EXT[ext]) E(400, 'HTML·엑셀·PPT·워드·한글·PDF만 올릴 수 있습니다');
      if (f.data.length > MAXF) E(413, '파일이 4MB를 넘습니다');
      const kind = ext === 'html' || ext === 'htm' ? 'app' : 'doc', fs = t.files || [], prev = fs.find(x => kind === 'app' ? x.kind === 'app' : x.name === f.name);
      const meta = { id: uid('f'), name: f.name.slice(0, 120), size: f.data.length, ext, kind, ver: prev ? prev.ver + 1 : 1, ...stamp };
      await putFile(meta.id, f.data);
      if (prev) await delFile(prev.id);
      t.files = [meta, ...fs.filter(x => x !== prev)]; t.upd = stamp;
      await putJSON('tools', tools);
      await addLog({ id: t.id, n: t.n, act: '파일', by: u.email, note: (prev ? '새 버전 ' : '추가 ') + meta.name, at: stamp.at, chg: ['파일: ' + meta.name] });
      return send(res, 200, t);
    }
    if (M === 'DELETE' && um[2]) {
      const f = (t.files || []).find(x => x.id === um[2]); if (!f) E(404, '파일이 없습니다');
      t.files = t.files.filter(x => x !== f); await delFile(f.id); t.upd = stamp;
      await putJSON('tools', tools);
      await addLog({ id: t.id, n: t.n, act: '파일', by: u.email, note: '삭제 ' + f.name, at: stamp.at, chg: ['파일 삭제: ' + f.name] });
      return send(res, 200, t);
    }
  }

  // 월간 마감 리포트
  if (p === '/reports' && M === 'GET') {
    await need(req); const ym = q.get('month') || ''; if (!/^\d{4}-\d{2}$/.test(ym)) E(400, '월을 확인해 주세요');
    return send(res, 200, (await getJSON('reports', {}))[ym] || {});
  }
  const rf = p.match(/^\/reports\/file\/([\w-]+)$/);
  if (rf && M === 'GET') {
    await need(req);
    const meta = Object.values(await getJSON('reports', {})).flatMap(m => Object.values(m).flat()).find(f => f.id === rf[1]);
    const buf = meta && await getFile(meta.id); if (!buf) E(404, '파일이 없습니다');
    return sendFile(res, buf, meta.name);
  }
  const ru = p.match(/^\/reports\/(\d{4}-\d{2})\/([^/]+)$/);
  if (ru && M === 'POST') {
    const u = await need(req), ym = ru[1], team = decodeURIComponent(ru[2]);
    if (u.role !== 'admin' && u.team && u.team !== team) E(403, '내 팀 리포트만 올릴 수 있습니다');
    const f = await multipart(req); if (!f || !f.data.length) E(400, '파일이 없습니다');
    if (!/\.html?$/i.test(f.name)) E(400, 'HTML 파일만 올릴 수 있습니다');
    if (f.data.length > MAXF) E(413, '파일이 4MB를 넘습니다');
    const R = await getJSON('reports', {}), Mo = R[ym] || (R[ym] = {}), L = Mo[team] || [];
    const meta = { id: uid('r'), name: f.name.slice(0, 120), size: f.data.length, ver: (L[0] ? L[0].ver : 0) + 1, at: now(), by: u.email };
    await putFile(meta.id, f.data); Mo[team] = [meta, ...L]; await putJSON('reports', R);
    return send(res, 200, Mo);
  }

  // 공장 가동 · 사료 출고
  if (p === '/ops') {
    if (M === 'GET') return send(res, 200, await getJSON('ops', {}));
    if (M === 'POST') {
      const u = editor(await need(req)), b = await json(req), d = String(b.d || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) E(400, '기준일을 확인해 주세요');
      const n = v => v == null || v === '' ? null : (isFinite(+v) && +v >= 0 ? +v : null), ops = await getJSON('ops', {});
      ops[d] = { status: ['ok', 'warn', 'stop'].includes(b.status) ? b.status : 'ok', rate: n(b.rate), prod: n(b.prod), memo: String(b.memo || '').slice(0, 60),
        ship: n(b.ship), trucks: n(b.trucks), shipL: n(b.shipL), shipP: n(b.shipP), by: u.email };
      Object.keys(ops).sort().slice(0, -400).forEach(k => delete ops[k]);
      await putJSON('ops', ops); return send(res, 200, ops);
    }
  }
  // 양돈·양계 산지 시세
  if (p === '/indicators/manual') {
    if (M === 'GET') return send(res, 200, await getJSON('ind', {}));
    if (M === 'POST') {
      const u = editor(await need(req)), b = await json(req), d = String(b.d || ''), ok = ['pig', 'egg_l', 'broiler', 'spent'];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) E(400, '기준일을 확인해 주세요');
      const ind = await getJSON('ind', {});
      for (const [k, v] of Object.entries(b.values || {})) {
        if (!ok.includes(k) || !(+v > 0 && +v < 1e7)) continue;
        ind[k] = (ind[k] || []).filter(x => x.d !== d); ind[k].push({ d, v: +v, src: String(b.src || '').slice(0, 60), by: u.email });
        ind[k].sort((a, c) => a.d.localeCompare(c.d)); ind[k] = ind[k].slice(-400);
      }
      await putJSON('ind', ind); return send(res, 200, ind);
    }
  }

  // 세일즈 (1차: 역할 권한·공용 저장·변경 이력·업무 요청·타임라인·현황판·목표)
  if (p === '/sales') {
    const u = await need(req);
    let w = u.srole ? { role: u.srole, rep: u.srep, dealer: u.sdealer } : (u.role === 'admin' ? { role: 'mgr' } : null);
    let doc = await getJSON('sales', null); if (!doc) { doc = SALES.seed(); await putJSON('sales', doc); } else if (SALES.upgrade(doc)) await putJSON('sales', doc);
    // 역할 미리보기: 관리자는 언제나, 그 밖의 임직원은 시범(가상) 데이터일 때만. as=rep:rA / dealer:dA / mkt / mgr
    const as = q.get('as'), preview = u.role === 'admin' || doc.sample;
    if (preview && as) { const [r, id] = as.split(':'); if (SALES.ROLES[r]) w = { role: r, rep: r === 'rep' ? id : '', dealer: r === 'dealer' ? id : '' }; }
    if (!w && doc.sample) w = { role: 'rep', rep: 'rA' };
    if (!w) E(403, '세일즈 권한이 아직 없습니다. AX 전략본부에 역할 배정을 요청해 주세요');
    if (M === 'POST') {
      const b = await json(req);
      try { SALES.apply(doc, w, b.op || {}); } catch (e) { E(400, e.message); }
      await putJSON('sales', doc);
    }
    return send(res, 200, { ...SALES.view(doc, w), admin: u.role === 'admin' });
  }

  // 전표 (경비·출장·매입·매출) — 규칙은 slip-core.js
  if (p === '/slip' || p.startsWith('/slip/')) {
    const u = await need(req), today = kstDay();
    let doc = await getJSON('slip', null); if (!doc) { doc = SLIP.seed(today); await putJSON('slip', doc); }
    doc.files = doc.files || {};
    let w = { role: u.slip === 'acct' || u.role === 'admin' ? 'acct' : 'me', email: u.email, name: u.name || u.email.split('@')[0], team: u.team || '' };
    const as = q.get('as');   // 시범 데이터일 때(또는 관리자) 역할 미리보기: me / acct
    if (doc.sample && (as === 'me' || as === 'acct')) w = as === 'me' ? { role: 'me', email: 'sample:a', name: '영업 A', team: '영업부' } : { ...w, role: 'acct' };
    else if (doc.sample && !as && w.role === 'me') w = { role: 'me', email: 'sample:a', name: '영업 A', team: '영업부' };
    const fid = p.match(/^\/slip\/file\/([\w-]+)$/);
    if (fid && M === 'GET') {
      const f = doc.files[fid[1]]; if (!f) E(404, '파일이 없습니다');
      if (!(w.role === 'acct' || f.by === w.email || f.by === u.email || doc.slips.some(s => s.file && s.file.id === fid[1] && SLIP.can.see(w, s)))) E(403, '볼 수 없는 증빙입니다');
      const buf = await getFile(fid[1]); if (!buf) E(404, '파일이 없습니다'); return sendFile(res, buf, f.name);
    }
    if (p === '/slip/file' && M === 'POST') {
      const f = await multipart(req); if (!f || !f.data.length) E(400, '파일이 없습니다');
      const ext = (f.name.split('.').pop() || '').toLowerCase(), MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', pdf: 'application/pdf' };
      if (!MIME[ext]) E(400, '사진(JPG·PNG·WEBP)이나 PDF만 올릴 수 있습니다'); if (f.data.length > MAXF) E(413, '파일이 4MB를 넘습니다');
      const id = uid('r'); await putFile(id, f.data);
      doc.files[id] = { by: w.email, name: f.name.slice(0, 80), mime: MIME[ext], at: today, size: f.data.length }; await putJSON('slip', doc);
      return send(res, 200, { id, name: doc.files[id].name, mime: MIME[ext] });
    }
    if (p === '/slip/read' && M === 'POST') {   // 증빙을 AI가 읽어 칸을 채웁니다 (사람이 확인 후 저장)
      const b = await json(req), f = doc.files[b.id]; if (!f) E(404, '먼저 증빙을 올려 주세요');
      const buf = await getFile(b.id); if (!buf) E(404, '파일이 없습니다');
      return send(res, 200, await readReceipt(buf, f.mime));
    }
    if (p === '/slip' && M === 'POST') {
      const b = await json(req); let r;
      try { r = SLIP.apply(doc, w, b.op || {}, today); } catch (e) { E(400, e.message); }
      await putJSON('slip', doc);
      return send(res, 200, { ...SLIP.view(doc, w, today), admin: u.role === 'admin', res: r && r.id ? r.id : r });
    }
    if (p === '/slip') return send(res, 200, { ...SLIP.view(doc, w, today), admin: u.role === 'admin' });
  }

  // 툴 허브
  if (p === '/tools' && M === 'GET') return send(res, 200, (await loadTools()).filter(t => !t.deleted).map(({ deleted, ...t }) => t));
  const m = p.match(/^\/tools(?:\/([^/]+))?(\/history)?$/);
  if (m) {
    const u = await need(req), id = m[1] && decodeURIComponent(m[1]);
    if (m[2]) { const L = await getJSON('toollog', []); return send(res, 200, L.filter(l => l.id === id).slice(-10).reverse()); }
    editor(u);
    const tools = await loadTools(), cur = id && tools.find(t => t.id === id && !t.deleted), b = await json(req), stamp = { by: u.email, at: now() };
    if (M === 'POST' && !id) {
      const t = { id: uid('t'), ...clean(b.tool || {}), createdBy: u.email, upd: stamp };
      if (!t.n || !t.x) E(400, '이름과 설명은 꼭 넣어 주세요');
      if (tools.some(x => !x.deleted && x.n === t.n)) E(409, '같은 이름의 툴이 이미 있습니다');
      tools.unshift(t); await putJSON('tools', tools);
      await addLog({ id: t.id, n: t.n, act: '추가', by: u.email, note: String(b.note || '').slice(0, 100), at: stamp.at, chg: ['추가'] });
      return send(res, 201, t);
    }
    if (!cur) E(404, '없는 툴입니다');
    if (M === 'PUT') {
      const before = { ...cur }, nt = { ...cur, ...clean(b.tool || {}), upd: stamp };
      if (!nt.n || !nt.x) E(400, '이름과 설명은 꼭 넣어 주세요');
      if (tools.some(x => !x.deleted && x.n === nt.n && x.id !== id)) E(409, '같은 이름의 툴이 이미 있습니다');
      Object.assign(cur, nt); await putJSON('tools', tools);
      await addLog({ id: cur.id, n: cur.n, act: '수정', by: u.email, note: String(b.note || '').slice(0, 100), at: stamp.at, chg: Object.keys(FL).filter(k => JSON.stringify(before[k]) !== JSON.stringify(cur[k])).map(k => FL[k]) });
      return send(res, 200, cur);
    }
    if (M === 'DELETE') {
      if (u.role !== 'admin' && cur.createdBy !== u.email) E(403, '삭제는 관리자나 만든 사람만 할 수 있습니다');
      cur.deleted = true; cur.upd = stamp; await putJSON('tools', tools);
      await addLog({ id: cur.id, n: cur.n, act: '삭제', by: u.email, note: String(b.note || '').slice(0, 100), at: stamp.at, chg: ['삭제'] });
      return send(res, 204);
    }
  }
  E(404, '없는 주소입니다');
}

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  let p = url.searchParams.get('__p');
  if (p == null) p = url.pathname.replace(/^\/api\/ax/, '');
  p = '/' + String(p).replace(/^\/+/, '').replace(/\/+$/, '');
  url.searchParams.delete('__p');
  try {
    if (!SECRET && p !== '/health') E(503, '서버 설정이 아직 끝나지 않았습니다 (AX_SECRET)');
    // 같은 사이트 화면에서 온 쓰기 요청만 받습니다
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const o = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
      if (o && host && new URL(o).host !== host) E(403, '허용되지 않은 요청입니다');
    }
    await route(req, res, p, url.searchParams);
  } catch (e) {
    if (e instanceof HttpErr) return send(res, e.code, { message: e.message });
    console.error(e); send(res, 500, { message: '서버 오류가 났습니다. 잠시 후 다시 시도해 주세요' });
  }
}
