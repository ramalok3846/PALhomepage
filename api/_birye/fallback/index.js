// 자체(Firebase) 백엔드 — 구현 예정 자리. 원본이 죽어 있을 때만 호출됩니다.
module.exports = {
  async handle(req, res) {
    return res.status(503).json({ error: '비례식당 서버를 점검하고 있어요. 잠시 후 다시 시도해 주세요.', code: 'FALLBACK_NOT_READY' });
  },
};
