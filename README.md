# 한치수 (widefit)

**신용카드로 발볼을 재서, AI 6곳이 추천한 러닝화 28개 중 발볼 넓은 사이즈 옵션이 있는 13개 모델(제조사 공식 5개·판매처 참고 7개·과거 확인 1개, 이 중 2E 5개·4E 2개 중복 포함)만 골라 주는 무료 웹앱이에요.**

집에서 신용카드(가로 85.6mm) 옆에 발을 두고 사진 한 장만 찍으면 발 길이·발볼·발볼 등급이 나와요.
내 발볼에 맞는 신발만 남기고, 매장에서 보여 줄 "말하기 카드" 문구까지 복사해 줘요.
**AI 6곳이 각각 추천한 신발 중 발볼 넓은 사이즈가 실제로 있는 비율을 비교한 'AI 성적표'**, **숫자를 누르면 열리는 답변별 근거 드로어**, **브랜드별 발볼 사각지대 비교**, **매장 카드를 PNG 이미지로 저장**, **내 측정 결과 공유 링크**(`?len=268&width=107&gender=m`), **발볼 등급(2E·4E)·브랜드 정적 랜딩 페이지**, **주간 자동 갱신 GitHub Actions**까지 들어 있어요.

- **라이브**: https://zmrdltl.github.io/widefit/
- **시연 영상**: https://youtu.be/wCvm2zuojsA
- **저장소**: https://github.com/zmrdltl/widefit
- **데이터 출처**: GenRank.com API v2 — 측정 주 **2026-12-20 (2026-52주)**, 방법론 **7.2** · 화면 배지 표기 `2026-52주 (2026-12-20 기준)`
- **만든 방식**: Vite 8 + TypeScript 7 + Vitest 5 · 런타임 의존성 0 · 정적 빌드(`dist/`) · MIT

## 화면 — 모바일 390×844 핵심 화면 8컷 (새 라이브 화면)

| 첫 화면 | AI 6곳 발볼 넓은 신발 추천 성적표 |
|---|---|
| ![첫 화면](docs/screenshots/01-first-screen.png) | ![AI 성적표](docs/screenshots/11-ai-report.png) |
| **내 발에 맞는 신발 (교차표)** | **매장 말하기 카드 (+ `카드 이미지 저장 (PNG)` 버튼)** |
| ![내 발에 맞는 신발](docs/screenshots/03-cross-table.png) | ![매장 말하기 카드](docs/screenshots/05-store-card.png) |

| 답변 근거 드로어 (인사이트 28편·5편, AI 성적표 숫자 클릭) | 오프라인 안내 배너 (꼬리말 연결 상태 줄 포함) |
|---|---|
| ![답변 근거 드로어](docs/screenshots/12-evidence-drawer.png) | ![오프라인 안내 배너](docs/screenshots/10-offline-notice.png) |
| **느린 응답 안내 배너 (`응답이 조금 느려요…`)** | **매장 카드 PNG 파일 (1440×1398, 개인화 한 줄 포함 매장용 이미지)** |
| ![느린 응답 안내 배너](docs/screenshots/14-slow-notice.png) | ![매장 카드 PNG 파일](docs/screenshots/card-export.png) |

스크린샷 전체 목록은 `docs/screenshots/`에 있어요: 첫 화면(`01`), 데모 측정(`02`), 교차표(`03`), 구매 전 꼭 확인할 것(`04`·`04b`), 매장 카드(`05`),
인사이트(`06`), 다시 오면 이어서(`07`), 모델 전용 주소(`08`), 질문 전용 주소(`09`), 오프라인 안내(`10`), AI 성적표(`11`), 답변 근거 드로어(`12`), 지연 안내(`14`),
매장 카드 PNG(`card-export.png`), 데스크톱 5장(`desktop-*`).

---

## 쓰는 GenRank.com API v2 경로 4종 (전부 GET · `language=ko`)

| 단계 | 경로 | 하는 일 |
|---|---|---|
| 1 | `GET /runs?language=ko&weeks=4` | 최신 `completed` 측정 주 확인 |
| 2 | `GET /categories/products-sports-running/questions?limit=200` | 카테고리 질문 7개(러닝화 6개·러닝 벨트 1개) 받기 |
| 3 | `GET /categories?q=신발` → `GET /categories/{key}/questions?limit=200` | 발볼 질문(`fashion-shoes-best-wide-feet`) 찾기 |
| 4 | `GET /questions/{slug}/results?week=2026-12-20` ×8 | 답 원문·엔티티·인용·4주 셀 받기 |

## 주간 `/runs` 갱신 구조

1. 일요일마다 새 측정 주가 올라와요. `scripts/fetch-genrank.mjs`가 `GET /runs`로 최신 `completed` 주를 먼저 찾아요.
2. 그 주의 질문 8개 결과를 받아 `src/data/snapshot.json`을 새로 써요(API 키는 환경변수로만).
3. `npm run build`가 `public/snapshot-meta.json`·`sitemap.xml`(정적 주소 44개)을 스냅샷에서 같이 만들고, 빌드 뒤 `dist/model/<slug>/index.html` 28개·`dist/question/<slug>/index.html` 8개·`dist/width/<2e|4e>/index.html` 2개·`dist/brand/<slug>/index.html` 5개·`dist/404.html`을 생성해요.
4. `main`에 푸시하면 GitHub Actions가 `npm test` → `npm run build` → GitHub Pages 배포까지 해요.
5. 화면은 열릴 때 `snapshot-meta.json`을 한 번 확인해요. edition과 weekStart(실제 달력 날짜)를 함께 비교해서 더 새 주일 때만 "새 주 측정이 나왔어요" 안내와 새로고침 버튼을 띄우고,
   지난 방문에 본 추천 목록과 비교해 새로 들어온·빠진 모델을 보여 줘요. 오래된 응답·잘못된 날짜·충돌이면 새 주로 오표시하지 않고 기존 기록을 보존해요.
   예전 버전이 저장한 기록처럼 edition은 `2026-52주`로 유효한데 weekStart만 빠진 경우(`legacy_missing`)는 손상·충돌과 구분해서, 새 주 알림과 추가·삭제 목록 없이 지금 측정 주를 새 기준선으로 조용히 맞춰요. 찜한 모델·측정 기록·저장한 카드는 그대로 보존되고, 그 다음 주부터 새 주 알림이 다시 작동해요.

```bash
GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs          # /runs로 최신 completed 주를 찾아 수집
cp data/genrank-<주>.snapshot.json src/data/snapshot.json    # 화면용 스냅샷 교체
npm run build                                                # 메타·sitemap·og 포함 빌드 (prebuild에서 생성)
```

## 주간 자동 갱신

매주 월요일 09:00 KST(00:00 UTC)에 `.github/workflows/weekly-genrank-refresh.yml`이 돌아요. `workflow_dispatch`로 수동 실행할 수 있고, `week` 입력에 측정 주 시작일(`YYYY-MM-DD`)을 넣으면 그 주를 지정해 확인해요.

1. `GENRANK_API_KEY` 시크릿으로 `node scripts/weekly-refresh.mjs`를 실행해 `scripts/fetch-genrank.mjs`가 최신 완료 주를 받아 `data/genrank-<주>.snapshot.json`을 만들어요.
2. 새 주(`weekStart`가 지금 스냅샷보다 뒤)일 때만 `src/data/snapshot.json`을 바꾸고 `npm run build`로 `public/sitemap.xml`·`snapshot-meta.json`·정적 페이지를 다시 만들어요. 같은 주이거나 오래된 주면 아무것도 커밋하지 않아요.
3. 새 스냅샷으로 `npm test`가 통과하면 `github-actions[bot]`이 스냅샷·메타·sitemap을 커밋·푸시하고, `gh workflow run deploy-pages.yml`로 Pages 배포를 이어서 실행해요. `GITHUB_TOKEN` 푸시는 다른 워크플로를 깨우지 않아서 배포를 따로 호출해요.
4. `npm test`가 실패하면 main에는 커밋하지 않고, 새 스냅샷을 `genrank-snapshot-<주>` 아티팩트로 남겨요. 고정 수치 회귀 테스트는 2026-52주 기준선(`skipIf`)에서만 돌고, 일반 불변조건 테스트(스키마·집계 정합·정적 생성 일치)는 새 주에서도 그대로 돌아서 정상적인 새 주 데이터(`2026-53주` 등)면 그대로 통과해요. prebuild가 `index.html`의 설명·OG·JSON-LD도 새 스냅샷 수치로 맞추고 커밋에 포함해요.
5. `--week` 입력은 일요일 날짜(실제 달력)만 받고, 요청한 주차와 실제로 새로 받은 스냅샷의 `weekStart`가 다르면 스냅샷을 바꾸지 않고 실패로 끝나요. 후보 스냅샷은 `weekStart`(일요일)·`edition`(YYYY-NN주, 연도 일치)·모델·질문 배열이 비어 있지 않아야 해요.
6. 커밋·푸시는 `github.ref == 'refs/heads/main'`일 때만 해요. 다른 브랜치에서 `workflow_dispatch`를 돌리면 안내만 남기고 `HEAD:main`으로 푸시하지 않아요.
7. `GENRANK_API_KEY` 시크릿이 없으면 건너뛰고 안내만 남겨요. GenRank API v2는 키 없이 401을 돌려줘서 공개 엔드포인트로 대체할 수 없어요. Settings → Secrets and variables → Actions → New repository secret에 `GENRANK_API_KEY`를 등록해 주세요.

로컬에서 같은 일을 하려면 `GENRANK_API_KEY=<키> npm run refresh:weekly` (또는 `-- --week 2026-12-27`)를 실행해요.

## 테스트

```
Test Files  28 passed (28)
Tests       371 passed (371)
```

`npm test` 기준이에요. 공개 CI에서는 `tests/fetch-from-raw.test.mjs`의 raw 원문 파일(로컬 보관, `.gitignore`)이 없어 그 1건만 건너뛰어 **28 files · 370 passed + 1 skipped**로 돌아요.

---

## 1. 왜 만들었나

러닝화를 사기 전에 AI에게 물어보면 모델 이름은 잘 알려 줘요. 그런데 그 모델에 2E·4E 같은 발볼 넓은 사이즈가 있는지는 거의 말해 주지 않아요.

발볼이 넓은 사람은 매장에 가서야 "이 모델은 발볼 넓은 사이즈가 없어요"를 듣거나, 길이를 키워 사서 뒤꿈치가 뜨는 신발을 사게 돼요.

한치수는 두 조각을 이어 붙여요.

1. 신용카드 한 장으로 발 길이·발볼을 재고 발볼 등급(보통·넓음·아주 넓음)을 감 잡아요.
2. GenRank.com이 AI 6곳 답변에서 집계한 러닝화 28개에 옵션·성별별로 확인한 **발볼 넓은 사이즈 입증 등급(제조사 공식 / 판매처 참고 / 과거 확인 / 확인 못 함 / 없음)** 을 나란히 놓아요.
3. 내 발볼 등급에 맞는 모델만 골라, 매장에서 그대로 보여 줄 **말하기 카드**("ASICS Novablast 6, 2E 270mm 있나요?")를 복사해 줘요.

---

## 2. GenRank 실측이 가설을 바꾼 지점 (2026-12-20 주, 방법론 7.2)

처음 가설은 "러닝화 추천 답변은 발볼을 말하지 않는다(0편)"였는데, GenRank API v2 원문을 세어 보니 달랐어요.

| 지표 | 실측 |
|---|---|
| 러닝화 질문 6개·답변 36편 중 '발볼·넓은 사이즈'를 말한 답 | **28/36편 (78%)** — 대부분 "발볼이 넓으면 넓은 사이즈를 고르라"는 일반 조언 또는 발볼 정보 요청 |
| 그중 **'2E·4E' 폭 표기까지 꺼낸 답** | **5/36편 (14%)** — 예: "아식스 젤 컨텐드 8처럼 와이드(4E 등) 옵션"(Claude), "뉴발란스 480 (4E)" |
| '발볼 넓은 사람' 질문 답변 중 2E·4E·넓은 사이즈를 말한 답 | **6/6편 (100%)** — 넓은 사이즈 전용 모델명 14개 등장 |
| 러닝화 질문 모델 150개 ↔ 발볼 질문 모델 40개 교집합 | **8개** (AI 3곳 이상이 부른 러닝화 모델 15개 중 교집합은 **2개** — 호카 본디 9, NB 1080 시리즈) |
| 러닝화 질문 6개 중 '발볼'을 물은 질문 | **0개** |
| GenRank에 '러닝화 × 발볼'을 함께 물은 질문 | **0개** (러닝화·발볼 질문이 서로 다른 카테고리로 분리) |
| 인용 출처 | 답변 48편 전부 인용(총 **313건**, 도메인 99곳) — 상위 `product.shopping.naver.com` 69 · `blog.naver.com` 33 · `youtube.com` 24 |

그래서 화면 첫 흐름에 **AI 추천에 빠진 것** 카드를 넣었어요: 발볼 언급 78% vs 2E·4E 표기 14%, 추천 28개 = 제조사 공식 5 · 판매처 참고 7 · 과거 확인 1 · 확인 못 함 10 · 없음 5.
문장도 이렇게 바꿨어요: **"AI는 발볼을 안 말하는 게 아니라, 모델·사이즈별 2E/4E는 거의 말하지 않는다."**

### AI 6곳 발볼 넓은 신발 추천 성적표 (2026-52주 · 남성 2E 기준)

AI 6곳 중 2곳 이상이 언급한 모델 28개 중, 각 AI가 부른 모델의 발볼 넓은 사이즈(남성 2E 기준)가 확인된 모델 수와 비율이에요. 분자는 `footEvidenceTier`가 `official`·`retailer`·`past_record`인 모델(제조사 공식·판매처 참고·과거 확인), 분모는 그 AI가 부른 28개 안의 모델이에요.

| AI (제공사) | 발볼 넓은 사이즈 확인 | 비율 | 제조사 공식 | 판매처 참고 | 과거 확인 | 확인 못 함 | 없음 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Naver AI Briefing (Naver) | 7/14개 | 50% | 5 | 2 | 0 | 5 | 2 |
| Google AI Overviews (Google) | 7/15개 | 47% | 3 | 4 | 0 | 5 | 3 |
| Naver AI Tab (Naver) | 5/11개 | 45% | 3 | 1 | 1 | 4 | 2 |
| Claude Haiku 5.5 (Anthropic) | 8/19개 | 42% | 2 | 5 | 1 | 7 | 4 |
| GPT-6 Luna (OpenAI) | 5/13개 | 38% | 3 | 1 | 1 | 4 | 4 |
| Gemini 3.5 Flash-Lite (Google) | 4/13개 | 31% | 1 | 3 | 0 | 7 | 2 |

- 한 줄 인사이트: `이 28개 모델 안에서, 언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI는 Naver AI Briefing(14개 중 7개, 50%)이고, 비율이 가장 낮은 AI는 Gemini 3.5 Flash-Lite(13개 중 4개, 31%)예요. (확인된 모델 개수는 Claude Haiku 5.5가 8개로 가장 많아요.)` — 비율과 절대 개수를 구분하고 이 28개 표본 밖으로 일반화하지 않아요.
- 분모 합 85 = 모델별 `aiCount` 합 85. 각 줄을 누르면 그 AI의 러닝화 답변 6편(질문·발췌·언급 모델·GenRank 링크)이 열려요.

### 브랜드별 발볼 사각지대 (2026-52주 · 남성 2E 기준 · 모델 2개 이상 브랜드)

같은 28개 모델을 브랜드로 나눠 모델 수(분모)와 발볼 넓은 사이즈가 확인된 모델 수(분자)를 비교한 값이에요. 확인 수 = 제조사 공식 + 판매처 참고 + 과거 확인.

| 브랜드 | 모델 수 | 확인 | 비율 | 제조사 공식 | 판매처 참고 | 과거 확인 | 확인 못 함 | 없음 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 호카 | 3 | 3 | 100% | 0 | 2 | 1 | 0 | 0 |
| 나이키 | 8 | 4 | 50% | 2 | 2 | 0 | 2 | 2 |
| ASICS | 6 | 3 | 50% | 2 | 1 | 0 | 1 | 2 |
| 뉴발란스 | 4 | 2 | 50% | 1 | 1 | 0 | 2 | 0 |
| 아디다스 | 4 | 1 | 25% | 0 | 1 | 0 | 3 | 0 |

모델이 1개뿐인 3곳(리복 0/1 없음 · 온 0/1 확인 못 함 · 노스랜드 0/1 확인 못 함)은 비교에서 빼고 따로 적어요. 호카 3/3에는 과거 확인(본디 9)이 1개 포함돼요. 이 28개 표본 안에서만 집계한 값이라 브랜드 전체 제품군 비교가 아니에요.

### 발볼 넓은 사이즈 확인 현황 (2026-12-28 옵션·성별 근거 레코드 `optionEvidence` 일원화 · 단일 집계)

러닝화 추천 엔티티 29개 중 같은 모델 별칭 1건(`뉴발란스 프레시폼 1080 v15` = `뉴발란스 1080 v15`와 같은 품번)을 추천 목록에서 제외해, 화면에는 **고유 모델 28개**가 나와요.

| 근거 등급(남성·넓음 기준) | 모델 수 | 뜻 |
|---|---:|---|
| **제조사 공식** (`official`) | **5** | 클릭 가능한 최신 공식 링크가 그 성별·폭 옵션을 직접 입증 |
| **판매처 참고** (`retailer`) | **7** | 판매처·매물·리뷰·기사 참고(제조사 직접 입증 아님) |
| **과거 확인** (`past_record`) | **1** | 과거 확인 기록 — 링크 종료(호카 본디 9) |
| **확인 못 함** (`unconfirmed`) | **10** | 원문 차단(403)·응답 시간 초과·미확인 |
| **없음** (`none`) | **5** | 제조사 공식 근거로 발볼 넓은 사이즈가 없다고 확인 |
| 합계 | **28** | 5 + 7 + 1 + 10 + 5 = 28 |

- **제조사 공식 5개**(남성 기준) — 아식스 노바블라스트5 2E, ASICS 노바블라스트 6 2E, 나이키 보메로 플러스 와이드, 뉴발란스 1080 v15 2E·4E, 나이키 페가수스42 와이드.
- **판매처 참고 7개** — 나이키 페가수스 41 와이드(엑스트라 와이드는 공식 가이드), 아식스 젤 님버스 28 2E(4E는 공식), 나이키 레볼루션 시리즈 8 와이드(여성 와이드는 공식), adidas Supernova Rise 3 와이드, 뉴발란스 퓨어셀 레벨 v4 2E, 호카 가비오타 6, 호카 클리프턴.
- **과거 확인 1개** — 호카 본디 9: 2026-12-26 확인한 품번 기록은 남아 있지만 2026-12-27 접속 시 스토어 운영 종료 안내(`brand.naver.com/hoka`)가 떠서 지금은 원문을 열 수 없어요. 데이터는 지우지 않고 **과거 확인 · 링크 종료**로 분리해요.
- **확인 못 함 10개** — 링크 접근 차단(403) 2개(아디다스 아디오스 프로 4·아디제로 EVO SL)는 종전 '없음'으로 잘못 적었던 것을 **확인 못 함 (링크 차단 403)** 으로 옮겼어요. 나머지 8개는 세대 미특정 시리즈 3개(나이키 페가수스 시리즈, 아식스 젤 님버스, New Balance Fresh Foam X 1080 시리즈), 성별 미표기 New Balance 480, 노스랜드 카본 마라톤화, 아디다스 아디제로 드롭셋 프로·Nike Alphafly 3·온 클라우드 X4.
- **없음 5개** — 제조사 공식 근거로 부재를 확인한 모델만 이렇게 표시해요: 나이키 하이브리드 RN, 나이키 줌X 베이퍼플라이 4, ASICS Metaspeed Sky Paris·Tokyo, 리복 나노 X5.
- **옵션·성별 입증 등급(`optionTier`)**: 모델 하나에 등급을 하나 붙이던 방식을 옵션·성별별 등급(`official` / `retailer` / `past_record` / `unconfirmed`)으로 나눴어요. 예: 젤 님버스 28은 `2E` 남성 `retailer`·`4E` 남성 `official`, 레볼루션 시리즈 8은 여성 `official`·남성 `retailer`, 본디 9는 모두 `past_record`. 추천 판단(`fitsFoot`)과 표시(`wideSourceTier`)가 모두 이 등급을 먼저 봐요.
- **옵션·성별별 근거 레코드(`optionEvidence`)**: 옵션 → 성별 → `{ url, label, sku, checkedAt, linkStatus, tier, note, reference }`를 같은 레코드에 묶었어요. 링크 이름과 실제 이동 대상이 어긋나지 않게, 직접 입증 링크가 없는 옵션은 `url: null`로 두고 **`참고 근거 원문 미확인`**으로 표시해요. 다른 옵션·성별 링크는 `reference`에 정확한 이름으로만 붙여요 — 레볼루션 시리즈 8 남성 와이드는 `다른 옵션 참고: 여성 와이드 공식몰`, 젤 님버스 28 남성 2E는 `다른 옵션 참고: 남성 4E 공식몰`, 페가수스 41 남성 와이드는 `다른 옵션 참고: 엑스트라 와이드 가이드`예요. 교차표 행·모델 상세 패널·정적 28모델 페이지·매장 말하기 카드가 모두 같은 `resolveOptionEvidence()` / `evidenceViewOf()` 레코드를 읽어요.
- **과거 기록·링크 접근 상태·실제 재고 분리**: 링크 접근 불가(`past_record`·`closed`·`timeout`·`blocked`) 레코드는 확인 범위 안을 재고 보장처럼 말하지 않아요. 퓨어셀 레벨 v4 2E 270mm는 **`과거 기록상 270mm 포함(실제 재고 미확인)`**과 별도 줄 `현재 링크 상태: 응답 시간 초과`로, 본디 9는 `과거 기록상 확인(실제 재고 미확인)`과 별도 줄 `현재 링크 상태: 스토어 운영 종료 안내`로 나눠 보여 줘요.
- **단일 집계**: `scripts/lib/page-meta.mjs`의 `evidenceCountsForGrade()`가 성별·등급 기준 5버킷을 세고, 앱·정적 36페이지 + 첫 화면 메타·JSON-LD·README 수치가 모두 이 함수 결과를 써요. **남성 270mm/2E** 필터 기준 5버킷 합은 28(제조사 공식 5 + 판매처 참고 7 + 과거 확인 1 + 확인 못 함 10 + 없음 5), **남성 270mm/4E** 기준은 제조사 공식 3 + 판매처 참고 1 + 과거 확인 1 + 확인 못 함 10 + 없음 5 + 4E 옵션 없음 8 = 28이에요.
- **근거 링크 상태·입증 범위(2026-12-27 링크 전수 점검)**: 링크 28개의 응답 상태를 `linkStatus`에 적었어요 — 정상 응답 24개, 스토어 운영 종료 안내 1개(호카 본디 9), 접근 차단(403) 2개(아디다스 아디오스 프로 4·아디제로 EVO SL), 응답 시간 초과 1개(뉴발란스 퓨어셀 레벨 v4 KREAM 416390). `evidenceScope`에는 링크가 직접 입증하는 범위를 따로 적었어요 — 예: 젤 님버스 28 `남성 4E만 직접 입증(2E는 판매처 기준)`, 레볼루션 8 `여성 와이드만`, 클리프턴 `남성 11 와이드만`, 페가수스 41 `가이드는 일반·엑스트라 와이드만 명시(와이드는 판매처 매물 기준)`, 1080 v15 `남성 2E·4E 공식 페이지 직접 확인(여성은 D만)`. 레벨 v4 확인 메모에는 KREAM 416390의 품번 `MFCXCN4`를 적었어요. 표시는 `현재 링크 상태: …`·`링크 입증 범위: …` 한 줄로 붙어요.
- **옵션별 사이즈 범위(`optionRanges`)**: 모델 공통 범위와 옵션별 범위가 다른 모델은 옵션별 `minMm`/`maxMm`을 따로 적었어요(뉴발란스 1080 v15 `2E` 250~300·`4E` 255~300, 아식스 젤 님버스 28 `2E` 250~290·`4E` 250~295, ASICS 노바블라스트 6 `2E` 250~290, adidas Supernova Rise 3 `와이드` 245~280, 뉴발란스 퓨어셀 레벨 v4 `2E` 250~300). 그래서 남성 250/118(4E)에서는 1080 v15가 범위 밖으로 빠지고 255/118(4E)에서는 범위 안에 들어요.

---

## 3. 쓰는 방법

1. **첫 화면** — `내 발 재기 시작` 또는 `데모 사진으로 바로 해보기` 버튼으로 바로 시작해요. 아래 `AI 추천에 빠진 것` 카드에서 78% vs 14%, 근거 등급 5·7·1·10·5를 먼저 볼 수 있어요.
2. **01 발 재기** — 평평한 바닥에 발과 신용카드를 나란히 두고 위에서 찍어요(또는 "데모 사진으로 해보기"). 사진 위 점 8개(카드 네 모서리 A–D, 발점 4개)를 맞추면 발 길이·발볼·±오차·발볼 등급이 나와요. 카메라 권한이 없으면 **줄자로 잰 값 직접 입력**.
3. **02 내 발에 맞는 신발** — 측정하면 `발볼 넓은 버전(2E)이 나오는 신발` 필터가 자동으로 켜져요(버튼 문구는 남성 넓음 `2E`, 아주 넓음 `4E`, 여성은 `여성 ... D`·`2E`). 남성 2E·넓음 기준이면 전체 28개 중 **13개**, 남성 4E·아주 넓음 기준이면 **5개**만 남아요. 모델마다 `GenRank.com 모델 페이지 ↗`와 `모델 전용 주소`, `찜` 버튼, 그리고 옵션·성별별 근거 레코드의 링크(실제 대상 이름, 직접 링크가 없으면 `참고 근거 원문 미확인` + `다른 옵션 참고: …`)(등급·품번·확인일 2026-12-26)와 `링크 입증 범위: …`·`현재 링크 상태: …`·`과거 기록상 확인(실제 재고 미확인)` 메모가 붙어요. 필터가 켜지면 그 등급(2E·4E)에 맞는 옵션의 입증 등급을 보여 줘요. 요청 사이즈가 확인 범위 밖이면 "확인 범위를 넘어 추천에서 뺀 모델"로 따로 모아요.
4. **03 구매 전 꼭 확인할 것** — 위 실측 수치와 인용 출처 요약.
5. **04 매장 말하기 카드** — 측정값·사이즈 후보·"말해 보세요" 문구·확인 질문 3~4개를 한 장에 담았어요. `카드 문구 복사`·`카드 이미지 저장 (PNG)`·`이 카드 저장하기`·`결과 링크 복사` 버튼이 있어요. `결과 링크 복사`는 발 재기 결과 화면에도 있고, 숫자(발 길이·발볼 mm)·성별·고른 모델 slug만 주소에 담아요(`?len=268&width=107&gender=m&model=…` — 사진·이름 없음). 그 주소를 열면 같은 측정값·등급·추천·매장 카드가 그대로 복원돼요.
6. **다시 오면 이어서** — 최근 측정 숫자(최대 5개), 찜한 모델, 저장한 매장 카드(최대 6장)를 이 기기 브라우저에만 저장해요. 지난 측정과 비교한 변화와, 새 주 측정이 나왔을 때 바뀐 모델을 알려 줘요(오래된 캐시·충돌·날짜 누락이면 새 주 알림과 추가·삭제 목록을 만들지 않아요). 예전 버전처럼 weekStart만 빠진 기록은 알림 없이 지금 측정 주를 기준선으로 조용히 맞추고, 측정 기록·찜·카드는 그대로 둬요.
7. **모델·질문·브랜드·발볼 등급 전용 주소** — 모델마다 `/widefit/model/<slug>/`, 질문마다 `/widefit/question/<slug>/`, 발볼 등급마다 `/widefit/width/2e/`·`/widefit/width/4e/`, 주요 브랜드마다 `/widefit/brand/<slug>/`(모델 2개 이상인 5곳: 호카·나이키·ASICS·아디다스·뉴발란스) 정적 페이지가 따로 열려요(새로고침·직접 접근 OK, 예전 `?model=<slug>`·`?question=<slug>` 주소도 호환). 각 페이지에 고유 `<title>`·`description`·`canonical`·`OG`·`Twitter`·`JSON-LD`·첫 HTML 요약(실제 모델 목록·GenRank.com 링크)이 들어가고, 없는 slug는 안내와 `전체 목록으로`를 보여 줘요. `sitemap.xml`에 정적 주소 44개(첫 화면 + 발볼 등급 2 + 주요 브랜드 5 + 모델 28 + 질문 8)가 들어 있어요.
8. **브랜드별 발볼 사각지대 비교** — AI 6곳 중 2곳 이상이 언급한 모델 28개를 브랜드로 나눠, 모델 수와 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델 수·비율을 비교해요(모델 2개 이상 5곳만 비교, 1개뿐인 3곳은 따로 적음). 줄을 누르면 `내 발에 맞는 신발` 목록이 그 브랜드만 남고, `전체 브랜드 보기`로 돌아와요. 표본 28개 안에서만 집계하고 남성 2E 기준이라고 적어요.

### 로컬 실행

```bash
npm ci
npm run dev          # http://127.0.0.1:5173
npm test             # Vitest 28 files / 371 tests
npm run build        # prebuild(메타·sitemap) → tsc --noEmit → vite build → postbuild(정적 페이지 43개: 모델 28·질문 8·발볼 2·브랜드 5 + 404.html) → dist/
npm run preview      # http://127.0.0.1:4173/widefit/ (dist 미리보기)
npm run refresh:weekly  # GENRANK_API_KEY=<키> 필요 — 최신 주 확인 후 새 주일 때만 스냅샷 교체
npm run screenshots  # 헤드리스 Chromium 390×844 · 1440×900 캡처 + 검증 (Playwright Python 필요)
npm run og           # public/og-image.png (1200×630) 다시 만들기
```

빌드는 `base: '/widefit/'` 루트 기준 자산 경로라 GitHub Pages 프로젝트 주소(`/widefit/`)의 하위 정적 페이지(`/widefit/model/<slug>/` 등)에서도 자산·`snapshot-meta.json` 조회가 깨지지 않아요. `.github/workflows/deploy-pages.yml`이 있어 `main`에 푸시하면 `npm test` → `npm run build` → GitHub Pages 배포가 자동으로 돌아요.

### 데이터 다시 수집 (선택)

```bash
npm run snapshot:from-raw          # 저장된 raw에서 스냅샷만 재생성 (API 호출 없음)
GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs --probe   # /runs 1회 — 최신 주·한도 확인
GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs           # 전체 수집: 질문 8개 → 약 12회 요청
cp data/genrank-<week>.snapshot.json src/data/snapshot.json && npm run build
```

---

## 4. 핵심 1 — 신용카드 보정 발 측정 엔진

### 계산 방식 (`src/lib/measure.ts`, `src/lib/homography.ts`)

1. 사진(최대 변 1400px로 축소, 브라우저 메모리 안에서만) 위에 **카드 네 모서리 A→B→C→D**(시계 방향)와 **발점 4개**(발끝·뒤꿈치·발볼 안쪽·발볼 바깥쪽)를 손으로 맞춰요.
2. 카드가 가로인지 세로인지 이미지 변 길이로 자동 판별해요(ID-1 카드 85.60 × 53.98 mm).
3. 카드 네 모서리의 픽셀 좌표를 실제 크기 직사각형(mm)으로 옮기는 **4점 호모그래피**를 가우스 소거로 풀고, 발점 4개를 mm 평면으로 되돌려요.
   - `u = (a x + b y + c)/(g x + h y + 1)`, `v = (d x + e y + f)/(g x + h y + 1)` — 8원 연립방정식
   - 사영 변환은 평면의 계량을 보존하므로, 복원한 mm 평면에서 두 점 사이 유클리드 거리가 실제 길이(mm)예요.
4. 발 길이 = 뒤꿈치↔발끝 거리, 발볼 = 발볼 안쪽↔바깥쪽 거리, 비율 = 발볼/길이 × 100.
5. **±오차 추정**: 카드 모서리(0.5px)·발점(1px)을 각각 흔들었을 때 길이·발볼이 얼마나 움직이는지(16회 재계산) 제곱합의 제곱근 + 계통오차 1mm. 데모(268/107mm)에서는 `±6mm(길이) ±5mm(발볼)`로 표시해요.
6. **수동 미세 보정**: 길이 ±15mm, 발볼 ±10mm(0.5mm 단위).
7. **수동 입력 폴백**: 줄자로 잰 값(mm)을 직접 넣어 계산해요.
8. 평소 범위(길이 180~330mm, 발볼 65~140mm, 발볼<길이)를 벗어나면 경고만 보여 주고 등급·추천·매장 카드 만들기를 보류해요. 잘못된 입력(150/150·1/150·340/150, 270/0)은 직전 결과를 지우고 안내만 남겨요.

### 정확도 한계 (정직 표기)

- **합성 테스트**는 정확한 좌표 기준 오차 < 0.01mm(요구 ±1mm 이내), 픽셀 반올림(±0.5px) 잡음에서 평평한 구도 ≤ 0.3mm·크게 기운 구도 ≤ 2.4mm — 모두 모듈이 스스로 보고한 ±불확실성 안에 들어옴을 테스트로 검증했어요.
- 실제 촬영 사진 오차(각도·조명·카드와 발 높이차)는 별도 실사용자 검증 전이며 ±5~6mm 참고값으로 봐요. 화면에는 작은 참고 줄 하나로만 적어요.
- 발볼 등급(2E·4E)은 뉴발란스 공개 폭 차트 정리본 기준이고, 브랜드마다 폭 표기·실제 치수가 달라요.

### 프라이버시 — 사진은 기기 안에서만, 숫자만 이 기기에

- **사진은 브라우저 메모리에서만 처리**하고 서버로 전송·저장하지 않아요(네트워크 호출 없음).
- **측정 숫자·찜한 모델·저장한 매장 카드만** `localStorage`(`hanchisu.v1`)에 남아요. 화면 문구: `사진은 서버로 보내거나 기기에 저장하지 않아요. 측정 숫자·찜한 모델만 이 기기 브라우저에 저장돼요.`
- 정적 사이트라 서버가 없어요. 수집은 빌드 스크립트가 API 키를 환경변수로 받아 한 번 돌리는 구조이고, 브라우저에서는 GenRank API를 직접 호출하지 않아요(키 비노출).

---

## 5. 핵심 2 — GenRank API v2 수집 파이프라인

### 사용한 API 경로 (전부 GET + `language=ko`)

| 단계 | 경로 | 용도 |
|---|---|---|
| 1 | `/runs?language=ko&weeks=4` | 최신 `completed` 주 확인 |
| 2 | `/categories/products-sports-running/questions?limit=200` | 카테고리 질문 7개(러닝화 6개·러닝 벨트 1개) |
| 3 | `/categories?q=신발&limit=50` → `/categories/{key}/questions?limit=200` | 발볼 질문 찾기 (`fashion-shoes-best-wide-feet`) |
| 4 | `/questions/{slug}/results?week=2026-12-20` ×8 | 답 원문·엔티티·인용·4주 셀 |

### 실제 호출 기록 (2026-12-25 KST)

| 항목 | 결과 |
|---|---|
| 키 | 환경변수 `GENRANK_API_KEY`로만 주입(값은 출력·파일·로그 0건) |
| 한도 헤더(프로브) | `X-RateLimit-Limit=30` · `X-Quota-Limit=1000` · `X-Quota-Month=10000` → 30/분 · 1,000/일 · 10,000/월 |
| 최신 완료 주 | **2026-12-20 (2026년 12월 20일 주)** — status `completed`, 질문 2938/2938 |
| 총 요청 수 | **13회** (프로브 1 + 수집 12) → 남은 일 쿼터 987 / 월 9,987 |

- **재시도·레이트리밋 가드** (`scripts/lib/rate-limit.mjs`, `genrank-client.mjs`): KST 일요일 10/분·100/일, 평일 30/분·1,000/일 가정(서버 헤더 우선), 60초 슬라이딩 창, 429 `RATE_LIMITED`·5xx 지수 백오프 재시도(최대 4회), `QUOTA_EXCEEDED`는 즉시 중단, 키는 오류 메시지에도 남기지 않아요(테스트로 검증).
- **저장물**: `src/data/snapshot.json`(화면용, 키 없음) · `data/genrank-2026-12-20.snapshot.json`(사본) · `data/genrank-2026-12-20.raw.json`(원문, 1.1MB, `.gitignore`·저장소에 없음).
- 스냅샷 meta에 `source: "GenRank.com"`, 주·방법론·수집시각을 기록해요. 화면 데이터 영역마다 `출처: GenRank.com · 2026년 12월 20일 주 측정`과 GenRank 원문 링크(질문·브랜드·모델)를 붙였어요.
- **GenRank 데이터 이용**: API 키는 저장소·화면에 넣지 않았고, 지수 전체를 재배포하지 않아요. 표시 범위는 질문 8개·모델 28개·인용 요약이며 `출처: GenRank.com`을 화면과 README에 표기해요. AI 추천을 품질·판매 순위처럼 표현하지 않아요.

---

## 6. 핵심 3 — 화면과 디자인

순서: **01 발 재기 → 02 내 발에 맞는 신발 → 03 구매 전 꼭 확인할 것 → 04 매장 말하기 카드 → AI 추천에 빠진 것 → 비교 카드(AI 6곳 비교 | 브랜드별 비교 전환 탭) → 다시 오면 이어서**. 첫 화면 바로 아래에서 발 재기와 데모 체험을 먼저 하고, 데이터 카드는 그 아래 근거로 둬요. 모바일 390×844 첫 방문 전체 길이는 **8,392px(9.9화면)** — 이전 13,440px(15.9화면)에서 약 5.6화면 줄였어요(탭 통합 · 교차표 상위 4개 + `더 보기` · 셈 기준·출처 접기 · 첫 방문 다시 오기 한 줄).

- **디자인**: 화이트·쿨그레이·차콜 + 코발트(`#2563EB`) 한 점. 배경 `#F8F9FB`, 카드 `#FFFFFF`, 본문 `#111318`, 보조 `#5E6673`, 선 `#E5E7EB`. Pretendard 가변 폰트 자체 호스팅. 그라데이션 0 · 유리 효과 0 · 이모지 0. WCAG 2.1 AA 명도 대비 320·390px 전수 확인 미달 0건, 탭 대상 44px 이상.
- **첫 화면**: `신용카드로 발볼 재고, 발볼 넓은 사이즈 있는 신발만 골라 줘요` + `매장에서 볼 모델과 확인 질문은 이 카드 한 장만 보여 주세요.` 두 문장, `내 발 재기 시작`·`데모 사진으로 바로 해보기` 버튼, 01~04 바로가기, `지난 측정·찜한 모델 다시 보기` 링크.
- **AI 추천에 빠진 것(`06-insight.png`)**: 답변 36편 중 발볼 언급 28/36(78%) vs 2E·4E 표기 5/36(14%) 막대 2개, 추천 28개 = 제조사 공식 5 · 판매처 참고 7 · 과거 확인 1 · 확인 못 함 10 · 없음 5 누적 막대. 제목 바로 아래에 `2E = 넓음 · 4E = 아주 넓음 — 신발 회사 발볼 폭 표기예요.` 한 줄 풀이를 붙여요(03 안내 문단의 2E·4E 첫 등장에도 같은 풀이). 두 숫자(`발볼·넓은 사이즈를 말한 답`, `그중 2E·4E 폭 표기까지 말한 답`)를 누르면 그 숫자를 만든 실제 답변 목록(28편· 5편)이 근거 드로어로 열려요. 출처 `GenRank.com`은 러닝화 카테고리로 바로 가는 링크예요.
- **비교 카드 — `AI 6곳 비교` | `브랜드별 비교` 전환 탭**: AI 성적표와 브랜드별 비교를 한 카드의 탭 2개로 묶어 한 번에 한 패널만 보여요(기본 `AI 6곳 비교`, 탭 버튼은 `role=tab`·방향키 이동, 두 패널 ID `#ai-report-root`·`#brand-report-root`는 그대로). 두 패널의 `출처: GenRank.com`은 실제 GenRank.com 러닝화 카테고리 클릭 링크예요.
- **AI 6곳 발볼 넓은 신발 추천 성적표(`11-ai-report.png`)**: AI 6곳 중 2곳 이상이 언급한 모델 28개 안에서, 각 AI가 부른 모델 중 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델(제조사 공식·판매처 참고·과거 확인)의 개수와 비율을 막대로 비교해요. 스냅샷에서 계산한 실제 값만 써요 — Naver AI Briefing 7/14개(50%) · Google AI Overviews 7/15개(47%) · Naver AI Tab 5/11개(45%) · Claude Haiku 5.5 8/19개(42%) · GPT-6 Luna 5/13개(38%) · Gemini 3.5 Flash-Lite 4/13개(31%), 한 줄 인사이트 `이 28개 모델 안에서, 언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI는 Naver AI Briefing(14개 중 7개, 50%)이고, 비율이 가장 낮은 AI는 Gemini 3.5 Flash-Lite(13개 중 4개, 31%)예요. (확인된 모델 개수는 Claude Haiku 5.5가 8개로 가장 많아요.)` 각 줄을 누르면 그 AI의 러닝화 답변 6편이 근거 드로어로 열려요.
- **답변 근거 드로어(`12-evidence-drawer.png`)**: 인사이트의 28편·5편과 AI 성적표의 각 숫자를 누르면 `<dialog>` 하단 드로어가 열려, 스냅샷 `answers`(러닝화 답변 36편 각각의 AI·질문·발볼 언급·2E·4E 표기·언급 모델·원문 발췌)를 보여 줘요. 항목마다 AI 이름·질문과 `GenRank.com 질문 페이지 ↗`·`이 질문 전용 주소`·원문 발췌·언급 모델(근거 등급과 `GenRank.com` 모델 링크·`앱에서 보기`)이 붙어요. 발췌는 지어낸 요약이 아니라 `response_text`에서 2E·4E → 발볼·넓은 사이즈 → 첫 문장 순으로 고른 원문 일부이고, 줄인 부분은 말줄임표로 표시해요.
- **브랜드별 발볼 사각지대 비교(브랜드별 비교 탭)**: AI 6곳 중 2곳 이상이 언급한 모델 28개를 브랜드로 나눠 모델 수와 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델 수·비율을 막대로 비교해요 — 호카 3/3개(100%) · 나이키 4/8개(50%) · ASICS 3/6개(50%) · 뉴발란스 2/4개(50%) · 아디다스 1/4개(25%), 1개뿐인 브랜드 3곳(리복·온·노스랜드)은 비교에서 빼요. 한 줄 인사이트 `이 28개 모델 안에서, 모델이 2개 이상인 브랜드 5곳 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 비율이 가장 높은 브랜드는 호카(3개 중 3개, 100%)이고, 가장 낮은 브랜드는 아디다스(4개 중 1개, 25%)예요. 나머지 나이키·ASICS·뉴발란스도 50%예요.` 줄을 누르면 `내 발에 맞는 신발` 목록이 그 브랜드만 남고, **적용된 브랜드 필터 칩으로 화면을 맞춰 이동**해요. `브랜드 전용 주소: …` 링크로 `/widefit/brand/<slug>/`에 가요.
- **측정 주 배지**: 인사이트 카드·AI 성적표·교차표 상단·매장 카드의 본문 바로 옆에 `2026-52주 (2026-12-20 기준)`을 선명한 배지로 붙여요(`weekBadgeText` 한 곳에서 만들어요).
- **매장 카드 PNG 저장**: `카드 이미지 저장 (PNG)` 버튼을 누르면 외부 라이브러리 없이 Canvas 2D로 `한치수-매장카드-2026-52주.png`(1440×1398, 2배 해상도)를 그려 내려받아요. 화면 카드와 같은 측정값·말해 보세요 문장·확인 질문·근거 한 줄·발볼 표기·`출처: GenRank.com · 2026-52주 (2026-12-20 기준)`에 더해, 측정값 아래 강조 상자에 개인화 한 줄 **`AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개`** 를 넣어요(발 재기 결과와 같은 필터 기준 · 여성 와이드는 추천 보류 · 보통·좁음은 전체 안내). 결과는 `docs/screenshots/card-export.png`.
- **꼬리말 데이터 연결 상태 줄**: 화면 맨 아래에 `정상 연결 · 2026-52주 · 오프라인/지연 시 자동 안내`를 항상 보여 주고, 첫 확인 전에는 `연결 확인 중 · …`, 지연·오프라인·확인 필요 상태면 그 자리에서 `응답 지연 확인 중 · …`·`오프라인 · … · 연결되면 자동으로 다시 확인해요`·`연결 확인 필요 · …`으로 바뀌어요(`connectionLineText`). 오프라인이 되면 진행 중인 확인 요청을 취소하고, 늦게 도착한 이전 응답이 상태를 되돌리지 않아요.
- **다시 오면 이어서(`07-revisit.png`)**: 첫 방문에 저장한 기록이 하나도 없으면 빈 카드 4장 대신 한 줄 안내로 접어요. 측정 주 배지(`2026-12-20 (2026-52주)`), 최근 측정 5개(각 `이 값 다시 보기`), 지난 측정 대비 변화 문장, 찜한 모델, 저장한 매장 카드, `이 기기의 저장 기록 지우기`. 새 주가 나오면 "새 주 측정이 나왔어요"와 새로 들어온·빠진 모델을 보여 줘요.
- **상태 안내**: 열릴 때 `snapshot-meta.json`을 확인해요. 응답이 느리면 "응답이 조금 느려요…", 6초 넘게 없으면 "확인하지 못했어요(응답 없음)" + `다시 확인`, 연결 오류·오프라인·화면 오류에도 기준일(`2026-12-20 (2026-52주)`)과 `다시 확인`/`새로고침` 버튼을 띄워요.
- **모델·질문 전용 주소**: `/widefit/model/<entitySlug>/`는 모델 패널(이름·브랜드·AI 언급 수·발볼 넓은 사이즈와 출처 등급·확인일·근거 링크·링크 입증 범위·링크 상태·메모·`GenRank.com 모델 페이지 ↗`·`이 모델 주소 복사`·`매장 말하기 카드에 담기`)과 강조 행을 보여 줘요. `/widefit/question/<slug>/`는 질문 요약과 그 질문 답변에 나온 모델만 보여 줘요. 정적 페이지마다 고유 `<title>`·`meta description`·`canonical`·`OG`·`Twitter`·`JSON-LD`·첫 HTML 요약이 있고, 예전 `?model=`·`?question=` 주소도 그대로 읽어요.
- **근거 링크**: 옵션·성별별 근거 레코드(`optionEvidence`)의 `url`·`label`·`sku`·`checkedAt`·`linkStatus`·`tier`·`note`를 교차표 행·모델 상세·정적 모델 페이지·매장 카드가 같은 `resolveOptionEvidence()`로 읽어요. 링크 이름은 실제 이동 대상 이름(예: `남성 2E 공식몰`) 또는 `참고 근거 원문 미확인`이고, 다른 옵션·성별 링크는 `다른 옵션 참고: 여성 와이드 공식몰`처럼 구분해요. 남성·넓음 기준 제조사 공식 5개 / 판매처 참고 7개 / 과거 확인 1개 / 확인 못 함 10개 / 없음 5개를 나누고, 확인 못 함은 검증 근거가 아니라 참고 링크로 표시해요. 링크가 직접 입증하는 범위(`evidenceScope`)와 링크 응답 상태(`linkStatus`: 스토어 운영 종료 안내·접근 차단(403)·응답 시간 초과)를 `링크 입증 범위: …`·`현재 링크 상태: …` 줄로 따로 적고, 과거 기록·접근 불가 레코드는 `과거 기록상 확인(실제 재고 미확인)` 줄을 따로 붙여요. GenRank 모델·질문 링크는 현재 공개 페이지이고 `당시 스냅샷 기준 · 고정 원문 링크 미확보`를 함께 적어요.
- **GenRank.com 연결**: 모델 행마다 `GenRank.com 모델 페이지 ↗`, 질문 목록마다 `GenRank.com 질문 페이지 ↗`와 `이 질문 전용 주소`, 꼬리말에 질문 8개·카테고리 2개 직행 링크(첫 HTML에 그대로 있음).
- **검색·공유**: `index.html` 4곳(description·og:description·twitter:description·JSON-LD)이 스냅샷에서 계산한 같은 문장(`러닝화 28개 중 발볼 넓은 사이즈 옵션이 있는 13개 모델(제조사 공식 5개·판매처 참고 7개·과거 확인 1개, 이 중 2E 5개·4E 2개 중복 포함)`)을 써요. prebuild(`scripts/write-seo-files.mjs`의 `syncIndexHtmlMeta`)가 이 4곳과 JSON-LD Dataset 이름·featureList 모델 수를 스냅샷 수치로 매번 맞춰서 새 주에도 메타가 낡지 않아요. `og:image`(1200×630 `public/og-image.png`)·`twitter:card`·`JSON-LD(WebApplication)`; 모델·질문·발볼 등급·브랜드 정적 페이지마다 고유 canonical·OG·JSON-LD(ItemList 포함); `public/robots.txt`(전체 허용 + 사이트맵), `public/sitemap.xml`(정적 주소 44개).
- **결과 공유 링크**: `결과 링크 복사` 버튼(발 재기 결과 화면·매장 카드)이 `https://zmrdltl.github.io/widefit/?len=268&width=107&gender=m&model=나이키-페가수스42` 형태의 주소를 만들어요. `src/lib/share-link.ts`가 숫자(180~330mm·65~140mm·발볼 < 길이)와 성별(m·w), 안전한 모델 slug만 받아요. 숫자는 **소수 첫째 자리까지 보존**해서 `235/101.2mm`(2E·넓음)가 `101mm`로 반올림돼 `보통`으로 바뀌지 않아요. 주소를 열면 측정값·등급·추천·매장 카드를 **공유 조회 전용 모드**로 복원해요 — 수신자 개인 이력(`localStorage`)에 자동 저장하지 않고, 화면 안내도 `공유된 측정값으로 계산했어요.`로 적어요. 화면의 `이 결과 내 기록에 저장` 버튼을 눌렀을 때만 개인 이력에 저장돼요. 값이 빠졌거나 범위 밖·이상하면 아무것도 복원하지 않아요. 사진·이름은 링크에 넣지 않아요.
- **정적 랜딩 페이지**: `/widefit/width/2e/`(남성 2E 기준 확인 13개)·`/widefit/width/4e/`(남성 4E 기준 확인 5개)·`/widefit/brand/<slug>/`(모델 2개 이상 주요 브랜드 5곳)가 첫 HTML에 실제 모델 목록(옵션·근거 등급·모델 전용 주소·GenRank.com 링크)을 담아요. 브랜드·발볼 등급 페이지를 열면 `내 발에 맞는 신발` 목록도 그 브랜드/등급 기준으로 맞춰 보여 줘요. 영문 브랜드 예상 주소 `/widefit/brand/nike/`·`/widefit/brand/hoka/`·`/widefit/brand/new-balance/`·`/widefit/brand/adidas/`는 한글 브랜드 페이지로 보내는 안내 리다이렉트 HTML(`noindex`, `canonical`은 대표 한글 주소, sitemap에는 대표 주소만)이에요.
- **매장 말하기 카드**: 측정값, 사이즈 후보, 말해 보세요 문구, 대안 모델, 확인 질문 3~4개. 등급 경계 사진 추정값이면 작은 회색 한 줄. `카드 문구 복사`·`카드 이미지 저장 (PNG)`·`이 카드 저장하기`·`결과 링크 복사`.
- **04 카드 자간 수정**: Pretendard 가변 글꼴(굵기 780 이상)에서 앞에 따옴표가 오면 글꼴 `kern` 기능이 `A`–`S`를 벌려 `"A SICS`처럼 보이던 문제를, `.talk-say`에 `font-feature-settings: 'kern' 0`을 적용해 고쳤어요.
- **브랜드 맞춤 이동**: 모델 목록은 처음에 상위 4개만 보여 주고 `나머지 N개 모델 더 보기`로 펼쳐요. 첫 화면 `데모 사진으로 바로 해보기`는 발 재기 결과(readout)로, 브랜드 비교 줄 클릭은 `내 발에 맞는 신발`의 적용된 브랜드 필터 칩으로 화면을 맞춰 이동해요(웹폰트 로드 뒤 레이아웃을 잡고 즉시 스크롤).
- **03 구매 전 꼭 확인할 것**: 수치 6개의 셈 기준 문단은 목록 아래 `6개 수치를 어떻게 셌나 — 셈 기준 보기` 접힘 블록에 모아 모바일 길이를 줄였어요.
- **꼬리말 접기**: `GenRank.com 원문 페이지` 10개 링크와 `참고 출처 목록`은 `<details>`로 접혀 있어요(첫 HTML에 링크는 그대로 있음).
- **문체**: 화면 문구는 해요체. 03번 실측 문장(`snapshot.json`)은 데이터라 원문 그대로예요.
- **폴백·빌드**: 정적 빌드 `dist/` (index.html + JS 126KB/gzip 37KB + CSS 29KB/gzip 5.9KB + 폰트 + og-image). `mode: MOCK` 스냅샷이면 `[샘플 데이터 — API 프로브 대기]` 배지.

### 대표 스크린샷 (`docs/screenshots/`)

데스크톱 1440×900 대표 컷: `docs/screenshots/desktop-01-first.png` · `desktop-02-insight.png` · `desktop-03-cross-table.png` · `desktop-04-store-card.png` · `desktop-05-revisit.png`.
모바일 대표 컷 경로: `docs/screenshots/06-insight.png` · `docs/screenshots/07-revisit.png` · `docs/screenshots/02-measure-demo.png` · `docs/screenshots/04-unspoken.png`.

| 파일 | 화면 |
|---|---|
| `01-first-screen.png` | 모바일 첫 화면 (390×844) |
| `02-measure-demo.png` | 데모 사진 측정 (268mm · 107mm) |
| `03-cross-table.png` | 필터 적용 교차표 (28개 중 13개) |
| `04-unspoken.png` · `04b-citations.png` | 구매 전 꼭 확인할 것 · 인용 출처 펼침 |
| `05-store-card.png` | 매장 말하기 카드 (복사됨 · 저장됨 · `ASICS` 자간 정상) |
| `06-insight.png` | AI 추천에 빠진 것 (78% vs 14% · 근거 등급 5·7·1·10·5 · 답변 보기 버튼 · 측정 주 배지) |
| `07-revisit.png` | 다시 오면 이어서 (최근 측정 · 찜한 모델 · 저장한 카드) |
| `08-model-page.png` | 모델 전용 주소 (`/model/아식스-노바블라스트5/`) |
| `09-question-page.png` | 질문 전용 주소 (`/question/sports-running-best-general/`) |
| `10-offline-notice.png` | 오프라인 안내 배너 |
| `11-ai-report.png` | AI 6곳 발볼 넓은 신발 추천 성적표 |
| `12-evidence-drawer.png` | 답변 근거 드로어 (AI·질문·원문 발췌·언급 모델·GenRank 링크) |
| `14-slow-notice.png` | 느린 응답 안내 배너 |
| `card-export.png` | 매장 말하기 카드 PNG 파일 (1440×1398 · 개인화 한 줄 포함) |
| `desktop-01-first.png` | 데스크톱 첫 화면 (1440×900) |
| `desktop-02-insight.png` | 데스크톱 인사이트 2단 |
| `desktop-03-cross-table.png` | 데스크톱 교차표 |
| `desktop-04-store-card.png` | 데스크톱 매장 말하기 카드 |
| `desktop-05-revisit.png` | 데스크톱 다시 오면 이어서 |

### 헤드리스 검증 결과 (`screenshots/report.json`, 로컬)

| 항목 | 결과 |
|---|---|
| 콘솔 오류 / 페이지 오류 / 실패 요청 | **0 / 0 / 0** |
| 가로 넘침 (320·360·390·768·1024·1440px) | **0건** (scrollWidth = innerWidth) |
| 모바일 390×844 첫 방문 전체 길이 | **8,392px = 9.9화면** (이전 13,440px = 15.92화면) |
| 폰트 | Pretendard 로드 확인 |
| 데모 측정 | 268mm · 107mm · `2E · 넓음` · `발 길이 ±6mm · 발볼 ±5mm` |
| 데모 착지 | `데모 사진으로 바로 해보기` → 발 재기 결과 readout top 12px (뷰포트 안) |
| 자동 필터 | 전체 28개 → **13개**, 첫 행 아식스 노바블라스트5 |
| 비교 탭 | 기본 `AI 6곳 비교`, `브랜드별 비교` 클릭 → AI 패널 hidden · 브랜드 패널 표시, 방향키 이동 |
| 브랜드 줄 클릭 착지 | 호카 줄 클릭 → 필터 칩 `브랜드: 호카만 보는 중 · 전체 28개 중 3개` top 406px (뷰포트 안) · 포커스 |
| 2E·4E 한 줄 풀이 | 03 안내 문단과 인사이트 제목 아래 2곳 · `2E = 넓음 · 4E = 아주 넓음` |
| 공유 링크 235/101.2 | `?len=235&width=101.2&gender=m` → `2E · 넓음` 보존 (대조: `width=101`은 `D · 보통`) |
| 공유 링크 열람 | 자동 저장 0건(localStorage 없음) · 안내 `공유된 측정값으로 계산했어요.` · `이 결과 내 기록에 저장` 클릭 시에만 기록 1건 저장 |
| 영문 브랜드 별칭 | `/brand/nike/`·`hoka`·`new-balance`·`adidas` → 200 안내 리다이렉트(noindex) → 한글 `/brand/…/` 도착 |
| 매장 카드 기본 선택 | 확인 범위 안 우선으로 `ASICS Novablast 6` |
| 매장 카드 복사·저장 | 버튼 `복사됨`·`저장됨`, 클립보드에 plainText 복사 확인 |
| 이 기기 저장 | 측정 1 · 찜 1 · 카드 1 → 새로고침 뒤에도 유지 |
| 모델·질문 전용 주소 | `/model/<slug>/` 정적 페이지 직행·새로고침, `/question/<slug>/` 질문 패널 + 그 질문 모델만, 예전 `?model=`·`?question=` 호환 |
| 오프라인 안내 | 배너 표시 + 기준일 + `다시 확인`, 꼬리말 `오프라인 · 2026-52주 · 연결되면 자동으로 다시 확인해요` |
| AI 성적표 | 6줄 · 맨 위 `Naver AI Briefing 7/14개 · 50%` · 꼴찌 `Gemini 3.5 Flash-Lite 4/13개 · 31%` · 실제 스냅샷 계산값 |
| 답변 근거 드로어 | AI 줄 클릭 → 답변 6편, 인사이트 28편 클릭 → 28편, 5편 클릭 → 5편 · 닫기 동작 · 발췌 문장 사이 공백 정상 |
| 매장 카드 PNG | `한치수-매장카드-2026-52주.png` 217,628B · 1440×1398 PNG 다운로드 · `AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개` |
| 측정 주 배지 | 인사이트 2 · AI 성적표 1 · 교차표 1 · 매장 카드 1 = `2026-52주 (2026-12-20 기준)` |
| 04 카드 `ASICS` 자간 | `font-feature-settings: "kern" 0` 적용 확인 |

---

## 7. 프로젝트 구조

```
widefit/
├── index.html                     정적 뼈대(히어로·섹션·meta·JSON-LD·GenRank 직행 링크)
├── package.json / vite.config.ts / tsconfig.json
├── .github/workflows/deploy-pages.yml   GitHub Pages 배포(npm ci → test → build → deploy)
├── .github/workflows/weekly-genrank-refresh.yml   주간 자동 갱신(월 09:00 KST cron + workflow_dispatch)
├── public/
│   ├── favicon.svg
│   ├── og-image.png               1200×630 공유 그림 (scripts/make-og-image.py)
│   ├── robots.txt · sitemap.xml   44개 주소 (scripts/write-seo-files.mjs)
│   └── snapshot-meta.json         측정 주 비교용 (scripts/write-seo-files.mjs)
├── docs/screenshots/              README용 대표 스크린샷 (모바일 11 · 데스크톱 5)
├── src/
│   ├── main.ts                    상태 연결·주소(?model=/?question=)·저장 기록·상태 배너
│   ├── style.css                  디자인 시스템 + 새 섹션 스타일
│   ├── assets/fonts/PretendardVariable.woff2
│   ├── lib/
│   │   ├── homography.ts          4점 사영 변환(8×8 가우스 소거)
│   │   ├── measure.ts             카드 보정 발 측정, ±오차 추정, 미세 보정, 수동 입력
│   │   ├── grade.ts               발볼 등급(뉴발란스 폭 차트 보간) · 신발 사이즈 후보
│   │   ├── demo-scene.ts          "데모 사진" 합성 — 정답 268mm · 107mm
│   │   ├── recommend.ts           발볼 넓은 사이즈 해석 · 필터 · 정렬 · 요약 문구
│   │   ├── store-card.ts          매장 말하기 카드 문구(화면·복사 공용)
│   │   ├── storage.ts             이 기기 저장(localStorage) · 지난 측정 비교 · 새 주 비교
│   │   ├── share-link.ts          결과 공유 링크(?len=&width=&gender=&model=) 생성·검증 (소수 첫째 자리 보존 · 공유 조회 전용 모드)
│   │   └── url-state.ts           모델·질문·브랜드·발볼 등급 전용 주소 해석·생성
│   ├── ui/
│   │   ├── insight.ts             AI 추천에 빠진 것 (78% vs 14% · 근거 등급 5·7·1·10·5)
│   │   ├── brand-report.ts        브랜드별 발볼 사각지대 비교 (모델 수 vs 남성 2E 확인 수·비율)
│   │   ├── compare-tabs.ts        `AI 6곳 비교` | `브랜드별 비교` 전환 탭
│   │   ├── gloss.ts               2E·4E 한 줄 풀이 상수/요소
│   │   ├── revisit.ts             다시 오면 이어서 (측정·찜·카드·새 주 · 첫 방문 한 줄 압축)
│   │   ├── status.ts              느린 응답·오프라인·최신 주 확인·화면 오류 배너
│   │   ├── measure-view.ts        촬영·앨범·데모 사진으로 시작해 핸들 8개 조정
│   │   ├── cross-table.ts         모델 목록·필터·찜·모델 전용 주소·질문 목록
│   │   ├── unspoken.ts            "구매 전 꼭 확인할 것" 수치 + 인용 출처
│   │   ├── store-card-view.ts     매장 말하기 카드 + 복사·저장 버튼
│   │   └── dom.ts
│   └── data/
│       ├── snapshot.json          ★ 활성 스냅샷(LIVE, 실측, 키 없음)
│       ├── snapshot.mock.json     샘플 픽스처(MOCK)
│       ├── snapshot.ts / types.ts / *.test.ts
├── scripts/
│   ├── fetch-genrank.mjs          수집 CLI(--probe / 전체 / --from-raw)
│   ├── weekly-refresh.mjs         주간 자동 갱신 — 새 주일 때만 스냅샷 교체
│   ├── write-seo-files.mjs        robots.txt · sitemap.xml · snapshot-meta.json 생성 + index.html 메타 동기화(syncIndexHtmlMeta)
│   ├── build-static-pages.mjs     모델·질문·발볼 등급·브랜드 정적 HTML + 영문 브랜드 별칭 안내 리다이렉트 생성
│   ├── make-og-image.py           og-image.png 생성 (Playwright)
│   ├── lib/genrank-client.mjs · rate-limit.mjs · adapt.mjs (+ 테스트)
│   └── screenshots.py             헤드리스 검증 + 모바일·데스크톱 캡처
├── tests/fetch-from-raw.test.mjs  CLI 회귀 테스트
└── data/
    ├── wide-options.json          발볼 넓은 사이즈 확인표(출처 등급·근거 URL·확인일)
    └── genrank-2026-12-20.snapshot.json
```

---

## 8. 테스트

```
Test Files  28 passed (28)
Tests       371 passed (371)
```

공개 CI에서는 raw 원문 파일이 없어 `tests/fetch-from-raw.test.mjs` 1건이 건너뛰어져 `370 passed + 1 skipped`예요. 고정 수치 회귀 48건은 2026-52주 기준선에서만 돌고(`skipIf`), 일반 불변조건·회귀 323건은 새 주 데이터(`2026-53주` 시뮬레이션 323 passed + 48 skipped)에서도 돌아요.

- `src/lib/storage.test.ts` — localStorage 읽기·쓰기·깨진 값 복구, 최근 5개 유지, 같은 측정 중복 방지, 지난 측정 비교, 찜 토글, 카드 저장·삭제, 새 주 변화 비교, 구버전 seen(`legacy_missing`) 기준선 복구 → 2027-01 → 2027-02 새 주 알림 회귀, 구버전 2027-02(weekStart 누락)에 2026-52·2027-01 역행 캐시가 와도 older로 보존하고 2027-03에서만 조용히 복구
- `src/lib/edition.test.ts` — edition·weekStart 분류(같음·이전·다음·연말연초·잘못된 날짜·충돌·구버전 누락 `legacy_missing`), 구버전 저장본 역순 3단계(2026-52 → 2027-01 → 2027-03에서만 legacy_missing)와 정상 순서 2026-51 → 2026-52 → 2027-01 → 2027-02
- `src/lib/url-state.test.ts` — `/model/`·`/question/`·`/brand/`·`/width/2e|4e/` 경로와 `?model=`·`?question=`·공유 query 해석·생성, 기록 갱신, 페이지 제목
- `src/lib/share-link.test.ts` — 결과 공유 링크 생성(숫자·성별·모델 slug만, 사진·이름 0건) · 소수 첫째 자리 보존(`235/101.2` 왕복에도 `2E · 넓음`, 대조 `101`은 `보통`) · 경계 부근 소수 발볼 왕복 등급 유지 · 범위 밖·빠진 값·이상한 값 방어(소수 둘째 자리 거부 포함) · 공유 조회 전용 모드(`shared` 자동 저장 금지 · `공유된 측정값으로 계산했어요.` · `이 결과 내 기록에 저장`)
- `src/lib/personal-fit.test.ts` — 매장 카드 PNG 개인화 한 줄(`AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개` · 4E 5개 · 보통은 전체 안내 · 여성 와이드는 추천 보류)
- `src/ui/compare-tabs.test.ts` — AI/브랜드 전환 탭 상태(한 번에 하나만 표시) · 2E·4E 한 줄 풀이 상수
- `src/ui/brand-report.test.ts` — 브랜드별 발볼 사각지대 집계(호카 3/3 · 나이키 4/8 · ASICS 3/6 · 뉴발란스 2/4 · 아디다스 1/4) · 확인 수 합 13 · 한 줄 인사이트 · 표본 28개 안·남성 2E 기준 · 샘플 폴백 ([일반] 새 주에서도 도는 불변조건 + [고정] 2026-52주 기준선 분리)
- `src/ui/insight.test.ts` — 78% vs 14%, 근거 등급 5·7·1·10·5(합 28)
- `src/ui/ai-report.test.ts` — AI 6곳 성적표 계산(분모·분자·비율·정렬·1위/꼴찌 통찰·aiIds 정합·샘플 폴백)
- `src/ui/evidence.test.ts` — 답변 36편 중 발볼 언급 28편·2E·4E 표기 5편, 발췌의 2E·4E 포함, AI별 답변 수 = 실제 답한 러닝화 질문 수, 모델 합집합 = 분모, GenRank 링크
- `src/lib/card-image.test.ts` — 카드 PNG 문구·레이아웃 폭·줄바꿈·그리기 호출·파일 이름 · 개인화 한 줄 강조 상자
- `src/ui/week-badge.test.ts` — 측정 주 배지 `2026-52주 (2026-12-20 기준)`
- `src/ui/revisit.test.ts` — 찜한 모델 한 줄 요약(옵션 있는 모델만 `발볼 넓은 사이즈 …`, 없는 모델은 `없음 (제조사 공식)`·`확인 못 함 (링크 차단 403)`) · `발볼 넓은 사이즈 발볼 넓은 사이즈` 0건
- `src/ui/status.test.ts` — 최신 주 안내 파일 해석(같음·새 주·잘못된 값) · 꼬리말 연결 상태 줄(확인 중·정상·지연·오프라인·확인 필요) · 본문 대기 중 offline 전환·다시 확인 뒤 역순 완료·navigator.onLine 재검사 회귀 4건 · 전체 본문까지 slow/deadline 유지 회귀 · 화면 오류(`error`·`unhandledrejection`)가 slow 뒤에 나도 진행 요청을 즉시 취소하고 deadline 뒤까지 새로고침 오류 배너를 유지하는 회귀 2건
- `src/data/seo.test.ts` — robots·sitemap·snapshot-meta·og-image(1200×630 PNG)·index.html 메타·JSON-LD·GenRank 직행 링크·정적 모델/질문/발볼 등급/브랜드 페이지 불변조건 · `syncIndexHtmlMeta` 새 주 멱등 · 영문 브랜드 별칭 리다이렉트(noindex·canonical·sitemap 미포함) · 섹션 순서·전환 탭·2E·4E 첫 등장 풀이 (2026-52주 고정 회귀는 `skipIf` 분리)
- `scripts/lib/weekly-refresh.test.mjs` — 주간 자동 갱신 판정(newer만 changed · same/older/무효 거부) · `--week` 일요일 날짜 검증 · edition 연도 일치 · 스냅샷 계약 검증 · 요청 주차 일치 · data 스냅샷 최신 주 일치(고정 수치 없음) · 워크플로 계약(cron `0 0 * * 1`·workflow_dispatch·시크릿·빌드·테스트·커밋·배포·`main`에서만 push·키 없을 때 건너뜀) · README 절
- `src/data/snapshot.test.ts` — 2026-52주 고정 회귀(`skipIf`)와 별도로 일반 불변조건(meta·질문·모델·발볼 근거·집계 정합·optionEvidence 계약·원본 확인표 일치)은 새 주에서도 돎
- `src/lib/homography.test.ts` · `measure.test.ts` · `grade.test.ts` · `recommend.test.ts` · `store-card.test.ts` — 측정·등급·필터·카드 회귀
- `src/data/snapshot.test.ts` — 실측 스냅샷 불변식·회귀(링크 상태 4건·입증 범위 13개·확인표와 스냅샷 optionTier·optionEvidence 일치·남성 270mm/2E 5버킷 합 28·본디 9/레볼루션 8/님버스 28 제조사 공식 아님·아디다스 차단 2건 확인 못 함·optionEvidence 링크/대상 일치·레벨 v4 2E 270mm `과거 기록상 270mm 포함(실제 재고 미확인)` 분리·매장 카드 같은 레코드)
- `scripts/lib/*.test.mjs` · `src/ui/cross-table.test.ts` · `tests/fetch-from-raw.test.mjs` — 수집·레이트리밋·어댑터·문구 회귀

---

## 9. 쓴 도구·AI·외부 자료와 라이선스

| 구분 | 내용 |
|---|---|
| 데이터 | **GenRank.com API v2** (`https://www.genrank.com/api/v2`) — 측정 주 2026-12-20, 방법론 7.2. 표기 `출처: GenRank.com`. 지수 전체 재배포 없음, 키 미노출. |
| 발볼 넓은 사이즈·등급 | 옵션·성별 입증 등급 5단계 — 제조사 공식(asics.co.kr, nike.com/kr, nbkorea.com, adidas.co.kr, reebok.co.kr, brand.naver.com/hoka, asics.com 기술시트 PDF) / 판매처 참고(다나와, KREAM, 렉스몬드, RunRepeat, Sneakerlens, HOKA 코리아 론칭 기사) / 과거 확인(운영 종료된 호카 브랜드스토어) / 확인 못 함 / 없음. 발볼 등급 기준: 뉴발란스 폭 차트 정리본(sizeruler.com/foot-width, 2026-12-25 열람). |
| 폰트 | Pretendard Variable — SIL Open Font License 1.1 |
| 코드 라이선스 | MIT ([LICENSE](./LICENSE)) — Copyright (c) 2026 zmrdltl |
| 런타임 의존성 | 0 |
| 개발 도구 | Vite 8.4.6 · TypeScript 7.1.2 · Vitest 5.1.2 · Node 26.15.1 · Playwright(Chromium headless) · ffmpeg |
| AI가 한 범위 | 설계 초안·코드 구현·테스트 작성·문구 다듬기·시연 영상 편집 스크립트는 AI 코딩 보조(Claude)와 함께 만들었어요. 제품 결정, GenRank API 키 발급·수집 실행, 발볼 넓은 사이즈 출처 확인·최종 검수는 사람이 판단하고 확인했어요. |
| 비밀값 | API 키는 `GENRANK_API_KEY` 환경변수로만. 저장소·스냅샷·화면·빌드 산출물에 **키 0건**, `.env`는 `.gitignore`. |
