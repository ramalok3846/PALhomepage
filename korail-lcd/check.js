'use strict';
// 설정 → 종합 점검: 서버·인터넷·뉴스·시간표·음성 팩(오프라인 재생)·음악·글꼴·아이콘을 한 번에 확인
(function () {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const get = async (u, ms = 15000) => { const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r; };
  const json = async (u, ms) => (await get(u, ms)).json();
  const head = async u => { try { return (await fetch(u, { method: 'HEAD', cache: 'no-store' })).ok; } catch (e) { return false; } };
  const LANG = { ko: '한국어', en: '영어', zh: '중국어', ja: '일본어' };
  function canPlay(src) {
    return new Promise(ok => { const a = new Audio(); const t = setTimeout(() => ok(false), 8000); a.oncanplaythrough = a.onloadedmetadata = () => { clearTimeout(t); ok(a.duration > 0.3 ? a.duration : false); }; a.onerror = () => { clearTimeout(t); ok(false); }; a.preload = 'auto'; a.src = src; });
  }
  async function missingFiles(list) { const ok = await Promise.all(list.map(head)); return list.filter((x, i) => !ok[i]); }

  // 각 항목: [이름, async () => [상태 'ok'|'warn'|'bad'|'info', 설명, 버튼[글자, 함수]?]]
  function items(cfg) {
    const L = [];
    if (local) {
      L.push(['프로그램 서버', async () => { const h = await json('api/health', 4000); return h.app === 'ktx' ? ['ok', '정상 작동 중'] : ['bad', '다른 프로그램이 응답합니다']; }]);
      L.push(['인터넷 · 서버 시각', async () => { const t = await json('api/time'); return t.ok ? ['ok', `인터넷 연결됨 · 서버 시각 사용 (PC 시계와 차이 ${(t.offset / 1000).toFixed(1)}초)`] : ['warn', '인터넷에 연결되지 않아 PC 시각을 사용합니다']; }]);
      L.push(['뉴스 (RSS)', async () => {
        const names = { yonhap: '연합뉴스', google: '구글 뉴스', hani: '한겨레', sbs: 'SBS 뉴스' };
        const res = await Promise.all(Object.keys(names).map(async s => { try { const j = await json('api/news?src=' + s, 30000); return [names[s], (j.items || []).length]; } catch (e) { return [names[s], 0]; } }));
        const good = res.filter(r => r[1]).length, cur = names[cfg.news.source];
        return [good === res.length ? 'ok' : good ? 'warn' : 'bad', res.map(r => `${r[0]} ${r[1] ? r[1] + '건' : '실패'}`).join(' · ') + (cur ? ` (선택: ${cur})` : '')];
      }]);
    } else {
      L.push(['온라인 버전', async () => ['info', '서버가 필요한 항목(음성 팩 · 트레이 · 자동 복구)은 PC 프로그램에서만 점검합니다']]);
    }
    L.push(['날씨 (Open-Meteo)', async () => { const j = await json('https://api.open-meteo.com/v1/forecast?latitude=37.55&longitude=126.97&current=temperature_2m', 10000); return ['ok', `연결됨 · 서울 ${j.current.temperature_2m}°C`]; }]);
    L.push(['열차 시간표', async () => {
      const d = await json('data/timetable.json'); let k = 0, g = 0, j = new Set(); d.lines.forEach(l => l.dirs.forEach(x => x.trains.forEach(t => { if (l.cat === 'gen') { g++; if (t.f) j.add(t.n + t.t); } else k++; })));
      return [k && g ? 'ok' : 'bad', `고속 ${k}편 (${d.edition}) · 일반 ${g}건 (${d.editionGen}) · 노선 여러 곳을 잇는 일반열차 ${j.size}편 연결`];
    }]);
    L.push(['지도 자료', async () => { const m = await missingFiles(['data/geo.json', 'data/tracks.json', 'data/lines.json']); return m.length ? ['warn', '없는 파일: ' + m.join(', ')] : ['ok', '역 좌표 · 선로 · 노선 자료 있음']; }]);
    if (local) {
      L.push(['음성 팩 (저장 현황)', async () => {
        const v = await json('api/check', 60000), p = v.voice, st = v.status;
        const per = Object.entries(p.byLang).map(([k, x]) => `${LANG[k]} ${x[0]}/${x[1]}`).join(' · ');
        const text = `${p.saved}/${p.total} 문장 저장 (${p.mb}MB) · ${per} · 고속열차 한국어 남성 ${Object.entries(p.males).map(([n, x]) => `${n} ${x[0]}/${x[1]}`).join(', ')} · 여성 ${p.female[0]}/${p.female[1]}` + (st.running ? ` · 지금 생성 중 (${st.done}/${st.todo})` : '');
        return [p.saved === p.total ? 'ok' : 'warn', text, p.saved < p.total && !st.running ? ['모자란 음성 만들기', () => fetch('api/voicepack?action=start', { method: 'POST' })] : null];
      }]);
      L.push(['음성 팩 오프라인 재생', async () => {
        const m = await json('data/voicepack/manifest.json'), pick = Object.keys(LANG).map(l => Object.entries(m).filter(([k]) => k.startsWith(l)).map(e => e[1][0]).pop()).filter(Boolean);
        if (!pick.length) return ['bad', '저장된 음성이 없습니다'];
        const r = await Promise.all(pick.map(f => canPlay('data/voicepack/' + f)));
        const n = r.filter(Boolean).length;
        return [n === pick.length ? 'ok' : 'bad', `이 PC에 저장된 파일로 언어별 표본 ${n}/${pick.length}개 재생 준비 확인 (재생할 때 인터넷 불필요)`, ['한국어 표본 듣기', () => new Audio('data/voicepack/' + pick[0]).play()]];
      }]);
    }
    L.push(['배경 음악 파일', async () => {
      const base = ['audio/고속열차_KTX/KTX1_시발역대기_몽금포타령_가야금.mp3', 'audio/고속열차_KTX/KTX3_시발역출발_Jesu_Joy_of_Mans_Desiring.mp3', 'audio/고속열차_KTX/KTX4_정차역_California_Vibes.mp3', 'audio/고속열차_KTX/KTX5_종착역진입_Same_Road_Same_Reason.mp3', 'audio/고속열차_KTX/KTX6_종착후_Happiness.mp3', 'audio/일반열차/일반1_시발역대기_봄소나기.m4a', 'audio/일반열차/일반2_정차역_어린달.m4a', 'audio/일반열차/일반4_종착역진입_날자꾸나.m4a', 'audio/일반열차/일반6_출발안전안내_Off_to_the_Beach.m4a'].concat(KS.BUILTIN.map(b => b.file));
      if (!local) { await WebMusic.ready; const n = WebMusic.have().length; return [n ? 'ok' : 'info', n ? `이 브라우저에 저장한 곡 파일 ${n}개로 재생합니다` : '아직 넣은 음악이 없어 합성 멜로디가 나옵니다', ['음악 넣기', () => { location.hash = 'music'; }]]; }
      const m = await missingFiles(base); return m.length ? ['bad', '없는 파일: ' + m.join(', ')] : ['ok', `기본 음악과 통합본 ${base.length}개 모두 있음`];
    }]);
    L.push(['서체 (코레일체)', async () => { await document.fonts.load('700 16px Korail', '가'); const ok = [...document.fonts].some(f => f.family.replace(/"/g, '') === 'Korail' && f.status === 'loaded'); return ok ? ['ok', '코레일체 적용 중'] : ['warn', '이 기기에 코레일체가 없어 기본 글꼴을 사용합니다']; }]);
    L.push(['로고 · 아이콘', async () => { const l = window.KTXLogos.types.map(t => window.KTXLogos.uri(t, false)).concat(['assets/ci/korail.svg', 'assets/app_icon_256.png']); const m = await missingFiles(l); return m.length ? ['bad', '없는 파일: ' + m.join(', ')] : ['ok', `${l.length}개 모두 있음`]; }]);
    L.push(['브라우저 음성 (음성 팩이 없을 때)', async () => { const v = speechSynthesis.getVoices().length ? speechSynthesis.getVoices() : await new Promise(ok => { speechSynthesis.onvoiceschanged = () => ok(speechSynthesis.getVoices()); setTimeout(() => ok([]), 2500); }); const has = Object.keys(LANG).filter(l => v.some(x => x.lang.toLowerCase().startsWith(l))); return [has.length === 4 ? 'ok' : 'warn', has.length ? '사용 가능: ' + has.map(l => LANG[l]).join(', ') : '브라우저 음성이 없습니다']; }]);
    if (local) {
      L.push(['백그라운드 프로그램', async () => { const t = await json('api/tray'), v = await json('api/check', 60000); return ['info', `단축키 ${t.hotkey} · 최근 자동 복구 기록: ${v.log.length ? v.log[v.log.length - 1] : '없음'}`, ['서버 다시 연결 확인', () => location.reload()]]; }]);
    }
    return L;
  }

  window.renderCheck = function (cfg) {
    const m = document.querySelector('#main');
    m.innerHTML = '<h2>종합 점검</h2><div class="sub">프로그램에 필요한 것들이 제대로 준비되어 있는지 한 번에 확인합니다.</div><div class="box"><div class="row" style="margin-bottom:12px"><button class="b pri" id="ckRun">다시 점검</button><b id="ckSum"></b></div><div id="ckList"></div></div>';
    const COLOR = { ok: '#22c55e', warn: '#f59e0b', bad: '#ef4444', info: '#60a5fa', run: '#6b7899' }, WORD = { ok: '정상', warn: '주의', bad: '문제', info: '안내', run: '확인 중' };
    const run = async () => {
      const list = document.querySelector('#ckList'), sum = document.querySelector('#ckSum'); list.innerHTML = ''; sum.textContent = '점검 중…'; const count = { ok: 0, warn: 0, bad: 0, info: 0 };
      await Promise.all(items(cfg).map(async ([name, fn]) => {
        const row = document.createElement('div'); row.style.cssText = 'display:grid;grid-template-columns:70px 200px 1fr auto;gap:12px;align-items:center;padding:9px 0;border-top:1px solid var(--line)';
        row.innerHTML = '<span class="s" style="font-weight:900"></span><b></b><span class="d" style="color:var(--mute);overflow-wrap:anywhere"></span><span></span>'; row.children[1].textContent = name; list.append(row);
        const set = (s, d, btn) => { row.children[0].textContent = WORD[s]; row.children[0].style.color = COLOR[s]; row.children[2].textContent = d; row.children[3].innerHTML = ''; if (btn) { const b = document.createElement('button'); b.className = 'b'; b.textContent = btn[0]; b.onclick = () => btn[1](); row.children[3].append(b); } };
        set('run', '…');
        try { const r = await fn(); set(...r); count[r[0]]++; } catch (e) { set('bad', '확인하지 못했습니다: ' + (e.message || e)); count.bad++; }
      }));
      sum.textContent = `정상 ${count.ok} · 주의 ${count.warn} · 문제 ${count.bad}`;
    };
    document.querySelector('#ckRun').onclick = run; run();
  };
})();
