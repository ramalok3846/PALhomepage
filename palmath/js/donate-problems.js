/* PALMath 문제 기부 화면 조각 — 붙여 넣거나 파일로 올린 문제를 읽어 보여 주고(donate-parse.js), 기부하면 검증소가 독립 검증해서
 * 통과한 문제만 문제은행에 넣고, 통과·확인 대기·반려와 그 이유를 기부자에게 그대로 보여 줘요. */
(function (g) {
  'use strict';
  var PM = g.PM, el = PM.el, icon = PM.icon;
  var STATUS = { verified: ['통과', 'ok'], review: ['사람 확인 대기', 'neutral'], rejected: ['반려', 'bad'] };

  function mine() {
    return g.palDb.get('palmath/problemdon/' + PM.user.uid).then(function (v) { return v ? Object.keys(v).map(function (id) { return Object.assign({ id: id }, v[id]); }).sort(function (a, b) { return b.createdAt - a.createdAt; }) : []; }).catch(function () { return []; });
  }

  function statusView(list) {
    if (!list.length) return el('p', { class: 'muted' }, '아직 기부한 문제가 없어요.');
    return el('div', {}, list.map(function (d) {
      var r = d.result, head;
      if (!r) head = el('span', { class: 'pill' }, '검증 대기 중 — 하루 한 번 검증소가 확인해요');
      else head = el('span', { class: 'pill' }, '통과 ' + r.summary.pass + ' · 사람 확인 대기 ' + r.summary.review + ' · 반려 ' + r.summary.rejected);
      var det = r ? el('details', { style: 'margin-top:6px' }, el('summary', { class: 'muted', style: 'cursor:pointer' }, '문제별 결과 보기'),
        el('ul', { style: 'margin:6px 0 0 18px' }, (r.items || []).map(function (x) { var s = STATUS[x.status] || [x.status, '']; return el('li', { style: 'margin:3px 0;font-size:.9rem' }, el('b', {}, x.n + '번 '), el('span', { class: 'pill ' + s[1] }, s[0]), ' ' + (x.reason || '')); }))) : null;
      return el('div', { class: 'card', style: 'margin:8px 0' }, el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;align-items:center' }, el('b', {}, d.title || '(제목 없음)'), el('span', { class: 'muted', style: 'font-size:.82rem' }, (d.nItems || 0) + '문제 · ' + new Date(d.createdAt).toLocaleDateString('ko-KR')), el('span', { class: 'grow' }), head), det);
    }));
  }

  g.PM.donateProblems = function () {
    if (!PM.user) return el('div', { class: 'card empty' }, el('p', {}, '문제를 기부하려면 PAL 계정으로 로그인해 주세요.'));
    var LV = g.PAL.curriculum.LEVELS, parsed = null;
    var title = el('input', { type: 'text', maxlength: 120, placeholder: '예: 중1 정수와 유리수 계산 문제 모음' });
    var level = el('select', {}, Object.keys(LV).map(function (k) { return el('option', { value: k, selected: k === 'middle' }, LV[k].full); }));
    var grade = el('select', {}, [1, 2, 3, 4, 5, 6].map(function (n) { return el('option', { value: n }, n + '학년'); }));
    var chapter = el('input', { type: 'text', maxlength: 40, placeholder: '예: 정수와 유리수 (비워도 돼요)' });
    var credit = el('input', { type: 'text', maxlength: 30, placeholder: '문제 아래에 보여 줄 이름 (비우면 표시 안 해요)' });
    var ta = el('textarea', { rows: 9, placeholder: '[문제] 다음을 계산하시오. $3 + 4 \\times 2$\n① 10  ② 11  ③ 14  ④ 12  ⑤ 9\n[정답] ②\n[풀이] 곱셈 먼저: $4 \\times 2 = 8$, $3 + 8 = 11$\n---\n[문제] 방정식 $2x + 3 = 11$ 의 해를 구하시오.\n[정답] 4', style: 'width:100%;font-family:inherit' });
    var file = el('input', { type: 'file', accept: (g.PalFileText ? g.PalFileText.ACCEPT : '.txt,.md,.csv,.json') + ',text/plain,application/json' }), fstat = el('div', { class: 'faint', style: 'font-size:.82rem;margin-top:4px' });
    var ok = el('input', { type: 'checkbox' });
    var prev = el('div', { style: 'margin-top:8px' }), hist = el('div', { style: 'margin-top:10px' });
    var fld = function (l, c, h) { return el('div', { class: 'fld' }, el('label', {}, l), c, h ? el('span', { class: 'faint', style: 'font-size:.78rem' }, h) : null); };

    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return; fstat.textContent = ''; fstat.style.color = '';
      if (!g.PalFileText) { PM.toast('파일 읽기 도구를 불러오지 못했어요. 새로고침해 주세요'); return; }
      fstat.textContent = '파일 읽는 중…';
      g.PalFileText.extract(f, { onProgress: function (m) { fstat.textContent = m; } }).then(function (r) {
        ta.value = r.text; read(); fstat.textContent = '"' + f.name + '" 에서 ' + r.text.length.toLocaleString() + '자를 가져왔어요. ' + r.notes.join(' · ') + ' 정답이 없는 문제는 [정답] 줄을 직접 넣어 주세요.';
      }).catch(function (e) { fstat.style.color = '#C0392B'; fstat.textContent = (e && e.message) || '파일을 읽지 못했어요'; file.value = ''; });
    });
    function read() {
      parsed = g.PAL.donateParse.parse(ta.value);
      prev.replaceChildren(
        el('p', {}, el('b', {}, parsed.items.length + '문제'), '를 읽었어요.'),
        parsed.errors.length ? el('ul', { style: 'color:#C0392B;margin:4px 0 4px 18px;font-size:.9rem' }, parsed.errors.slice(0, 8).map(function (e) { return el('li', {}, e); })) : null,
        el('ol', { style: 'margin:6px 0 0 18px;font-size:.9rem' }, parsed.items.slice(0, 3).map(function (x) { return el('li', { style: 'margin:3px 0' }, x.stem.slice(0, 90) + (x.stem.length > 90 ? '…' : ''), ' ', el('span', { class: 'muted' }, x.choices.length ? '(객관식 ' + x.choices.length + '지선다)' : '(단답형)'), ' → 정답 ', el('b', {}, x.answer.slice(0, 30))); })),
        parsed.items.length > 3 ? el('p', { class: 'muted', style: 'font-size:.82rem' }, '… 그 밖에 ' + (parsed.items.length - 3) + '문제') : null);
      g.PM.typeset && g.PM.typeset(prev);
    }
    function refresh() { return mine().then(function (l) { hist.replaceChildren(statusView(l)); }); }
    refresh();

    return el('section', { class: 'sec' }, el('h2', {}, icon('edit', 20), '문제 기부 (자동 검증 → 문제은행)'),
      el('div', { class: 'rail' }, el('span', { html: icon('info', 18) }), el('span', {}, '붙여 넣은 문제를 검증소가 ', el('b', {}, '엔진과 따로 독립 계산'), '해서 정답이 맞는 것만 문제은행에 넣어요. 통과·사람 확인 대기·반려와 그 이유가 아래 "내 기부 현황"에 그대로 나와요. 자동으로 풀 수 없는 문제는 확인되기 전까지 은행에 들어가지 않아요.')),
      el('div', { class: 'card' }, el('div', { class: 'grid' },
        fld('기부 제목', title),
        el('div', { class: 'setgrid' }, fld('학교급', level), fld('학년', grade), fld('단원(선택)', chapter)),
        fld('문제 붙여 넣기 또는 파일(글 · 워드 · 한글 · 파워포인트 · 엑셀 · PDF · 사진)', ta, '문제마다 [문제] [정답] (선택 [풀이]) 를 적고 문제 사이는 --- 로 나눠요. JSON 도 돼요. 파일을 고르면 글로 바꿔 위 칸에 넣어 줘요(내 기기 안에서만 읽고 서버에 올리지 않아요). 사진·스캔 PDF 는 글자 읽기라 틀릴 수 있으니 꼭 확인해 주세요. 소리·영상(mp3 mp4 mkv)은 글이 없어서 안 돼요.'),
        file, fstat, el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: read }, '읽어 보기')), prev,
        fld('표시 이름(선택)', credit),
        el('label', { class: 'choice' }, ok, el('span', { class: 'ctext', style: 'font-size:.88rem' }, '이 문제들의 저작권은 본인에게 있거나 이용 허락을 받았어요. PALMath가 검증·수정·공개·활용하는 데 동의해요. 학생 이름 같은 개인정보는 넣지 않았어요.')),
        el('div', { class: 'row' }, el('button', { class: 'btn btn-primary', onclick: function () {
          read();
          if (title.value.trim().length < 3) return PM.toast('기부 제목을 입력해 주세요');
          if (!parsed.items.length) return PM.toast('읽을 수 있는 문제가 없어요. 형식을 확인해 주세요');
          if (parsed.errors.length) return PM.toast('고칠 부분이 있어요: ' + parsed.errors[0]);
          if (!ok.checked) return PM.toast('저작권 확인에 체크해 주세요');
          var items = JSON.stringify(parsed.items); if (items.length > 110000) return PM.toast('분량이 너무 많아요. 나눠서 보내 주세요');
          var rec = { createdAt: Date.now(), title: title.value.trim(), level: level.value, grade: Math.min(Number(grade.value), LV[level.value].grades), chapter: chapter.value.trim(), credit: credit.value.trim(), nItems: parsed.items.length, items: items, status: 'pending' };
          g.palDb.push('palmath/problemdon/' + PM.user.uid, rec).then(function () { PM.toast('기부해 주셔서 고마워요! 검증소가 확인한 뒤 결과를 아래에 보여 드려요'); ta.value = ''; prev.replaceChildren(); parsed = null; refresh(); }).catch(function () { PM.toast('지금은 기부를 보낼 수 없어요. 잠시 후 다시 시도해 주세요'); });
        } }, '기부하기'))),
        el('h3', { style: 'margin-top:14px' }, '내 기부 현황'), el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: refresh }, '새로고침')), hist));
  };
})(typeof window !== 'undefined' ? window : globalThis);
