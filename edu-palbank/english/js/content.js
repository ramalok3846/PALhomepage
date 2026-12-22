/* PALEnglish 학습 내용: 단계(초·중·고) → 단원(어휘·문법·독해).
 * 단원 id 는 학습 기록(progress)의 키라서 한 번 정하면 바꾸지 않아요.
 * - vocab:   items = [영단어, 뜻, 예문]
 * - grammar: tip(핵심 설명) + items = [{ s: '빈칸(___) 문장', c: [보기 4개], a: 정답 번호, why: '해설' }]
 * - reading: passage + items = [{ q: '질문', c: [보기 4개], a: 정답 번호, why: '해설' }]
 */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};

  const LEVELS = {
    elementary: { name: '초등', full: '초등학교', emoji: '', desc: '기초 단어와 쉬운 문장' },
    middle: { name: '중등', full: '중학교', emoji: '', desc: '생활 어휘와 핵심 문법' },
    high: { name: '고등', full: '고등학교', emoji: '', desc: '수능·내신 어휘와 구문' }
  };
  const TYPES = { vocab: '어휘', grammar: '문법', reading: '독해' };

  const U = [];
  const vocab = (id, level, title, rows) => U.push({ id, level, type: 'vocab', title, items: rows });
  const grammar = (id, level, title, tip, items) => U.push({ id, level, type: 'grammar', title, tip, items });
  const reading = (id, level, title, passage, items) => U.push({ id, level, type: 'reading', title, passage, items });

  /* ===================== 초등 ===================== */
  vocab('e-v1', 'elementary', '동물', [
    ['dog', '개', 'My dog likes to run in the park.'], ['cat', '고양이', 'The cat is sleeping on the sofa.'], ['rabbit', '토끼', 'A rabbit has long ears.'],
    ['horse', '말', 'The horse can run very fast.'], ['monkey', '원숭이', 'The monkey ate a banana.'], ['elephant', '코끼리', 'An elephant has a long nose.'],
    ['tiger', '호랑이', 'The tiger lives in the forest.'], ['bird', '새', 'A bird is singing in the tree.'], ['fish', '물고기', 'We saw many fish in the river.'], ['cow', '소', 'The cow gives us milk.']
  ]);
  vocab('e-v2', 'elementary', '음식', [
    ['apple', '사과', 'I eat an apple every morning.'], ['bread', '빵', 'She bought some bread at the shop.'], ['milk', '우유', 'I drink milk before bed.'],
    ['rice', '쌀, 밥', 'Koreans eat rice every day.'], ['cheese', '치즈', 'This pizza has a lot of cheese.'], ['banana', '바나나', 'Monkeys love to eat a banana.'],
    ['egg', '달걀', 'He had an egg for breakfast.'], ['soup', '수프', 'The soup is very hot.'], ['cake', '케이크', 'We ate cake on my birthday.'], ['juice', '주스', 'Can I have some orange juice?']
  ]);
  vocab('e-v3', 'elementary', '학교', [
    ['teacher', '선생님', 'Our teacher is very kind.'], ['student', '학생', 'Every student has a bag.'], ['book', '책', 'I read a book every night.'],
    ['pencil', '연필', 'Please give me a pencil.'], ['desk', '책상', 'My desk is next to the window.'], ['classroom', '교실', 'The classroom is clean.'],
    ['lesson', '수업, 과', 'Today\'s lesson is about animals.'], ['homework', '숙제', 'I finished my homework.'], ['library', '도서관', 'We study in the library.'], ['test', '시험', 'I have an English test tomorrow.']
  ]);
  vocab('e-v4', 'elementary', '가족과 사람들', [
    ['mother', '어머니', 'My mother cooks dinner.'], ['father', '아버지', 'My father drives a car.'], ['sister', '여자 형제', 'My sister is ten years old.'],
    ['brother', '남자 형제', 'My brother plays soccer.'], ['grandmother', '할머니', 'My grandmother tells me stories.'], ['grandfather', '할아버지', 'My grandfather likes fishing.'],
    ['friend', '친구', 'She is my best friend.'], ['baby', '아기', 'The baby is smiling.'], ['uncle', '삼촌', 'My uncle lives in Busan.'], ['neighbor', '이웃', 'Our neighbor has a big dog.']
  ]);
  vocab('e-v5', 'elementary', '하루 일과 동사', [
    ['wake', '잠에서 깨다', 'I wake up at seven.'], ['wash', '씻다', 'Wash your hands before lunch.'], ['eat', '먹다', 'We eat dinner at six.'],
    ['study', '공부하다', 'I study English after school.'], ['play', '놀다, 연주하다', 'They play in the playground.'], ['sleep', '자다', 'The baby will sleep soon.'],
    ['walk', '걷다', 'I walk to school.'], ['read', '읽다', 'I read comics on weekends.'], ['write', '쓰다', 'Please write your name here.'], ['run', '달리다', 'Dogs can run fast.']
  ]);
  grammar('e-g1', 'elementary', 'be동사와 일반동사', 'be동사: I am / You are / He·She·It is. 일반동사는 주어가 3인칭 단수(he, she, it)이면 동사 뒤에 -s/-es 를 붙여요. 부정문·의문문은 do/does 를 써요.', [
    { s: 'I ___ a student.', c: ['am', 'is', 'are', 'be'], a: 0, why: '주어 I 에는 be동사 am 을 써요.' },
    { s: 'She ___ a cat.', c: ['have', 'has', 'haves', 'is have'], a: 1, why: '3인칭 단수 she 이므로 have → has 예요.' },
    { s: 'They ___ my friends.', c: ['is', 'am', 'are', 'does'], a: 2, why: '복수 주어 they 에는 are 를 써요.' },
    { s: '___ he like pizza?', c: ['Is', 'Are', 'Do', 'Does'], a: 3, why: '일반동사 like 의 의문문에서 3인칭 단수 주어에는 Does 를 써요.' },
    { s: 'We ___ not go to school on Sunday.', c: ['do', 'does', 'is', 'are'], a: 0, why: '일반동사 부정문: 주어 we 에는 do not 이에요.' },
    { s: 'My father ___ to work by bus.', c: ['go', 'goes', 'going', 'is go'], a: 1, why: '3인칭 단수 현재형: go → goes.' }
  ]);
  grammar('e-g2', 'elementary', '현재진행과 과거', '지금 하고 있는 일은 am/is/are + 동사-ing. 이미 지난 일은 과거형(-ed 또는 불규칙: go→went, eat→ate, see→saw).', [
    { s: 'Look! The boy ___ a kite.', c: ['fly', 'flies', 'is flying', 'flew'], a: 2, why: 'Look! 처럼 지금 하는 일이므로 현재진행형 is flying.' },
    { s: 'I ___ to the zoo yesterday.', c: ['go', 'goes', 'going', 'went'], a: 3, why: 'yesterday 는 과거 표현이므로 go 의 과거형 went.' },
    { s: 'They are ___ soccer now.', c: ['play', 'plays', 'playing', 'played'], a: 2, why: 'are 뒤에는 동사-ing 형태가 와요.' },
    { s: 'She ___ a letter last night.', c: ['write', 'wrote', 'writes', 'writing'], a: 1, why: 'last night 는 과거. write 의 과거형은 wrote.' },
    { s: 'We ___ pizza for lunch yesterday.', c: ['eat', 'eats', 'ate', 'eaten'], a: 2, why: 'eat 의 과거형은 ate.' },
    { s: 'My mom is ___ dinner in the kitchen.', c: ['cook', 'cooking', 'cooks', 'cooked'], a: 1, why: 'is 뒤에는 동사-ing: cooking.' }
  ]);
  grammar('e-g3', 'elementary', 'There is/are 와 전치사', 'There is + 단수 / There are + 복수. 장소·시간 전치사: in(안에), on(위에·표면), under(아래), next to(옆), at + 시각, on + 요일, in + 달/계절.', [
    { s: 'There ___ a book on the desk.', c: ['are', 'is', 'am', 'be'], a: 1, why: 'a book 은 단수이므로 There is.' },
    { s: 'There ___ three apples in the box.', c: ['is', 'am', 'are', 'was'], a: 2, why: 'three apples 는 복수이므로 There are.' },
    { s: 'The cat is ___ the chair. (의자 아래)', c: ['on', 'under', 'at', 'in'], a: 1, why: '아래에 있다는 under.' },
    { s: 'I get up ___ seven o\'clock.', c: ['in', 'on', 'at', 'under'], a: 2, why: '시각 앞에는 at.' },
    { s: 'My birthday is ___ Monday.', c: ['in', 'at', 'on', 'to'], a: 2, why: '요일 앞에는 on.' },
    { s: 'We go swimming ___ summer.', c: ['in', 'on', 'at', 'to'], a: 0, why: '계절 앞에는 in.' }
  ]);
  reading('e-r1', 'elementary', '독해: Tom\'s Pet', 'Tom has a small dog named Coco. Coco is white and very friendly. Every morning, Tom takes Coco to the park. They run and play together for thirty minutes. After school, Tom gives Coco some water and food. Coco always waits for Tom at the door. Tom loves his dog very much.', [
    { q: 'What is the name of Tom\'s dog?', c: ['Tom', 'Coco', 'Cookie', 'Max'], a: 1, why: '첫 문장에서 a small dog named Coco 라고 했어요.' },
    { q: 'Where does Tom take Coco in the morning?', c: ['To school', 'To the zoo', 'To the park', 'To the shop'], a: 2, why: 'Every morning, Tom takes Coco to the park.' },
    { q: 'Where does Coco wait for Tom after school?', c: ['At the door', 'In the park', 'In the kitchen', 'At school'], a: 0, why: 'Coco always waits for Tom at the door.' }
  ]);
  reading('e-r2', 'elementary', '독해: My Weekend', 'On Saturday, I visited my grandmother with my family. She lives in a small house near the sea. We had lunch together. My grandmother made fish soup and rice. It was delicious. In the afternoon, my brother and I walked along the beach and collected shells. On Sunday, I stayed home and read a book. I had a happy weekend.', [
    { q: 'Who did the writer visit on Saturday?', c: ['A teacher', 'A friend', 'His/her grandmother', 'An uncle'], a: 2, why: 'I visited my grandmother 라고 했어요.' },
    { q: 'What did they eat for lunch?', c: ['Pizza and juice', 'Fish soup and rice', 'Bread and cheese', 'Cake and milk'], a: 1, why: 'My grandmother made fish soup and rice.' },
    { q: 'What did the writer do on Sunday?', c: ['Went to the beach', 'Visited a friend', 'Stayed home and read a book', 'Studied at the library'], a: 2, why: 'On Sunday, I stayed home and read a book.' }
  ]);

  /* ===================== 중등 ===================== */
  vocab('m-v1', 'middle', '감정', [
    ['happy', '행복한', 'She felt happy when she got the gift.'], ['sad', '슬픈', 'The movie made me sad.'], ['angry', '화난', 'He was angry about the mistake.'],
    ['nervous', '긴장한', 'I was nervous before the speech.'], ['excited', '신이 난', 'The kids were excited about the trip.'], ['tired', '피곤한', 'I am too tired to study.'],
    ['proud', '자랑스러운', 'Her parents were proud of her.'], ['lonely', '외로운', 'He felt lonely in the new city.'], ['surprised', '놀란', 'I was surprised to see her there.'], ['worried', '걱정하는', 'She is worried about the exam.']
  ]);
  vocab('m-v2', 'middle', '여행', [
    ['airport', '공항', 'We arrived at the airport early.'], ['ticket', '표', 'I bought a train ticket online.'], ['passport', '여권', 'Don\'t forget your passport.'],
    ['luggage', '짐, 수하물', 'Her luggage was very heavy.'], ['hotel', '호텔', 'We stayed at a hotel near the beach.'], ['journey', '여정, 여행', 'The journey took ten hours.'],
    ['tourist', '관광객', 'Many tourist groups visit the palace.'], ['foreign', '외국의', 'He wants to learn a foreign language.'], ['destination', '목적지', 'Our final destination is Jeju.'], ['reserve', '예약하다', 'I want to reserve a table for two.']
  ]);
  vocab('m-v3', 'middle', '환경', [
    ['pollution', '오염', 'Air pollution is a serious problem.'], ['recycle', '재활용하다', 'We should recycle paper and plastic.'], ['energy', '에너지', 'Solar energy is clean.'],
    ['waste', '쓰레기, 낭비하다', 'Don\'t waste water.'], ['protect', '보호하다', 'We must protect the environment.'], ['climate', '기후', 'The climate is getting warmer.'],
    ['forest', '숲', 'A large forest covers the mountain.'], ['ocean', '바다, 대양', 'The ocean is full of life.'], ['danger', '위험', 'The animals are in danger.'], ['nature', '자연', 'I love walking in nature.']
  ]);
  vocab('m-v4', 'middle', '건강', [
    ['healthy', '건강한', 'Eating vegetables keeps you healthy.'], ['exercise', '운동', 'Regular exercise is good for your heart.'], ['medicine', '약', 'Take this medicine twice a day.'],
    ['habit', '습관', 'Reading before bed is a good habit.'], ['symptom', '증상', 'A cough is a symptom of a cold.'], ['cough', '기침', 'He has a bad cough.'],
    ['fever', '열', 'She has a high fever.'], ['hospital', '병원', 'He was taken to the hospital.'], ['diet', '식단, 식이요법', 'A balanced diet is important.'], ['recover', '회복하다', 'It took a week to recover from the flu.']
  ]);
  vocab('m-v5', 'middle', '기술', [
    ['invent', '발명하다', 'Who invented the telephone?'], ['device', '기기', 'This device is easy to use.'], ['internet', '인터넷', 'I found the answer on the internet.'],
    ['online', '온라인의', 'Online classes are common now.'], ['software', '소프트웨어', 'The software needs an update.'], ['battery', '배터리', 'My phone battery is almost dead.'],
    ['download', '내려받다', 'You can download the app for free.'], ['screen', '화면', 'Don\'t look at the screen too long.'], ['robot', '로봇', 'The robot can clean the floor.'], ['update', '업데이트하다', 'Please update your phone.']
  ]);
  grammar('m-g1', 'middle', '현재완료', '현재완료 = have/has + 과거분사. 과거에 시작해 지금까지 영향을 주는 일(경험·완료·계속·결과). for(~동안), since(~이래로), already, yet, ever, never 와 자주 써요. 과거를 나타내는 yesterday, ago 와는 함께 쓰지 않아요.', [
    { s: 'I ___ lived in Seoul since 2018.', c: ['am', 'have', 'did', 'was'], a: 1, why: 'since 와 함께 계속을 나타내는 현재완료 have lived.' },
    { s: 'She has ___ her homework already.', c: ['do', 'did', 'done', 'doing'], a: 2, why: 'has 뒤에는 과거분사. do–did–done.' },
    { s: '___ you ever been to Japan?', c: ['Did', 'Do', 'Have', 'Are'], a: 2, why: '경험을 묻는 현재완료 의문문: Have you ever been ~?' },
    { s: 'He ___ here for two hours.', c: ['waits', 'has waited', 'waited', 'is waiting'], a: 1, why: 'for two hours 는 기간. 과거부터 지금까지 계속이므로 has waited.' },
    { s: 'We ___ the movie yet.', c: ['didn\'t see', 'haven\'t seen', 'don\'t see', 'hasn\'t seen'], a: 1, why: 'yet 이 있는 부정문, 주어 we 이므로 haven\'t seen.' },
    { s: 'I lost my key. I ___ it now.', c: ['can\'t find', 'couldn\'t find', 'haven\'t find', 'hadn\'t found'], a: 0, why: '지금 상태를 말하므로 현재형 can\'t find 가 자연스러워요.' }
  ]);
  grammar('m-g2', 'middle', '조동사와 수동태', '조동사(can, may, must, should, will)+동사원형. 수동태 = be동사 + 과거분사(+ by 행위자). 행위의 대상이 주어일 때 써요.', [
    { s: 'You ___ wear a seat belt in a car.', c: ['must', 'musts', 'must to', 'musting'], a: 0, why: 'must 는 조동사라 뒤에 동사원형이 바로 와요.' },
    { s: 'The window ___ by Tom yesterday.', c: ['broke', 'was broken', 'is broken', 'has broke'], a: 1, why: '창문이 깨진 것(수동) + yesterday(과거) → was broken.' },
    { s: 'English ___ in many countries.', c: ['speaks', 'is spoken', 'spoken', 'is speaking'], a: 1, why: '영어는 사용되는 대상이므로 is spoken.' },
    { s: 'You ___ not park here. It is not allowed.', c: ['should', 'may', 'must', 'can'], a: 2, why: 'must not 은 강한 금지를 나타내요.' },
    { s: 'This book ___ by a famous writer.', c: ['wrote', 'was written', 'is writing', 'has wrote'], a: 1, why: 'write–wrote–written. 책이 쓰여진 것이므로 was written.' },
    { s: '___ I open the window? (허락을 구함)', c: ['May', 'Must', 'Will', 'Does'], a: 0, why: 'May I ~? 는 허락을 구하는 표현.' }
  ]);
  grammar('m-g3', 'middle', 'to부정사와 관계대명사', 'to부정사(to+동사원형)는 명사·형용사·부사 역할. 관계대명사 who(사람), which(사물), that(둘 다)은 앞의 명사를 꾸며요.', [
    { s: 'I want ___ a doctor.', c: ['be', 'being', 'to be', 'am'], a: 2, why: 'want 는 to부정사를 목적어로 취해요.' },
    { s: 'She has a lot of homework ___.', c: ['do', 'to do', 'doing', 'does'], a: 1, why: '명사(homework)를 꾸미는 형용사적 용법: to do.' },
    { s: 'The man ___ lives next door is a teacher.', c: ['who', 'which', 'what', 'whose is'], a: 0, why: '선행사가 사람(the man)이고 주어 역할이므로 who.' },
    { s: 'This is the book ___ I bought yesterday.', c: ['who', 'which', 'what', 'where'], a: 1, why: '선행사가 사물(the book)이므로 which(또는 that).' },
    { s: 'He went to the store ___ some milk.', c: ['buy', 'buying', 'to buy', 'bought'], a: 2, why: '목적(~하기 위해)을 나타내는 부사적 용법: to buy.' },
    { s: 'It is important ___ healthy food.', c: ['eat', 'to eat', 'eating of', 'ate'], a: 1, why: 'It is important to ~ (가주어-진주어) 구문.' }
  ]);
  reading('m-r1', 'middle', '독해: A Plastic-Free Week', 'Last month, our class tried a plastic-free week. At first, it was not easy. Many things we use every day, such as bottles, bags, and food boxes, are made of plastic. So we brought our own cups and cloth bags to school. We also took lunch in metal boxes. By the end of the week, our class had made 70 percent less trash than usual. Our teacher said, "Small changes can make a big difference." Now, many students still carry their own bottles.', [
    { q: 'What did the class try to do?', c: ['Spend a week without school', 'Live without plastic for a week', 'Plant trees for a week', 'Sell used bottles'], a: 1, why: 'a plastic-free week = 플라스틱 없는 한 주.' },
    { q: 'What happened at the end of the week?', c: ['The class made less trash.', 'The class made more trash.', 'The class lost their bags.', 'The class stopped using cups.'], a: 0, why: '70 percent less trash 라고 했어요.' },
    { q: 'What does the teacher\'s sentence mean?', c: ['Plastic is cheap.', 'Big changes are impossible.', 'Little actions can matter a lot.', 'Students should buy new bags.'], a: 2, why: '"Small changes can make a big difference." → 작은 행동이 큰 차이를 만든다.' }
  ]);
  reading('m-r2', 'middle', '독해: Mina\'s Trip', 'Mina had always wanted to visit Jeju Island. Last summer, she finally went there with her cousin. They took a plane from Gimpo Airport and stayed at a small hotel near the sea. On the first day, they climbed Hallasan, the highest mountain in Korea. It was hard, but the view from the top was amazing. On the second day, they visited a tangerine farm and made juice. Mina was tired but happy. She promised herself to come back next year.', [
    { q: 'Who did Mina travel with?', c: ['Her parents', 'Her cousin', 'Her teacher', 'Her classmate'], a: 1, why: 'she finally went there with her cousin.' },
    { q: 'What did they do on the first day?', c: ['Made juice', 'Swam in the sea', 'Climbed Hallasan', 'Went shopping'], a: 2, why: 'On the first day, they climbed Hallasan.' },
    { q: 'How did Mina feel at the end of the trip?', c: ['Bored and angry', 'Tired but happy', 'Lonely', 'Worried'], a: 1, why: 'Mina was tired but happy.' }
  ]);

  /* ===================== 고등 ===================== */
  vocab('h-v1', 'high', '학술 어휘', [
    ['analyze', '분석하다', 'Scientists analyze data to find patterns.'], ['concept', '개념', 'The concept of time is difficult to explain.'], ['evidence', '증거', 'There is no evidence that he was there.'],
    ['theory', '이론', 'Einstein developed the theory of relativity.'], ['conclude', '결론짓다', 'The study concluded that sleep improves memory.'], ['factor', '요인', 'Price is an important factor in my choice.'],
    ['issue', '쟁점, 문제', 'Climate change is a global issue.'], ['method', '방법', 'This method saves a lot of time.'], ['structure', '구조', 'The structure of the essay is clear.'], ['significant', '중요한, 상당한', 'There was a significant increase in sales.']
  ]);
  vocab('h-v2', 'high', '사회·문화', [
    ['government', '정부', 'The government announced a new plan.'], ['economy', '경제', 'The economy grew by three percent.'], ['citizen', '시민', 'Every citizen has the right to vote.'],
    ['community', '지역사회, 공동체', 'The community built a new library.'], ['opportunity', '기회', 'She took the opportunity to study abroad.'], ['policy', '정책', 'The school changed its phone policy.'],
    ['culture', '문화', 'Food is an important part of culture.'], ['generation', '세대', 'The older generation values stability.'], ['society', '사회', 'Technology has changed society.'], ['tradition', '전통', 'Wearing hanbok is a Korean tradition.']
  ]);
  vocab('h-v3', 'high', '핵심 동사', [
    ['achieve', '달성하다', 'She worked hard to achieve her goal.'], ['assume', '가정하다, 추정하다', 'I assume you have read the book.'], ['contribute', '기여하다', 'Everyone should contribute to the project.'],
    ['demonstrate', '입증하다, 시연하다', 'The teacher will demonstrate the experiment.'], ['establish', '설립하다, 확립하다', 'They established the company in 1998.'], ['maintain', '유지하다', 'It is hard to maintain a healthy routine.'],
    ['obtain', '얻다', 'You can obtain a copy at the office.'], ['require', '요구하다, 필요로 하다', 'This job requires good communication skills.'], ['resist', '저항하다, 참다', 'I can\'t resist chocolate.'], ['tend', '경향이 있다', 'People tend to remember bad news.']
  ]);
  vocab('h-v4', 'high', '과학·자연', [
    ['experiment', '실험', 'The students did an experiment in the lab.'], ['species', '(생물의) 종', 'Many species are in danger of extinction.'], ['gravity', '중력', 'Gravity pulls objects toward the earth.'],
    ['molecule', '분자', 'A water molecule has three atoms.'], ['hypothesis', '가설', 'The experiment tested her hypothesis.'], ['evolve', '진화하다', 'Species evolve over millions of years.'],
    ['observe', '관찰하다', 'Astronomers observe distant stars.'], ['resource', '자원', 'Water is a precious resource.'], ['sustain', '지속하다, 부양하다', 'The land cannot sustain so many people.'], ['radiation', '방사선, 복사', 'Too much radiation is harmful.']
  ]);
  vocab('h-v5', 'high', '수능 형용사', [
    ['reluctant', '꺼리는', 'He was reluctant to share his opinion.'], ['fundamental', '근본적인', 'Honesty is fundamental to trust.'], ['inevitable', '피할 수 없는', 'Change is inevitable.'],
    ['ambiguous', '모호한', 'The ending of the story is ambiguous.'], ['abundant', '풍부한', 'The island has abundant fresh water.'], ['controversial', '논란이 많은', 'It was a controversial decision.'],
    ['consistent', '일관된', 'Her results have been consistent.'], ['apparent', '분명한, 명백한', 'It was apparent that he was upset.'], ['temporary', '일시적인', 'This is only a temporary solution.'], ['substantial', '상당한', 'They made a substantial donation.']
  ]);
  grammar('h-g1', 'high', '가정법', '가정법 과거: If + 주어 + 과거형, 주어 + would/could + 동사원형 (현재 사실의 반대). 가정법 과거완료: If + had + p.p., would have + p.p. (과거 사실의 반대). I wish + 가정법 = ~라면 좋을 텐데.', [
    { s: 'If I ___ rich, I would travel around the world.', c: ['am', 'were', 'will be', 'have been'], a: 1, why: '현재 사실의 반대(가정법 과거)에서는 be동사로 were 를 써요.' },
    { s: 'If she had studied harder, she ___ the exam.', c: ['would pass', 'will pass', 'would have passed', 'passed'], a: 2, why: '과거 사실의 반대(가정법 과거완료): would have p.p.' },
    { s: 'I wish I ___ a car now.', c: ['have', 'had', 'will have', 'have had'], a: 1, why: '현재 이루어지지 않은 소망: I wish + 과거형.' },
    { s: 'If it ___ tomorrow, we will cancel the picnic.', c: ['rains', 'rained', 'would rain', 'will rain'], a: 0, why: '시간·조건의 부사절에서는 미래를 현재형으로 표현해요: rains.' },
    { s: 'If he ___ me earlier, I could have helped him.', c: ['told', 'tells', 'had told', 'would tell'], a: 2, why: 'could have helped 와 짝을 이루는 가정법 과거완료 조건절: had told.' },
    { s: '___ I you, I would accept the offer.', c: ['Was', 'Were', 'Am', 'Be'], a: 1, why: 'If I were you 에서 If 를 생략하면 도치되어 Were I you.' }
  ]);
  grammar('h-g2', 'high', '분사와 관계사', '현재분사(-ing)는 능동·진행, 과거분사(p.p.)는 수동·완료. 분사구문은 접속사+주어를 줄인 표현. 관계부사 where/when/why/how 는 전치사+관계대명사로 바꿔 쓸 수 있어요.', [
    { s: 'The girl ___ on the bench is my sister.', c: ['sit', 'sat', 'sitting', 'sits'], a: 2, why: '여자아이가 앉아 있는 능동 관계 → 현재분사 sitting.' },
    { s: 'The language ___ in Brazil is Portuguese.', c: ['speaking', 'spoken', 'speaks', 'spoke'], a: 1, why: '언어가 사용되는 수동 관계 → 과거분사 spoken.' },
    { s: '___ tired, he went to bed early.', c: ['Feeling', 'Felt', 'Feel', 'To feel'], a: 0, why: '분사구문: As he felt tired → Feeling tired.' },
    { s: 'This is the house ___ I was born.', c: ['which', 'where', 'who', 'what'], a: 1, why: '장소 선행사(the house) + 완전한 절 → 관계부사 where.' },
    { s: 'The movie was so ___ that I fell asleep.', c: ['bore', 'bored', 'boring', 'bores'], a: 2, why: '영화가 지루하게 만드는 것(원인) → boring.' },
    { s: 'I know the reason ___ she left early.', c: ['why', 'where', 'when', 'how'], a: 0, why: 'reason 뒤에는 관계부사 why.' }
  ]);
  grammar('h-g3', 'high', '접속사와 도치', 'not only A but also B / both A and B / either A or B / neither A nor B. 부정어(never, hardly, not only 등)가 문두에 오면 조동사와 주어가 도치돼요. 동사의 수는 B(가까운 주어)에 일치시키는 경우가 많아요.', [
    { s: 'Not only ___ English, but he also speaks French.', c: ['he speaks', 'does he speak', 'he speak', 'speaks he'], a: 1, why: 'Not only 가 문두에 오면 도치: does he speak.' },
    { s: 'Neither Tom nor his friends ___ at the party.', c: ['was', 'were', 'is', 'has been'], a: 1, why: 'neither A nor B 는 B(his friends)에 수를 일치 → were.' },
    { s: 'Never ___ such a beautiful sunset.', c: ['I have seen', 'have I seen', 'I saw', 'seen I'], a: 1, why: '부정어 Never 가 문두 → 도치 have I seen.' },
    { s: 'She was ___ tired ___ she couldn\'t finish the work. (so ~ that)', c: ['so / that', 'such / that', 'too / to', 'very / so'], a: 0, why: 'so + 형용사 + that ~ : 너무 ~해서 …하다.' },
    { s: 'You can choose ___ tea or coffee.', c: ['both', 'either', 'neither', 'not only'], a: 1, why: 'either A or B: A 또는 B 중 하나.' },
    { s: 'Hardly ___ the room when the phone rang.', c: ['he entered', 'had he entered', 'he had entered', 'did he enter'], a: 1, why: 'Hardly had + 주어 + p.p. ~ when …: ~하자마자 …했다.' }
  ]);
  reading('h-r1', 'high', '독해: The Paradox of Choice', 'We usually believe that more choices make us happier. However, research suggests that the opposite can be true. In one famous experiment, shoppers were offered either six or thirty flavors of jam. Although more people stopped at the larger display, those who saw only six flavors were ten times more likely to buy. Psychologists explain that too many options require more mental effort, and people become afraid of making the wrong choice. As a result, they often delay the decision or feel less satisfied afterward. Therefore, limiting the number of options can actually help people decide with confidence.', [
    { q: 'What is the main idea of the passage?', c: ['Jam is the most popular food.', 'Having too many choices can reduce satisfaction and action.', 'Shoppers prefer larger stores.', 'Psychologists dislike experiments.'], a: 1, why: '선택지가 많다고 항상 좋은 것은 아니라는 것이 글의 요지예요.' },
    { q: 'According to the experiment, which group bought more jam?', c: ['Those who saw thirty flavors', 'Those who saw six flavors', 'Both bought the same', 'Neither group bought'], a: 1, why: 'those who saw only six flavors were ten times more likely to buy.' },
    { q: 'The word "limiting" is closest in meaning to', c: ['increasing', 'reducing', 'ignoring', 'hiding'], a: 1, why: 'limit = 제한하다, 줄이다 → reducing.' }
  ]);
  reading('h-r2', 'high', '독해: Sleep and Memory', 'Many students stay up all night before an exam, believing that extra study time will improve their scores. However, scientists have shown that sleep plays a crucial role in memory. During deep sleep, the brain organizes what we have learned during the day and moves important information into long-term memory. In an experiment, students who slept after learning new words remembered about 20 percent more than those who stayed awake. This suggests that an all-nighter may be counterproductive. A better strategy is to study in smaller sessions and get enough sleep every night.', [
    { q: 'What does the writer suggest students do?', c: ['Study all night before exams', 'Avoid learning new words', 'Study in smaller sessions and sleep enough', 'Sleep only on weekends'], a: 2, why: '마지막 문장에서 제안하고 있어요.' },
    { q: 'What happens during deep sleep?', c: ['The brain stops working.', 'The brain organizes information and stores it in long-term memory.', 'Students forget old words.', 'Dreams disappear.'], a: 1, why: 'During deep sleep, the brain organizes ... long-term memory.' },
    { q: 'The word "counterproductive" in the passage most likely means', c: ['helpful', 'unrelated', 'having the opposite of the intended effect', 'very expensive'], a: 2, why: '공부하려고 밤을 새우는 것이 오히려 역효과(counterproductive)라는 뜻이에요.' }
  ]);


  /* ===================== 추가 단원 (2026-12) ===================== */
  vocab('e-v6', 'elementary', '날씨와 계절', [
    ['sunny', '화창한', 'It is sunny today.'], ['rainy', '비 오는', 'Take an umbrella on a rainy day.'], ['cloudy', '구름 낀', 'The sky is cloudy.'],
    ['windy', '바람 부는', 'It is windy, so I can fly a kite.'], ['snow', '눈', 'We made a snowman in the snow.'], ['spring', '봄', 'Flowers bloom in spring.'],
    ['summer', '여름', 'We go swimming in summer.'], ['autumn', '가을', 'Leaves turn red in autumn.'], ['winter', '겨울', 'It is cold in winter.'], ['weather', '날씨', 'How is the weather today?']
  ]);
  grammar('e-g4', 'elementary', '의문문과 부정문', '일반동사 의문문은 Do/Does + 주어 + 동사원형? / 부정문은 do not(don\'t), does not(doesn\'t) + 동사원형. be동사는 be동사를 앞으로(Are you…?) 또는 뒤에 not을 붙여요.', [
    { s: '___ you like pizza?', c: ['Are', 'Do', 'Does', 'Is'], a: 1, why: '일반동사 like 의 의문문은 Do you…? 예요.' },
    { s: 'She ___ play the piano.', c: ['don\'t', 'doesn\'t', 'isn\'t', 'aren\'t'], a: 1, why: '주어가 she 이므로 doesn\'t + 동사원형.' },
    { s: '___ he a teacher?', c: ['Do', 'Does', 'Is', 'Are'], a: 2, why: 'be동사 문장이므로 Is he…?' },
    { s: 'I ___ like carrots.', c: ['am not', 'don\'t', 'doesn\'t', 'isn\'t'], a: 1, why: '일반동사 like 의 부정은 don\'t like.' },
    { s: 'Does Tom ___ soccer after school?', c: ['plays', 'play', 'playing', 'to play'], a: 1, why: 'Does 뒤에는 동사원형.' },
    { s: 'They ___ at home now.', c: ['isn\'t', 'aren\'t', 'doesn\'t', 'don\'t'], a: 1, why: 'they 의 be동사 부정은 aren\'t.' }
  ]);
  reading('e-r3', 'elementary', '독해: A Rainy Day', 'It was a rainy day. Ben could not play soccer outside. So he stayed home with his sister Amy. They drew pictures and made a paper boat. In the afternoon, the rain stopped, and a rainbow appeared in the sky. Ben and Amy ran outside to see it.', [
    { q: 'Why could Ben not play soccer?', c: ['He was sick.', 'It was raining.', 'He had no ball.', 'He was at school.'], a: 1, why: 'It was a rainy day.' },
    { q: 'What did Ben and Amy make?', c: ['A paper boat', 'A kite', 'A cake', 'A snowman'], a: 0, why: 'They drew pictures and made a paper boat.' },
    { q: 'What appeared after the rain stopped?', c: ['Snow', 'A rainbow', 'A bird', 'Wind'], a: 1, why: 'a rainbow appeared in the sky.' }
  ]);
  vocab('m-v6', 'middle', '감정과 성격', [
    ['curious', '호기심 많은', 'Children are curious about everything.'], ['honest', '정직한', 'An honest person tells the truth.'], ['shy', '수줍어하는', 'He is too shy to speak in class.'],
    ['generous', '너그러운', 'She is generous and shares her lunch.'], ['anxious', '불안한', 'I felt anxious before the test.'], ['confident', '자신감 있는', 'Be confident when you speak.'],
    ['lonely', '외로운', 'He felt lonely in the new town.'], ['grateful', '감사하는', 'I am grateful for your help.'], ['stubborn', '고집 센', 'My brother is stubborn.'], ['cheerful', '쾌활한', 'She is always cheerful.']
  ]);
  grammar('m-g4', 'middle', '비교급과 최상급', '비교급: 형용사-er / more + 형용사 + than. 최상급: the + 형용사-est / the most + 형용사. good-better-best, bad-worse-worst, many·much-more-most. 비교급 강조는 much, even, still, far.', [
    { s: 'This bag is ___ than that one.', c: ['heavy', 'heavier', 'heaviest', 'more heavy'], a: 1, why: 'heavy → heavier (y → ier).' },
    { s: 'She is the ___ student in our class.', c: ['smart', 'smarter', 'smartest', 'more smart'], a: 2, why: 'the 가 있으니 최상급 smartest.' },
    { s: 'This book is ___ interesting than that one.', c: ['more', 'most', 'much', 'very'], a: 0, why: '긴 형용사의 비교급은 more + 형용사.' },
    { s: 'Today is ___ colder than yesterday.', c: ['very', 'much', 'more', 'most'], a: 1, why: '비교급 강조는 much (very 는 쓸 수 없어요).' },
    { s: 'He runs ___ than I do.', c: ['fast', 'faster', 'fastest', 'more fast'], a: 1, why: 'than 이 있으니 비교급.' },
    { s: 'It was the ___ movie I have ever seen.', c: ['good', 'better', 'best', 'most good'], a: 2, why: 'good 의 최상급은 best.' }
  ]);
  reading('m-r3', 'middle', '독해: The Library Volunteer', 'Jisu started volunteering at the school library last month. At first, she only put books back on the shelves. But soon she began to recommend books to younger students. Many of them did not read much before, but now they visit the library every week. "I didn\'t expect that such a small thing could change someone," Jisu said. She plans to start a book club next semester.', [
    { q: 'What did Jisu do at first?', c: ['She recommended books.', 'She put books back on the shelves.', 'She started a book club.', 'She wrote books.'], a: 1, why: 'At first, she only put books back on the shelves.' },
    { q: 'What changed for the younger students?', c: ['They stopped reading.', 'They visit the library every week.', 'They became volunteers.', 'They moved to another school.'], a: 1, why: 'now they visit the library every week.' },
    { q: 'What will Jisu do next semester?', c: ['Leave the library', 'Start a book club', 'Buy new books', 'Teach English'], a: 1, why: 'She plans to start a book club.' }
  ]);
  vocab('h-v6', 'high', '사회·환경 어휘', [
    ['sustainable', '지속 가능한', 'We need sustainable energy sources.'], ['emission', '배출(량)', 'Carbon emissions must be reduced.'], ['biodiversity', '생물 다양성', 'Forests protect biodiversity.'],
    ['inequality', '불평등', 'Income inequality is growing.'], ['implement', '시행하다', 'The school will implement a new policy.'], ['controversial', '논란이 많은', 'It is a controversial decision.'],
    ['accumulate', '축적하다', 'Dust accumulates on old books.'], ['hypothesis', '가설', 'Scientists test a hypothesis with experiments.'], ['vulnerable', '취약한', 'Children are vulnerable to the disease.'], ['phenomenon', '현상', 'Rainbows are a natural phenomenon.']
  ]);
  grammar('h-g4', 'high', '관계대명사와 준동사 심화', '관계대명사 what = the thing(s) which (선행사 포함). 전치사 + 관계대명사(in which). 동명사는 enjoy, avoid, mind, finish, give up 뒤, to부정사는 want, decide, hope, plan 뒤에 와요. stop + -ing(~을 멈추다) / stop + to V(~하려고 멈추다).', [
    { s: 'I can\'t believe ___ she said.', c: ['that', 'what', 'which', 'who'], a: 1, why: '선행사가 없고 "~하는 것"이므로 what.' },
    { s: 'He avoided ___ the question.', c: ['answer', 'to answer', 'answering', 'answered'], a: 2, why: 'avoid 는 동명사를 목적어로 취해요.' },
    { s: 'They decided ___ the plan.', c: ['changing', 'to change', 'change', 'changed'], a: 1, why: 'decide 는 to부정사를 목적어로 취해요.' },
    { s: 'This is the house in ___ I was born.', c: ['that', 'which', 'what', 'where which'], a: 1, why: '전치사 뒤에는 which (that 은 불가).' },
    { s: 'She stopped ___ to answer the phone.', c: ['to work', 'working', 'work', 'worked'], a: 1, why: '일하다가 멈추고 전화를 받으려는 뜻이 아니라, stop + -ing = 하던 일을 멈추다. ※ 문맥상 "전화를 받으려고 멈추다"는 stop to answer 이므로 working 은 "일을 멈췄다"는 뜻.' },
    { s: 'The problem ___ we discussed yesterday is serious.', c: ['what', 'who', 'which', 'whose'], a: 2, why: '선행사 problem(사물) → which (또는 that).' }
  ]);
  reading('h-r3', 'high', '독해: The Value of Failure', 'Many people see failure as the opposite of success, but research suggests otherwise. In a study of entrepreneurs, those who had experienced a failed business were more likely to succeed in their next venture than first-time founders. Failure forces people to examine their assumptions and adjust their strategies. Of course, not every failure leads to growth; those who blame others tend to repeat the same mistakes. What matters, therefore, is not whether we fail but how we interpret and respond to it.', [
    { q: 'What does the study suggest about entrepreneurs who failed before?', c: ['They never try again.', 'They are more likely to succeed next time.', 'They earn less money.', 'They avoid risk.'], a: 1, why: 'were more likely to succeed in their next venture.' },
    { q: 'According to the passage, who tends to repeat the same mistakes?', c: ['Those who blame others', 'First-time founders', 'Researchers', 'Successful people'], a: 0, why: 'those who blame others tend to repeat the same mistakes.' },
    { q: 'What is the main point of the passage?', c: ['Failure should be avoided.', 'How we respond to failure matters most.', 'Entrepreneurs never fail.', 'Research is unreliable.'], a: 1, why: '마지막 문장이 주제문이에요.' }
  ]);

  PAL.content = { LEVELS, TYPES, units: U, unit: (id) => U.find((u) => u.id === id) || null, byLevel: (lv) => U.filter((u) => u.level === lv) };
})(typeof window !== 'undefined' ? window : globalThis);
