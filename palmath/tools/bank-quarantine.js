// 격리 목록(data/bank-quarantine.json): 이용자 신고가 여러 건이거나 정답률이 비정상적으로 낮아 "정답이 틀렸을 수 있는" 문제의 지문 해시.
// 격리된 문제는 은행에서 숨기고(화면) 새로 합칠 때도 제외해요. 풀려면 사람이 확인한 뒤 이 파일에서 지우세요.
const fs = require('fs'), path = require('path');
const file = () => path.join(process.env.PALMATH_DATA_DIR || path.join(__dirname, '../data'), 'bank-quarantine.json');
function read() { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { return { at: '', ids: [], why: {} }; } }
function write(q) { fs.writeFileSync(file(), JSON.stringify(q, null, 1)); }
module.exports = { read, write, file };
