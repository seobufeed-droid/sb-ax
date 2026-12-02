// 서부AX — 물어보세요 → Gemini 중계 (Vercel Serverless Function)
// 필요한 환경변수: GEMINI_API_KEY
// 선택: GEMINI_MODEL_FLASH, GEMINI_MODEL_PRO, GEMINI_MODEL_NEW (기본값은 아래)
// API 키는 서버에만 두고 브라우저로 보내지 않습니다.

const MODELS = {
  flash: process.env.GEMINI_MODEL_FLASH || 'gemini-2.5-flash',
  pro: process.env.GEMINI_MODEL_PRO || 'gemini-2.5-pro',
  // 최신 모델: Vercel 환경변수 GEMINI_MODEL_NEW에 최신 Gemini 모델 이름을 넣으세요 (없으면 Pro로 답함)
  neo: process.env.GEMINI_MODEL_NEW || process.env.GEMINI_MODEL_PRO || 'gemini-2.5-pro',
};

const BASE = '너는 서부사료(주) 사내 AX 플랫폼 "서부AX"의 AI다. 한국어로 답한다.';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY가 설정되지 않았습니다' });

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

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents }),
      }
    );
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error: j?.error?.message || 'Gemini 오류' });
    const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    return res.status(200).json({ text: text || '답변을 만들지 못했습니다. 질문을 바꿔 다시 물어봐 주세요.', model });
  } catch (e) {
    return res.status(502).json({ error: 'Gemini에 연결하지 못했습니다' });
  }
}
