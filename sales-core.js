// 서부AX 세일즈 — 1차 기능(로그인·역할 권한, 공용 저장·변경 이력, 업무 요청, 거래처 타임라인, 내 현황판, 목표 연결)
// 화면(index.html)과 서버(api/ax.js)가 같은 규칙을 쓰도록 한 파일에 둡니다.
// 데이터는 모두 가상의 시범 데이터입니다. 1차 시범이 끝나기 전에는 실제 손익 자료를 넣지 않습니다.

export const ROLES = { rep: '영업사원', mgr: '관리자·경영진', mkt: '마케팅팀', dealer: '대리점주' };
export const ST = ['요청', '진행', '완료', '보류'];
export const SP = ['산란', '육계', '종계', '양돈'];
export const DEPTS = ['품질경영팀', '생산본부', '연구개발팀', '마케팅팀', '사업지원팀', '구매팀'];
export const FEATURES = [
  [1, '로그인과 역할 권한', 1], [1, '공용 저장과 변경 이력', 1], [1, '업무 요청', 1], [1, '거래처 타임라인', 1], [1, '내 현황판', 1], [1, '목표 연결', 1], [1, '영업 6단계·플레이북', 1],
  [2, '단가·여신 결재', 0], [2, '실적 자동 수집', 0], [2, '거래 개시 절차', 0], [2, '거래처 파일함', 0], [2, '통합 검색', 0], [2, '알림', 0],
  [3, 'AI 방문일지', 0], [3, 'AI 거래처 질문', 0], [3, 'AI 주간 보고', 0], [3, '영업 지식 위키', 0], [3, '대리점 공유함', 0]];

// ===== 영업 매뉴얼 연계 (서부사료 영업 매뉴얼: 양돈·양계·대리점·계열화) =====
// 6단계: [이름, 핵심 활동, 완료 기준(고객의 행동), 넘어가기 전 점검 질문, 매뉴얼 쪽 id]
export const STAGES = [
  ['발굴', '대상 선정, 사전 조사, 방문 이유 준비, 첫 약속', '고객이 방문 일정과 시간을 확정함',
    ['축종·규모·현재 거래처를 확인했다', '실제 결정권자가 누구인지 안다', '고객이 시간을 내줄 분명한 이유를 제시했다', '사내 기록(과거 거래·채권·클레임)을 확인했다', '방문 날짜·시간·만날 사람을 확정했다'], 's-1'],
  ['진단', '농장 현황·성적 확인, 고민과 목표 파악, 의사 결정 구조 확인', '고객이 성적 자료를 공유하고 개선 과제에 동의함',
    ['경영 목표와 가장 큰 과제를 고객의 말로 적을 수 있다', '과제가 주는 손해를 숫자로 확인했다', '의사 결정 지도를 채우고 결정 방법·시기를 안다', '경쟁사가 무엇을 제안하는지 안다', '고객이 다음 단계(제안 검토·시험 급여)에 동의했다'], 's-2'],
  ['설계', '맞춤 사양 프로그램, 가치 제안, 경쟁 비교, 급여 시험 계획', '고객이 시험 급여 또는 제안 검토 일정에 동의함',
    ['가치 제안이 고객이 직접 말한 과제에서 출발한다', '기대 효과의 지표·목표·기간을 정했다', '사실에 근거한 차별점을 말할 수 있다', '시험 급여 조건을 승인받고 고객과 합의했다', '제안 자리에 참석할 결정자와 날짜를 확정했다', '예상 반론과 대응을 준비했다'], 's-3'],
  ['제안', '경제성 계산을 담은 제안, 결정자 참석, 반론 대응', '고객이 조건 협의 단계로 넘어가기로 함',
    ['최종 결정자가 제안을 직접 들었다', '고객이 기대 효과와 경제성 계산에 동의했다', '나온 반론을 해소했거나 해소 계획을 합의했다', '조건 협의로 넘어가기로 했고 날짜가 있다', '24시간 안에 감사 인사와 요약 자료를 보냈다'], 's-4'],
  ['계약', '단가·결제·배송 조건 협의, 승인 절차, 첫 출고 준비', '거래 약정 체결, 첫 주문 출고',
    ['거래처 등록·신용 조사·여신 승인을 마쳤다', '단가·할인·장려금이 권한표 안에서 승인됐다', '약정서(단가·결제일·물량·기간)에 고객이 서명했다', '시스템 단가와 약정서가 일치한다', '첫 출고 일정과 전환 1주 내 점검 방문을 정했다'], 's-5'],
  ['관리·확대', '정기 방문, 성적 모니터링, 클레임 처리, 추가 축종·소개', '재주문 유지, 성적 개선 확인, 소개 고객 발생',
    ['등급에 맞는 주기로 방문하고 있다', '최근 성적 변화를 기록했다', '클레임은 당일 보고하고 결과를 알렸다', '다른 축종·사육 단계·계열화로 넓힐 기회를 찾았다', '소개를 요청했다'], 's-6']];
export const GRADES = { A: ['물량 상위·성장성·지역 영향력', 15], B: ['물량 중간·안정 거래', 30], C: ['소규모·대리점 경유', 90], P: ['잠재 고객(거래 없음)', 0] };
// 기회 평가표: 예 2 · 일부 1 · 아니요 0, 18점 만점
export const OPP_Q = [
  ['실제 기회인가?', ['고객이 해결하고 싶은 과제를 직접 말했다', '과제를 두면 생기는 손해를 고객이 안다', '결정 시기와 결정자를 안다']],
  ['우리가 이길 수 있는가?', ['우리 제품·서비스가 고객 과제에 잘 맞는다', '결정에 영향을 주는 사람 중 우리 편이 있다', '경쟁사 대비 분명한 차별점이 있다']],
  ['가치가 있는가?', ['예상 물량·이익이 투입 시간·비용보다 크다', '신용 상태와 결제 능력에 문제가 없다', '장기 거래나 지역 확산 가능성이 있다']]];
export const oppVerdict = n => n >= 13 ? ['진행', 'ok', '자원 투입, 다음 단계 일정 확정'] : n >= 8 ? ['보완 후 진행', 'mid', '부족한 항목부터 확인'] : ['보류', 'low', '관계 유지, 재평가 시점 기록'];
// 정기 방문 점검표 8개 영역
export const CHECK = ['성적', '가축 상태', '사료 관리', '환경', '공급', '정산', '만족도', '기회'];

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addD = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const nid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function seed(today = ymd(new Date())) {
  const reps = [
    { id: 'rA', name: '영업 A', team: '양계' }, { id: 'rB', name: '영업 B', team: '양계' },
    { id: 'rC', name: '영업 C', team: '양돈' }, { id: 'rD', name: '영업 D', team: '양돈' }];
  const dealers = [{ id: 'dA', name: '대리점 가' }];
  const A = (id, name, sp, region, rep, head, price, credit, recv, goal, actual, margin, dealer = '') => ({ id, name, sp, region, rep, head, price, credit, recv, goal, actual, margin, dealer });
  const accounts = [
    A('a1', '하늘농장', '산란', '충남 홍성', 'rA', '12만 수', 528, 30000, 14200, 260, 248, 31, 'dA'),
    A('a2', '푸른들농장', '산란', '경기 이천', 'rA', '9만 수', 531, 25000, 22800, 190, 201, 29),
    A('a3', '새벽양계', '육계', '전북 김제', 'rB', '6만 수', 646, 20000, 8100, 140, 118, 36),
    A('a4', '한빛종계', '종계', '충북 음성', 'rB', '3만 수', 540, 15000, 4300, 70, 72, 33, 'dA'),
    A('a5', '솔내농장', '육계', '전남 나주', 'rB', '7만 수', 641, 18000, 16900, 150, 121, 34),
    A('a6', '다온양돈', '양돈', '경북 영천', 'rC', '모돈 600두', 714, 40000, 31200, 210, 196, 41),
    A('a7', '가람농장', '양돈', '충남 논산', 'rC', '모돈 380두', 716, 25000, 9800, 130, 134, 43),
    A('a8', '누리팜', '양돈', '경기 포천', 'rD', '비육 4,000두', 709, 30000, 27400, 180, 142, 38),
    A('a9', '별빛농장', '산란', '경북 상주', 'rA', '7만 수', 526, 20000, 6400, 150, 152, 30)];
  const visits = [
    { id: 'v1', acc: 'a1', by: 'rA', date: addD(today, -2), text: '산란율 93% 유지. 노계 출하 시기 상담. 12월 물량 소폭 증가 예상.', next: '노계 출하 일정 확인' },
    { id: 'v2', acc: 'a3', by: 'rB', date: addD(today, -1), text: '최근 2주 육계 증체 저하 호소. 깔짚 습도 높음. 사료 입자 확인 요청 받음.', next: '품질팀에 입자도 분석 요청' },
    { id: 'v3', acc: 'a8', by: 'rD', date: addD(today, -4), text: '경쟁사 단가 제시받았다고 언급. 물량 감소 원인 상담.', next: '단가 검토와 손익 확인' },
    { id: 'v4', acc: 'a6', by: 'rC', date: addD(today, -6), text: '모돈 사료 전환 2주차. 포유 성적 양호.', next: '' }];
  const tasks = [
    { id: 't1', acc: 'a3', visit: 'v2', title: '사료 입자도 분석', from: 'rB', to: '품질경영팀', due: addD(today, 2), status: '진행', at: addD(today, -1), comments: [{ by: '품질경영팀', at: addD(today, 0), text: '시료 받았습니다. 내일 결과 드립니다.' }] },
    { id: 't2', acc: 'a8', visit: 'v3', title: '경쟁사 대응 단가안 검토', from: 'rD', to: '마케팅팀', due: addD(today, -1), status: '요청', at: addD(today, -4), comments: [] },
    { id: 't3', acc: 'a1', visit: 'v1', title: '노계 출하 일정 확인', from: 'rA', to: 'rA', due: addD(today, 3), status: '요청', at: addD(today, -2), comments: [] },
    { id: 't4', acc: 'a5', title: '미수금 회수 일정 협의', from: 'mgr', to: 'rB', due: addD(today, -3), status: '진행', at: addD(today, -8), comments: [] },
    { id: 't5', acc: 'a4', title: '종계 사양시험 결과 공유', from: 'rB', to: '연구개발팀', due: addD(today, 7), status: '보류', at: addD(today, -5), comments: [] }];
  const history = [
    { id: 'h1', acc: 'a2', field: 'price', before: 535, after: 531, by: 'rA', at: addD(today, -9), reason: '선입금 전환 조건' },
    { id: 'h2', acc: 'a6', field: 'credit', before: 35000, after: 40000, by: 'rC', at: addD(today, -12), reason: '모돈 증두에 따른 임시 증액' }];
  const goals = { month: today.slice(0, 7), company: 1500, team: { 양계: 980, 양돈: 540 } };
  const doc = { v: 1, sample: true, reps, dealers, accounts, visits, tasks, history, goals };
  upgrade(doc, today); return doc;
}

// 매뉴얼 연계 필드를 붙입니다 (예전 저장본도 그대로 살림). 바뀌면 true.
export function upgrade(doc, today = ymd(new Date())) {
  if (doc.v >= 2) return false;
  const G = { a1: 'A', a2: 'B', a3: 'B', a4: 'C', a5: 'B', a6: 'A', a7: 'B', a8: 'A', a9: 'C' };
  for (const a of doc.accounts) { if (a.stage == null) a.stage = 6; if (!a.grade) a.grade = G[a.id] || 'B'; }
  doc.moves = doc.moves || [];
  if (doc.sample) {
    const P = (id, name, sp, region, rep, head, stage, opp, note) => ({ id, name, sp, region, rep, head, stage, grade: 'P', price: null, credit: null, recv: null, goal: null, actual: null, margin: null, dealer: '', ...(opp ? { opp: { s: opp, at: addD(today, -3), by: rep } } : {}), note });
    const add = [
      P('p1', '두레육계', '육계', '전북 정읍', 'rB', '5만 수', 1, null, '이웃 고객 농가 소개. 현 거래처 배송 불만'),
      P('p2', '한솔농장', '양돈', '충남 홍성', 'rC', '비육 3,000두', 2, [2, 2, 1, 2, 1, 1, 2, 1, 2], '계열화 관심. 돼지값 하락기 적자'),
      P('p3', '금성양계', '산란', '경기 안성', 'rA', '15만 수', 3, [2, 2, 2, 2, 1, 2, 2, 2, 1], '여름 산란율 저하 과제 합의. 시험 급여 검토'),
      P('p4', '청림양돈', '양돈', '경북 군위', 'rD', '모돈 450두', 4, [2, 1, 2, 2, 2, 1, 2, 2, 2], '이유 후 폐사 개선 제안. 대표·수의사 참석'),
      P('p5', '바른팜', '산란', '충북 진천', 'rA', '8만 수', 5, [2, 2, 2, 2, 2, 2, 2, 1, 2], '약정서 검토 중. 첫 출고 일정 협의')];
    for (const x of add) if (!doc.accounts.some(a => a.id === x.id)) doc.accounts.push(x);
    if (!doc.moves.length) doc.moves.push(
      { id: 'm1', acc: 'p3', from: 2, to: 3, by: 'rA', at: addD(today, -5), why: '농장주가 최근 6개월 산란 성적표를 보여주고, 여름철 산란율 개선을 과제로 합의함' },
      { id: 'm2', acc: 'p5', from: 4, to: 5, by: 'rA', at: addD(today, -2), why: '대표가 조건 협의로 넘어가자고 함. 다음 주 화요일 약정서 검토' });
  }
  doc.v = 2; return true;
}

// 역할: { role:'rep'|'mgr'|'mkt'|'dealer', rep?:'rA', dealer?:'dA' }
const canSeeAcc = (w, a) => w.role === 'mgr' || w.role === 'mkt' || (w.role === 'rep' && a.rep === w.rep) || (w.role === 'dealer' && a.dealer && a.dealer === w.dealer);
export const can = {
  visits: w => w.role !== 'dealer',
  pnl: (w, a) => w.role === 'mgr' || w.role === 'mkt' || (w.role === 'rep' && a.rep === w.rep),
  price: w => w.role !== 'dealer',
  change: (w, a) => w.role === 'mgr' || (w.role === 'rep' && a.rep === w.rep),
  write: (w, a) => w.role === 'mgr' || w.role === 'mkt' || (w.role === 'rep' && a.rep === w.rep) || (w.role === 'dealer' && a.dealer === w.dealer),
  goals: w => w.role !== 'dealer',
};
export const meKey = w => w.role === 'rep' ? w.rep : w.role === 'dealer' ? w.dealer : w.role === 'mkt' ? '마케팅팀' : 'mgr';

// 역할에 맞게 걸러낸 사본 (서버는 이 결과만 내려보냅니다)
export function view(doc, w) {
  const accs = doc.accounts.filter(a => canSeeAcc(w, a));
  const ids = new Set(accs.map(a => a.id)), me = meKey(w);
  const accounts = accs.map(a => {
    const o = { ...a };
    if (!can.pnl(w, a)) { delete o.margin; delete o.goal; delete o.actual; }
    if (!can.price(w)) { delete o.price; delete o.credit; }
    if (w.role === 'dealer') { delete o.stage; delete o.grade; delete o.opp; delete o.note; }
    return o;
  });
  const tasks = doc.tasks.filter(t => ids.has(t.acc) || t.to === me || t.from === me)
    .filter(t => w.role !== 'dealer' || ids.has(t.acc));
  const visits = can.visits(w) ? doc.visits.filter(v => ids.has(v.acc)) : [];
  const moves = w.role === 'dealer' ? [] : (doc.moves || []).filter(m => ids.has(m.acc));
  const history = doc.history.filter(h => ids.has(h.acc)).map(h => (!can.price(w) && h.field !== 'recv') ? null : h).filter(Boolean);
  return { v: doc.v, sample: doc.sample, reps: doc.reps, dealers: w.role === 'dealer' ? doc.dealers.filter(d => d.id === w.dealer) : doc.dealers,
    accounts, tasks, visits, history, moves, goals: can.goals(w) ? doc.goals : null, me, who: w };
}

const S = v => String(v == null ? '' : v).trim();
const err = m => { throw new Error(m); };
const dateOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s);

// 변경 하나를 적용 (권한 확인 포함). 성공하면 doc 을 바꾸고 돌려줍니다.
export function apply(doc, w, op, today = ymd(new Date())) {
  const acc = id => doc.accounts.find(a => a.id === id) || err('없는 거래처입니다');
  const me = meKey(w);
  switch (op && op.type) {
    case 'visit': {
      const a = acc(op.acc); if (!can.visits(w) || !can.write(w, a)) err('이 거래처의 방문일지를 쓸 권한이 없습니다');
      const text = S(op.text).slice(0, 1000); if (text.length < 2) err('방문 내용을 적어 주세요');
      const date = dateOk(op.date) ? op.date : today;
      const v = { id: nid('v'), acc: a.id, by: me, date, text, next: S(op.next).slice(0, 120) };
      const ar = Array.isArray(op.areas) ? op.areas.filter(x => CHECK.includes(x)) : []; if (ar.length) v.areas = ar;
      doc.visits.push(v);
      if (op.task && S(op.task.title)) doc.tasks.push(mkTask(doc, w, { ...op.task, acc: a.id, visit: v.id }, today));
      return doc;
    }
    case 'task': { const a = acc(op.acc); if (!can.write(w, a)) err('이 거래처에 업무를 요청할 권한이 없습니다'); doc.tasks.push(mkTask(doc, w, op, today)); return doc; }
    case 'status': {
      const t = doc.tasks.find(x => x.id === op.id) || err('없는 업무입니다');
      const a = acc(t.acc), mine = t.to === me || t.from === me;
      if (!(mine || w.role === 'mgr' || (w.role === 'mkt' && t.to === '마케팅팀') || (DEPTS.includes(t.to) && w.role !== 'dealer' && can.write(w, a)))) err('이 업무의 상태를 바꿀 권한이 없습니다');
      if (!ST.includes(op.status)) err('상태를 확인해 주세요');
      if (t.status !== op.status) { t.comments.push({ by: me, at: today, text: `상태: ${t.status} → ${op.status}`, sys: 1 }); t.status = op.status; }
      return doc;
    }
    case 'comment': {
      const t = doc.tasks.find(x => x.id === op.id) || err('없는 업무입니다'); const a = acc(t.acc);
      if (!(can.write(w, a) || t.to === me || t.from === me)) err('댓글을 남길 권한이 없습니다');
      const text = S(op.text).slice(0, 500); if (!text) err('댓글을 적어 주세요');
      t.comments.push({ by: me, at: today, text }); return doc;
    }
    case 'change': {
      const a = acc(op.acc); if (!can.change(w, a)) err('단가·여신은 담당 영업사원이나 관리자만 바꿀 수 있습니다');
      if (!['price', 'credit'].includes(op.field)) err('바꿀 항목을 확인해 주세요');
      const val = Math.round(+op.value); if (!(val > 0 && val < 1e7)) err('값을 확인해 주세요');
      const reason = S(op.reason).slice(0, 120); if (reason.length < 2) err('바꾸는 이유를 적어 주세요');
      if (a[op.field] === val) err('지금 값과 같습니다');
      doc.history.push({ id: nid('h'), acc: a.id, field: op.field, before: a[op.field], after: val, by: me, at: today, reason });
      a[op.field] = val; return doc;
    }
    case 'goal': {
      if (w.role !== 'mgr' && w.role !== 'mkt') err('목표는 관리자와 마케팅팀이 정합니다');
      if (op.acc) { const a = acc(op.acc); const g = Math.round(+op.value); if (!(g >= 0 && g < 1e5)) err('목표 물량을 확인해 주세요'); a.goal = g; }
      else if (op.team) { const g = Math.round(+op.value); if (!(g >= 0 && g < 1e6)) err('목표 물량을 확인해 주세요'); doc.goals.team[op.team] = g; }
      else { const g = Math.round(+op.value); if (!(g >= 0 && g < 1e6)) err('목표 물량을 확인해 주세요'); doc.goals.company = g; }
      return doc;
    }
    case 'stage': {
      const a = acc(op.acc); if (w.role === 'dealer' || !can.change(w, a)) err('영업 단계는 담당 영업사원이나 관리자만 바꿉니다');
      const to = Math.round(+op.to), from = a.stage || 1; if (!(to >= 1 && to <= 6) || to === from) err('단계를 확인해 주세요');
      const why = S(op.why).slice(0, 300);
      if (to > from && why.length < 4) err('완료 기준을 채운 고객의 행동을 적어 주세요');
      if (to < from && why.length < 2) err('단계를 되돌리는 이유를 적어 주세요');
      (doc.moves = doc.moves || []).push({ id: nid('m'), acc: a.id, from, to, by: me, at: today, why });
      a.stage = to; return doc;
    }
    case 'grade': {
      const a = acc(op.acc); if (w.role === 'dealer' || !can.change(w, a)) err('등급은 담당 영업사원이나 관리자만 정합니다');
      if (!GRADES[op.grade]) err('등급을 확인해 주세요'); a.grade = op.grade; return doc;
    }
    case 'opp': {
      const a = acc(op.acc); if (w.role === 'dealer' || !can.write(w, a)) err('기회 평가는 담당자만 할 수 있습니다');
      const sc = Array.isArray(op.s) ? op.s.map(x => Math.round(+x)) : []; if (sc.length !== 9 || sc.some(x => !(x >= 0 && x <= 2))) err('9개 항목을 모두 채점해 주세요');
      a.opp = { s: sc, at: today, by: me }; return doc;
    }
    case 'assign': {
      if (w.role !== 'mgr') err('담당 배정은 관리자만 할 수 있습니다');
      const a = acc(op.acc); if (!doc.reps.some(r => r.id === op.rep)) err('담당자를 확인해 주세요'); a.rep = op.rep; return doc;
    }
  }
  err('알 수 없는 요청입니다');
}
function mkTask(doc, w, op, today) {
  const title = S(op.title).slice(0, 80); if (title.length < 2) err('요청할 일을 적어 주세요');
  const to = S(op.to); if (!(DEPTS.includes(to) || doc.reps.some(r => r.id === to))) err('받을 사람·부서를 골라 주세요');
  if (w.role === 'dealer' && !doc.reps.some(r => r.id === to)) err('대리점은 담당 영업사원에게만 요청할 수 있습니다');
  return { id: nid('t'), acc: op.acc, visit: op.visit || '', title, from: meKey(w), to, due: dateOk(op.due) ? op.due : addD(today, 7), status: '요청', at: today, comments: S(op.note) ? [{ by: meKey(w), at: today, text: S(op.note).slice(0, 500) }] : [] };
}

// 목표 연결: 거래처 → 담당자 → 팀 → 전사 로 실적을 거꾸로 합산
export function rollup(d) {
  const byRep = {}, byTeam = {};
  for (const a of d.accounts) {
    if (a.goal == null) continue;
    const r = byRep[a.rep] || (byRep[a.rep] = { goal: 0, actual: 0, accs: [] });
    r.goal += a.goal; r.actual += a.actual; r.accs.push(a);
  }
  for (const r of d.reps) {
    const x = byRep[r.id]; if (!x) continue;
    const t = byTeam[r.team] || (byTeam[r.team] = { goal: 0, actual: 0, reps: [], target: d.goals && d.goals.team[r.team] });
    t.goal += x.goal; t.actual += x.actual; t.reps.push({ rep: r, ...x });
  }
  const tot = Object.values(byTeam).reduce((s, t) => ({ goal: s.goal + t.goal, actual: s.actual + t.actual }), { goal: 0, actual: 0 });
  return { byRep, byTeam, tot, target: d.goals && d.goals.company };
}
