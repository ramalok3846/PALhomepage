# PALMath 에듀북 시험 코드 — 규칙 (저장소에 반영됨 · **Firebase 콘솔에 게시해야 작동**)

> 상태: `database.rules.all.json` 의 `palmath.ebexam` 에 들어 있고 에뮬레이터 시험 27가지를 통과했어요(`palmath/tests/ebexam-rules.test.mjs`). 콘솔에 게시하기 전에는 "시험 코드로 나눠 주기"가 "나눠 주지 못했어요"로 실패해요.
> 화면: 선생님 `/palmath/edubook/`(나눠 주기) · `/palmath/edubook/results/`(결과 · 정답 공개) · 학생 `/palmath/edubook/exam/?code=`

에듀북 수학 문제를 **시험 코드**(같은 코드 = 같은 시험)로 학생들에게 나눠 주기 위한 Realtime Database 규칙안이에요.
`database.rules.all.json` 의 `palmath` 아래에 `ebexam` 노드를 **새로 추가**하는 것이고, 기존 규칙은 바꾸지 않아요. 적용하면 Firebase 콘솔에 다시 게시해야 해요.

## 왜 새 노드가 필요한가
- 기존 `palmath/omr/{코드}` 는 문제를 저장하지 않고 **설정(cfg)만** 올려요(학생 쪽이 같은 시드로 엔진에서 다시 만들어요). 에듀북 문제는 엔진이 만든 문제가 아니라서 **문제 내용을 저장**해야 해요.
- 에듀북 책장(`paledubook/users/{uid}`)은 본인만 읽을 수 있어서, 학생이 거기서 읽게 할 수는 없어요 → 선생님이 "나눠 주기"를 누를 때 **복사본**을 올려요.

## 흐름
1. 선생님(PAL 로그인)이 `/palmath/edubook/` 에서 문제를 골라 "시험 코드로 나눠 주기" → 코드(8~16자) · 마감 시각(최대 90일) 정하기
2. 앱이 `palmath/ebexam/{코드}` 에 한 번에 올려요: `meta`(제목 · 문항 수 · 마감) · `qs`(문제 · 보기, **정답 없음**) · `key`(정답 · 풀이) · `fig`(그림)
3. 학생은 코드로 입장 → `meta` · `qs` · `fig` 를 읽고 풀어요(로그인 없이 가능). 제출은 `answers/{임의 id}` 에 **한 번만** 써요
4. 선생님은 `answers` 를 읽어 채점 · 확인하고, "정답 공개"를 누르면 `meta/released = true` 가 되어 학생도 `key` 를 읽어 자기 답을 확인할 수 있어요

## 누가 무엇을 할 수 있나
| 항목 | 아무나(코드를 아는 사람) | 만든 선생님(owner) |
|---|---|---|
| `meta` (제목 · 문항 수 · 마감 · 공개 여부) | 읽기 (마감 뒤에도) | 읽기 · 쓰기 · 지우기 |
| `qs` · `fig` (문제 · 그림) | **마감 전에만** 읽기 | 언제나 읽기 · 쓰기 |
| `key` (정답 · 풀이) | **공개 켠 뒤에만** 읽기 | 언제나 읽기 · 쓰기 |
| `answers/{id}` | 마감 전에 **한 번만 쓰기**(고치기 · 지우기 불가), 읽기 불가 | 모두 읽기 · 지우기 |
- 코드 형식: 대문자 · 숫자 8~16자 (기존 OMR 코드는 6~16자). 코드 목록을 훑어보는 읽기는 열어 두지 않아요(`ebexam` 바로 아래에 `.read` 없음).
- 이미 있는 코드는 만든 사람만 고칠 수 있어요(남이 같은 코드로 덮어쓸 수 없어요).

## 규칙안 (`database.rules.all.json` → `rules.palmath.ebexam`)
```json
{
  "ebexam": {
    "$code": {
      ".validate": "$code.matches(/^[A-Z0-9]{8,16}$/)",
      ".write": "auth != null && ((!data.exists() && newData.child('meta/owner').val() === auth.uid) || data.child('meta/owner').val() === auth.uid)",
      "meta": {
        ".read": true,
        ".validate": "newData.hasChildren(['title','n','owner','until','at']) && newData.child('title').isString() && newData.child('title').val().length <= 120 && newData.child('n').isNumber() && newData.child('n').val() >= 1 && newData.child('n').val() <= 80 && newData.child('owner').val() === auth.uid && newData.child('until').isNumber() && newData.child('until').val() <= now + 7776000000 && newData.child('at').isNumber()",
        "title": {
          ".validate": "newData.isString()"
        },
        "n": {
          ".validate": "newData.isNumber()"
        },
        "owner": {
          ".validate": "newData.isString()"
        },
        "until": {
          ".validate": "newData.isNumber()"
        },
        "at": {
          ".validate": "newData.isNumber()"
        },
        "released": {
          ".validate": "newData.isBoolean()"
        },
        "kinds": {
          ".validate": "newData.isString() && newData.val().length <= 200"
        },
        "$other": {
          ".validate": false
        }
      },
      "qs": {
        ".read": "(root.child('palmath/ebexam/'+$code+'/meta/until').val() > now) || (auth != null && root.child('palmath/ebexam/'+$code+'/meta/owner').val() === auth.uid)",
        ".validate": "newData.isString() && newData.val().length <= 150000"
      },
      "key": {
        ".read": "data.parent().child('meta/released').val() === true || (auth != null && root.child('palmath/ebexam/'+$code+'/meta/owner').val() === auth.uid)",
        ".validate": "newData.isString() && newData.val().length <= 60000"
      },
      "fig": {
        "$k": {
          ".read": "(root.child('palmath/ebexam/'+$code+'/meta/until').val() > now) || (auth != null && root.child('palmath/ebexam/'+$code+'/meta/owner').val() === auth.uid)",
          ".validate": "$k.matches(/^[A-Za-z0-9_-]{1,30}$/)",
          "$i": {
            ".validate": "$i.matches(/^[0-9]$/) && newData.isString() && newData.val().length <= 400000"
          }
        }
      },
      "answers": {
        ".read": "auth != null && root.child('palmath/ebexam/'+$code+'/meta/owner').val() === auth.uid",
        "$sid": {
          ".validate": "$sid.matches(/^[A-Za-z0-9_-]{8,28}$/) && newData.hasChildren(['name','a','at'])",
          ".write": "!data.exists() && newData.exists() && (root.child('palmath/ebexam/'+$code+'/meta/until').val() > now)",
          "name": {
            ".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 20"
          },
          "a": {
            ".validate": "newData.isString() && newData.val().length <= 4000"
          },
          "at": {
            ".validate": "newData.isNumber() && newData.val() <= now + 60000"
          },
          "$other": {
            ".validate": false
          }
        }
      },
      "$other": {
        ".validate": false
      }
    }
  }
}
```

## 주의 · 한계 (솔직하게)
- **코드를 아는 사람은 누구나 문제를 볼 수 있어요.** 코드가 짧거나 단체방에 공개로 올리면 새어 나가요. 마감 시각이 지나면 문제도 닫혀요.
- **저작권**: 시판 교재를 찍어 정리한 문제를 학생들에게 나눠 주는 것은 올리는 사람의 책임이에요. 올리기 화면에 안내 문구를 넣을 예정이에요.
- **스팸 방지는 약해요**: 학생 제출은 로그인 없이 쓸 수 있어서(기존 OMR 과 같은 방식), 마감 전에 누군가 임의 id 로 답을 많이 쓸 수 있어요. 규칙만으로 개수를 제한할 수는 없어요. 필요하면 학생 로그인(학생 코드)을 요구하도록 `answers` 규칙에 `auth != null` 을 더할 수 있어요.
- 제출 답은 선생님만 읽을 수 있고, 학생이 자기 제출을 다시 읽거나 고칠 수는 없어요. 정답 공개 뒤에는 학생 화면이 자기 답(기기에 저장)을 `key` 와 비교해 채점해요.
- 그림 조각 1개 ≤ 400,000자, `qs` ≤ 150,000자, `key` ≤ 60,000자, 문항 ≤ 80개. 그림 개수 제한은 규칙으로 못 걸어서 올리는 화면에서 12개로 막을 예정이에요.
- 규칙은 Firebase 에뮬레이터로 시험했어요(아래 항목 + 기존 omr 규칙이 그대로인지까지 27가지 통과). 실제 서버(콘솔)에서의 동작은 게시 뒤 한 번 확인해 주세요.

## 적용 전 시험 항목 (에뮬레이터)
1. 로그인한 선생님이 새 코드로 `meta`+`qs`+`key`+`fig` 한 번에 만들기 → 성공
2. 다른 계정이 같은 코드 덮어쓰기 · 지우기 → 거절
3. 비로그인 학생이 마감 전 `meta` · `qs` · `fig` 읽기 → 성공 / `key` 읽기 → 거절 / `answers` 읽기 → 거절
4. `released=true` 뒤 학생이 `key` 읽기 → 성공
5. 마감 뒤 학생이 `qs` · `fig` 읽기 → 거절, `answers` 쓰기 → 거절
6. 학생이 같은 `answers/{id}` 에 두 번 쓰기 · 고치기 · 지우기 → 거절 / 이름 21자 · 답 4001자 → 거절
7. `ebexam` 바로 아래 목록 읽기 → 거절, 코드 형식(소문자 · 7자) 위반 → 거절
8. 마감을 90일 넘게 정하기 → 거절

## 적용하려면
1. (승인 후) 이 노드를 `database.rules.all.json` 에 넣고 에뮬레이터 시험을 통과시켜요.
2. 클라이언트: `/palmath/edubook/` 에 "시험 코드로 나눠 주기"(선생님), `/palmath/edubook/exam/` 학생 입장 · 풀이 · 제출, 선생님 결과 보기 · 정답 공개.
3. Firebase 콘솔 → Realtime Database → 규칙에 새 `database.rules.all.json` 을 게시해요(홈페이지 저장소 규칙은 사용자가 직접 게시).
