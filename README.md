# 한치수 (widefit)

**결제 전날 밤, 내 발볼에 맞는 러닝화 + 매장 말하기 카드** — 신용카드(85.60 × 53.98 mm)로 발 길이·발볼을 재서, GenRank.com AI 6곳이 뽑은 러닝화 중 내 발볼에 **와이드 옵션(2E/4E·와이드)** 이 있는 모델만 골라 주는 모바일 웹입니다.

- 배포 주소: **https://zmrdltl.github.io/widefit/**
- 저장소: **https://github.com/zmrdltl/widefit**
- 데이터 출처: **GenRank.com** API v2 (`출처: GenRank.com`) — 측정 주 **2026-12-20 (2026-52주)**, 방법론 **7.2**
- 스택: **Vite 8 + TypeScript 7(Vanilla DOM) + Vitest 5** · 런타임 의존성 0 · 정적 빌드(`dist/`) 하나로 배포
- 라이선스: **MIT** ([LICENSE](./LICENSE)) — 코드 기준. 데이터·폰트는 아래 [9](#9-쓴-도구ai외부-자료-범위와-라이선스) 참고.

---

## 1. 문제

러닝화를 사러 가기 전에 AI에게 추천을 받아 보면, 모델 이름은 잘 알려 주지만 **그 모델에 2E·4E 같은 와이드 옵션이 있는지는 거의 말해 주지 않습니다.** 발볼이 넓은 사람은 매장에 가서야 "이 모델은 와이드가 없어요"를 듣거나, 길이를 키워 사서 뒤꿈치가 뜨는 신발을 사게 됩니다. 반대로 발볼이 보통인 사람은 AI가 부른 모델 28개 중 어느 것이 자기 발에 맞는지 하나씩 브랜드 페이지를 열어 확인해야 합니다.

`한치수`는 그 두 조각을 이어 붙입니다.

1. 집에서 신용카드 한 장으로 발 길이·발볼(±오차 포함)을 잽니다.
2. GenRank.com이 AI 6곳의 답변에서 집계한 러닝화 추천 28개 모델에, 제조사 공식몰·판매처 등에서 확인한 **와이드 옵션(출처 3단계 표시)** 을 나란히 놓습니다.
3. 내 발볼 등급(2E·넓음 등)에 맞는 모델만 걸러, 매장에서 그대로 꺼내 보여 줄 **말하기 카드**("아식스 노바블라스트5, 2E 270mm 있나요?")를 클립보드로 복사합니다.

---

## 2. 발견 — GenRank 실측이 가설을 바꾼 지점 (2026-12-20 주, 방법론 7.2)

설계 초기 가설은 "러닝화 추천 답변은 발볼을 말하지 않는다(0편)"였지만, GenRank API v2 원문을 세어 보니 **달랐습니다.**

| 지표 | 실측 |
|---|---|
| 러닝화 질문 6개·답변 36편 중 '발볼·와이드'를 말한 답 | **28/36편 (78%)** — 대부분 "발볼이 넓으면 와이드 버전을 고르라"는 일반 조언 또는 발볼 정보 요청 |
| 그중 **'2E·4E' 폭 표기까지 꺼낸 답** | **5/36편 (14%)** — 예: "아식스 젤 컨텐드 8처럼 와이드(4E 등) 옵션"(Claude), "뉴발란스 480 (4E)" |
| '발볼 넓은 사람' 질문 답변 중 2E·4E·와이드를 말한 답 | **6/6편 (100%)** — 와이드 전용 모델명 14개 등장 |
| 러닝화 질문 모델 150개 ↔ 발볼 질문 모델 40개 교집합 | **8개** (AI 3곳 이상이 부른 러닝화 모델 15개 중 교집합은 **2개** — 호카 본디 9, NB 1080 시리즈) |
| 러닝화 질문 6개 중 '발볼'을 물은 질문 | **0개** |
| GenRank에 '러닝화 × 발볼'을 함께 물은 질문 | **0개** (러닝화·발볼 질문이 서로 다른 카테고리로 분리) |
| 인용 출처 | 답변 48편 전부 인용(총 **313건**, 도메인 99곳) — 상위 `product.shopping.naver.com` 69 · `blog.naver.com` 33 · `youtube.com` 24 |

→ 그래서 화면의 문장을 바꿨습니다: **"AI는 발볼을 안 말하는 게 아니라, 모델·사이즈별 2E/4E는 거의 말하지 않는다."**

### 와이드 옵션 확인 현황 (2026-12-26 전수 재검증 · 출처 3단계)

러닝화 추천 엔티티 29개 중 같은 모델 별칭 1건(`뉴발란스 프레시폼 1080 v15` = `뉴발란스 1080 v15`와 같은 품번)을 추천 목록에서 제외해, 화면에는 **고유 모델 28개**가 나옵니다.

| 근거 출처 | 모델 수 | 와이드 있음 | 와이드 없음 | 확인 못 함 |
|---|---:|---:|---:|---:|
| **제조사 공식** (제조사 공식몰·공식 폭표·공식 기술시트) | **16** | 9 | 7 | — |
| **제3자 참고** (판매처·리셀·리뷰·기사: 다나와·KREAM·렉스몬드·RunRepeat·Sneakerlens 등) | **4** | 4 | — | — |
| **확인 못 함** (근거 없음 · 제조사 공식 부재 근거 없음 · 세대/성별 미특정) | **8** | — | — | 8 |
| 합계 | **28** | **13** | **7** | **8** |

- **와이드 있음 13개** — 제조사 공식 9개(아식스 노바블라스트5 2E, 나이키 페가수스 41 와이드/엑스트라 와이드·페가수스 42 와이드, 나이키 보메로 플러스 와이드, 호카 본디 9 와이드/엑스트라 와이드, 뉴발란스 1080 v15 2E·4E, 아식스 젤 님버스 28 2E·4E, ASICS 노바블라스트 6 2E, 나이키 레볼루션 시리즈 8 와이드) + 제3자 참고 4개(호카 가비오타 6, 호카 클리프턴, 뉴발란스 퓨어셀 레벨 v4 2E, adidas Supernova Rise 3 와이드).
- **와이드 옵션 없음 7개** — 제조사 공식 근거로 부재를 확인한 모델만 이렇게 표시합니다: 나이키 하이브리드 RN, 아디다스 아디오스 프로 4, 아디제로 EVO SL, 나이키 줌X 베이퍼플라이 4, ASICS Metaspeed Sky Paris·Tokyo, 리복 나노 X5.
- **확인 못 함 8개**는 화면에서 그대로 **"확인 못 함"** 으로 표시합니다: 세대 미특정 시리즈 3개(나이키 페가수스 시리즈, 아식스 젤 님버스, New Balance Fresh Foam X 1080 시리즈 — `1080 시리즈`를 v15로 단정하지 않음), 성별 미표기 New Balance 480, 노스랜드 카본 마라톤화, 그리고 비제조사 출처뿐이라 제조사 공식 부재 근거가 없던 아디다스 아디제로 드롭셋 프로·Nike Alphafly 3·온 클라우드 X4.
- 각 항목의 출처 등급·근거 URL·확인일·메모는 `data/wide-options.json`에 기록되어 있고(2026-12-26 전수 감사표 `data-audit-29-2026-12-26.md`), 화면에는 근거 등급 **"제조사 공식 / 제3자 참고 / 확인 못 함"** 3단계를 표시합니다. "와이드 옵션 없음"은 제조사 공식 근거가 있을 때만 씁니다. 확인 못 함 모델은 옵션을 비워 추천 필터에 섞이지 않게 합니다. 재고·판매 여부는 보장하지 않습니다.

---

## 3. 쓰는 방법

1. **01 발 재기** — 평평한 바닥에 발과 신용카드를 나란히 두고 위에서 찍습니다(또는 "데모 사진으로 해보기"). 사진 위 점 8개(카드 네 모서리 A–D, 발점 4개)를 맞추면 발 길이·발볼·±오차·발볼 등급이 나옵니다. 카메라 권한이 없으면 **줄자로 잰 값 직접 입력**.
2. **02 AI 추천 × 발볼 교차표** — 측정하면 "내 발에 맞는 모델만" 필터가 자동으로 켜집니다. 2E·넓음 기준이면 전체 28개 중 **와이드 옵션이 있는 13개**만, 4E·아주 넓음 기준이면 **5개**(270mm/118mm 기준, 중복 행 0건)만 남고, 모델마다 `GenRank에서 보기 ↗` 링크와 출처 등급 배지가 붙습니다.
3. **03 AI가 말하지 않은 것** — 위 실측 수치와 인용 출처 요약.
4. **04 매장 말하기 카드** — 측정값·사이즈 후보·"말해 보세요" 문구·2E/4E 확인 질문 3개를 한 장에. **카드 문구 복사** 버튼으로 클립보드에 담습니다.

### 로컬 실행

```bash
npm ci
npm run dev          # http://127.0.0.1:5173
npm test             # Vitest 91 tests / 10 files
npm run build        # tsc --noEmit && vite build → dist/
npm run preview      # http://127.0.0.1:4173 (dist 미리보기)
npm run screenshots  # 헤드리스 Chromium 390×844 캡처 + 콘솔/넘침 검사 (Playwright Python 필요)
```

빌드는 `base: './'` 상대 경로라 GitHub Pages(`/widefit/`)·Vercel·Cloudflare Pages 어디에 올려도 자산 경로가 깨지지 않습니다. 저장소에는 `.github/workflows/deploy-pages.yml`이 있어 `main`에 푸시하면 테스트·빌드 후 GitHub Pages로 배포됩니다.

### 데이터 다시 수집 (선택)

API 없이 저장된 raw로 스냅샷을 재생성하려면(원문 `data/genrank-*.raw.json`은 대용량이라 `.gitignore`, 로컬 보관만):

```bash
npm run snapshot:from-raw
```

GenRank 수집(키는 **환경변수로만**, `.env`는 `.gitignore`):

```bash
cp .env.example .env   # GENRANK_API_KEY=...  (https://www.genrank.com/api-key, 1회만 표시)
GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs --probe   # 1회 프로브: 최신 주·한도 확인
GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs           # 전체 수집: 질문 8개 → 약 12회 요청
cp data/genrank-<week>.snapshot.json src/data/snapshot.json && npm run build
```

---

## 4. 핵심 1 — 신용카드 보정 발 측정 엔진

### 계산 방식 (`src/lib/measure.ts`, `src/lib/homography.ts`)

1. 사진(최대 변 1400px로 축소, 브라우저 메모리 안에서만) 위에 **카드 네 모서리 A→B→C→D**(시계 방향)와 **발점 4개**(발끝·뒤꿈치·발볼 안쪽·발볼 바깥쪽)를 손으로 맞춥니다.
2. 카드가 가로인지 세로인지 이미지 변 길이로 자동 판별(ID-1 카드 85.60 × 53.98 mm).
3. 카드 네 모서리(px) → 실측 직사각형(mm) **4점 호모그래피**를 가우스 소거로 풀고, 발점 4개를 mm 평면으로 되돌립니다.
   - `u = (a x + b y + c)/(g x + h y + 1)`, `v = (d x + e y + f)/(g x + h y + 1)` — 8원 연립방정식
   - 사영 변환은 평면의 계량을 보존하므로, 복원한 mm 평면에서 두 점 사이 유클리드 거리가 실제 길이(mm)입니다.
4. 발 길이 = 뒤꿈치↔발끝 거리, 발볼 = 발볼 안쪽↔바깥쪽 거리, 비율 = 발볼/길이 × 100.
5. **±오차 추정**: 카드 모서리(0.5px)·발점(1px)을 각각 흔들었을 때 길이·발볼이 얼마나 움직이는지(16회 재계산) 제곱합의 제곱근 + 계통오차 1mm. 데모(268/107mm)에서는 `±6mm(길이) ±5mm(발볼)`로 표시.
6. **수동 미세 보정**: 길이 ±15mm, 발볼 ±10mm(0.5mm 단위) — 사진 각도·조명 때문에 오차가 의심될 때.
7. **수동 입력 폴백**: 줄자로 잰 값(mm)을 직접 넣어 계산.
8. 평소 범위(길이 180~330mm, 발볼 65~140mm, 발볼<길이)를 벗어나면 경고를 표시합니다.

### 정확도 한계 (정직 표기)

- **합성 테스트**는 정확한 좌표 기준 오차 < 0.01mm(요구 ±1mm 이내), 픽셀 반올림(±0.5px) 잡음에서 평평한 구도 ≤ 0.3mm·크게 기운 구도 ≤ 2.4mm — 모두 모듈이 스스로 보고한 ±불확실성 안에 들어옴을 테스트로 검증했습니다.
- 이는 **합성 이미지 기준**입니다. 실제 촬영 사진에서의 오차(각도·조명·카드와 발의 높이차)는 별도 실사용자 검증 전이며, ±5~6mm 정도의 참고값으로 봐야 합니다. **매장 실측이 우선**이고, 화면에도 그렇게 적혀 있습니다.
- 발볼 등급(2E·4E)은 뉴발란스 공개 폭 차트 정리본 기준이며 브랜드마다 폭 표기·실제 치수가 다릅니다.

### 프라이버시

- **사진은 브라우저 메모리에서만 처리**되고 서버로 전송·저장하지 않습니다(네트워크 호출 없음). 화면에 `기기 안에서만` 표기를 붙였습니다.
- 정적 사이트라 서버도 없습니다. 수집은 빌드 스크립트가 API 키를 환경변수로 받아 한 번 돌리는 구조이고, 브라우저에서는 GenRank API를 직접 호출하지 않습니다(CORS 없음·키 비노출).

---

## 5. 핵심 2 — GenRank API v2 수집 파이프라인

### 사용한 API 경로 (전부 GET + `language=ko`)

| 단계 | 경로 | 용도 |
|---|---|---|
| 1 | `/runs?language=ko&weeks=4` | 최신 `completed` 주 확인 |
| 2 | `/categories/products-sports-running/questions?limit=200` | 러닝화 카테고리 질문 7개 |
| 3 | `/categories?q=신발&limit=50` → `/categories/{key}/questions?limit=200` | 발볼 질문 찾기 (`fashion-shoes-best-wide-feet`) |
| 4 | `/questions/{slug}/results?week=2026-12-20` ×8 | 답 원문·엔티티·인용·4주 셀 |

### 실제 호출 기록 (2026-12-25 KST)

| 항목 | 결과 |
|---|---|
| 키 | 환경변수 `GENRANK_API_KEY`로만 주입(값은 출력·파일·로그 0건) |
| 한도 헤더(프로브) | `X-RateLimit-Limit=30` · `X-Quota-Limit=1000` · `X-Quota-Month=10000` → 30/분 · 1,000/일 · 10,000/월 |
| 최신 완료 주 | **2026-12-20 (2026년 12월 20일 주)** — status `completed`, 질문 2938/2938 |
| 총 요청 수 | **13회** (프로브 1 + 수집 12) → 남은 일 쿼터 987 / 월 9,987 |

- **재시도·레이트리밋 가드** (`scripts/lib/rate-limit.mjs`, `genrank-client.mjs`):
  - KST 기준 일요일 판별 → 일요일 10/분·100/일, 평일 30/분·1,000/일 가정(서버 헤더 `X-RateLimit-*`·`X-Quota-*`가 오면 그 값을 우선)
  - 60초 슬라이딩 창 + `Retry-After`·`X-RateLimit-Reset` 대기, 429 `RATE_LIMITED`·5xx는 지수 백오프 재시도(최대 4회), **429 `QUOTA_EXCEEDED`는 재시도 없이 즉시 중단**
  - 하루 한도 도달 시 로컬에서 중단, 키는 오류 메시지에도 남기지 않음(테스트로 검증)
- **저장물**: `src/data/snapshot.json`(화면용, 44KB, 키 없음) · `data/genrank-2026-12-20.snapshot.json`(사본) · `data/genrank-2026-12-20.raw.json`(원문, 1.1MB, **`.gitignore`·저장소에 없음**).
- 스냅샷 meta에 `source: "GenRank.com"`, 주·방법론·수집시각을 기록. 화면 데이터 영역마다 `출처: GenRank.com · 2026년 12월 20일 주 측정`과 GenRank 원문 링크(질문·브랜드·모델)를 붙였습니다.
- **GenRank 데이터 이용**: GenRank.com API v2 약관에 따라 API 키는 저장소·화면에 넣지 않았고, 지수 전체를 재배포하지 않습니다. 표시 범위는 이 서비스에 필요한 질문 8개·모델 28개(엔티티 29개 중 별칭 1건 제외)·인용 요약이며 `출처: GenRank.com`을 화면과 README에 표기합니다. AI 추천을 품질·판매 순위처럼 표현하지 않으며, GenRank의 보증·후원을 암시하지 않습니다.

### 모델 목록·와이드 옵션 확인

- 러닝화 질문에서 **AI 2곳 이상이 부른 모델 28개** (전체 엔티티 150개 · 29개 중 별칭 1건 제외). `aiCount`·호명 질문·최고 순위·발볼 질문 호명 여부를 스냅샷에 저장.
- **와이드 옵션 확인표** `data/wide-options.json`: 엔티티 29개 중 별칭 1건을 제외한 **28개** — 출처 등급 **제조사 공식 16 / 제3자 참고 4 / 확인 못 함 8**, 옵션 **있음 13 / 없음 7 / 확인 못 함 8** (2026-12-26 전수 재검증).
  - 근거 출처: 제조사 공식(asics.co.kr, nike.com/kr, nbkorea.com, adidas.co.kr, reebok.co.kr, brand.naver.com/hoka, asics.com 기술시트 PDF) / 제3자 참고(다나와, KREAM, 렉스몬드, RunRepeat, Sneakerlens, HOKA 코리아 론칭 기사). 각 항목에 `sourceKind`·`sourceUrl`·`checkedAt: 2026-12-26`·메모 기록.

---

## 6. 핵심 3 — 화면과 디자인

순서: **01 발 재기 → 02 AI 추천 × 발볼 교차표 → 03 AI가 말하지 않은 것 → 04 매장 말하기 카드**

- **디자인**: 신발 상자·사이즈표 라벨 모티프. 종이색 `#F3EFE4` + 먹색 `#17150F` + 형광 연두 `#D7FF3F` **한 점**(내 발볼 2E·후보·말하기 카드에만). 스위스 그리드(번호 열 + 본문 열, 헤어라인), Pretendard 가변 폰트 자체 호스팅.
  - 금지 요소 0: 보라/파랑 그라데이션 ✗, 이모지 아이콘 ✗, 색 띠 카드 ✗, 카드·숫자 상자 격자 ✗(편집 목록·헤어라인), 유리 상자 ✗.
  - 명도 대비(WCAG): 본문 15.9:1, 보조 텍스트 6.9~7.7:1, 형광 위 먹색 15.9:1, 경고 5.9:1 — 전부 4.5:1 이상. 탭 대상 44px 이상.
- **측정 UX**: 사진 찍기/앨범/데모 사진 → 캔버스 위 8개 핸들 드래그 → 결과(발 길이·발볼 큰 숫자, 등급 칩, ±오차, 경고) → 미세 보정·직접 입력. 데모 사진은 브라우저에서 그리는 합성 촬영본(정답 268mm·107mm → 남성 기준 2E·넓음)이며 "데모 합성 사진(실제 촬영 아님)" 표기.
- **교차표**: AI 호명 수 내림차순(28개, 상위 10개 + "더 보기"), `내 발에 맞는 모델만` 필터(2E·넓음이면 와이드 옵션 있는 13개 · 4E·아주 넓음이면 5개), 와이드 옵션 옆에 출처 등급 배지(`제조사 공식` / `제3자 참고` / `확인 못 함`), 모델 클릭 → 매장 카드 후보, 각 모델 `GenRank에서 보기 ↗` 링크, `이번 주 측정 질문 (8개)` 접이식 목록.
- **매장 말하기 카드**: 측정값 + 사이즈 후보 + `"아식스 노바블라스트5, 2E 270mm 있나요?"` + 대안 + 2E/4E 체크 질문 3개 + 복사 버튼(클립보드 성공 시 "복사됨").
- **폴백·빌드**: 정적 빌드 `dist/` (index.html + JS 75KB/gzip 22KB + CSS 18KB + 폰트). `mode: MOCK` 스냅샷이면 화면에 `[샘플 데이터 — API 프로브 대기]` 배지를 띄우는 안전장치가 있고, LIVE에는 붙지 않습니다.

### 대표 스크린샷 (`docs/screenshots/`, Chromium headless · 390×844 · DPR 2)

| 파일 | 화면 |
|---|---|
| `01-first-screen.png` | 첫 화면(히어로·출처·01 발재기 시작) |
| `02-measure-demo.png` | 데모 사진 측정(캔버스 핸들·268mm·107mm) |
| `03-cross-table.png` | 필터 적용 교차표(2026-12-26 재캡처 · 전체 28개 중 13개 — 제조사 공식 16 / 제3자 참고 4 / 확인 못 함 8) |
| `04-unspoken.png` | AI가 말하지 않은 것(28/36편·5편) |
| `04b-citations.png` | 인용 출처 펼침 |
| `05-store-card.png` | 매장 말하기 카드(복사됨) |

### 헤드리스 검증 결과 (`screenshots/report.json`, 로컬)

| 항목 | 결과 |
|---|---|
| 콘솔 오류 / 페이지 오류 / 실패 요청 | **0 / 0 / 0** |
| 가로 넘침 (320·360·390·430px) | **0건** (scrollWidth = innerWidth, 넘친 요소 0) |
| 폰트 | Pretendard 로드 확인 |
| 데모 측정 | 268mm · 107mm · `2E · 넓음` · ±6/±5mm · 경고 없음 |
| 자동 필터 | 전체 28개 → **13개**(2026-12-26 재캡처 · 2E·넓음 기준), 첫 후보 아식스 노바블라스트5 |
| 매장 카드 복사 | 버튼 "복사됨", 클립보드에 plainText 복사 확인 |
| 출처 표기 | `출처: GenRank.com · 2026년 12월 20일 주 측정` |

---

## 7. 프로젝트 구조

```
widefit/
├── index.html                     정적 뼈대(히어로·섹션 제목·meta) — 첫 HTML에 본문 포함
├── package.json / vite.config.ts / tsconfig.json
├── .github/workflows/deploy-pages.yml   GitHub Pages 배포(npm ci → test → build → deploy)
├── public/favicon.svg
├── docs/screenshots/              README용 대표 스크린샷
├── src/
│   ├── main.ts                    상태 연결(측정 → 필터 → 매장 카드)
│   ├── style.css                  디자인 시스템(종이·먹색·형광 연두 1점, 스위스 그리드)
│   ├── assets/fonts/PretendardVariable.woff2   자체 호스팅 가변 폰트(SIL OFL 1.1)
│   ├── lib/
│   │   ├── homography.ts          4점 사영 변환(8×8 가우스 소거) · 역행렬 · 거리
│   │   ├── measure.ts             카드 보정 발 길이·발볼 측정, ±오차 추정, 미세 보정, 수동 입력
│   │   ├── grade.ts               발볼 등급(뉴발란스 폭 차트 보간) · 신발 사이즈 후보
│   │   ├── demo-scene.ts          "데모 사진" 합성(카드 + 발, 사영 변환) — 정답 268mm · 107mm
│   │   ├── recommend.ts           와이드 옵션 해석 · 내 발볼 필터 · 정렬 · 요약 문구
│   │   └── store-card.ts          매장 말하기 카드 문구(화면·복사 공용 plainText)
│   ├── ui/
│   │   ├── measure-view.ts        촬영/앨범/데모 → 캔버스 핸들 8개 드래그 → 결과 표시
│   │   ├── cross-table.ts         모델 목록·필터·더 보기·질문 목록(GenRank 링크)
│   │   ├── unspoken.ts            "AI가 말하지 않은 것" 수치 + 인용 출처
│   │   ├── store-card-view.ts     매장 말하기 카드 + 복사 버튼
│   │   └── dom.ts
│   └── data/
│       ├── snapshot.json          ★ 활성 스냅샷(LIVE, 실측, 키 없음)
│       ├── snapshot.mock.json     샘플 픽스처(MOCK)
│       ├── snapshot.ts / types.ts
│       └── snapshot.test.ts
├── scripts/
│   ├── fetch-genrank.mjs          수집 CLI(--probe / 전체 / --from-raw)
│   ├── lib/genrank-client.mjs     Bearer 인증 · 재시도 · 429 처리
│   ├── lib/rate-limit.mjs         KST 일요일(10/분·100/일)/평일(30/분·1,000/일) 가드
│   ├── lib/adapt.mjs              API 응답 → 스냅샷 변환(순수 함수)
│   ├── lib/*.test.mjs             클라이언트·레이트리밋·어댑터 테스트
│   └── screenshots.py             헤드리스 스크린샷 + 검증 스크립트(Playwright)
├── tests/fetch-from-raw.test.mjs  CLI 회귀 테스트(API 호출 없음 · raw.json은 로컬 전용이라 없으면 건너뜀)
└── data/
    ├── wide-options.json          와이드 옵션 확인표(출처 등급·근거 URL·확인일 포함)
    └── genrank-2026-12-20.snapshot.json  화면용 스냅샷 사본
```

---

## 8. 테스트

```
Test Files  10 passed (10)
Tests       91 passed (91)     ← 로컬(raw.json 보유) 기준. 공개 CI에서는 from-raw 1건이 skip되어 90 passed + 1 skipped
```

- `src/lib/homography.test.ts` — 4점 변환 정확도·역변환·특이행렬
- `src/lib/measure.test.ts` — 합성 구도 4종 ±1mm(실제 <0.01mm) · 픽셀 반올림 잡음 · portrait · 오류 입력 · 미세 보정 · 수동 입력 · 경고
- `src/lib/grade.test.ts` — 뉴발란스 폭 차트 보간·등급 판정(남/여)·사이즈 후보
- `src/lib/recommend.test.ts` — 와이드 옵션 해석·등급 필터·정렬·요약
- `src/lib/store-card.test.ts` — 카드 문구·대안·4E·샘플 표기·미측정 상태
- `src/data/snapshot.test.ts` — 실측 스냅샷 불변식(출처·주·정렬·verified·통계·인용) + MOCK 픽스처 구분
- `scripts/lib/rate-limit.test.mjs` — KST 일요일 10/100·평일 30/1000·일일 한도·헤더 우선·Reset 대기·날짜 초기화
- `scripts/lib/genrank-client.test.mjs` — 인증 헤더·language=ko·503/429 재시도·QUOTA_EXCEEDED 즉시 중단·401/400 무재시도·키 비노출
- `scripts/lib/adapt.test.mjs` — 질문 역할·신발 통계(장비 제외)·모델 집계·교집합·인용 요약·발견 문장
- `tests/fetch-from-raw.test.mjs` — CLI `--from-raw` 회귀(키 없이 실행)·키 비노출·스냅샷 불변식 · `--probe` 키 없음 실패

---

## 9. 쓴 도구·AI·외부 자료 범위와 라이선스

| 구분 | 내용 |
|---|---|
| 데이터 | **GenRank.com API v2** (`https://www.genrank.com/api/v2`) — 측정 주 2026-12-20, 방법론 7.2. 표기 `출처: GenRank.com`. 지수 전체 재배포 없음, 키 미노출. |
| 와이드 옵션·등급 | 출처 3단계 — 제조사 공식(asics.co.kr, nike.com/kr, nbkorea.com, adidas.co.kr, reebok.co.kr, brand.naver.com/hoka, asics.com 기술시트 PDF) / 제3자 참고(다나와, KREAM, 렉스몬드, RunRepeat, Sneakerlens, HOKA 코리아 론칭 기사) / 확인 못 함. 각 항목 `sourceKind`·`sourceUrl`·`checkedAt` 기록. 발볼 등급 기준: 뉴발란스 폭 차트 정리본(sizeruler.com/foot-width, 2026-12-25 열람). |
| 폰트 | Pretendard Variable — SIL Open Font License 1.1 (`src/assets/fonts/PretendardVariable.woff2`) |
| 코드 라이선스 | MIT ([LICENSE](./LICENSE)) — Copyright (c) 2026 zmrdltl |
| 런타임 의존성 | 0 (호모그래피·레이트리밋·수집 클라이언트 직접 구현) |
| 개발 도구 | Vite 8.4.6 · TypeScript 7.1.2 · Vitest 5.1.2 · Node 26.15.1 · Playwright(Python) Chromium headless(스크린샷·검증) · ffmpeg(시연 영상) |
| AI가 한 범위 | 설계 초안·코드 구현·테스트 작성·문구 다듬기·시연 영상 편집 스크립트를 AI 코딩 보조(Claude)와 함께 작성했습니다. 제품 결정, GenRank API 키 발급·수집 실행, 와이드 옵션 출처 확인·최종 검수는 사람이 판단·확인했습니다. |
| 비밀값 | API 키는 `GENRANK_API_KEY` 환경변수로만. 저장소·스냅샷·화면·빌드 산출물에 **키 0건**, `.env`는 `.gitignore`. |
