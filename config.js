// 서부AX 접속 설정 — 회사 서버 담당자가 이 파일만 바꾸면 됩니다.
// apiBase 가 비어 있으면 '시연 모드'(각자 브라우저에만 저장). '/api/ax' 는 같은 Vercel 프로젝트의 서버(api/ax.js)입니다.
// 회사 서버를 연결하려면 API 주소를 넣으세요. 예) apiBase: 'https://ax-api.sbfeed.co.kr/v1'
// 비밀번호·키 같은 비밀 값은 여기에 넣지 마세요 (이 파일은 공개 저장소에 올라갑니다).
window.SEOBU_AX = {
  apiBase: '/api/ax',
  emailDomain: 'sbfeed.co.kr'
};
