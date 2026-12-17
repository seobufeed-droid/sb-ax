// 서부AX — 물어보세요 → Gemini·Claude 중계 (Vercel Serverless Function)
// 환경변수: GEMINI_API_KEY (빠른 답변·깊은 분석), ANTHROPIC_API_KEY (최신 모델 = Claude, Gemini 장애 시 예비)
// 선택: CLAUDE_MODEL (기본 claude-sonnet-5-5)
// 선택: GEMINI_MODEL_FLASH, GEMINI_MODEL_PRO, GEMINI_MODEL_NEW (기본값은 아래)
// API 키는 서버에만 두고 브라우저로 보내지 않습니다.
// AX_SECRET 이 있으면 서부AX에 로그인한 임직원만 쓸 수 있습니다 (공개 사이트에서 키 남용 방지).
import { createHmac, timingSafeEqual } from 'node:crypto';

function loggedIn(req) {
  const secret = process.env.AX_SECRET;
  if (!secret) return true;
  const [p, s] = String(req.headers.authorization || '').replace(/^Bearer /, '').split('.');
  if (!p || !s) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(p).digest('base64url')), got = Buffer.from(s);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
  try { return JSON.parse(Buffer.from(p, 'base64url').toString()).x > Date.now(); } catch { return false; }
}

// 2.5 계열은 2026년 6월 종료. 기본값은 2026-12 기준 Gemini 3 계열이며, 없어진 모델이면 아래 예비 모델로 자동 전환합니다.
const MODELS = {
  flash: process.env.GEMINI_MODEL_FLASH || 'gemini-3.5-flash',
  pro: process.env.GEMINI_MODEL_PRO || 'gemini-3.1-pro-preview',
  neo: 'claude',
};
const CLAUDE = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const FALLBACK = ['gemini-flash-latest', 'gemini-3.5-flash'];

const BASE = '너는 서부사료(주) 사내 AX 플랫폼 "서부AX"의 AI다. 한국어로 답한다.';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!loggedIn(req)) return res.status(401).json({ error: '로그인하면 AI 답변을 받을 수 있습니다' });
  const key = process.env.GEMINI_API_KEY, akey = process.env.ANTHROPIC_API_KEY;
  if (!key && !akey) return res.status(503).json({ error: 'AI 키가 아직 연결되지 않았습니다' });

  const b = req.body || {};
  const q = String(b.q || '').slice(0, 40000);
  if (!q.trim()) return res.status(400).json({ error: '질문이 비었습니다' });

  const model = MODELS[b.model] || MODELS.flash;
  const mode = b.mode === '사내' ? '사내' : '개인';
  const sys = [
    BASE,
    b.name ? `너의 이름은 "${String(b.name).slice(0, 40)}"이다.` : '',
    b.tone ? `말투: ${String(b.tone).slice(0, 40)}.` : '',
    b.dept ? `질문자 부서: ${String(b.dept).slice(0, 20)}.` : '',
    mode === '사내'
      ? (String(b.guide || '').slice(0, 6000) +
         (b.events ? `\n\n[회사 일정]\n${String(b.events).slice(0, 4000)}` : ''))
      : '개인 모드: 일반 업무 도우미로 답한다. 회사 규정은 추측하지 않는다.',
  ].filter(Boolean).join('\n');

  const history = Array.isArray(b.history) ? b.history.slice(-12) : [];
  const contents = history
    .filter(h => h && typeof h.t === 'string' && (h.r === 'u' || h.r === 'a'))
    .map(h => ({ role: h.r === 'u' ? 'user' : 'model', parts: [{ text: h.t.slice(0, 8000) }] }));

  const parts = [{ text: q }];
  const yt = String(b.yt || '');
  if (/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(yt)) {
    parts.unshift({ fileData: { fileUri: yt } }); // Gemini가 유튜브 영상을 직접 읽음
  }
  contents.push({ role: 'user', parts });

  // ---- Claude ----
  const askClaude = async () => {
    const msgs = [];
    for (const c of contents) {
      const role = c.role === 'model' ? 'assistant' : 'user', text = c.parts.map(p => p.text || '').join('\n').trim();
      if (!text) continue;
      if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n\n' + text; else msgs.push({ role, content: text });
    }
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    const yurl = /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(yt) ? yt : '';
    if (yurl && msgs.length) msgs[msgs.length - 1].content += `\n\n(참고 유튜브 링크: ${yurl} — 이 모델은 영상을 직접 볼 수 없습니다)`;
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': akey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: CLAUDE, max_tokens: 4096, system: sys, messages: msgs }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = j?.error?.message || '';
      throw new Error(r.status === 401 ? 'Claude 키가 올바르지 않습니다' : r.status === 429 ? 'AI 사용량 한도에 걸렸습니다. 잠시 후 다시 시도해 주세요' : 'Claude 답변을 받지 못했습니다' + (m ? ` (${m.slice(0, 120)})` : ''));
    }
    return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  };
  const viaClaude = async note => {
    try { const text = await askClaude(); return res.status(200).json({ text: (text || '답변을 만들지 못했습니다.') + (note || ''), model: CLAUDE }); }
    catch (e) { return res.status(502).json({ error: e.message || 'Claude에 연결하지 못했습니다' }); }
  };
  if (model === 'claude' || !key) {
    if (!akey) return res.status(503).json({ error: 'Claude 키가 아직 연결되지 않았습니다' });
    return viaClaude();
  }

  const call = m => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents }),
  });
  try {
    let used = model, r = await call(used), j = await r.json();
    for (const fb of FALLBACK) {   // 모델 이름이 없어졌으면(404) 예비 모델로
      if (r.status !== 404 || fb === used) continue;
      used = fb; r = await call(used); j = await r.json();
    }
    if (!r.ok) {
      const m = j?.error?.message || '';
      const why = r.status === 400 && /api key/i.test(m) ? 'AI 키가 올바르지 않습니다. 관리자에게 알려 주세요'
        : r.status === 403 ? 'AI 키에 이 모델 사용 권한이 없습니다'
        : r.status === 429 ? 'AI 사용량 한도에 걸렸습니다. 잠시 후 다시 시도해 주세요'
        : 'AI 답변을 받지 못했습니다' + (m ? ` (${m.slice(0, 120)})` : '');
      if (akey && r.status !== 429) return viaClaude('\n\n_(Gemini 연결 문제로 Claude가 대신 답했습니다)_');
      return res.status(502).json({ error: why });
    }
    const text = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    return res.status(200).json({ text: text || '답변을 만들지 못했습니다. 질문을 바꿔 다시 물어봐 주세요.', model: used });
  } catch (e) {
    if (akey) return viaClaude('\n\n_(Gemini 연결 문제로 Claude가 대신 답했습니다)_');
    return res.status(502).json({ error: 'Gemini에 연결하지 못했습니다' });
  }
}
