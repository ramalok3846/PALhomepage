// PurpleTalk 데이터베이스 규칙 테스트 (Firebase 에뮬레이터).  실행법: tools/test/README.md
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import fs from 'fs';
const TS = { '.sv': 'timestamp' };
const env = await initializeTestEnvironment({ projectId: 'demo-pt', database: { host: '127.0.0.1', port: 9199, rules: fs.readFileSync('./rules.json', 'utf8') } });
const nowSec = () => Math.floor(Date.now() / 1000);
const db = (u, authTime) => (u ? env.authenticatedContext(u, { auth_time: authTime == null ? nowSec() : authTime }).database() : env.unauthenticatedContext().database());
let pass = 0, fail = 0; const bad = [];
async function ok(name, p) { try { await assertSucceeds(p); pass++; } catch (e) { fail++; bad.push('✗ (should succeed) ' + name + ' :: ' + String(e.message || e).slice(0, 160)); } }
async function no(name, p) { try { await assertFails(p); pass++; } catch (e) { fail++; bad.push('✗ (should FAIL) ' + name); } }
const P = (u, path) => db(u).ref('pt/' + path);
const PS = (u, path) => db(u, nowSec() - 3600).ref('pt/' + path); // 한 시간 전에 로그인한 토큰(최근 재인증 아님)
await env.withSecurityRulesDisabled(async (c) => { await c.database().ref('admins/ADM').set(true); });

// 프로필
const prof = (n) => ({ name: n, nameKey: n.toLowerCase(), ts: TS, photo: '', presence: 'auto', accent: 'purple' });
await ok('내 프로필 만들기', P('A', 'users/A').set(prof('가나')));
await ok('B 프로필', P('B', 'users/B').set(prof('다라')));
await ok('C 프로필', P('C', 'users/C').set(prof('박마')));
await no('남의 프로필 쓰기', P('B', 'users/A').update({ name: 'x' }));
await ok('PAL 관리자가 프로필 초기화', P('ADM', 'users/A').update({ photo: '', bio: '' }));
await ok('접속자 쿼리', P('A', 'users').orderByChild('online').equalTo(true).get());
await no('이상한 필드', P('A', 'users/A/evil').set('x'));
await ok('프로필 읽기(로그인)', P('B', 'users/A').get());
await no('로그아웃 상태 프로필 읽기', P(null, 'users/A').get());
await ok('커스텀 사진 data URL', P('A', 'users/A/photo').set('data:image/jpeg;base64,' + 'A'.repeat(30000)));
await no('너무 큰 사진', P('A', 'users/A/photo').set('A'.repeat(70000)));

// 공간 만들기 흐름
const sid = 'sp1', code = 'ABCD2345';
await ok('공간 생성', P('A', 'spaces/' + sid).set({ name: '테스트 공간', desc: '', icon: '🏫', color: '#7C5CFC', owner: 'A', code, ts: TS }));
await no('남의 이름으로 공간 생성', P('B', 'spaces/sp2').set({ name: 'x', owner: 'A', code: 'ZZZZ2222', ts: TS }));
await ok('소유자 멤버 등록', P('A', 'members/' + sid + '/A').set({ role: 'owner', ts: TS }));
await ok('내 색인', P('A', 'mine/A/' + sid).set(true));
await ok('초대 코드 등록', P('A', 'codes/' + code).set({ sid, name: '테스트 공간', icon: '🏫', color: '#7C5CFC' }));
await ok('공지 채널', P('A', 'channels/' + sid + '/notice').set({ name: '공지', kind: 'announce', ts: TS, ord: 0 }));
await ok('일반 채널', P('A', 'channels/' + sid + '/general').set({ name: '일반', kind: 'text', ts: TS, ord: 1 }));
await ok('코드로 조회(로그인)', P('B', 'codes/' + code).get());
await no('비회원 공간 읽기', P('B', 'spaces/' + sid).get());
await no('틀린 코드로 가입', P('B', 'members/' + sid + '/B').set({ role: 'member', code: 'WRONGCODE', ts: TS }));
await no('관리자로 가입', P('B', 'members/' + sid + '/B').set({ role: 'admin', code, ts: TS }));
await ok('올바른 코드로 가입', P('B', 'members/' + sid + '/B').set({ role: 'member', code, ts: TS }));
await ok('내 색인(B)', P('B', 'mine/B/' + sid).set(true));
await ok('멤버 공간 읽기', P('B', 'spaces/' + sid).get());
await no('C 가 B 색인 쓰기', P('C', 'mine/B/x').set(true));
await ok('멤버 목록 읽기(멤버)', P('B', 'members/' + sid).get());
await no('멤버 목록 읽기(비회원)', P('C', 'members/' + sid).get());

// 채널 메시지
const msg = (u, n, t, extra) => Object.assign({ u, n, ts: TS, t }, extra || {});
await ok('일반 채널 글(멤버)', P('B', 'cm/' + sid + '/general/m1').set(msg('B', '다라', '안녕')));
await no('비회원 글', P('C', 'cm/' + sid + '/general/m2').set(msg('C', '박마', 'hi')));
await no('남 이름으로 글', P('B', 'cm/' + sid + '/general/m3').set(msg('A', '가나', 'x')));
await no('공지 채널에 일반 멤버 글', P('B', 'cm/' + sid + '/notice/m4').set(msg('B', '다라', '공지?')));
await ok('공지 채널에 소유자 글', P('A', 'cm/' + sid + '/notice/m5').set(msg('A', '가나', '공지')));
await no('시각 위조', P('B', 'cm/' + sid + '/general/m6').set({ u: 'B', n: '다라', ts: 1, t: 'x' }));
await no('내용 없는 글', P('B', 'cm/' + sid + '/general/m7').set({ u: 'B', n: '다라', ts: TS }));
await no('너무 긴 글', P('B', 'cm/' + sid + '/general/m8').set(msg('B', '다라', 'x'.repeat(2100))));
await no('모르는 필드', P('B', 'cm/' + sid + '/general/m9').set(msg('B', '다라', 'x', { evil: 1 })));
await ok('멤버 글 읽기', P('B', 'cm/' + sid + '/general').get());
await no('비회원 글 읽기', P('C', 'cm/' + sid + '/general').get());
await ok('내 글 수정', P('B', 'cm/' + sid + '/general/m1').update({ t: '수정', ed: TS }));
await no('남의 글 수정', P('A', 'cm/' + sid + '/general/m1').update({ t: '해킹' }));
await no('남의 글 통째로 덮어쓰기', P('A', 'cm/' + sid + '/general/m1').set(msg('B', '다라', '덮어쓰기')));
await ok('리액션(멤버)', P('A', 'cm/' + sid + '/general/m1/rx/👍/A').set(true));
await no('비회원 리액션', P('C', 'cm/' + sid + '/general/m1/rx/👍/C').set(true));
await no('남 이름 리액션', P('B', 'cm/' + sid + '/general/m1/rx/👍/A').set(true));
await ok('예약 메시지 필드', P('B', 'cm/' + sid + '/general/m10').set(msg('B', '다라', '나중에', { sched: Date.now() + 60000 })));
await ok('통화 기록 메시지', P('B', 'cm/' + sid + '/general/m11').set(msg('B', '다라', '음성 통화 0:30 · 종료', { k: 'call' })));
await ok('사진 메시지', P('B', 'cm/' + sid + '/general/m12').set({ u: 'B', n: '다라', ts: TS, img: 'data:image/jpeg;base64,' + 'A'.repeat(1000) }));
await ok('파일 메시지', P('B', 'cm/' + sid + '/general/m13').set({ u: 'B', n: '다라', ts: TS, file: { name: 'a.pdf', type: 'application/pdf', size: 10, data: 'data:application/pdf;base64,AAAA' } }));
await ok('마지막 글 갱신(멤버)', P('B', 'channels/' + sid + '/general/last').set({ u: 'B', n: '다라', t: '안녕', ts: TS }));
await no('채널 수정(일반 멤버)', P('B', 'channels/' + sid + '/general').update({ name: '해킹' }));
await ok('채널 공지 고정(소유자)', P('A', 'channels/' + sid + '/general').update({ pin: { id: 'm1', t: '핀', n: '가나', by: 'A' } }));
await no('남의 글 삭제(일반 멤버)', P('B', 'cm/' + sid + '/notice/m5').remove());
await ok('내 글 삭제', P('B', 'cm/' + sid + '/general/m9x').set(msg('B', '다라', 'tmp')).then(() => P('B', 'cm/' + sid + '/general/m9x').remove()));
await ok('관리자(소유자)가 남의 글 삭제', P('A', 'cm/' + sid + '/general/m1').remove());

// 관리자 지정/내보내기
await ok('소유자가 B 를 관리자로', P('A', 'members/' + sid + '/B').update({ role: 'admin' }));
await no('관리자가 소유자 강등', P('B', 'members/' + sid + '/A').update({ role: 'member' }));
await no('관리자가 소유자 내보내기', P('B', 'members/' + sid + '/A').remove());
await ok('B 가 가입(C)', P('C', 'members/' + sid + '/C').set({ role: 'member', code, ts: TS }));
await ok('관리자가 멤버십 ⭐', P('B', 'members/' + sid + '/C').update({ star: true }));
await no('관리자가 관리자 임명(소유자만)', P('B', 'members/' + sid + '/C').update({ role: 'admin' }));
await ok('멤버 별명', P('C', 'members/' + sid + '/C').update({ nick: '마바님' }));
await no('멤버가 자기 승급', P('C', 'members/' + sid + '/C').update({ role: 'admin' }));
await ok('관리자가 C 내보내기', P('B', 'members/' + sid + '/C').remove());
await ok('관리자가 C 색인 제거', P('B', 'mine/C/' + sid).remove());
await no('내보낸 뒤 C 가 읽기', P('C', 'cm/' + sid + '/general').get());
await no('소유자 스스로 나가기', P('A', 'members/' + sid + '/A').remove());
await ok('코드 재발급(관리자)', P('B', 'codes/NEWCODE22').set({ sid, name: '테스트 공간' }));
await no('코드 재발급(비회원)', P('C', 'codes/HACK2222').set({ sid, name: 'x' }));

// 1:1
const pair = 'A~B';
await ok('DM 글 A', P('A', 'dm/' + pair + '/d1').set(msg('A', '가나', 'hi')));
await ok('DM 글 B', P('B', 'dm/' + pair + '/d2').set(msg('B', '다라', 'hello')));
await no('DM 읽기 제3자', P('C', 'dm/' + pair).get());
await no('DM 쓰기 제3자', P('C', 'dm/' + pair + '/d3').set(msg('C', '박마', 'x')));
await ok('DM 읽기 당사자', P('B', 'dm/' + pair).get());
await ok('DM 목록 갱신(양쪽)', Promise.all([P('A', 'dms/A/B').set({ u: 'A', n: '가나', t: 'hi', ts: TS }), P('A', 'dms/B/A').set({ u: 'A', n: '가나', t: 'hi', ts: TS })]));
await no('남의 DM 목록 읽기', P('C', 'dms/A').get());
await ok('차단 설정(B가 A 차단)', P('B', 'blocks/B/A').set(true));
await no('차단된 A 의 DM', P('A', 'dm/' + pair + '/d4').set(msg('A', '가나', '또')));
await ok('차단한 B 는 보낼 수 있음', P('B', 'dm/' + pair + '/d5').set(msg('B', '다라', 'x')));
await no('차단 설정 읽기(상대)', P('A', 'blocks/B').get());
await ok('차단 해제', P('B', 'blocks/B/A').remove());
await ok('PAL 관리자가 DM 글 삭제', P('ADM', 'dm/' + pair + '/d1').remove());
// 참고: 루트 읽기는 PAL 최고관리자(콘솔 DB 탐색)에게 이미 열려 있어요 — PurpleTalk 관리 화면은 DM 을 열지 않지만 콘솔 권한은 별개예요

// 그룹채팅
await ok('그룹 생성', P('A', 'groups/g1').set({ name: '모둠', icon: '💬', color: '#E8588C', owner: 'A', ts: TS }));
await ok('방장 등록', P('A', 'gm/g1/A').set({ role: 'owner', ts: TS }));
await ok('방장 색인', P('A', 'mineG/A/g1').set(true));
await ok('멤버 초대 B', P('A', 'gm/g1/B').set({ role: 'member', by: 'A', ts: TS }));
await ok('초대한 사람 색인', P('A', 'mineG/B/g1').set(true));
await ok('일반 멤버도 그룹에 초대', P('B', 'gm/g1/F').set({ role: 'member', by: 'B', ts: TS }));
await no('비멤버가 스스로 가입', P('C', 'gm/g1/C').set({ role: 'member', ts: TS }));
await ok('그룹 글(멤버)', P('B', 'gmsg/g1/x1').set(msg('B', '다라', '모둠 톡')));
await no('그룹 글(외부)', P('C', 'gmsg/g1/x2').set(msg('C', '박마', 'x')));
await no('그룹 글 읽기(외부)', P('C', 'gmsg/g1').get());
await ok('그룹 마지막 글', P('B', 'groups/g1/last').set({ u: 'B', n: '다라', t: '모둠 톡', ts: TS }));
await ok('방장이 이름 수정', P('A', 'groups/g1').update({ name: '모둠2' }));
await no('멤버가 이름 수정', P('B', 'groups/g1').update({ name: '해킹' }));
await ok('멤버 탈퇴', P('B', 'gm/g1/B').remove());
await ok('탈퇴 색인', P('B', 'mineG/B/g1').remove());
await no('탈퇴 후 읽기', P('B', 'gmsg/g1').get());

// 오픈채팅
await ok('오픈채팅 만들기', P('A', 'open/o1').set({ name: '독서', desc: '책 이야기', tags: '독서', icon: '📚', color: '#2FA7A0', owner: 'A', ts: TS }));
await ok('오픈채팅 목록(로그인)', P('C', 'open').get());
await ok('입장', P('C', 'openMembers/o1/C').set({ ts: TS }));
await ok('오픈채팅 글(누구나)', P('C', 'om/o1/p1').set(msg('C', '박마', 'hi')));
await no('오픈채팅 글(비로그인)', P(null, 'om/o1/p2').set(msg('C', 'x', 'hi')));
await ok('방장이 남의 글 삭제', P('A', 'om/o1/p1').remove());
await ok('방장이 강퇴', P('A', 'obans/o1/C').set(true));
await no('강퇴당한 사람 글', P('C', 'om/o1/p3').set(msg('C', '박마', 'again')));
await no('강퇴당한 사람 읽기', P('C', 'om/o1').get());
await no('강퇴당한 사람 재입장', P('C', 'openMembers/o1/C').set({ ts: TS }));
await no('남이 방 삭제', P('B', 'open/o1').remove());
await no('남이 방 이름 수정', P('B', 'open/o1').update({ name: 'x' }));

// 투표 · 예약 수정 · 공지 · 게시판 · 초대 차단 · 나가기 기록
const ch = 'cm/' + sid + '/general';
const poll = { q: '점심 뭐 먹을까요', o: '김밥\n라면\n돈가스', m: false, a: false, e: 0 };
await ok('투표 메시지 만들기', P('A', ch + '/pl1').set({ u: 'A', n: '김가나', ts: TS, po: poll }));
await ok('투표하기(멤버)', P('A', ch + '/pl1/pv/A').set('1'));
await ok('복수 투표 값', P('A', ch + '/pl1/pv/A').set('0,2'));
await no('남의 이름으로 투표', P('B', ch + '/pl1/pv/A').set('2'));
await no('비회원 투표', P('C', ch + '/pl1/pv/C').set('0'));
await no('너무 긴 투표 값', P('A', ch + '/pl1/pv/A').set('1'.repeat(50)));
await no('투표 종료(작성자 아님)', P('B', ch + '/pl1/po/e').set(1));
await ok('투표 종료(작성자)', P('A', ch + '/pl1/po/e').set(Date.now()));
await ok('내 표 지우기', P('A', ch + '/pl1/pv/A').remove());
await no('투표에 모르는 필드', P('A', ch + '/pl2').set({ u: 'A', n: '김가나', ts: TS, po: { q: 'x', o: 'a\nb', evil: 1 } }));
await ok('예약 메시지 만들기', P('A', ch + '/sc1').set(msg('A', '김가나', '예약', { sched: Date.now() + 3600000 })));
await ok('예약 시각 변경(작성자)', P('A', ch + '/sc1/sched').set(Date.now() + 7200000));
await no('예약 시각 변경(남)', P('B', ch + '/sc1/sched').set(Date.now() + 1000));
await ok('지금 보내기(예약 해제)', P('A', ch + '/sc1/sched').remove());
await ok('그룹 공지(방장)', P('A', 'groups/g1/pin').set({ t: '공지입니다', n: '김가나', by: 'A', ts: TS }));
await no('그룹 공지(일반 멤버)', P('B', 'groups/g1/pin').set({ t: '해킹', by: 'B', ts: TS }));
await ok('오픈채팅 공지(방장)', P('A', 'open/o1/pin').set({ t: '규칙을 지켜 주세요', n: '김가나', by: 'A', ts: TS }));
await no('오픈채팅 공지(남)', P('B', 'open/o1/pin').set({ t: 'x', by: 'B', ts: TS }));
await ok('초대 차단 기록', P('C', 'noinvite/C/g1').set({ n: '모둠', ts: TS }));
await no('초대 차단한 사람 초대', P('A', 'gm/g1/C').set({ role: 'member', by: 'A', ts: TS }));
await no('남의 초대 차단 읽기', P('A', 'noinvite/C').get());
await ok('초대 차단 해제', P('C', 'noinvite/C/g1').remove());
await ok('E 가 가입(코드)', P('E', 'members/' + sid + '/E').set({ role: 'member', code, ts: TS }));
await ok('나가기 기록', P('A', 'hid/A/d~B').set(TS));
await no('남의 나가기 기록', P('B', 'hid/A/x').set(TS));
const bd = 'bd/ch/' + sid + '/general';
await ok('게시글 쓰기', P('E', bd + '/bp1').set({ u: 'E', n: '박마바', t: '제목', b: '내용', ts: TS }));
await no('비회원 게시글', P('C', bd + '/bp2').set({ u: 'C', n: '최', t: 'x', ts: TS }));
await no('남 이름 게시글', P('E', bd + '/bp3').set({ u: 'A', n: '김', t: 'x', ts: TS }));
await ok('댓글 쓰기', P('A', bd + '/bp1/co/c1').set({ u: 'A', n: '김가나', t: '댓글', ts: TS }));
await no('남 이름 댓글', P('A', bd + '/bp1/co/c2').set({ u: 'E', n: '박마바', t: '위조', ts: TS }));
await ok('본인 글 제목 수정', P('E', bd + '/bp1/t').set('새 제목'));
await no('남의 글 제목 수정', P('A', bd + '/bp1/t').set('해킹'));
await no('글 고정(일반 멤버)', P('E', bd + '/bp1/pin').set(true));
await ok('글 고정(운영자)', P('A', bd + '/bp1/pin').set(true));
await ok('댓글 삭제(작성자)', P('A', bd + '/bp1/co/c1').remove());
await ok('운영자가 남의 글 삭제', P('A', bd + '/bp1').remove());
await ok('DM 게시판 글', P('A', 'bd/dm/' + pair + '/dp1').set({ u: 'A', n: '김가나', t: '둘만의 글', ts: TS }));
await no('DM 게시판(제3자)', P('C', 'bd/dm/' + pair + '/dp2').set({ u: 'C', n: 'x', t: 'x', ts: TS }));
await ok('그룹 게시판 글', P('A', 'bd/gr/g1/gp1').set({ u: 'A', n: '김가나', t: '그룹 글', ts: TS }));
await ok('오픈채팅 게시판 글(방장 삭제 가능)', P('B', 'bd/op/o1/op1').set({ u: 'B', n: '이다라', t: '글', ts: TS }).then(() => P('A', 'bd/op/o1/op1').remove()));

// 읽음 표시 · 읽은 메시지 키
await ok('DM 읽음 표시 쓰기', P('A', 'rr/dm/' + pair + '/A').set(TS));
await no('남의 읽음 표시 쓰기', P('B', 'rr/dm/' + pair + '/A').set(TS));
await ok('상대 읽음 표시 읽기', P('B', 'rr/dm/' + pair).get());
await no('제3자 읽음 표시 읽기', P('C', 'rr/dm/' + pair).get());
await no('제3자 읽음 표시 쓰기', P('C', 'rr/dm/' + pair + '/C').set(TS));
await ok('채널 읽음 표시(멤버)', P('A', 'rr/ch/' + sid + '/general/A').set(TS));
await ok('채널 읽음 표시 읽기(멤버)', P('E', 'rr/ch/' + sid + '/general').get());
await no('채널 읽음 표시 읽기(비회원)', P('C', 'rr/ch/' + sid + '/general').get());
await ok('그룹 읽음 표시', P('A', 'rr/gr/g1/A').set(TS));
await no('그룹 읽음 표시(외부)', P('C', 'rr/gr/g1/C').set(TS));
await no('읽음 표시에 숫자 아닌 값', P('A', 'rr/dm/' + pair + '/A').set('abc'));
await ok('읽은 메시지 키(본인)', P('A', 'readkeys/A/c~sp1~general').set('-Nabc123'));
await no('남의 읽은 메시지 키 읽기', P('B', 'readkeys/A').get());
await ok('읽음 표시 끄기 설정', P('A', 'users/A/rcpt').set(false));

// 통화
await ok('통화 info(DM)', P('A', 'calls/dm/' + pair + '/info').set({ by: 'A', n: '가나', kind: 'voice', ts: TS, title: '다라' }));
await ok('통화 참여', P('A', 'calls/dm/' + pair + '/peers/A').set({ ts: TS, n: '가나', mic: true, cam: false }));
await ok('통화 참여(B)', P('B', 'calls/dm/' + pair + '/peers/B').set({ ts: TS, n: '다라', mic: true, cam: true }));
await no('남이 통화 참여', P('C', 'calls/dm/' + pair + '/peers/C').set({ ts: TS }));
await no('남의 이름으로 참여', P('B', 'calls/dm/' + pair + '/peers/A').set({ ts: TS }));
await ok('소리 조각 쓰기', P('A', 'calls/dm/' + pair + '/au/A/0').set({ q: 1, d: 'AAAA', r: 16000, ts: TS }));
await no('남의 소리 조각 쓰기', P('B', 'calls/dm/' + pair + '/au/A/1').set({ q: 1, d: 'AAAA', r: 16000, ts: TS }));
await no('소리 조각 슬롯 8 번', P('A', 'calls/dm/' + pair + '/au/A/8').set({ q: 1, d: 'AAAA', r: 16000, ts: TS }));
await no('너무 큰 소리 조각', P('A', 'calls/dm/' + pair + '/au/A/2').set({ q: 2, d: 'A'.repeat(17000), r: 16000, ts: TS }));
await ok('상대가 소리 조각 읽기', P('B', 'calls/dm/' + pair + '/au/A').get());
await no('제3자가 소리 조각 읽기', P('C', 'calls/dm/' + pair + '/au/A').get());
await no('제3자가 소리 조각 쓰기', P('C', 'calls/dm/' + pair + '/au/C/0').set({ q: 1, d: 'AAAA', ts: TS }));
await ok('영상 한 장', P('A', 'calls/dm/' + pair + '/vi/A').set({ d: '/9j/4AAQ', w: 240, h: 180, ts: TS }));
await no('너무 큰 영상', P('A', 'calls/dm/' + pair + '/vi/A').set({ d: 'A'.repeat(90000), w: 240, h: 180, ts: TS }));
await ok('키패드 이벤트', P('A', 'calls/dm/' + pair + '/ev/A').set({ k: 'dtmf', v: '5', ts: TS }));
await ok('통화 자막', P('A', 'calls/dm/' + pair + '/cap/A').set({ t: '안녕하세요', f: true, ts: TS }));
await no('남의 이름으로 자막', P('B', 'calls/dm/' + pair + '/cap/A').set({ t: '위조', ts: TS }));
await ok('녹음·보류·자막 표시', P('A', 'calls/dm/' + pair + '/peers/A').update({ rec: true, hold: true, cc: true }));
await ok('내 소리 조각 지우기', P('A', 'calls/dm/' + pair + '/au/A').remove());
await ok('그룹 통화 소리 조각', P('A', 'calls/gr/g1/au/A/0').set({ q: 1, d: 'AAAA', ts: TS }));
await ok('채널 통화(허들)', P('B', 'calls/ch/' + sid + '/general/info').set({ by: 'B', n: '다라', kind: 'video', ts: TS }));
await no('채널 통화(외부)', P('C', 'calls/ch/' + sid + '/general/info').set({ by: 'C', n: 'x', kind: 'video', ts: TS }));
await ok('그룹 통화 info', P('A', 'calls/gr/g1/info').set({ by: 'A', n: '가나', kind: 'video', ts: TS }));
await ok('벨 울리기', P('A', 'ring/B/k1').set({ from: 'A', n: '가나', kind: 'voice', type: 'dm', id: pair, title: '다라', ts: TS }));
await ok('내 벨 읽기', P('B', 'ring/B').get());
await no('남의 벨 읽기', P('C', 'ring/B').get());
await no('벨 위조', P('C', 'ring/B/k2').set({ from: 'A', kind: 'voice', ts: TS }));
await ok('이미 지운 벨 다시 지우기(무해)', P('A', 'ring/B/nonexist').remove());
await ok('수신자가 벨 지우기', P('B', 'ring/B/k1').remove());
await ok('B 가 A 차단', P('B', 'blocks/B/A').set(true));
await no('차단된 사람 벨', P('A', 'ring/B/k3').set({ from: 'A', n: '가나', kind: 'voice', ts: TS }));
await ok('차단 해제2', P('B', 'blocks/B/A').remove());

// 읽음 · 친구 · 입력 중
await ok('읽음 기록', P('A', 'reads/A/c~sp1~general').set(TS));
await no('남의 읽음', P('B', 'reads/A/x').set(TS));
await ok('친구', P('A', 'friends/A/B').set(true));
await ok('입력 중', P('A', 'typing/ch~sp1~general/A').set(Date.now()));
await no('남 대신 입력 중', P('B', 'typing/ch~sp1~general/A').set(Date.now()));

// 신고 · 정지 · 관리자
await ok('신고', P('B', 'reports/r1').set({ by: 'B', byName: '다라', kind: 'channel', ref: 'cm/sp1/general', mid: 'm1', u: 'A', n: '가나', text: 'x', why: '욕설', ts: TS, st: 'new' }));
await no('신고 위조(다른 사람 이름으로)', P('B', 'reports/r2').set({ by: 'A', kind: 'user', ts: TS }));
await no('신고 읽기(일반)', P('B', 'reports/r1').get());
await ok('신고 읽기(관리자)', P('ADM', 'reports/r1').get());
await ok('신고 처리(관리자)', P('ADM', 'reports/r1').update({ st: 'done', note: '처리' }));
await ok('정지(관리자)', P('ADM', 'bans/B').set({ ts: TS, reason: '욕설', by: 'ADM' }));
await no('정지(일반)', P('A', 'bans/C').set({ ts: TS }));
await no('정지된 사람 글', P('B', 'cm/' + sid + '/general/z1').set(msg('B', '다라', 'x')));
await no('정지된 사람 DM', P('B', 'dm/' + pair + '/z2').set(msg('B', '다라', 'x')));
await ok('내 정지 상태 읽기', P('B', 'bans/B').get());
await no('남의 정지 상태 읽기', P('C', 'bans/B').get());
await ok('정지 해제', P('ADM', 'bans/B').remove());
await ok('사이트 공지 읽기(누구나)', P(null, 'site/pub').get());
await ok('사이트 공지 쓰기(관리자)', P('ADM', 'site/pub').set({ notice: { text: '점검', level: 'info' }, badwords: ['나쁜말'] }));
await no('사이트 공지 쓰기(일반)', P('A', 'site/pub').set({ x: 1 }));
await ok('관리자 공간 목록', P('ADM', 'spaces').get());
await no('일반 공간 목록', P('A', 'spaces').get());
await ok('관리자 채널 글 읽기', P('ADM', 'cm/' + sid + '/general').get());
await ok('관리자 오픈채팅 글 삭제', P('B', 'om/o1/q1').set(msg('B', '다라', 'x')).then(() => P('ADM', 'om/o1/q1').remove()));
await ok('감사 로그(관리자)', P('ADM', 'audit/a1').set({ by: 'ADM', act: 'test', ts: TS }));
await no('감사 로그(일반)', P('A', 'audit/a2').set({ by: 'A', act: 'x', ts: TS }));
await no('알 수 없는 경로', P('A', 'evil/x').set(1));

// ---- 프로필 꾸미기(deco) ----
const decoOk = { ts: TS, bg: 'g3', pat: 'dots', frame: 'ring', tag: '안녕하세요', mu: { t: '노래', a: '가수' }, st: { 0: { g: 'star', c: '#FFB020', x: 20, y: 30, s: 1, r: 15 }, 1: { g: 'heart', c: '#E8588C', x: 80, y: 20, s: 1.5, r: -10 } } };
await ok('[꾸미기] 내 프로필 꾸미기 저장', P('A', 'deco/A').set(decoOk));
await ok('[꾸미기] 다른 사람이 읽기', P('B', 'deco/A').get());
await no('[꾸미기] 로그아웃 상태로 읽기', P(null, 'deco/A').get());
await no('[꾸미기] 남의 꾸미기 쓰기', P('B', 'deco/A').set(decoOk));
await ok('[꾸미기] 배경 사진(작은 JPEG)', P('A', 'deco/A/img').set('data:image/jpeg;base64,' + 'A'.repeat(5000)));
await no('[꾸미기] 배경에 이상한 데이터', P('A', 'deco/A/img').set('http://evil.example/x.jpg'));
await no('[꾸미기] 너무 큰 배경 사진', P('A', 'deco/A/img').set('data:image/jpeg;base64,' + 'A'.repeat(170000)));
await no('[꾸미기] 스티커 좌표 범위 밖', P('A', 'deco/A/st/2').set({ g: 'star', c: '#FFB020', x: 999, y: 10 }));
await no('[꾸미기] 스티커 색 형식', P('A', 'deco/A/st/2').set({ g: 'star', c: 'red', x: 10, y: 10 }));
await no('[꾸미기] 모르는 필드', P('A', 'deco/A/evil').set('x'));
await ok('[꾸미기] PAL 관리자가 초기화', P('ADM', 'deco/A').remove());

// ---- 멤버십 부여(grants) ----
await ok('PAL 관리자가 멤버십 부여', P('ADM', 'grants/B').set({ ts: TS, by: 'ADM', n: '다라' }));
await no('일반 사용자가 멤버십 부여', P('C', 'grants/C').set({ ts: TS, by: 'C', n: '박마' }));
await ok('내 부여 기록 읽기', P('B', 'grants/B').get());
await no('남의 부여 기록 읽기', P('C', 'grants/B').get());
await ok('PAL 관리자 부여 목록 읽기', P('ADM', 'grants').get());
await ok('PAL 관리자가 해제', P('ADM', 'grants/B').remove());

// ---- 방 권한(등급·설정) : 공간 ----
await ok('[권한] 소유자가 등급 만들기', P('A', 'spaces/' + sid + '/roles/r0').set({ n: '진행자', c: '#7C5CFC', p: { notice: true, kick: true, mute: true } }));
await no('[권한] 멤버가 등급 만들기', P('B', 'spaces/' + sid + '/roles/r1').set({ n: '해킹', p: { manage: true } }));
await no('[권한] 이상한 등급 번호', P('A', 'spaces/' + sid + '/roles/zz').set({ n: 'x' }));
await ok('[권한] 소유자가 방 설정', P('A', 'spaces/' + sid + '/cfg').set({ notice: 'mod', poll: 'mod' }));
await no('[권한] 멤버가 방 설정', P('B', 'spaces/' + sid + '/cfg/poll').set('all'));
await no('[권한] 이상한 설정값', P('A', 'spaces/' + sid + '/cfg/poll').set('x'));
await no('[권한] 멤버가 스스로 등급 올리기', P('B', 'members/' + sid + '/B/rid').set('r0'));
await ok('[권한] 소유자가 B 를 일반으로 되돌리고 등급 부여', P('A', 'members/' + sid + '/B').update({ role: 'member', rid: 'r0' }));
await ok('[권한] 등급 가진 B 가 공지 쓰기', P('B', 'spaces/' + sid + '/notice').set('등급으로 쓴 공지'));
await no('[권한] 일반 멤버(E)가 공지 쓰기', P('E', 'spaces/' + sid + '/notice').set('x'));
await no('[권한] 등급에 없는 권한(manage) 으로 이름 수정', P('B', 'spaces/' + sid + '/name').set('해킹'));
await ok('[권한] 소유자 이름 수정', P('A', 'spaces/' + sid + '/name').set('테스트 공간'));
await ok('[권한] 일반 내보내기(kick 권한)', P('B', 'members/' + sid + '/E').remove());
await no('[권한] 등급 가진 사람 내보내기 불가(소유자만)', P('B', 'members/' + sid + '/B').update({ rid: null }).then(() => P('B', 'members/' + sid + '/A').remove()));
await no('[권한] 차단 권한 없는 B 가 차단 목록 쓰기', P('B', 'ban/sp/' + sid + '/E').set({ ts: TS, by: 'B' }));
await ok('[권한] 소유자가 차단 목록 쓰기', P('A', 'ban/sp/' + sid + '/E').set({ ts: TS, by: 'A', n: '이마' }));
await no('[권한] 소유자 차단 불가', P('A', 'ban/sp/' + sid + '/A').set({ ts: TS, by: 'A' }));
await no('[권한] 차단된 E 재가입', P('E', 'members/' + sid + '/E').set({ role: 'member', code, ts: TS }));
await ok('[권한] 차단 확인(본인)', P('E', 'ban/sp/' + sid + '/E').get());
await ok('[권한] 소유자가 차단 해제', P('A', 'ban/sp/' + sid + '/E').remove());
await ok('[권한] 채팅 금지(mute 권한)', P('B', 'mute/sp/' + sid + '/C').set({ until: Date.now() + 600000, by: 'B' }));
await no('[권한] 비멤버 C 가 mute 쓰기', P('C', 'mute/sp/' + sid + '/E').set({ until: Date.now() + 600000, by: 'C' }));
await no('[권한] 금지된 사람 글쓰기', P('C', 'cm/' + sid + '/general/mm1').set(msg('C', '박마', 'x')));
await ok('[권한] 활동 기록 쓰기(관리자급)', P('B', 'rlog/sp/' + sid + '/l1').set({ by: 'B', act: 'mute', ts: TS }));
await no('[권한] 일반 멤버 활동 기록 읽기', P('E', 'rlog/sp/' + sid).get());
await ok('[권한] 소유자 활동 기록 읽기', P('A', 'rlog/sp/' + sid).get());

// 삭제 흐름
// 삭제는 최근 15분 안에 다시 인증한 소유자만 (PAL 관리자는 예외)
await no('오래된 로그인으로 공간 삭제', PS('A', 'spaces/' + sid).remove());
await no('오래된 로그인으로 그룹 삭제', PS('A', 'groups/g1').remove());
await no('오래된 로그인으로 오픈채팅 삭제', PS('A', 'open/o1').remove());
await ok('임시 공간 만들기', P('A', 'spaces/spx').set({ name: '임시', owner: 'A', code: 'TEMPCODE', ts: TS }).then(() => P('A', 'members/spx/A').set({ role: 'owner', ts: TS })));
await no('다른 사람은 공간 삭제 불가', P('B', 'spaces/spx').remove());
await ok('PAL 관리자는 재인증 없이도 정리 가능', PS('ADM', 'spaces/spx').remove());
await ok('게시판 일괄 삭제(공간 소유자)', P('A', 'bd/ch/' + sid + '/general').remove());
await no('게시판 일괄 삭제(일반 멤버)', P('E', 'bd/ch/' + sid + '/general').remove());
await ok('고아 데이터 정리: 채널 글 전체(관리자)', PS('ADM', 'cm/' + sid).remove());
await ok('고아 데이터 정리: 게시판 전체(관리자)', PS('ADM', 'bd/ch/' + sid).remove());
await no('일반 사용자(소유자)도 멤버 목록 통째 삭제 불가(관리자 전용 정리)', P('A', 'members/' + sid).remove());
await ok('채널 메시지 일괄 삭제(관리자)', P('A', 'cm/' + sid + '/general').remove());
await no('채널 메시지 일괄 삭제(비회원)', P('C', 'cm/' + sid + '/notice').remove());
await ok('코드 삭제', P('A', 'codes/' + code).remove());
await ok('채널 전체 삭제(소유자)', P('A', 'channels/' + sid).remove());
await ok('공간 삭제(소유자)', P('A', 'spaces/' + sid).remove());
await ok('삭제 뒤 소유자 멤버 제거', P('A', 'members/' + sid + '/A').remove());
await ok('오픈 방 일괄 삭제', P('A', 'om/o1').remove());
await ok('오픈 멤버 일괄 삭제', P('A', 'openMembers/o1').remove());
await ok('오픈 참여자 색인 정리', P('A', 'mineOpen/C/o1').remove());
await ok('오픈 방 삭제', P('A', 'open/o1').remove());
await ok('그룹 일괄 삭제', P('A', 'gmsg/g1').remove());
await ok('그룹 삭제', P('A', 'groups/g1').remove());
await ok('그룹 방장 제거', P('A', 'gm/g1/A').remove());

console.log(`\n통과 ${pass} · 실패 ${fail}`);
bad.forEach((b) => console.log(b));
await env.cleanup();
process.exit(fail ? 1 : 0);
