# 서부AX

서부사료 사내 AX 플랫폼 (전 직원 포털)

- `index.html` — 포털 화면 (PC·모바일 반응형, 단일 파일)
- `api/ask.js` — 물어보세요 → Gemini 중계 (Vercel 서버 함수)

## Vercel 환경변수
- `GEMINI_API_KEY` (필수)
- `GEMINI_MODEL_FLASH`, `GEMINI_MODEL_PRO` (선택)
