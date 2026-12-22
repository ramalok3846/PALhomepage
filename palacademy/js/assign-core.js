/* PAL 과제 — 문제은행에서 과제 문제를 고르는 순수 함수 (아카데미 화면과 시험이 같은 코드를 써요)
 * 은행 조각 파일(/palmath/data/bank-학교급-학년.ndjson): 첫 줄 {infos:[[학교급,학년,학기,개정,단원],…]}, 나머지 줄 [단원번호, 시드, 난이도, 유형, 스타일, 지문해시, 개념, 검증단계, 성격+틀서명] */
(function (g) {
  'use strict';
  /** 조각 파일 글 → { infos, entries } */
  function parseShard(text) {
    var lines = String(text || '').split('\n'), head = JSON.parse(lines[0] || '{"infos":[]}'), entries = [];
    for (var i = 1; i < lines.length; i++) if (lines[i]) { try { entries.push(JSON.parse(lines[i])); } catch (e) { /* 깨진 줄은 건너뜀 */ } }
    return { infos: head.infos || [], entries: entries };
  }
  var kindOf = function (e) { return e[4] === 'multi' ? 'multi' : e[3]; };
  /** 조건에 맞는 문제 수 */
  function count(shard, f) { return filter(shard, f).length; }
  function filter(shard, f) {
    f = f || {};
    return shard.entries.filter(function (e) {
      var x = shard.infos[e[0]]; if (!x) return false;
      if (f.semester && String(x[2]) !== String(f.semester)) return false;
      if (f.chapter && x[4] !== f.chapter) return false;
      if (f.tier && String(e[2]) !== String(f.tier)) return false;
      if (f.kind && kindOf(e) !== f.kind) return false;
      if (f.cat && String(e[8] || '')[0] !== String(f.cat)) return false;
      if (f.verified && e[7] !== 2) return false;
      return true;
    });
  }
  /** 같은 틀(숫자만 다른) 문제가 겹치지 않게 무작위로 n개: 틀 서명(e[8] 뒤 5자)이 다른 것을 먼저 고르고, 모자라면 같은 틀도 채워요 */
  function pick(shard, f, n, rnd) {
    rnd = rnd || Math.random; var pool = filter(shard, f).slice(), out = [], seen = {}, rest = [];
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    pool.forEach(function (e) { var sg = String(e[8] || '').slice(1) + '|' + kindOf(e) + '|' + e[0]; if (e[8] && !seen[sg] && out.length < n) { seen[sg] = 1; out.push(e); } else rest.push(e); });
    for (var k = 0; k < rest.length && out.length < n; k++) out.push(rest[k]);
    return out.map(function (e) { var x = shard.infos[e[0]]; return { info: { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] }, seed: e[1], tier: e[2], kind: e[3], style: e[4], fp: e[5] }; });
  }
  /** 과제에 저장하는 모양(작게): [학교급, 학년, 학기, 개정, 단원, 시드, 난이도, 유형, 스타일, 지문해시] */
  var pack = function (it) { return [it.info.level, it.info.grade, it.info.semester, it.info.revision, it.info.chapter, it.seed, it.tier, it.kind, it.style, it.fp]; };
  var unpack = function (a) { return { info: { level: a[0], grade: a[1], semester: a[2], revision: a[3], chapter: a[4] }, seed: a[5], tier: a[6], kind: a[7], style: a[8], fp: a[9] }; };

  var api = { parseShard: parseShard, filter: filter, count: count, pick: pick, pack: pack, unpack: unpack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.AssignCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
