# GenRank 0724 「한치수 (widefit)」 재제출 준비 — 2026-12-29 (57.3 → 65+ 긴급 복구)

- 직전 제출: 커밋 `f446692d` · 영상 `X4LFJTc7904` · **실제 재심사 57.3 / 80** (트랙 평균 56.9, 2026-12-29 00:41 KST) — 모의채점 69.8 대비 -12.5
- 실제 6인 AI 심사위원 점수: Claude 52 · GPT 52 · Gemini 60 · JEV 51 · Drex 54 · Liquid 74
- **이번 복구 커밋: `bc13f53a9890370d742b3fedbba367dfa43e9a54`** (기능·문서 `ecfcb3fd7be5c121fead6287a416a63e0c63b37f` + README 실측 표·라이브 스크린샷 `bc13f53a…`) — 그 뒤 이 초안 문서 커밋 `380b645c754d1fbb70132782865f5d979c9c6013`이 최종 HEAD
  - GitHub: https://github.com/zmrdltl/widefit/commit/bc13f53a9890370d742b3fedbba367dfa43e9a54
  - Actions(테스트·빌드·Pages 배포): **success** — run `52332266824`(ecfcb3f) · `52333012967`(bc13f53) · `52333353963`(380b645) 모두 success
  - 테스트: `npm test` **32파일 405 passed + 48 skipped (453)** · CI 404 passed + 49 skipped · `npm run typecheck` 통과 · `npm run build` 성공(정적 45페이지 + 별칭 리다이렉트 4 + 404 · sitemap 46 · `public/og` 45장)
  - **GenRank 제출 폼 교체 제출은 하지 않았어요** — 나니님 최종 승인 대기. 커밋·배포·작품 설명 초안까지만 함
  - 슬랙 #앵벌이 공유 없음(메인 보고만)

## 실제 심사평 감점 5건 → 조치

| # | 심사평 항목 | 지적 | 조치(실제 반영) | 근거 |
|---|---|---|---|---|
| 1 | 핵심 기능 `0.5/3` (▲손실 -2.5) | "데모 화면 글에는 걸러진 실제 신발 목록 결과가 드러나지 않아 핵심 결과가 확인되지 않음", "측정한 발에 맞는 모델을 고른 결과 화면은 확인되지 않습니다" | **첫 HTML 정적 본문·첫 화면에 예시 결과 카드**를 넣었어요. `index.html`의 `example-result` 블록을 prebuild(`scripts/write-seo-files.mjs`의 `buildExampleResultHtml`)가 스냅샷에서 매번 생성 — `268mm · 발볼 107mm → 남성 2E · 넓음 · 270mm` → **후보 8개(사이즈 범위 확인 4개 · 미확인 4개)**, 상위 5개 모델(아식스 노바블라스트5 · 나이키 페가수스 41 · 호카 본디 9 · ASICS Novablast 6 · 나이키 페가수스42) + 모델별 제조사 공식몰/판매처 폭 근거 링크·GenRank 모델 원문 링크 + 확인 270mm 범위 4개(ASICS Novablast 6 250–290 공식 · 아식스 젤 님버스 28 250–290 판매처 · 뉴발란스 1080 v15 250–300 공식 · Brooks Adrenaline GTS 250–300 판매처) + 매장 카드 문구 `"ASICS Novablast 6, 2E 270mm 있나요?"`. 첫 화면 `예시 결과 바로 보기`(`/widefit/?len=268&width=107&gender=m#cross`) → 02 목록이 2E로 필터된 채 열림(라이브 `filterPressed=true`, 첫 행 `아식스 노바블라스트5`, 후보 8개). README 상단·4-1에 같은 예시 | 첫 HTML `index.html` 실측: `268mm · 발볼 107mm` · `아식스 노바블라스트5` · `ASICS Novablast 6, 2E 270mm 있나요?` 모두 포함 · 라이브 예시 열기 `rows 4(접힘 상위 4)` · count `…8개…` |
| 2 | GenRank.com 연결 `3.3/5` (-1.7) | "원문 링크 목록은 보이지만 각 데이터 옆에 해당 원문으로 가는 링크가 확인되지 않습니다" | **숫자·모델 바로 옆에 인라인 GenRank 원문 링크** — 새 `src/ui/genrank-links.ts`: 인사이트 27/36편은 질문별 개수 링크 6개(`6/6·4/6·6/6·4/6·5/6·2/6`), 6/36편은 4개(`1/6·1/6·2/6·2/6`), 추천 모델 카드에 근거 붙인 8개 모델 GenRank 링크. AI별 비교 각 줄에 그 AI가 답한 질문 6개 링크(6줄 × 6 = 36개), 브랜드별 비교 각 줄에 그 브랜드 모델 GenRank 링크(27개), 03 사실 6개에 fact별 링크(`unspokenLinks()`), 02 모델 행에 `언급 질문 GenRank 원문` 링크 + `GenRank.com 모델 페이지 ↗` | 라이브 report: `insight inlineQuestionLinks 10 · inlineModelLinks 8` · `aiReport inlineLinks 36` · `brandReport linkCount 27` · 모델 행 질문 링크(스크린샷 03) · 측정 주 `2026-53주 (2026-12-27 기준)` 배지 유지 |
| 3 | 검색 노출 `8.5/10` (-1.5) | "주소별로 따로 설정되는 근거 없음", "전용 주소가 실제로 열리는 근거 없음" | **주소별 og:image 차별화 + curl 실측 표** — `scripts/export-og-specs.mjs`가 스냅샷에서 45개 주소 사양·매니페스트를 만들고 `scripts/make-page-og.py`가 1200×630 PNG 45장(`public/og/`: m- 모델 30 · q- 질문 8 · w- 발볼 2 · b- 브랜드 5)을 생성. `scripts/build-static-pages.mjs` `ogImageFor()`가 각 페이지 `og:image`·`twitter:image`·JSON-LD `image`에 주소별 그림을 넣고, 매니페스트에 없는 새 주 모델은 루트 `og-image.png`로 폴백. 앱 `src/main.ts` `updateDocMeta()`도 화면 이동 때 og:image를 바꿈. README에 6개 주소 HTTP 200·title·description·og:image 실측 표 | 아래 실측 표 + og PNG 5장 HTTP 200·PNG 서명 확인 |
| 4 | 디자인 `1.7/5` (-3.3) + 안정성 `1.5/3` (-1.5) | "휴대전화 화면의 배치·반응형 표현을 확인할 자료 없음", "화면 디자인을 판단할 실제 시각 자료 없음", "빈 결과·지연·실패 때 화면 처리 코드는 확인되지 않음" | **README 맨 위 최신 빌드 모바일 390px 4컷**(첫 화면 `01-first-screen.png` · 측정 결과 `02-measure-demo.png` · 추천 목록 `03-cross-table.png` · 브랜드별 비교 `16-brand-report.png`, + 지난주 변화 `15-week-diff.png` · AI별 비교 `11-ai-report.png`)을 라이브 2026-12-29 캡처로 교체. **빈 결과·지연·실패 처리 표 + 실제 코드 발췌**를 README에 추가 — `cross-table.ts`의 `shown.length === 0` 4갈래, `ai-report.ts`/`brand-report.ts` 빈 비교, `week-diff-view.ts` 비교 불가, `status.ts` `slowTimer`(1.8초)·`abortTimer`(6초)·`!res.ok`·`catch`·`showOffline()`·`showRuntimeError()` | `screenshots.py --base-url` 라이브 **PASS**(콘솔 0·페이지 오류 0·실패 요청 0·넘침 320/360/390/430 0) · `docs/screenshots/16-brand-report.png` 신규 |
| 5 | 큰 5점 항목(사용자와 문제 `2.5/5`, 데이터 새 쓰임 `1.7/5`, 독창성 `1.7/5`) | "여는 구체적 순간이 없음", "독특한 발견 아님", "저장 기능 수준이라 다시 올 이유 두드러지지 않음" | **여는 순간 문장** `내일 뛸 러닝화 주문하기 전날 밤, '발볼 넓은' 후기만 보며 고민할 때`를 첫 화면 overline·README 첫 줄·4-1 첫 줄에. **가장 날카로운 대조 한 줄**을 첫 화면·README 상단에: `AI가 추천한 러닝화 30개 중 발볼 넓은 사이즈가 확인된 모델은 8개 · 모델 2개 이상인 브랜드 5곳에서 ASICS 3/9(33%)부터 아디다스 0/5(0%)까지` + GenRank 원문 링크(prebuild `buildHeroFindingHtml`). **다시 찾아올 이유**: 매주 월요일 09:00 KST 자동 갱신 + `revisit.ts` `favoriteChangeNote()`로 찜한 모델变化 알림(`이번 주에 발볼 넓은 사이즈가 새로 확인됐어요`·`…확인이 빠졌어요`·`…추천 목록에 새로 들어왔어요`·`…목록에서 빠졌어요`) | 라이브 `heroFinding` 실측 · 예시 카드 · README '다시 찾아올 이유' 절 |

## Dots 독립 QA(`ts=1798473424.809229`) 반영 2건

1. **README 영상 ID 불일치** — README를 `https://youtu.be/X4LFJTc7904`(24.3초 · v15)로 교체. `grep -c wCvm2zuojsA README.md` = **0**, `index.html` = 0. `src/data/readme.test.ts`에 `not.toContain` 회귀 추가. (저장소의 옛 `demo/genrank-resubmit-2026-12-28.md`·`demo/genrank-0724-feedback-2026-12-27.md` 기록은 그날의 이력이라 그대로 둠)
2. **전용 URL별 og:image 차별화** — 위 3번대로 실제 45장 생성·배포·라이브 200 확인(아래 표).

## 라이브 실측 (2026-12-29 01:0x KST · HEAD `bc13f53a`)

| 주소 | HTTP | `<title>` | `<meta description>` | `og:image` |
|---|---:|---|---|---|
| `/widefit/` | 200 | 한치수 — 신용카드로 발볼 재고, 발볼 넓은 사이즈 있는 신발만 골라 줘요 | 신용카드로 발볼을 재서 내 발볼 등급을 확인하고, AI가 추천한 러닝화 30개 중 발볼 넓은 사이즈 옵션이 있는 8개 모델(제조사 공식 4개·판매처 참고 3개·과거 확인 1개, 이 중 2E 5개·4E 3개 중복 포함)만 골라 주는 무료 웹앱. 매장 말하기 카드 문구 복사까지. 출처: GenRank.com | `og-image.png` |
| `/widefit/model/asics-novablast-6-2/` | 200 | ASICS Novablast 6 — 발볼 넓은 사이즈 확인 · 한치수 | ASICS Novablast 6(ASICS) — GenRank.com AI가 추천한 러닝화(추천 3회). 발볼 넓은 사이즈 2E (2E 250–290mm) (제조사 공식). 출처: GenRank.com 2026-12-27 주 측정. | `og/m-126e146563.png` |
| `/widefit/model/아식스-노바블라스트5/` | 200 | 아식스 노바블라스트5 — 발볼 넓은 사이즈 확인 · 한치수 | 아식스 노바블라스트5(ASICS) — GenRank.com AI가 추천한 러닝화(추천 4회). 발볼 넓은 사이즈 2E (제조사 공식). 출처: GenRank.com 2026-12-27 주 측정. | `og/m-9d248eb1f1.png` |
| `/widefit/brand/asics/` | 200 | ASICS 러닝화 발볼 넓은 사이즈 — 9개 중 3개 확인 · 한치수 | ASICS 러닝화 9개 중 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델은 3개(33%)예요. 제조사 공식 2개·판매처 참고 1개·과거 확인 0개·확인 못 함 4개·없음 2개. GenRank.com AI가 추천한 러닝화 안에서 집계한 표본이에요. 출처: GenRank.com | `og/b-7f0314205d.png` |
| `/widefit/width/2e/` | 200 | 2E(넓음) 러닝화 8개 — 발볼 넓은 사이즈가 확인된 모델 · 한치수 | GenRank.com AI가 추천한 러닝화 30개 중 남성 2E(넓음) 기준 발볼 넓은 사이즈가 확인된 모델 8개를 모았어요. 모델별 옵션·근거 등급·사이즈 범위를 나란히 보고, 신용카드로 내 발볼을 재서 걸러 보세요. 출처: GenRank.com | `og/w-2e.png` |
| `/widefit/question/sports-running-best-general/` | 200 | 요즘 많이 신는 러닝화 추천해 줘 — AI 답변 살펴보기 · 한치수 | 요즘 많이 신는 러닝화 추천해 줘 — GenRank.com 질문 답변 6편 중 발볼 관련 언급 4편. 이 질문에 나온 러닝화 모델과 발볼 넓은 사이즈를 한치수에서 봐요. | `og/q-f6eda1ffaf.png` |

- og PNG 5장 모두 HTTP 200 + PNG 서명(`\x89PNG`): m-126e146563(41,131B) · m-9d248eb1f1(37,520B) · b-7f0314205d(51,613B) · w-2e(47,251B) · q-f6eda1ffaf(40,197B). `public/og` 45장 합계 1,854,516B.
- 라이브 `screenshots.py --base-url https://zmrdltl.github.io/widefit/` **PASS**: 콘솔 오류 0 · 페이지 오류 0 · 실패 요청 0 · 가로 넘침 320/360/390/430 0 · 예시 카드 표시 · 예시 열기 2E 필터 `true` · AI별 인라인 링크 36 · 브랜드 인라인 링크 27 · 인사이트 인라인 링크 10+8 · 측정 268/107 → `2E · 넓음` · PNG 232,655B(1440×1454) · 지연 배너 `응답이 조금 느려요…` · 오프라인 배너.
- 로컬 `screenshots.py`도 **PASS** (`screenshots/report.json`은 라이브 실행으로 덮어씀).

## 고친 파일

- 첫 HTML·예시: `scripts/write-seo-files.mjs`(`examplePick`·`buildExampleResultHtml`·`buildHeroFindingHtml`, `syncIndexHtmlMeta`가 두 블록을 새 스냅샷으로 매번 갱신), `index.html`(여는 순간 overline·한 줄 발견·`예시 결과 바로 보기`·예시 카드), `src/main.ts`(`#cross` 공유 링크로 02 목록 착지·라우트별 og:image)
- 인라인 GenRank 링크: 신규 `src/ui/genrank-links.ts`(+ `.test.ts`), `src/ui/insight.ts`·`ai-report.ts`·`brand-report.ts`·`unspoken.ts`·`cross-table.ts`
- 주소별 og:image: 신규 `scripts/export-og-specs.mjs`·`scripts/make-page-og.py`·`scripts/page-og-manifest.json`·`scripts/og-manifest.json`·`public/og/*.png` 45장, `scripts/build-static-pages.mjs`(`ogImageFor`, `applyHead`·webPageGraph `image`), `scripts/build-static-pages.d.mts`·`scripts/write-seo-files.d.mts`
- 찜 모델 변화: `src/ui/revisit.ts`(`favoriteChangeNote`), `src/ui/revisit.test.ts`
- 스타일: `src/style.css`(hero-finding·example-*·*-links·revisit-fav-change)
- 검증: `scripts/screenshots.py`(브랜드 탭 `16-brand-report.png`·예시 카드·예시 열기·인라인 링크 확인), `src/data/seo.test.ts`·`readme.test.ts`
- 문서: `README.md`(맨 위 4컷·예시 결과·curl 메타 표·안정성 코드·인라인 링크 표·다시 찾아올 이유·영상 ID·테스트 수), `docs/screenshots/` 22장 라이브 재캡처

## 4. 재제출용 문구 (그대로 붙여넣기)

### 4-1. 작품 설명 — **1998자 / 2,000자** (여유 2자)

```text
내일 뛸 러닝화 주문하기 전날 밤, '발볼 넓은' 후기만 보며 고민할 때 쓰는 무료 웹앱 '한치수'예요.
신용카드(85.6mm)와 발을 찍은 사진 한 장으로 발 길이·발볼을 재고, AI가 추천한 러닝화 30개 중 발볼 넓은 사이즈(2E·4E)가 확인된 8개 모델만 골라 줘요. 가장 눈에 띄는 대조는 ASICS 3/9(33%)부터 아디다스 0/5(0%)까지예요.
라이브 zmrdltl.github.io/widefit · 시연 영상 youtu.be/X4LFJTc7904

■ 268mm · 발볼 107mm로 재면 (첫 화면·첫 HTML 예시 카드)
'268mm · 발볼 107mm → 남성 2E · 넓음 · 신발 사이즈 270mm' 기준 후보 8개(사이즈 범위 확인 4개, 미확인 4개)가 남아요. 확인 4개는 ASICS Novablast 6(250–290mm·공식) · 아식스 젤 님버스 28(250–290mm·판매처) · 뉴발란스 1080 v15(250–300mm·공식) · Brooks Adrenaline GTS(250–300mm·판매처), 미확인 4개는 아식스 노바블라스트5 · 나이키 페가수스 41 · 호카 본디 9 · 나이키 페가수스42예요. 각 모델에 공식몰·판매처·GenRank 원문 링크를 붙였어요. 매장 카드 문구는 "ASICS Novablast 6, 2E 270mm 있나요?"이고, 첫 화면 '예시 결과 바로 보기'로 02 목록이 8개로 필터된 채 열려요.

■ 숫자 옆 GenRank 원문 링크
발볼 언급 27/36편(75%)·2E·4E 폭 표기 6/36편(17%)에는 질문별 개수 링크(6/6·4/6·6/6·4/6·5/6·2/6), AI별 비율 줄에는 AI가 답한 질문 6개 링크, 브랜드 줄에는 브랜드 모델의 GenRank 링크를 바로 옆에 붙였어요. 03 수치·모델 행·근거 드로어·정적 페이지도 같아요.

■ 주소마다 다른 검색 메타·공유 그림 (HTTP 200 실측)
/widefit/ · /model/asics-novablast-6-2/ · /model/아식스-노바블라스트5/ · /brand/asics/ · /width/2e/ · /question/sports-running-best-general/ 모두 200이고 <title>·description·og:image가 주소마다 달라요. 정적 45개 주소마다 1200×630 og 이미지를 따로 만들어 sitemap 46개에 실었어요.

■ 이렇게 써요
사진으로 등급(D·2E·4E)이 나오고 2E·4E 뜻을 풀어 줘요. 브랜드별·AI별 비교, '지난주 변화'(52주→53주) 탭, 결과 링크(?len=268&width=107&gender=m) 복원, 카드 복사·PNG 저장이 있어요.

■ 데이터와 근거
2026-12-27 주(7.3) 남성 2E 근거는 제조사 공식 4·판매처 참고 3·과거 확인 1·확인 못 함 17·없음 5개예요. 옵션·성별마다 근거를 적고, 없는 링크는 '원문 미확인'으로 표시해요.

■ 다시 찾아올 이유·안내
매주 월요일 09:00 KST에 새 측정 주를 자동 갱신하고, '다시 오면 이어서'가 새로 들어온·빠진 모델과 찜한 모델의 변화(발볼 넓은 사이즈 새 확인·빠짐, 추천 목록 진입·이탈)를 알려 줘요. 측정 숫자·찜·카드는 이 기기에만 저장하고 사진은 서버로 보내지 않아요.
빈 결과·지연(1.8초)·무응답(6초)·오류·오프라인·화면 오류마다 기준일·다시 확인 버튼을 띄우고, 코드 발췌를 README에 적었어요. GenRank.com API 경로는 /runs, /categories/products-sports-running/questions, /categories?q=신발, /questions/{slug}/results(전부 GET, language=ko)예요. GitHub Actions가 테스트·빌드·배포·주간 갱신을 맡아요.

■ 디자인·검증
화이트·쿨그레이·코발트 #2563EB, Pretendard, WCAG AA, 모바일 390px 4컷 README 첫 부분. 테스트 453개(405 통과+48 건너뜀), API 키 환경변수만, MIT.
```

### 4-2. 쓴 도구·자료 — **476자 / 500자** (여유 24자)

```text
· 코드·테스트·문구 초안: Claude(Claude Code) 보조. 기획·데이터 확인·최종 검수·대본: 사람.
· 도구: Vite 8.4.6 · TypeScript 7.1.2 · Vitest 5.1.2 · Node 26 · Playwright(Chromium) · ffmpeg
· 영상(24.3초, v15): 라이브 빌드 실화면, TTS(ko-kr-assistant-3), AI 인스트루멘털 BGM
· 데이터: GenRank.com API v2(2026-12-27 주, 방법론 7.3, 출처: GenRank.com, 키 미노출)
· 외부 자료: 제조사 공식(asics·nike·nbkorea·adidas·reebok·hoka) · 판매처·리뷰(다나와·KREAM·RunRepeat 등) · sizeruler.com 폭 차트(등급 기준)
· 데모 사진: 브라우저 합성 이미지 · 라이선스: MIT(zmrdltl) · Pretendard(OFL 1.1)
```

> 글자 수는 개행 포함 Python `len()` 기준이에요. 제출 폼 계산이 다르면 여유 안에서 조정해요. 4-1·4-2 모두 `~습니다`·`AI 6곳`·`6곳`·AI 이름 나열·`meenseek` 0건이에요.

## 남은 것

- GenRank 폼 교체 제출은 하지 않았어요 — 나니님 승인 뒤 커밋 `bc13f53a` · 영상 `X4LFJTc7904` · 위 4-1/4-2로 제출.
- 미확인: 실사진 촬영 오차, TTS 직접 청취, GenRank.com 원문 링크의 실시간 재응답(curl은 403 차단, 공개 브라우저 열람은 확인).
