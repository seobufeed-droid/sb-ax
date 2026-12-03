// 서부AX — 오늘의 시장 지표 (Vercel Serverless Function)
// 환율과 국제 곡물·유가 시세를 공개 시세 서비스에서 받아 하루 단위로 정리합니다.
// API 키가 필요 없고, 결과는 Vercel CDN에 30분 캐시됩니다 (자정 이후 첫 요청 때 새 날짜로 바뀜).
// 양돈·양계 산지 시세는 공개 API가 없거나 인증키가 필요해 화면에서 담당자가 입력합니다 (README 참고).

const SYMBOLS = [
  // id, 묶음, 이름, 단위, Yahoo 심볼, 소수점
  ['usd', 'fx', '원/달러', '원', 'KRW=X', 1],
  ['eur', 'fx', '원/유로', '원', 'EURKRW=X', 1],
  ['jpy', 'fx', '원/100엔', '원', 'JPYKRW=X', 2, 100],
  ['cny', 'fx', '원/위안', '원', 'CNYKRW=X', 2],
  ['corn', 'grain', '옥수수', '¢/bu', 'ZC=F', 2],
  ['meal', 'grain', '대두박', '$/톤', 'ZM=F', 1],
  ['soy', 'grain', '대두', '¢/bu', 'ZS=F', 2],
  ['wheat', 'grain', '소맥', '¢/bu', 'ZW=F', 2],
  ['wti', 'energy', 'WTI 원유', '$/배럴', 'CL=F', 2],
];

const UA = { 'User-Agent': 'Mozilla/5.0 (seobu-ax indicators)', Accept: 'application/json' };

async function getJSON(url, ms = 6000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers: UA, signal: ac.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// Yahoo 일봉 → 최근 종가, 전일 종가, 최근 10거래일
export function fromChart(j, mult = 1, dp = 2) {
  const r = j && j.chart && j.chart.result && j.chart.result[0];
  if (!r) return null;
  const ts = r.timestamp || [], cl = (r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].close) || [];
  const pts = ts.map((t, i) => [t, cl[i]]).filter(p => typeof p[1] === 'number' && isFinite(p[1]));
  if (!pts.length) return null;
  const round = v => +(v * mult).toFixed(dp);
  const last = pts[pts.length - 1], prev = pts.length > 1 ? pts[pts.length - 2] : null;
  const value = round(last[1]), pv = prev ? round(prev[1]) : null;
  return {
    value, prev: pv, chg: pv == null ? null : +(value - pv).toFixed(dp), pct: pv ? +(((value - pv) / pv) * 100).toFixed(2) : null,
    date: new Date(last[0] * 1000).toISOString().slice(0, 10), hist: pts.slice(-10).map(p => round(p[1])),
  };
}

export default async function handler(req, res) {
  const out = { asOf: new Date().toISOString(), items: [], errors: [] };
  await Promise.all(SYMBOLS.map(async ([id, group, label, unit, sym, dp, mult]) => {
    try {
      const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1mo&interval=1d`);
      const d = fromChart(j, mult || 1, dp);
      if (!d) throw new Error('데이터 없음');
      out.items.push({ id, group, label, unit, ...d, src: 'Yahoo Finance' });
    } catch (e) { out.errors.push({ id, label, message: String(e.message || e) }); }
  }));
  // 환율 백업: Yahoo가 막히면 ExchangeRate-API(무료, 키 없음)의 당일 고시 기준값만이라도 채웁니다
  const fxMissing = SYMBOLS.filter(s => s[1] === 'fx' && !out.items.some(i => i.id === s[0]));
  if (fxMissing.length) {
    try {
      const j = await getJSON('https://open.er-api.com/v6/latest/KRW');
      const map = { usd: 'USD', eur: 'EUR', jpy: 'JPY', cny: 'CNY' };
      for (const [id, group, label, unit, , dp, mult] of fxMissing) {
        const r = j && j.rates && j.rates[map[id]];
        if (!r) continue;
        out.items.push({ id, group, label, unit, value: +((1 / r) * (mult || 1)).toFixed(dp), prev: null, chg: null, pct: null, date: (j.time_last_update_utc ? new Date(j.time_last_update_utc) : new Date()).toISOString().slice(0, 10), hist: [], src: 'ExchangeRate-API' });
        out.errors = out.errors.filter(e => e.id !== id);
      }
    } catch (e) { /* 백업도 실패하면 errors 그대로 */ }
  }
  out.items.sort((a, b) => SYMBOLS.findIndex(s => s[0] === a.id) - SYMBOLS.findIndex(s => s[0] === b.id));
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
  res.status(200).json(out);
}
