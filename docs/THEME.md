# PAL 공통 디자인 (연보라 테마)

새 서비스·페이지에서 **`css/pal-theme.css` 한 파일**만 불러 쓰면 PAL 홈·로그인·관리자와 같은 연보라 톤이 돼요.

```html
<link rel="stylesheet" href="/css/pal-theme.css">
<body class="pal-body"> … </body>
```

## 색 (CSS 변수 `--pal-*`)
| 변수 | 값 | 쓰임 |
|---|---|---|
| `--pal-brand` | `#7B6CDA` | 대표 색 · 로고 칸 · 파비콘 · 주요 버튼 |
| `--pal-brand-hover` | `#6A5AC8` | 누름·강조 |
| `--pal-brand-deep` | `#5A49BC` | 링크·강조 글자 |
| `--pal-brand-soft` | `#B0A6F4` | 그라데이션 끝 · 다크 모드 강조 |
| `--pal-tint` | `#F1EFFB` | 선택·알림 상자 바탕 |
| `--pal-bg` / `--pal-card` | `#F7F6FC` / `#FFFFFF` | 화면 바탕 / 카드 |
| `--pal-ink` / `--pal-muted` / `--pal-line` | `#1E1B3A` / `#5E5A7A` / `#E4E0F4` | 글자 / 보조 글자 / 선 |
| `--pal-ok` · `--pal-warn` · `--pal-danger` | 초록 · 주황 · 빨강 | 상태 |

다크 모드는 기기 설정을 따르고, `<html data-theme="dark">` 로 직접 고를 수도 있어요.

## 모서리 · 간격 · 그림자
`--pal-r-sm/r/r-lg/r-pill`, `--pal-s1`~`--pal-s6`(4·8·12·16·24·40px), `--pal-shadow`, `--pal-shadow-lg`, `--pal-focus`(포커스 링).

## 컴포넌트는 palcss1 (기본 238개 · 변형 799개)
버튼·입력·카드·탭·모달·토스트 같은 UI 부품은 **`css/palcss1.css`** 에 있고, 전체 목록과 예제는 **`/palcss1`** 쇼케이스에서 봐요(번호를 눌러 복사).
기본 강조색은 PAL 연보라(`--pal-primary: #7B6CDA`, 다크 모드 `#A99CF0`)이고, 쇼케이스에서 색을 바꿔 볼 수도 있어요.

```html
<link rel="stylesheet" href="/css/pal-theme.css">   <!-- 색·간격 변수 (--pal-brand …) -->
<link rel="stylesheet" href="/css/palcss1.css">     <!-- 버튼·입력·카드 등 부품 -->
```
`pal-theme.css` 는 변수와 `.pal-body`(바탕) · `.pal-dots`(점 격자)만 가지고 있어서 palcss1 과 겹치지 않아요.

## 지켜 주세요
- 색을 코드에 직접 적지 말고 변수를 쓰세요. 나중에 디자인을 바꿀 때 이 파일 한 곳만 고치면 돼요(CLAUDE.md "예정된 디자인 변경").
- 로고는 `/brand/pal-mark.svg` · `/brand/pal-mark-white.svg` · `/brand/pal-logo.svg` 를 그대로 쓰고, 복사해 박아 넣지 않아요. 서비스 아이콘은 `/brand/svc/<id>.svg`.
- 파비콘: `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` (서비스는 `/brand/svc/<id>.svg`).
- 이모지 없이 선 그림(SVG) 아이콘, 차분한 톤(번쩍임·과한 그라데이션 없음).
- 서비스 폴더가 `/css/` 에 접근할 수 있으면 위처럼, 외부 호스팅이면 파일을 복사해 쓰되 값은 그대로 두세요.
