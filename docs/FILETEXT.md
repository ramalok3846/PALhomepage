# 파일 → 글 바꾸기 (`/js/pal-filetext.js`)

문제 기부(팔매스 `/palmath/donate/` · 팔에듀 `/paledu/donate/`)에서 파일을 고르면 **내 기기 안에서** 글로 바꿔 입력칸에 넣어 줘요. 서버에 파일을 올리지 않아요.

| 형식 | 방식 | 한계 |
|---|---|---|
| txt md csv tsv json xml html rtf | 글 그대로(UTF-8 · CP949 · UTF-16 자동) | |
| docx(워드) · pptx(파워포인트) · xlsx(엑셀) · odt odp ods | zip 안 XML 에서 글 · 표(칸=탭) · 슬라이드 · 시트 | 그림은 빠져요 |
| hwpx(한글) | 문단 + 수식 스크립트(`[수식: …]`) | |
| hwp(한글 옛 형식) | OLE 안 BodyText 구역(압축 · 미니 스트림) → 문단 글자 | 수식 · 표 · 그림은 못 가져와요, 암호 걸린 파일은 안 돼요 |
| pdf | 글자가 있으면 그대로, 쪽에 글이 거의 없으면(스캔본) 글자 읽기(최대 60쪽, 스캔 15쪽) | 수식 · 표는 틀릴 수 있어요 |
| png jpg jpeg webp gif bmp tif avif | 글자 읽기(Tesseract 한국어+영어, 그림자 · 작은 글자 손보기) | 손글씨 · 수식 · 표는 약해요 |
| doc ppt xls(옛 MS 형식) | **안 돼요** → docx pptx xlsx 또는 PDF 로 저장 | |
| mp3 mp4 mkv wav … (소리 · 영상) | **안 돼요** — 글이 없어서 문제로 바꿀 수 없어요 | 내용을 글 · 사진 · PDF 로 정리 |

- 가져온 글은 입력칸에서 고칠 수 있고, 정답이 없는 문제는 `[정답]` 줄을 넣어야 검증을 통과해요(기부 형식: `palmath/js/donate-parse.js`).
- 시험: `node js/tests/pal-filetext.test.mjs` (15가지 · 압축 해제 · 문서별 글 뽑기 · hwp · 인코딩). 시험 파일은 `js/tests/fixtures/make-fixtures.py` 로 만들어요(hwp 는 작은 OLE 작성기로 만든 합성 파일이고 `olefile` 로 구조를 따로 확인). **실제 한컴 프로그램으로 저장한 hwp 로는 아직 확인하지 못했어요.**
- 사진 · PDF 는 `/paledubook/vendor/tesseract`, `/palacademy/vendor/pdfjs` 를 같은 사이트에서 불러와요.
