// 서부AX 전표 — 화면(브라우저)과 서버(api/ax.js)가 함께 쓰는 규칙
// 계정 추천 · 점검(증빙·부가세·사업자번호·중복·기한) · 분개 · 더존 업로드 파일
// 계정코드는 더존 기본 계정표 예시입니다. 회사 계정표에 맞게 [설정]에서 바꿉니다.

export const TYPES = {
  exp: ['경비·법인카드', '식대·주유·소모품 등 법인카드나 개인 지출'],
  trip: ['출장·차량', '유류비(km)·통행료·주차·숙박·일비'],
  buy: ['매입', '원료·부재료·운반비 등 세금계산서·계산서'],
  sale: ['매출·출고', '사료 출고분 거래처 매출'],
};
export const ST = { draft: '작성 중', sub: '제출', ok: '승인', rej: '반려', post: '더존 반영' };
export const ROLES = { me: '작성자', acct: '회계 담당' };
export const DOCS = ['법인카드', '세금계산서', '계산서', '현금영수증', '간이영수증', '증빙 없음'];
export const TAX = ['과세', '면세', '불공제'];
export const DEPTS = ['영업부', '마케팅팀', '사업지원팀', '경영지원팀', '계열화사업팀', '구매팀', '연구소', '생산팀', '품질경영팀'];
const MFG = ['생산팀', '품질경영팀'];   // 제조원가(5xx) 계정을 쓰는 부서

// 계정: key → [이름, 판관비 코드, 제조원가 코드]  (BS 계정은 하나만)
export const ACCTS = {
  meal: ['복리후생비', '811', '511'], ent: ['기업업무추진비(접대비)', '813', '513'], trav: ['여비교통비', '812', '512'],
  car: ['차량유지비', '822', '522'], tel: ['통신비', '814', '514'], supp: ['소모품비', '830', '530'], fee: ['지급수수료', '831', '531'],
  ship: ['운반비', '824', '524'], edu: ['교육훈련비', '825', '525'], print: ['도서인쇄비', '826', '526'], ad: ['광고선전비', '833', '833'],
  repair: ['수선비', '820', '520'], taxx: ['세금과공과', '817', '517'],
  raw: ['원재료', '153'], sub: ['부재료', '162'], goods: ['상품', '146'],
  vatin: ['부가세대급금', '135'], vatout: ['부가세예수금', '255'], ar: ['외상매출금', '108'], ap: ['외상매입금', '251'],
  pay: ['미지급금', '253'], sale: ['제품매출', '404'], gsale: ['상품매출', '401'], disc: ['매출할인', '406'],
};
export const EXP_ACCTS = ['meal', 'ent', 'trav', 'car', 'tel', 'supp', 'fee', 'ship', 'edu', 'print', 'ad', 'repair', 'taxx'];
export const BUY_ACCTS = ['raw', 'sub', 'goods', 'ship', 'supp', 'repair', 'fee'];
export const TRIP_K = { km: ['자가차량 유류비', 'car'], toll: ['통행료', 'trav'], park: ['주차비', 'trav'], hotel: ['숙박비', 'trav'], daily: ['일비', 'trav'], fare: ['대중교통·택시', 'trav'] };

export const DEF_SET = { close: 5, due: 7, kmRate: 250, entLimit: 30000, proofLimit: 30000, codes: {}, names: {}, unit: '', deptCode: '', empNo: '', car: '', site: '', memoFmt: true };
// 회사 계정표(코드·이름)와 거래처별 처리 방식은 공개 저장소에 두지 않습니다.
// 로그인 후 서버(비공개 저장소)의 회사 공통 설정(doc.settings.co)에서 불러옵니다. 없으면 더존 기본 계정표 예시.
const CO = doc => (doc && doc.settings && doc.settings.co) || {};
export const known = (k, doc) => !!((CO(doc).codes || {})[k] || (doc && doc.settings && doc.settings.codes || {})[k]);
export const code = (doc, k, dept) => { const a = ACCTS[k]; if (!a) return ''; const c = (doc && doc.settings && doc.settings.codes || {})[k] || (CO(doc).codes || {})[k]; if (c) return c; return MFG.includes(dept) && a[2] ? a[2] : a[1]; };
export const aname = (k, doc) => (doc && doc.settings && doc.settings.names || {})[k] || (CO(doc).names || {})[k] || (ACCTS[k] || [k])[0];

// ---- 계정 추천 (가맹점명·품목·적요로) ----
const RULES = [
  [/시세\s?문자|시세\s?정보|시세정보료|수신거부|문자\s?발송|SMS|LMS/i, 'ad', '거래처 시세 문자 → 광고선전비(홍보)'],
  [/주유|오일|에너지|칼텍스|S-?OIL|충전소|세차|정비|타이어|카센터|자동차|엔진오일/i, 'car', '주유·차량 정비'],
  [/하이패스|통행료|도로공사|톨게이트|주차|파킹|KTX|코레일|SRT|고속버스|시외버스|항공|택시|카카오\s?T|호텔|모텔|숙박|리조트|펜션/i, 'trav', '교통·숙박'],
  [/택배|퀵|화물|대한통운|로젠|한진|우체국택배|용차|운송/i, 'ship', '운반·택배'],
  [/우편|통신|KT|SKT|LG\s?U|인터넷|휴대폰/i, 'tel', '통신'],
  [/교육|세미나|연수|학회|강의|워크숍/i, 'edu', '교육'],
  [/서점|도서|문고|인쇄|출력|교보|영풍/i, 'print', '도서·인쇄'],
  [/수수료|등기|공증|법무|세무|노무|협회비|회비|정보이용|구독|이용료|플랫폼|솔루션/i, 'fee', '수수료'],
  [/옥수수|대두박|소맥|밀기울|단백피|곡물|원료|어분|채종박|DDGS/i, 'raw', '사료 원료'],
  [/첨가제|비타민|미네랄|프리믹스|효소|생균제|포장지|PP\s?백|톤백|라벨/i, 'sub', '부재료·포장재'],
  [/광고|현수막|판촉|기념품|달력|홍보|전단/i, 'ad', '홍보·판촉'],
  [/수리|수선|보수|부품|공구/i, 'repair', '수리'],
  [/다이소|문구|오피스|사무용품|쿠팡|철물|마트|생활용품|토너|복사지/i, 'supp', '소모품'],
  [/식당|한식|중식|일식|양식|식사|김밥|국밥|고기|갈비|횟집|음식|분식|카페|커피|스타벅스|베이커리|제과|도시락|치킨|피자|뷔페/i, 'meal', '식음료'],
];
const GUEST = /농장|대표|사장|고객|거래처|대리점|업체|조합|협회|교수|수의사/;
export function suggest(s) {
  const t = [s.partner && s.partner.name, s.memo, s.item].filter(Boolean).join(' ');
  for (const [re, k, why] of RULES) if (re.test(t)) {
    if (k === 'meal' && (GUEST.test(String(s.people || '') + ' ' + String(s.purpose || '')))) return ['ent', '식음료 + 외부 동석자 → 기업업무추진비'];
    if (s.type === 'buy' && !BUY_ACCTS.includes(k)) continue;
    return [k, why];
  }
  return s.type === 'buy' ? ['raw', '매입 기본값'] : null;
}

// ---- 점검 ----
export function bizOk(n) {
  const d = String(n || '').replace(/\D/g, ''); if (d.length !== 10) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5]; let s = 0;
  for (let i = 0; i < 9; i++) s += +d[i] * w[i];
  s += Math.floor(+d[8] * 5 / 10);
  return (10 - s % 10) % 10 === +d[9];
}
const dayN = s => Math.round((new Date(s + 'T00:00:00') - new Date('2000-01-01T00:00:00')) / 864e5);
export const total = s => s.type === 'trip' ? (s.lines || []).reduce((a, l) => a + lineAmt(s, l), 0) : (+s.supply || 0) + (+s.vat || 0);
export const lineAmt = (s, l, set) => l.k === 'km' ? Math.round((+l.km || 0) * ((set || s._set || DEF_SET).kmRate)) : (+l.amt || 0);

export function checks(s, doc, today) {
  const set = { ...DEF_SET, ...(doc.settings || {}) }; s._set = set;
  const R = [], err = (k, m) => R.push(['err', k, m]), warn = (k, m) => R.push(['warn', k, m]);
  const tot = total(s);
  if (!s.date) err('date', '날짜를 넣어 주세요');
  if (!(tot > 0)) err('amt', '금액을 넣어 주세요');
  if (s.type !== 'trip' && !(s.partner && s.partner.name)) err('partner', '거래처(가맹점)를 넣어 주세요');
  if (s.type !== 'sale' && !s.acct && s.type !== 'trip') err('acct', '계정과목을 골라 주세요');
  if (!String(s.memo || '').trim()) err('memo', '적요(무엇에 썼는지)를 적어 주세요');
  if (s.type !== 'trip') {
    const bz = s.partner && s.partner.bizno;
    if (bz && !bizOk(bz)) err('bizno', '사업자번호가 맞지 않습니다 (자릿수·검증번호)');
    if (!bz && ['세금계산서', '계산서'].includes(s.doc)) (s.type === 'sale' ? warn : err)('bizno', s.type === 'sale' ? '사업자번호가 없습니다. 개인 농가면 계산서 발행 정보(주민번호)를 회계에서 확인합니다' : '세금계산서·계산서는 사업자번호가 필요합니다');
    if (s.tax === '과세' && +s.supply > 0) { const want = Math.round(+s.supply * 0.1); if (Math.abs(want - (+s.vat || 0)) > 1) warn('vat', `부가세가 공급가의 10%(${want.toLocaleString('ko-KR')}원)와 다릅니다`); }
    if (s.tax === '면세' && +s.vat) err('vat', '면세 거래인데 부가세가 있습니다');
    if (s.type === 'sale' && s.tax === '과세' && /사료|배합|비육|산란|육계|양돈|자돈|모돈|종계/.test(String(s.item || s.memo || ''))) warn('tax', '배합사료는 부가세 면세 품목입니다. 과세가 맞는지 확인해 주세요');
  }
  if (['exp', 'trip'].includes(s.type)) {
    const proofAmt = s.type === 'trip' ? (s.lines || []).filter(l => l.k !== 'km').reduce((a, l) => a + (+l.amt || 0), 0) : tot;
    if (s.type === 'trip' && !proofAmt) { /* 자가차량 거리 정산만 있으면 증빙 대신 운행 기록 */ }
    else if (!s.file && proofAmt > set.proofLimit && !['법인카드', '세금계산서', '계산서', '현금영수증'].includes(s.doc)) err('file', `${set.proofLimit.toLocaleString('ko-KR')}원이 넘으면 적격증빙(카드·세금계산서·현금영수증)을 첨부해야 합니다`);
    else if (!s.file) warn('file', '증빙 사진을 첨부하지 않았습니다');
    if (s.doc === '간이영수증' && tot > set.proofLimit) err('doc', `간이영수증은 ${set.proofLimit.toLocaleString('ko-KR')}원 이하만 인정됩니다`);
  }
  if (s.acct === 'ent') {
    if (!String(s.people || '').trim() || !String(s.purpose || '').trim()) err('ent', '기업업무추진비는 동석자(거래처·인원)와 목적을 적어야 합니다');
    if (tot > set.entLimit && !['법인카드', '세금계산서', '현금영수증', '계산서'].includes(s.doc)) err('ent2', `기업업무추진비 ${set.entLimit.toLocaleString('ko-KR')}원 초과는 법인카드 등 적격증빙이 필요합니다`);
  }
  if (s.doc === '법인카드' && s.date) {
    const wd = new Date(s.date + 'T00:00:00').getDay(), hh = +(String(s.time || '').split(':')[0] || 12);
    if ((wd === 0 || wd === 6 || hh >= 22 || hh < 6) && !String(s.why || '').trim()) warn('odd', `${wd === 0 || wd === 6 ? '주말' : '심야'} 사용입니다. 사용 사유를 적어 주세요`);
  }
  if (s.date && today && s.status !== 'post' && ['exp', 'trip'].includes(s.type)) {
    const late = dayN(today) - dayN(s.date);
    if (late > set.due && (!s.status || s.status === 'draft' || s.status === 'rej')) warn('late', `사용일로부터 ${late}일 지났습니다 (제출 기한 ${set.due}일)`);
  }
  const dup = (doc.slips || []).find(x => x.id !== s.id && x.type === s.type && x.date === s.date && total(x) === tot && tot > 0 && (x.partner && x.partner.name || '') === (s.partner && s.partner.name || '') && x.status !== 'draft');
  if (dup) warn('dup', `같은 날짜·금액·거래처 전표가 있습니다 (${dup.no || dup.id})`);
  if (s.approval && (doc.slips || []).some(x => x.id !== s.id && x.approval === s.approval)) err('dup2', '같은 카드 승인번호로 낸 전표가 있습니다');
  if (s.type === 'trip') (s.lines || []).forEach((l, i) => { if (l.k === 'km' && !(+l.km > 0)) err('km' + i, '주행 거리(km)를 넣어 주세요'); if (l.k === 'km' && !String(l.route || '').trim()) warn('rt' + i, '출발지 → 도착지를 적어 주세요'); });
  const j = journal(s, doc); const dr = j.filter(x => x.dc === '차').reduce((a, x) => a + x.amt, 0), cr = j.filter(x => x.dc === '대').reduce((a, x) => a + x.amt, 0);
  if (dr !== cr) err('bal', '차변·대변 합계가 다릅니다');
  delete s._set;
  return R;
}

// ---- 거래처별 처리 방식 (지난 전표와 같게 자동 세팅) ----
// 저장한 전표에서 거래처마다 계정·적요·부서·거래처코드를 기억합니다 (내 브라우저 + 회사 공통 설정).
export function tplFind(list, p) {
  if (!p) return null; const bz = String(p.bizno || '').replace(/\D/g, ''), sn = short(p.name);
  return (list || []).find(t => bz && t.bizno === bz) || (sn.length >= 3 && (list || []).find(t => short(t.name) === sn)) || null;
}
export const tplOf = s => ({ name: s.partner.name, bizno: s.partner.bizno || '', code: s.partner.code || '', type: s.type, doc: s.doc, tax: s.tax, acct: s.acct, memo: s.memo, dept: s.dept });

// ---- 적요: 작성자)내용(거래처)_월  (예: 홍길동)시세문자(○○연구소)_11월) ----
export const short = n => String(n || '').replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|\s+/g, '').trim();
export function memoText(s, doc) {
  const m = String(s.memo || '').trim(), set = { ...DEF_SET, ...(doc && doc.settings || {}) }; if (!m || !set.memoFmt) return m;
  if (/^[^)]{1,10}\).+_\d{1,2}월$/.test(m)) return m;
  const who = String(s.byName || '').trim(), pn = short(s.partner && s.partner.name), mo = s.date ? +s.date.slice(5, 7) + '월' : '';
  return `${who ? who + ')' : ''}${m}${pn && !m.includes(pn) ? `(${pn})` : ''}${mo ? '_' + mo : ''}`;
}

// ---- 분개 ----
export function journal(s, doc) {
  const set = { ...DEF_SET, ...(doc.settings || {}) }, dept = s.dept || '', L = [];
  const mt = memoText(s, doc);
  const add = (dc, k, amt, partner, memo) => { if (amt) L.push({ dc, k, code: code(doc, k, dept), name: aname(k, doc), amt: Math.round(amt), partner: partner || '', memo: memo || mt || '' }); };
  const pn = s.partner && s.partner.name || '', who = s.byName || '';
  if (s.type === 'trip') {
    let t = 0; for (const l of s.lines || []) { const a = lineAmt(s, l, set); t += a; add('차', TRIP_K[l.k] ? TRIP_K[l.k][1] : 'trav', a, '', `${TRIP_K[l.k] ? TRIP_K[l.k][0] : '출장'}${l.k === 'km' ? ` ${l.km}km ${l.route || ''}` : l.memo ? ' ' + l.memo : ''} · ${s.memo || ''}`.trim()); }
    add('대', 'pay', t, s.doc === '법인카드' ? '법인카드' : `임직원 ${who}`);
    return L;
  }
  const sup = +s.supply || 0, vat = +s.vat || 0, tot = sup + vat;
  if (s.type === 'sale') { add('차', 'ar', tot, pn); add('대', s.acct === 'gsale' ? 'gsale' : 'sale', sup, pn); if (s.tax === '과세') add('대', 'vatout', vat, pn); return L; }
  const ded = s.tax === '과세' && s.acct !== 'ent' && ['법인카드', '세금계산서', '현금영수증'].includes(s.doc);
  add('차', s.acct || (s.type === 'buy' ? 'raw' : 'supp'), ded ? sup : tot, pn);
  if (ded) add('차', 'vatin', vat, pn);
  add('대', s.type === 'buy' ? 'ap' : 'pay', tot, s.type === 'buy' || ['세금계산서', '계산서'].includes(s.doc) ? pn : s.doc === '법인카드' ? '법인카드' : `임직원 ${who}`);
  return L;
}

// ---- 더존 입력 안내: 매입매출전표 유형 (iCUBE 기준) ----
// 매출 11 과세 · 13 면세 · 17 카드과세 · 18 카드면세 · 22 현금과세 · 23 현금면세
// 매입 51 과세 · 53 면세 · 54 불공 · 57 카드과세 · 58 카드면세 · 61 현금과세 · 62 현금면세
export function dzType(s) {
  if (s.type === 'trip' || ['간이영수증', '증빙 없음'].includes(s.doc)) return null;   // 일반전표로 입력
  const free = s.tax === '면세', D = s.doc;
  if (s.acct === 'ent' && D === '법인카드' && !free) return null;   // 카드 접대비: 부가세 불공제 → 일반전표
  if (s.type === 'sale') return D === '법인카드' ? (free ? ['18', '카드면세'] : ['17', '카드과세']) : D === '현금영수증' ? (free ? ['23', '현금면세'] : ['22', '현금과세']) : free ? ['13', '면세'] : ['11', '과세'];
  if (s.tax === '불공제' || (s.acct === 'ent' && !free && ['세금계산서'].includes(D))) return ['54', '불공'];
  if (D === '법인카드') return free ? ['58', '카드면세'] : ['57', '카드과세'];
  if (D === '현금영수증') return free ? ['62', '현금면세'] : ['61', '현금과세'];
  return free || D === '계산서' ? ['53', '면세'] : ['51', '과세'];
}
// ---- 더존 ERP iU 전표입력 화면 기준 ----
// 머리: 회계단위 · 작성부서 · 작성사원 · 회계일자 · 전표구분(대체) · 전표유형(일반) · 품의내역
// 줄: 차대 · 계정코드 · 계정명 · 적요 · 금액 · 예산단위 · 자금과목 · 연동과목 · 업무용차량 · 증빙 / 줄마다 관리항목
export const EVID = { '법인카드': '신용카드', '세금계산서': '세금계산서', '계산서': '계산서', '현금영수증': '현금영수증', '간이영수증': '영수증', '증빙 없음': '' };
export function taxKind(s) {   // 부가세 줄 관리항목 '세무구분' 예시
  const d = dzType(s); if (!d) return '';
  return (s.type === 'sale' ? { '11': '과세매출', '13': '면세매출', '17': '카드과세매출', '18': '카드면세매출', '22': '현금과세매출', '23': '현금면세매출' } : { '51': '과세매입', '53': '면세매입', '54': '불공제매입', '57': '카드과세매입', '58': '카드면세매입', '61': '현금과세매입', '62': '현금면세매입' })[d[0]] || '';
}
export function iuLines(s, doc) {
  const set = { ...DEF_SET, ...(doc && doc.settings || {}) }, J = journal(s, doc), ev = EVID[s.doc] || '', car = set.car || '';
  const pc = s.partner && s.partner.code, pname = s.partner && s.partner.name || '', pfull = pname ? `${pname}${pc ? `(${pc})` : ''}` : '';
  const taxL = `${s.tax === '면세' ? '면세' : s.tax === '불공제' ? '불공' : '과세'}(${ev || s.doc})`, ymdN = (s.date || '').replace(/-/g, '');
  const won = n => Math.round(+n || 0).toLocaleString('ko-KR');
  return J.map((l, i) => {
    const isVat = l.k === 'vatin' || l.k === 'vatout', isPay = ['pay', 'ap', 'ar'].includes(l.k), isExp = !isVat && !isPay && l.dc === (s.type === 'sale' ? '대' : '차');
    const who = l.partner === pname ? pfull : l.partner;
    // 관리내역: ERP iU 관리항목을 * 로 이은 모양 (지난 처리 전표와 같은 순서)
    const mg = isVat ? [set.site || (CO(doc).site || ''), taxL, ymdN, won(s.supply), who] : isPay ? [who] : s.type === 'trip' ? [s.dept || '', who] : [s.dept || '', who, taxL];
    const m = [];
    if (who) m.push(['거래처', who]);
    if (s.partner && s.partner.bizno && l.partner === pname) m.push(['사업자번호', s.partner.bizno.replace(/(\d{3})(\d{2})(\d{5})/, '$1-$2-$3')]);
    if (isVat) { m.push(['사업장', set.site || (CO(doc).site || '')]); m.push(['세무구분', taxL]); m.push(['일자', ymdN]); m.push(['공급가액', String(s.supply || 0)]); }
    if (s.approval && isPay) m.push([s.doc === '법인카드' ? '카드 승인번호' : s.doc === '현금영수증' ? '현금영수증 승인번호' : '국세청 승인번호', s.approval]);
    if (s.people && l.k === 'ent') m.push(['동석자·목적', `${s.people}${s.purpose ? ' · ' + s.purpose : ''}`]);
    return { no: i + 1, dc: l.dc + '변', code: l.code, name: l.name, memo: l.memo, amt: l.amt, mgText: mg.filter(x => x !== '' && x != null).join('*'),
      bud: isExp ? (s.dept || '') : '', budAcct: isExp ? l.name : '', link: isVat ? '부가세대급금' : '일반', car: l.k === 'car' ? car || '(차량 선택)' : '', ev: isExp ? ev : '', mg: m, k: l.k, known: known(l.k) };
  });
}
export const FORM = { exp: '지출결의서', trip: '출장여비 정산서', buy: '매입 전표', sale: '매출 전표' };

// ---- 더존 업로드용 CSV (회계팀 업로드 양식과 열 순서를 맞춰 쓰세요) ----
export const CSV_HEAD = ['전표일자', '전표번호', '구분', '계정코드', '계정과목', '거래처명', '사업자번호', '적요', '차변금액', '대변금액', '부서', '작성자'];
export function csv(slips, doc) {
  const q = v => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const rows = [CSV_HEAD];
  for (const s of slips) for (const l of journal(s, doc)) rows.push([s.date, s.no, l.dc === '차' ? '3' : '4', l.code, l.name, l.partner, l.partner && s.partner && l.partner === s.partner.name ? (s.partner.bizno || '') : '', l.memo, l.dc === '차' ? l.amt : 0, l.dc === '대' ? l.amt : 0, s.dept || '', s.byName || '']);
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n');
}

// ---- 출고 내역(엑셀 붙여넣기) → 매출 전표 ----
// 열: 출고일, 거래처, 사업자번호, 품목, 수량(kg), 단가, 금액  (탭·쉼표 구분, 머리글 줄 자동 무시)
export function parseSales(text) {
  const out = new Map(), bad = [];
  String(text || '').split(/\r?\n/).forEach((ln, i) => {
    if (!ln.trim()) return; const c = ln.split(ln.includes('\t') ? '\t' : ',').map(x => x.trim());
    const num = x => +String(x || '').replace(/[^\d.-]/g, '');
    if (i === 0 && !/\d{4}/.test(c[0])) return;
    const d = (c[0] || '').replace(/[./]/g, '-').replace(/^(\d{4})-(\d{1,2})-(\d{1,2}).*/, (m, y, mo, da) => `${y}-${mo.padStart(2, '0')}-${da.padStart(2, '0')}`);
    const amt = num(c[6]) || Math.round(num(c[4]) * num(c[5]));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !c[1] || !(amt > 0)) { bad.push(i + 1); return; }
    const k = d + '|' + c[1]; const g = out.get(k) || { date: d, name: c[1], bizno: (c[2] || '').replace(/[^\d-]/g, ''), items: [], amt: 0 };
    g.items.push({ item: c[3] || '사료', qty: num(c[4]), price: num(c[5]), amt }); g.amt += amt; out.set(k, g);
  });
  return { groups: [...out.values()], bad };
}

// ---- 시범 데이터 (가상) ----
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addD = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
export function seed(today = ymd(new Date())) {
  const S = (o) => ({ id: 'j' + o.n, no: `${today.slice(0, 7)}-${String(o.n).padStart(4, '0')}`, by: o.by || 'sample:a', byName: o.byName || '영업 A', dept: o.dept || '영업부', status: 'draft', doc: '법인카드', tax: '과세', at: today, ...o });
  const slips = [
    S({ n: 1, type: 'exp', date: addD(today, -2), time: '12:40', partner: { name: '홍성 한우국밥', bizno: '' }, supply: 31818, vat: 3182, acct: 'ent', memo: '거래처 미팅 식대', people: '하늘농장 대표 외 1명', purpose: '산란 성적 상담', file: { id: 'demo', name: '영수증.jpg' }, status: 'sub', approval: '30018822' }),
    S({ n: 2, type: 'exp', date: addD(today, -3), time: '08:10', partner: { name: 'GS칼텍스 천안주유소', bizno: '0000012340' }, supply: 63636, vat: 6364, acct: 'car', memo: '영업 차량 주유', status: 'sub', approval: '30017731', file: { id: 'demo', name: '주유.jpg' } }),
    S({ n: 3, type: 'trip', date: addD(today, -4), doc: '증빙 없음', tax: '면세', memo: '충남 거래처 순회', lines: [{ k: 'km', km: 186, route: '본사 → 홍성 → 본사' }, { k: 'toll', amt: 12400 }, { k: 'park', amt: 3000 }], status: 'sub' }),
    S({ n: 4, type: 'exp', date: addD(today, -12), time: '19:30', partner: { name: '다이소 부평점', bizno: '' }, supply: 15000, vat: 1500, acct: 'supp', memo: '', status: 'draft' }),
    S({ n: 5, type: 'exp', date: addD(today, -6), time: '23:20', partner: { name: '편의점', bizno: '' }, supply: 8182, vat: 818, acct: 'meal', memo: '야간 출고 지원 간식', by: 'sample:b', byName: '생산 B', dept: '생산팀', status: 'sub' }),
    S({ n: 6, type: 'buy', date: addD(today, -5), doc: '계산서', tax: '면세', partner: { name: '가상곡물(주)', bizno: '0000056784' }, supply: 48600000, vat: 0, acct: 'raw', item: '옥수수 180톤', memo: '12월 옥수수 매입', by: 'sample:c', byName: '구매 C', dept: '구매팀', status: 'ok', appr: { by: '회계 담당', at: addD(today, -4) } }),
    S({ n: 7, type: 'buy', date: addD(today, -7), doc: '세금계산서', partner: { name: '가상팩(주)', bizno: '0000090123' }, supply: 3200000, vat: 300000, acct: 'sub', item: 'PP백 20,000장', memo: '포장재 매입', by: 'sample:c', byName: '구매 C', dept: '구매팀', status: 'rej', appr: { by: '회계 담당', at: addD(today, -6), why: '부가세 금액 확인 필요 (공급가 10%와 다름)' } }),
    S({ n: 8, type: 'sale', date: addD(today, -1), doc: '계산서', tax: '면세', partner: { name: '하늘농장', bizno: '' }, supply: 18420000, vat: 0, acct: 'sale', item: '산란 배합사료 26톤', memo: '12월 4주 출고', by: 'sample:d', byName: '사업지원 D', dept: '사업지원팀', status: 'ok', appr: { by: '회계 담당', at: today } }),
  ];
  return { v: 1, sample: true, seq: slips.length, settings: { ...DEF_SET }, slips };
}

// ---- 권한·보기 ----
export const can = {
  see: (w, s) => w.role === 'acct' || s.by === w.email,
  edit: (w, s) => s.by === w.email && ['draft', 'rej'].includes(s.status),
  judge: w => w.role === 'acct',
};
export function view(doc, w, today) {
  const slips = doc.slips.filter(s => can.see(w, s)).map(s => ({ ...s, _c: checks(s, doc, today) }));
  return { who: w, sample: !!doc.sample, settings: { ...DEF_SET, ...doc.settings }, slips };
}

const S = v => String(v == null ? '' : v).trim();
const N = v => Math.max(0, Math.round(+String(v == null ? '' : v).replace(/[^\d.-]/g, '') || 0));
function clean(o, w) {
  const t = TYPES[o.type] ? o.type : 'exp';
  const s = { type: t, date: /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : '', time: /^\d{1,2}:\d{2}$/.test(o.time || '') ? o.time : '',
    dept: DEPTS.includes(o.dept) ? o.dept : (w.team && DEPTS.includes(w.team) ? w.team : ''), doc: DOCS.includes(o.doc) ? o.doc : '법인카드', tax: TAX.includes(o.tax) ? o.tax : '과세',
    partner: { name: S(o.partner && o.partner.name).slice(0, 60), bizno: S(o.partner && o.partner.bizno).replace(/[^\d]/g, '').slice(0, 10), code: S(o.partner && o.partner.code).slice(0, 20) },
    supply: N(o.supply), vat: N(o.vat), acct: ACCTS[o.acct] ? o.acct : '', memo: S(o.memo).slice(0, 120), item: S(o.item).slice(0, 120),
    people: S(o.people).slice(0, 120), purpose: S(o.purpose).slice(0, 120), why: S(o.why).slice(0, 120), approval: S(o.approval).replace(/[^\dA-Za-z-]/g, '').slice(0, 30),
    ocr: !!o.ocr };
  if (t === 'trip') s.lines = (Array.isArray(o.lines) ? o.lines : []).slice(0, 20).map(l => ({ k: TRIP_K[l.k] ? l.k : 'fare', km: Math.min(5000, +l.km || 0), amt: N(l.amt), route: S(l.route).slice(0, 80), memo: S(l.memo).slice(0, 60) }));
  if (o.file && o.file.id) s.file = { id: S(o.file.id).slice(0, 80), name: S(o.file.name).slice(0, 80), mime: S(o.file.mime).slice(0, 60) };
  return s;
}
const E = m => { throw new Error(m); };
export function apply(doc, w, op, today) {
  const find = id => doc.slips.find(s => s.id === id) || E('없는 전표입니다');
  const stamp = { by: w.name || w.email, at: today };
  switch (op.type) {
    case 'save': {
      const c = clean(op.slip || {}, w);
      if (!c.acct && c.type !== 'trip') { const g = suggest(c); if (g) c.acct = g[0]; }
      if (op.id) { const s = find(op.id); if (!can.edit(w, s)) E('작성 중이거나 반려된 내 전표만 고칠 수 있습니다'); Object.assign(s, c, { status: 'draft', upd: today }); if (op.submit) submit(s); return s; }
      doc.seq = (doc.seq || 0) + 1;
      const s = { id: 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), no: `${(c.date || today).slice(0, 7)}-${String(doc.seq).padStart(4, '0')}`, by: w.email, byName: w.name || w.email, status: 'draft', at: today, ...c };
      doc.slips.push(s); if (op.submit) submit(s); return s;
    }
    case 'submit': { const s = find(op.id); if (!can.edit(w, s)) E('내 전표만 제출합니다'); submit(s); return s; }
    case 'del': { const s = find(op.id); if (!can.edit(w, s)) E('작성 중이거나 반려된 내 전표만 지웁니다'); doc.slips = doc.slips.filter(x => x !== s); return null; }
    case 'judge': {
      if (!can.judge(w)) E('회계 담당만 승인·반려합니다');
      const ids = Array.isArray(op.ids) ? op.ids : [op.id], ok = op.ok !== false, why = S(op.why).slice(0, 200);
      if (!ok && why.length < 2) E('반려 사유를 적어 주세요');
      for (const id of ids) { const s = find(id); if (s.status !== 'sub') continue; if (ok && checks(s, doc, today).some(r => r[0] === 'err')) continue; s.status = ok ? 'ok' : 'rej'; s.appr = { ...stamp, why: ok ? '' : why }; }
      return null;
    }
    case 'post': {
      if (!can.judge(w)) E('회계 담당만 더존 반영을 표시합니다');
      for (const id of op.ids || []) { const s = find(id); if (s.status === 'ok') { s.status = 'post'; s.post = stamp; } }
      return null;
    }
    case 'sales': {
      if (!can.judge(w)) E('매출 일괄 생성은 회계 담당이 합니다');
      const { groups } = parseSales(op.text); if (!groups.length) E('읽을 수 있는 출고 줄이 없습니다');
      for (const g of groups) {
        doc.seq = (doc.seq || 0) + 1;
        doc.slips.push({ id: 'j' + Date.now().toString(36) + doc.seq, no: `${g.date.slice(0, 7)}-${String(doc.seq).padStart(4, '0')}`, type: 'sale', date: g.date, doc: '계산서', tax: '면세', dept: '사업지원팀', partner: { name: g.name.slice(0, 60), bizno: g.bizno.replace(/\D/g, '').slice(0, 10) }, supply: g.amt, vat: 0, acct: 'sale', item: g.items.map(x => x.item).filter((x, i, a) => a.indexOf(x) === i).join(', ').slice(0, 120), memo: `${g.date.slice(5).replace('-', '/')} 출고 ${g.items.length}건`, by: w.email, byName: w.name || w.email, status: 'sub', at: today });
      }
      return groups.length;
    }
    case 'settings': {
      if (!can.judge(w)) E('회계 담당만 설정을 바꿉니다');
      const o = op.settings || {}, cur = doc.settings = { ...DEF_SET, ...doc.settings };
      for (const k of ['close', 'due', 'kmRate', 'entLimit', 'proofLimit']) if (o[k] != null && +o[k] >= 0) cur[k] = Math.round(+o[k]);
      if (o.codes && typeof o.codes === 'object') { cur.codes = {}; for (const k in o.codes) if (ACCTS[k] && /^\d{3,6}$/.test(String(o.codes[k]))) cur.codes[k] = String(o.codes[k]); }
      return null;
    }
    case 'reset': { if (!can.judge(w)) E('회계 담당만 시범 데이터를 지웁니다'); doc.slips = []; doc.sample = false; doc.seq = 0; return null; }
    default: E('알 수 없는 요청입니다');
  }
  function submit(s) { const c = checks(s, doc, today); if (c.some(r => r[0] === 'err')) E('고칠 항목이 있어 제출할 수 없습니다: ' + c.filter(r => r[0] === 'err').map(r => r[2]).join(' · ')); s.status = 'sub'; s.subAt = today; delete s.appr; }
}
