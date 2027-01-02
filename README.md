# 한치수 (widefit)

**내일 뛸 러닝화 주문하기 전날 밤, 270mm에도 2E가 있을까요?** 발볼과 사이즈를 고르면 해당 규격의 기록이 있는 신발과 매장에 보낼 질문이 나와요. 첫 화면에서 조건을 저장하면 다음 주 같은 기기에서 바뀐 모델을 바로 볼 수 있어요.

[한치수 열기](https://zmrdltl.github.io/widefit/) · [내 사이즈에서 사라지는 신발 45초](https://zmrdltl.github.io/widefit/fit-watch.mp4) · [45초 시연 영상](https://youtu.be/MqRvXs-KWzM) · [저장소](https://github.com/zmrdltl/widefit) · MIT

## 심사 근거 한눈에 — API 경로·상태·발견·캡처 (2027-01-02)

| 항목 | 구현·근거 | 바로 열기·재현 |
|---|---|---|
| **GenRank API v2 경로 4종** (전부 GET · `language=ko`) | ① `GET /runs?language=ko&weeks=4` 최신 `completed` 주 — [fetch-genrank.mjs:299](scripts/fetch-genrank.mjs#L299)<br>② `GET /categories/products-sports-running/questions?limit=200` 러닝화 질문 7개 — [325](scripts/fetch-genrank.mjs#L325)<br>③ `GET /categories?q=신발&limit=50` → `GET /categories/{key}/questions?limit=200` 발볼 질문 — [128](scripts/fetch-genrank.mjs#L128) · [147](scripts/fetch-genrank.mjs#L147)<br>④ `GET /questions/{slug}/results?week={weekStart}` ×8 답 원문·엔티티·인용(2026-53주 예: `week=2026-12-27`) — [350](scripts/fetch-genrank.mjs#L350) | 아래 「쓰는 GenRank.com API v2 경로 4종」 절 · 「5. 핵심 2 — GenRank API v2 수집 파이프라인」 절 |
| **오류 3상태 — 느림 · 오프라인 · 503** | **느림**(1.8초 지연 안내) [14-slow-notice.png](docs/screenshots/14-slow-notice.png) · [status.ts:243–253](src/ui/status.ts#L243-L253) · **오프라인** [10-offline-notice.png](docs/screenshots/10-offline-notice.png) · [status.ts:81–85](src/ui/status.ts#L81-L85)·[319–323](src/ui/status.ts#L319-L323) · **HTTP 503** [17-error-notice.png](docs/screenshots/17-error-notice.png) · [status.ts:258–263](src/ui/status.ts#L258-L263) · **느림**은 자동 확인 계속(버튼 없음) · **오프라인**·**503**은 `다시 확인`으로 복구 [status.ts:217–303](src/ui/status.ts#L217-L303) | `npm ci` → `npm run build` → `npm test` (`src/ui/status.test.ts` 지연·오프라인·503 회귀) · `npm run screenshots` (헤드리스 Chromium이 세 배너를 캡처하고 `screenshots/report.json`의 `offline`·`slow`·`recovered503`를 확인해요) |
| **정상 빈 결과** (오류 아님) | 모델 0개일 때 오류가 아니라 안내만 표시 — [cross-table.ts:629](src/ui/cross-table.ts#L629) `if (shown.length === 0)` 4갈래: 여성 와이드 보류 `?len=240&width=95&gender=w` · 확인 범위 밖 `brand/뉴발란스/?len=320&width=114&gender=m` · 4E 미확인 `brand/아디다스/?len=268&width=110&gender=m` · 일반 `brand/아디다스/?len=268&width=107&gender=m` | 로컬 빌드 390px에서 위 4개 주소를 열어 안내 문구와 `pageerror` 0을 확인했어요 · 아래 「안정성」 절의 r2 실재현 · `python3 scripts/check-53.py` |
| **핵심 발견 (2026-53주 예시)** | **2E·270mm 범위 일치 4종 → 3종** · 2E·4E 표기 답만 보면 **ASICS Novablast 6** 한 모델이 빠짐 — 발볼 답 4편에 2E·4E 표기 없음 · 제조사 공식 [asics.co.kr/p/22796](https://www.asics.co.kr/p/22796) 250–290mm · **2E 9/11 vs 4E 0/11**은 같은 '비교 가능 11개 치수·자료 없는 18개 제외·제조사·판매처 기록·남성 2E/4E' 기준이고 실제 재고·판매 여부가 아니에요 | [첫 화면 390×844](docs/screenshots/01-first-screen.png) · [놓친 모델 근거](docs/screenshots/21-discovery.png) · [치수별 표](docs/screenshots/23-sizes.png) · [공유 이미지](docs/screenshots/27-image.png) · [데스크톱 1440×900](docs/screenshots/desktop-01-first.png) · [45초 시연 fit-watch.mp4](https://zmrdltl.github.io/widefit/fit-watch.mp4) |
| **첫 화면 흐름** | 측정 없이 **폭·사이즈 두 값만** 고르고 저장(사진·측정값은 저장하지도, 공유 링크에 넣지도 않아요) → 다음 주 같은 기기에서 바뀐 모델 확인. 누락 모델 요약에는 `2E·270mm · 발볼 27편 → 2E·4E 표기 6편 · 4종 → 3종`과 `발볼 답 4편에 2E·4E 표기 없음 · 제조사 공식 250–290mm`을 펼치지 않아도 보여 줘요 | [한치수 열기](https://zmrdltl.github.io/widefit/) · [다시 오면 이어서](docs/screenshots/24-return.png) · `python3 scripts/check-storage.py`(두 탭 저장·복원, 쓰기 차단) |
| **캡처·시연 기준** | 390×844·1440×900 캡처(`docs/screenshots/`, 2027-01-02 수정 빌드)와 45초 시연 `public/fit-watch.mp4`(45.00초·1125프레임·780×1688·25fps·자막 13줄, 2027-01-02 `9b93c9d` 빌드 녹화)는 같은 첫 화면 요약(`2E·270mm · 발볼 27편 → 2E·4E 표기 6편 · 4종 → 3종`·빠진 이유)을 보여 줘요. 같은 영상이 YouTube에도 공개돼 있어요: https://youtu.be/MqRvXs-KWzM . 데이터는 둘 다 **2026-53주(2026-12-27) 스냅샷**이에요 | [fit-watch.mp4](https://zmrdltl.github.io/widefit/fit-watch.mp4) · [YouTube 45초 시연](https://youtu.be/MqRvXs-KWzM) · 아래 「화면」 절 |
| **검증 결과 (2027-01-02)** | `npm test` **34 files · 488 passed · 49 skipped (537)** · `npm run typecheck` 통과 · `npm run build` 정적 페이지 45개 · 별칭 리다이렉트 4개 · 404 · `python3 scripts/check-53.py` 116조건·696비교 통과 · `npm run screenshots` PASS | 아래 「테스트」 절 |

## 같은 신발이 왜 사라졌을까요?

**내 사이즈에서 시작해, 후보가 달라진 이유까지 보여 줍니다.** 예를 들어 [남성 2E 270mm](https://zmrdltl.github.io/widefit/fit/2E-270/#fit)에서 ‘+5’를 다섯 번 눌러 보세요. 눈금 위에서 파란 선은 내가 고른 사이즈, 가로선은 모델별 제품 기록 범위예요. 295mm에서 두 모델이 범위를 벗어나도 이름과 기록은 그대로 남겨 두었어요.

| 사이즈를 295mm로 바꿨을 때 | 270mm에서 등급을 적은 답만 봤을 때 | 친구에게 보낼 이미지 |
|---|---|---|
| ![295mm는 두 신발의 290mm 기록 끝을 지나갑니다](docs/screenshots/25-cutoff.png) | ![노바블라스트 6이 빠지는 이유와 출처](docs/screenshots/21-discovery.png) | ![남성 2E 270mm 비교 이미지](docs/screenshots/27-image.png) |

‘비교 이미지’로 지금 본 주의 PNG를 저장하고 지원되는 기기에서는 공유할 수 있어요. ‘링크 복사’는 같은 조건을 **최신 자료**로 열어요. 두 경우 모두 고른 신발 규격과 공개 기록만 사용해요. 사진·발 실측치·이전 선택·찜은 보내지 않아요. [제조사만 볼 때](https://zmrdltl.github.io/widefit/fit/2E-270-official/#fit)와 [4E로 바꿀 때](https://zmrdltl.github.io/widefit/fit/4E-270/#fit) 결과가 달라요.

[측정값으로 비교할 근거가 부족하면](docs/screenshots/26-unavailable.png) 이유를 밝히고 예시를 따로 열어요. 브룩스는 AI가 언급한 시리즈와 [국내 판매처의 GTS 25 남성 2E 기록](https://m.fleetrunner.co.kr/goods/goods_view.php?goodsNo=11129)을 구분해요. 다른 세대나 현재 재고는 매장에 확인하세요.

**2E는 11개 사이즈 중 9개에서 같은 모델 한 종이 빠졌어요. 4E는 11개 모두 그대로였어요.** 2026년 12월 27일 주에 발볼을 언급한 답에서 ‘2E’나 ‘4E’까지 적힌 답만 남겼을 때예요. [치수별 비교표](docs/screenshots/23-sizes.png)에서 2E 270mm는 4종에서 3종으로 줄고 4E 270mm는 2종을 유지해요. 비교표의 숫자를 누르면 해당 조건으로 이동해요.

| 첫 화면에서 규격 선택 | 등급 표기를 요구했을 때 모델 수 변화 | 저장한 2E 270mm로 다시 열기 |
|---|---|---|
| ![남성 2E·270mm와 제조사·판매처 기록을 함께 본 첫 화면](docs/screenshots/01-first-screen.png) | ![두 폭의 치수별 비교표](docs/screenshots/23-sizes.png) | ![저장한 조건에서 새로 포함된 신발 이름](docs/screenshots/24-return.png) |

[치수별 집계](scripts/lib/answer-fit.mjs)는 남성 210~350mm를 5mm 간격으로 살펴요. 폭마다 29개 중 발볼 관련 답과 조사한 범위가 함께 확인되는 11개만 비교했어요. 2E에서 달라진 9개는 250~290mm예요. 모두 같은 모델의 기록 범위이므로 9켤레가 사라졌다는 뜻은 아니에요. 기록이 없는 18개 치수와 현재 재고는 판단하지 않아요. [두 질문과 품번 확인](docs/screenshots/21-discovery.png) · [116조건 독립 계산](scripts/check-53.py)

**390×844 화면**에서 좌우 여백은 18px이고 발볼과 신발 사이즈 입력은 위에서 245px 지점부터 높이 44px예요. [첫 화면의 신발과 눈금](index.html)은 SVG로 그렸고 Pretendard를 사용해요. 흰 바탕에 먹색(`#111318`) 제목, 코발트(`#1D4ED8`) 러닝화와 두 줄의 눈금을 놓았어요. 긴 선은 누락, 짧은 선은 유지, 점은 비교 자료가 없는 치수예요. ‘범위에 든 모델’을 펼치면 답변 한 편당 막대 하나가 보여요. [막대 높이](src/style.css)는 일치 100%, 미확인 60%, 발볼 미언급 22%예요. 색을 구분하지 않아도 읽을 수 있게 아래에 수치도 적었어요. [1440×900](docs/screenshots/desktop-01-first.png)에서는 예시 라벨이 오른쪽에 있어요.

[내 조건 저장](src/ui/answer-fit.ts)은 폭·신발 사이즈·제조사 필터만 이 브라우저에 기억해요. 공유 링크의 조건은 이번 화면에만 적용돼요. ‘이 조건으로 변경’을 눌러야 바뀌어요. ‘저장 해제’로 지울 수 있어요. 이전에 직접 잰 발 치수와 매장 카드는 별도 기록이에요. [두 탭에서 번갈아 저장·삭제하고 쓰기 차단을 재현하는 검사](scripts/check-storage.py)는 빌드 후 `python3 scripts/check-storage.py`로 실행해요.

[오류 처리 코드](src/ui/status.ts#L217-L303)에서 주차 확인이 [늦어질 때](docs/screenshots/14-slow-notice.png), [연결이 끊겼을 때](docs/screenshots/10-offline-notice.png), [응답이 503일 때](docs/screenshots/17-error-notice.png) 저장본과 안내를 함께 보여 줘요. `if (!res.ok)`에서 `showFailure`를 호출하며 ‘다시 확인’으로 복구할 수 있어요.

**‘2E’나 ‘4E’가 적힌 답만 보면 놓치는 신발이 있어요.** [남성 2E 270mm](https://zmrdltl.github.io/widefit/?fit=2E-270#fit)로 열고 [답변을 고르는 두 기준](docs/screenshots/21-discovery.png)을 번갈아 눌러 보세요. 2026-53주에 발볼을 언급한 27편 중 7편에서 4개 모델을 찾았어요. 2E나 4E가 적힌 6편만 보면 2편에서 3개가 남아요.

차이는 **ASICS Novablast 6** 한 모델이에요. 이 모델을 언급한 발볼 관련 답 4편 모두 폭 등급을 적지 않았어요. [제조사의 남성 2E 제품](https://www.asics.co.kr/p/22796)과 [12월 26일에 기록한 250~290mm 범위](data/wide-options.json)를 대조해야 270mm가 범위 안이라는 걸 알 수 있어요. 품번은 `1011C242.002`예요. 실제 재고와 꼭 맞는지는 매장에서 확인하세요.

- [GenRank 질문과 AI별 발췌](data/genrank-2026-12-27.snapshot.json)에서 답변 전체의 폭 표기를 봐요. 그 표기가 특정 신발을 가리킨다고 가정하지 않아요. 다른 답에 같은 모델이 남으면 놓친 모델에서 빼요. [4E 270mm](https://zmrdltl.github.io/widefit/?fit=4E-270#fit)에서는 4편이 1편으로 줄어도 두 모델이 모두 남아요.
- [53주 전수 검증](scripts/check-53.py) · 저장소 루트에서 `npm ci`, `npm run build` 후 Python Playwright와 Chromium으로 `python3 scripts/check-53.py`를 실행하세요. 116가지 조건의 모델·답변·누락 모델과 696건의 질문별 집계, 브랜드와 질문 페이지의 모수, 46개 주소의 제목·설명·대표 주소·공유 그림·없는 페이지 처리를 확인해요. 같은 주 배포본은 `--live`로 확인할 수 있어요. 치수별 눈금과 버튼의 전후 수치, 키보드로 이동한 뒤 저장 조건을 복원하는 과정도 확인해요.
- [입력칸 표시 검사](scripts/check-fields.py) · 발볼 옵션, 신발 사이즈, 발 길이, 발볼은 선택해도 테두리가 항상 한 겹이에요. 배포 전에 Chromium으로 280~1440px의 여섯 화면 폭에서 기본·강제 색상 모드의 포커스와 글자 잘림을 검사해요. 빌드 후 `python3 scripts/check-fields.py`를 실행하세요. 배포본은 `--live`, 다른 엔진은 `--engine webkit` 또는 `--engine firefox`로 검사해요.
- [모바일 조작 영상 원본](public/fit-watch.mp4) · [YouTube 45초 시연](https://youtu.be/MqRvXs-KWzM) · 390px 너비에서 첫 화면 요약(`2E·270mm · 발볼 27편 → 2E·4E 표기 6편 · 4종 → 3종`)부터 시작해 예시 값을 입력하고 5mm씩 옮겨 사이즈 범위 밖의 두 모델과, 등급 필터에서 빠진 한 모델을 구분해요. 선택한 조건을 이미지와 링크로 공유할 수 있어요. 매장 질문을 복사하고 조건을 저장한 뒤 다시 열어 추가된 모델을 확인해요. Playwright로 로컬 빌드를 조작하고 자막과 터치 위치를 표시해 FFmpeg로 인코딩했어요. 음성은 없어요. 이 영상은 2027-01-02 `9b93c9d` 빌드를 로컬에서 다시 빌드해 녹화한 45.00초(1125프레임·780×1688·25fps·자막 13줄) 영상이에요.

| 첫 화면 | 같은 사이즈로 두 주 비교 | 모델별 근거와 매장 질문 | 카본화 답변 대조 |
|---|---|---|---|
| ![남성 2E 270mm](docs/screenshots/01-first-screen.png) | ![이전 3개에서 4개로](docs/screenshots/18-fit.png) | ![제조사와 판매처 구분](docs/screenshots/19-proof.png) | ![발볼 언급 5편 중 일치 0편](docs/screenshots/20-question.png) |

## 발볼을 언급한 답에는 내 사이즈가 얼마나 나올까?

[GenRank.com 러닝화](https://www.genrank.com/ko-kr/c/products-sports-running) 2026-53주(12월 27일) 질문 6개에 대한 답변 36편 중 27편이 발볼을 언급했어요. 그 27편에서 **남성 270mm가 해당 폭의 기록 범위에 든 모델**을 하나 이상 언급한 답을 세었어요.

| 같은 답변 27편에서 조건 바꾸기 | 일치한 답변 | 전체 36편에서 찾은 모델 |
|---|---:|---:|
| [2E · 제조사와 판매처](https://zmrdltl.github.io/widefit/?fit=2E-270#fit) | 7편 | 4개 |
| [2E · 제조사만](https://zmrdltl.github.io/widefit/?fit=2E-270-official#fit) | 6편 | 2개 |
| [4E · 제조사와 판매처](https://zmrdltl.github.io/widefit/?fit=4E-270#fit) | 4편 | 2개 |

[카본화 질문](https://www.genrank.com/ko-kr/q/sports-running-best-general-2)에서는 6편 중 5편이 발볼을 언급했지만 2E 270mm 범위 기록에 연결된 답은 0편이에요. 미확인에는 조사하지 못한 모델과 범위 밖 모델이 섞여 있어요. AI가 해당 사이즈를 직접 추천했는지, 매장에 재고가 있는지는 이 숫자로 알 수 없어요.

- [API 답변](data/genrank-2026-12-27.snapshot.json)에서 [질문 ID와 AI ID로 답변을 구분](scripts/lib/adapt.mjs)해요. AI 둘 이상이 언급한 모델 30개만 추적하고 별칭을 제외해요. 한 답에 모델이 여럿이어도 한 번만 세요.
- [별도로 조사한 폭 기록](data/wide-options.json)은 모델에 연결한 뒤 [해당 성별·폭의 최소·최대 사이즈](scripts/lib/answer-fit.mjs)를 대조해요. 일반 ‘와이드’, 다른 폭, 종료·차단된 링크는 제외해요. 직접 링크가 없는 판매처 기록은 화면에 표시하고 ‘제조사만’으로 걸러 볼 수 있어요.
- **다시 방문하면** 직접 저장한 조건을 우선 사용하고, 저장한 조건이 없다면 지난 직접 측정값으로 두 주를 비교해요. 남성 2E 270mm 기록은 3개에서 4개로 바뀌었고 Brooks Adrenaline GTS가 추가됐어요. 2026-52주 (2026-12-20 기준)와 53주는 측정 기준도 7.2에서 7.3으로 바뀌었어요. 신상품·품절이나 추세로 해석하지 마세요.
- **직접 확인** [제조사·판매처가 나오는 모델](https://zmrdltl.github.io/widefit/model/asics-novablast-6-2/) · [브랜드](https://zmrdltl.github.io/widefit/brand/asics/) · [질문](https://zmrdltl.github.io/widefit/question/sports-running-best-general/) · [발볼](https://zmrdltl.github.io/widefit/width/4e/) · [전체 주소](https://zmrdltl.github.io/widefit/sitemap.xml)
- **실행** `npm ci` → `npm run dev`. 검증은 `npm run typecheck`, `npm test`, `npm run build`, `npm run screenshots` 순서예요. 화면 검증에는 Python Playwright와 Chromium이 필요해요.
- **주간 갱신** [월요일 09시 작업](.github/workflows/weekly-genrank-refresh.yml)이 [GenRank.com API v2](scripts/fetch-genrank.mjs)의 `GET /runs?language=ko&weeks=4`에서 최근 완료 주를 골라요. 같은 주면 수집을 멈춰요. 새로 받은 `GET /categories/products-sports-running/questions?limit=200`과 `GET /questions/{slug}/results?week={weekStart}`(2026-53주 예: `2026-12-27`) 응답은 [검증 후 저장](scripts/weekly-refresh.mjs)해요. [질문 목록](scripts/lib/question-coverage.mjs)에 다음 페이지나 누락이 있거나 지난주 ID가 명시적 종료 없이 사라지면 기존 자료를 유지해요. API 키는 환경변수로만 읽어요.
- **복구 확인** [빈 목록](src/ui/cross-table.ts) · [1.8초 지연](docs/screenshots/14-slow-notice.png) · [오프라인](docs/screenshots/10-offline-notice.png) · [HTTP 503](docs/screenshots/17-error-notice.png) · [다시 확인과 6초 시간 제한](src/ui/status.ts)
- **화면 근거** 위 4장은 390×844 로컬 빌드 캡처예요. [1440×900 화면](docs/screenshots/desktop-01-first.png)에서는 라벨을 오른쪽에 놓았어요. 유튜브 영상에는 발 측정과 매장 카드가, 새 영상에는 답변 비교와 재방문이 담겨 있어요. 실제 발 사진의 정확도와 실기기 검증은 남아 있어요. 여성용 넓은 폭은 자료 부족으로 추천을 보류해요.

## 측정과 비교의 기준

**직접 세어 본 발견(2026-53주 기준 예시 · 2026-52·53주 2주 표본)**: 러닝화 질문 6개·답변 36편 기준으로 '발볼' 질문은 0개(두 주 모두). 러닝화 질문군(6개·36편) 밖의 별도 질문('신발 및 스니커즈' 카테고리)인 ['발볼 넓은 사람' 질문 6개 답변](https://www.genrank.com/ko-kr/q/fashion-shoes-best-wide-feet)은 100%(6/6)가 2E·4E를 꺼냈는데, 러닝화 답변 36편의 2E·4E 표기는 52주 5/36(13.9%) → 53주 6/36(16.7%)로 **1건 증가(표본 36편·2주라 추세 단정 불가)**예요. AI별로는 러닝화 질문 6개·답변 36편에서 각 AI가 추천한 모델(분모) 중 남성 발볼 넓은 사이즈(2E·와이드·4E·엑스트라 와이드 등) 근거가 확인된 모델(분자)의 비율이 최고 45%(5/11) ↔ 최저 0%(0/5), 브랜드는 모델 2개 이상 브랜드 5곳에서 남성 2E 기준 ASICS 3/9(33%) ↔ 아디다스 0/5(0%)예요. ([러닝화 카테고리 원문 ↗](https://www.genrank.com/ko-kr/c/products-sports-running))

## 예시 결과 — 268mm · 발볼 107mm를 재면 (2026-53주 스냅샷 · 첫 HTML·첫 화면에 같은 카드를 넣어요)

`268mm · 발볼 107mm → 남성 2E · 넓음 · 신발 사이즈 후보 270mm`로 재면 발볼 넓은 사이즈(2E)가 확인된 모델만 남아요. 첫 화면 '예시 결과' 카드와 [예시 결과 바로 열기](https://zmrdltl.github.io/widefit/?len=268&width=107&gender=m#cross) 링크, 첫 HTML(`index.html`의 `example-result` 블록 — `npm run build` prebuild가 스냅샷에서 매번 다시 씀)이 같은 결과를 보여 줘요.

**AI 추천 30개 중 내 넓음(2E) 발 기준 후보 8개 · 사이즈 범위 확인 4개, 나머지 4개는 매장에서 확인**

| 걸러진 모델(앱 목록 상위 5개) | 옵션 | 근거 등급 | 270mm 확인 범위 | 폭 근거 링크 | GenRank 원문 |
|---|---|---|---|---|---|
| 아식스 노바블라스트5 | 2E | 제조사 공식 | 미확인 | [남성 2E 공식몰](https://www.asics.co.kr/p/21559) | [모델 페이지](https://www.genrank.com/ko-kr/e/%EC%95%84%EC%8B%9D%EC%8A%A4-%EB%85%B8%EB%B0%94%EB%B8%94%EB%9D%BC%EC%8A%A4%ED%8A%B85) |
| 나이키 페가수스 41 | 와이드 · 엑스트라 와이드 | 판매처 참고 (엑스트라 와이드 공식 가이드) | 미확인 | [엑스트라 와이드 가이드](https://www.nike.com/kr/a/best-shoes-for-distance-running) | [모델 페이지](https://www.genrank.com/ko-kr/e/%EB%82%98%EC%9D%B4%ED%82%A4-%ED%8E%98%EA%B0%80%EC%88%98%EC%8A%A4-41) |
| 호카 본디 9 | 와이드 · 엑스트라 와이드 | 과거 확인 · 링크 종료 | 미확인 | [HOKA 공식 브랜드스토어(운영 종료 안내)](https://brand.naver.com/hoka) | [모델 페이지](https://www.genrank.com/ko-kr/e/%ED%98%B8%EC%B9%B4-%EB%B3%B8%EB%94%94-9) |
| ASICS Novablast 6 | 2E | 제조사 공식 | **250–290mm 확인** | [남성 2E 공식몰](https://www.asics.co.kr/p/22796) | [모델 페이지](https://www.genrank.com/ko-kr/e/asics-novablast-6-2) |
| 나이키 페가수스42 | 와이드 | 제조사 공식 | 미확인 | [남성 와이드 공식몰](https://www.nike.com/kr/t/%EB%82%98%EC%9D%B4%ED%82%A4-%ED%8E%98%EA%B0%80%EC%88%98%EC%8A%A4-42-%EB%82%A8%EC%84%B1-%EB%A1%9C%EB%93%9C-%EB%9F%AC%EB%8B%9D%ED%99%94%EC%99%80%EC%9D%B4%EB%93%9C-XuHjeH83/IR1228-001) | [모델 페이지](https://www.genrank.com/ko-kr/e/%EB%82%98%EC%9D%B4%ED%82%A4-%ED%8E%98%EA%B0%80%EC%88%98%EC%8A%A442) |

**신발 사이즈 270mm가 확인 범위 안인 모델 4개**: ASICS Novablast 6(250–290mm · 제조사 공식) · 아식스 젤 님버스 28(250–290mm · 판매처 참고) · 뉴발란스 1080 v15(250–300mm · 제조사 공식) · Brooks Adrenaline GTS(250–300mm · 판매처 참고). 나머지 4개(아식스 노바블라스트5·나이키 페가수스 41·호카 본디 9·나이키 페가수스42)는 사이즈 범위 미확인이라 매장에서 확인해요 — 전체 8개는 [예시 결과 바로 열기](https://zmrdltl.github.io/widefit/?len=268&width=107&gender=m#cross)에서 필터된 채로 보여요.

매장 말하기 카드 문구: **“ASICS Novablast 6, 2E 270mm 있나요?”** (없으면 “아식스 노바블라스트5 2E 270mm도 보여주세요.”) — 라이브에서 268mm·107mm·남성 2E로 확인한 값이에요.

## 질문별로 직접 세어 본 수치 — 첫 HTML 정적 표 (2026-53주 · `index.html`의 `question-table` 블록)

`npm run build` prebuild(`buildQuestionTableHtml`)가 스냅샷의 답변 42편(러닝화 36편 + '발볼 넓은 사람' 6편)을 질문별로 세어 첫 HTML에 정적으로 넣어요. 질문 이름을 누르면 GenRank.com 원문 질문으로 가요.

| 질문 (GenRank 원문) | 답변 | 발볼 언급 | 2E·4E 폭 표기 |
|---|---:|---:|---:|
| [발볼 넓은 사람한테 편한 운동화 추천해 줘 ↗](https://www.genrank.com/ko-kr/q/fashion-shoes-best-wide-feet) (발볼 질문) | 6편 | 6/6 (100%) | 6/6 (100%) |
| [러닝 입문자에게 좋은 러닝화는? ↗](https://www.genrank.com/ko-kr/q/running-shoes-beginners-ko) | 6편 | 6/6 (100%) | 1/6 (17%) |
| [요즘 많이 신는 러닝화 추천해 줘 ↗](https://www.genrank.com/ko-kr/q/sports-running-best-general) | 6편 | 4/6 (67%) | 1/6 (17%) |
| [가성비 좋은 러닝화는? ↗](https://www.genrank.com/ko-kr/q/running-shoes-offer-value-money-ko) | 6편 | 6/6 (100%) | 2/6 (33%) |
| [무릎 부담 적은 쿠션 러닝화 추천해 줘 ↗](https://www.genrank.com/ko-kr/q/sports-running-best-general-3) | 6편 | 4/6 (67%) | 2/6 (33%) |
| [마라톤 대회용 카본 러닝화 추천해 줘 ↗](https://www.genrank.com/ko-kr/q/sports-running-best-general-2) | 6편 | 5/6 (83%) | 0/6 (0%) |
| [러닝과 근력 운동을 같이 하는 하이브리드 트레이닝용 운동화 추천해 줘 ↗](https://www.genrank.com/ko-kr/q/proposal-ko-4f8bf187) | 6편 | 2/6 (33%) | 0/6 (0%) |
| **러닝화 6개 질문 합계** | **36편** | **27/36 (75%)** | **6/36 (17%)** |

- '발볼 언급'은 답변 원문에 '발볼·넓은 사이즈'가 나온 답, '2E·4E 폭 표기'는 2E 또는 4E가 나온 답의 수예요. '발볼 넓은 사람' 질문은 '신발 및 스니커즈' 카테고리에 따로 있어요.
- (2026-53주 기준 예시) AI별로는 각 AI가 추천한 모델(분모) 중 **남성 발볼 넓은 사이즈(2E·와이드·4E·엑스트라 와이드 등) 근거가 확인된 모델(분자 — 제조사 공식·판매처 참고·과거 확인)**의 비율이 **최고 45%(5/11) ↔ 최저 0%(0/5)**로 갈려요(이름은 아래 'AI 성적표' 표에만 적어요).

## 화면 — 최신 빌드 모바일 390px 4컷 (2026-53주 · 2027-01-02 로컬 캡처)

| 첫 화면 (390×844 로컬 빌드) | 측정 결과 (268mm · 107mm → 2E · 넓음) |
|---|---|
| ![첫 화면](docs/screenshots/01-first-screen.png) | ![측정 결과](docs/screenshots/02-measure-demo.png) |
| **추천 신발 목록 (2E 필터 · 후보 8개 · 모델별 근거·GenRank 링크)** | **브랜드별 비교 (브랜드별 발볼 사각지대 · 모델 GenRank 원문)** |
| ![추천 신발 목록](docs/screenshots/03-cross-table.png) | ![브랜드별 비교](docs/screenshots/16-brand-report.png) |
| **지난주 변화 탭 (2026-52주 → 2026-53주 자동 비교)** | **AI별 비교 (숫자 옆 GenRank 질문 원문 링크)** |
| ![지난주 변화](docs/screenshots/15-week-diff.png) | ![AI별 비교](docs/screenshots/11-ai-report.png) |

- **데스크톱 1440×900 첫 화면** [실제 화면](docs/screenshots/desktop-01-first.png)에서 발 재기와 답변 대조는 왼쪽, 예시 라벨은 오른쪽에 있어요. `scripts/screenshots.py`로 양쪽 배치와 320·360·390·430px 가로 넘침을 확인해요.

## 주소별 검색 메타 실측 (`curl` · 라이브 HTTP 200 · `<title>`·`<meta description>`·`og:image`가 주소마다 다름)

| 주소 | HTTP | `<title>` | `<meta description>` | `og:image` |
|---|---:|---|---|---|
| `/widefit/` | **200** | 한치수 — 내 발볼로 고르는 AI 추천 러닝화 · 2E와 4E 사이즈 비교 | 발볼과 사이즈로 AI 답변과 제조사·판매처 기록을 대조해요. AI가 추천한 러닝화 30개 중 발볼 넓은 사이즈 옵션이 있는 8개 모델(제조사 공식 4개·판매처 참고 3개·과거 확인 1개, 이 중 2E 5개·4E 3개 중복 포함)의 근거를 확인하세요. 매장 말하기 카드 문구 복사까지. 출처: GenRank.com | `og-image.png` |
| `/widefit/model/asics-novablast-6-2/` | **200** | ASICS Novablast 6 — 발볼 넓은 사이즈 확인 · 한치수 | ASICS Novablast 6(ASICS) — GenRank.com AI가 추천한 러닝화(추천 3회). 발볼 넓은 사이즈 2E (2E 250–290mm) (제조사 공식). 출처: GenRank.com 2026-12-27 주 측정. | `og/m-126e146563.png` |
| `/widefit/model/%EC%95%84%EC%8B%9D%EC%8A%A4-%EB%85%B8%EB%B0%94%EB%B8%94%EB%9D%BC%EC%8A%A4%ED%8A%B85/` | **200** | 아식스 노바블라스트5 — 발볼 넓은 사이즈 확인 · 한치수 | 아식스 노바블라스트5(ASICS) — GenRank.com AI가 추천한 러닝화(추천 4회). 발볼 넓은 사이즈 2E (제조사 공식). 출처: GenRank.com 2026-12-27 주 측정. | `og/m-9d248eb1f1.png` |
| `/widefit/brand/asics/` | **200** | ASICS 러닝화 발볼 넓은 사이즈 — 9개 중 3개 확인 · 한치수 | ASICS 러닝화 9개 중 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델은 3개(33%)예요. 제조사 공식 2개·판매처 참고 1개·과거 확인 0개·확인 못 함 4개·없음 2개. GenRank.com AI가 추천한 러닝화 안에서 집계한 표본이에요. 출처: GenRank.com | `og/b-7f0314205d.png` |
| `/widefit/width/2e/` | **200** | 2E(넓음) 러닝화 8개 — 발볼 넓은 사이즈가 확인된 모델 · 한치수 | GenRank.com AI가 추천한 러닝화 30개 중 남성 2E(넓음) 기준 발볼 넓은 사이즈가 확인된 모델 8개를 모았어요. 모델별 옵션·근거 등급·사이즈 범위를 나란히 보고, 신용카드로 내 발볼을 재서 걸러 보세요. 출처: GenRank.com | `og/w-2e.png` |
| `/widefit/question/sports-running-best-general/` | **200** | 요즘 많이 신는 러닝화 추천해 줘 — AI 답변 살펴보기 · 한치수 | 요즘 많이 신는 러닝화 추천해 줘 — GenRank.com 질문 답변 6편 중 발볼 관련 언급 4편. 이 질문에 나온 러닝화 모델과 발볼 넓은 사이즈를 한치수에서 봐요. | `og/q-f6eda1ffaf.png` |

- 실측: 라이브 6개 주소 모두 **HTTP 200**, `<title>`·`<meta description>`·`<link rel="canonical">`·`og:image`가 주소마다 서로 달라요. og:image 45장(`public/og/*.png`, 1200×630 PNG)도 각각 **HTTP 200**과 PNG 서명을 확인했어요(`m-` 모델 30 · `q-` 질문 8 · `w-` 발볼 2 · `b-` 브랜드 5).
- 만드는 법: `node scripts/export-og-specs.mjs` → `python3 scripts/make-page-og.py` (`npm run og:pages`). 스냅샷에서 주소별 제목·근거·측정 주를 읽어 그림을 만들고, `scripts/page-og-manifest.json`을 `build-static-pages.mjs`가 읽어 각 정적 페이지의 `og:image`·`twitter:image`·JSON-LD `image`에 넣어요. 매니페스트에 없는 새 주 모델은 루트 `og-image.png`로 폴백해요.


## 안정성 — 빈 결과·느린 응답·API 실패 처리 (실제 코드)

| 상황 | 파일 · 함수 | 화면 처리 (실제 코드) |
|---|---|---|
| 빈 결과 (필터에 맞는 모델 0개) | `src/ui/cross-table.ts` `mountCrossTable()` → `update()`의 `if (shown.length === 0)` | `emptyEl.hidden = false`로 안내 표시 — 여성 와이드 보류 / 확인 범위 밖 제외(`확인 범위 안에 드는 신발이 없어요…`) / 4E 옵션 미확인(`아주 넓음(4E)에 맞는 4E 옵션 모델이 아직 확인되지 않았어요…`) / 일반(`내 발볼에 맞는 모델이 없어요. “전체”로 바꾸거나 확인하지 못한 모델을 매장에서 물어보세요.`) 4갈래 |
| 빈 비교 (AI별·브랜드별 모델 없음) | `src/ui/ai-report.ts` `mountAiReport()` · `src/ui/brand-report.ts` `mountBrandReport()` | `이 스냅샷에는 AI별 추천 목록이 없어 비교를 만들지 않았어요.` · `이 스냅샷에는 브랜드별로 비교할 모델이 없어 비교 카드를 만들지 않았어요.` |
| 이전 주 없음 (지난주 변화) | `src/ui/week-diff-view.ts` `mountWeekDiffUnavailable()` · `src/main.ts`의 `pickWeekPair()` | 비교할 이전 주 스냅샷이 없으면 빈 안내만 남겨요 |
| 느린 응답 (1.8초) | `src/ui/status.ts` `mountStatus()` `slowTimer` (`slowMs = 1800`) | `응답이 조금 느려요. 최신 측정 주를 확인하는 중이에요… 지금은 2026-12-27 (2026-53주) 측정 자료로 보여 드려요.` + 꼬리말 `응답 지연 확인 중` |
| 응답 없음 (6초) | `src/ui/status.ts` `abortTimer` (`timeoutMs = 6000`) → `showFailure('최신 측정 주 확인이 늦어지고 있어요(응답 없음).')` | `최신 측정 주 확인이 늦어지고 있어요(응답 없음). …` + `다시 확인` 버튼 |
| HTTP 실패 (4xx·5xx) | `src/ui/status.ts` `check()`의 `if (!res.ok)` → `showFailure()` | `최신 측정 주를 확인하지 못했어요(응답 ${res.status}). …` + `다시 확인` |
| 연결 오류 | `src/ui/status.ts` `check()`의 `catch` → `showFailure()` | `최신 측정 주를 확인하지 못했어요(연결 오류). …` + `다시 확인` |
| 오프라인 | `src/ui/status.ts` `showOffline()` · `offline` 이벤트 → `invalidateInFlight()` | `인터넷이 끊겼어요. … 연결되면 최신 측정 주를 다시 확인해요. …` + `다시 확인` · 꼬리말 `오프라인 · 2026-53주 · 연결되면 자동으로 다시 확인해요` · `online` 이벤트로 `check()` 재시작 |
| 화면 오류 | `src/ui/status.ts` `showRuntimeError()` (`error`·`unhandledrejection`) | `화면을 그리는 데 문제가 생겼어요. 새로고침해 주세요. …` + `새로고침` · `invalidateInFlight()`로 진행 요청·타이머 취소 · 실제 uncaught error 로 발동·`새로고침` 리로드 복구까지 실재현 |

```ts
// src/ui/status.ts — 느린 응답·응답 없음·HTTP 실패 분기 (실제 코드)
slowTimer = window.setTimeout(() => { /* 1.8초: '응답이 조금 느려요…' */ }, slowMs);
abortTimer = window.setTimeout(() => {
  /* 6초: 요청 취소 후 */ showFailure('최신 측정 주 확인이 늦어지고 있어요(응답 없음).');
}, timeoutMs);
if (!res.ok) {
  clearTimers();
  activeController = null;
  showFailure(`최신 측정 주를 확인하지 못했어요(응답 ${res.status}).`);
  return;
}
```

```ts
// src/ui/cross-table.ts — update(): 빈 결과 안내 (실제 코드)
if (shown.length === 0) {
  emptyEl.hidden = false;
  if (useFilter && gradeInfo && result?.womenWideUnverified) {
    emptyEl.textContent = `여성 ${gradeInfo.gradeCode}(${gradeInfo.gradeLabel}) 기준에 맞는 모델은 아직 없어요. …`;
  } else if (useFilter && excluded.length > 0) {
    emptyEl.textContent = `확인 범위 안에 드는 신발이 없어요. 요청 사이즈 ${result?.requestedSizeMm ?? '—'}mm가 확인 범위를 넘는 모델 ${excluded.length}개는 아래 “확인 범위를 넘어 추천에서 뺀 모델”에 따로 모았어요. …`;
  } else {
    emptyEl.textContent = needs4E
      ? '아주 넓음(4E)에 맞는 4E 옵션 모델이 아직 확인되지 않았어요. …'
      : '내 발볼에 맞는 모델이 없어요. “전체”로 바꾸거나 확인하지 못한 모델을 매장에서 물어보세요.';
  }
}
```

> **r2 실재현(2026-12-30 · 같은 후보 로컬 빌드 · Playwright Chromium)**: 빈 결과 4갈래를 모두 실제 렌더로 확인했어요 — ① 여성 와이드 보류 `?len=240&width=95&gender=w` ② 확인 범위 밖 `brand/뉴발란스/?len=320&width=114&gender=m`("확인 범위 안에 드는 신발이 없어요. 요청 사이즈 320mm가 …") ③ 4E 미확인 `brand/아디다스/?len=268&width=110&gender=m`("4E 옵션 모델이 아직 확인되지 않았어요") ④ 일반 `brand/아디다스/?len=268&width=107&gender=m`("내 발볼에 맞는 모델이 없어요"). 상태 배너는 헤더 안(문서 y 54)에 떠서 첫 화면에서 바로 보이고, 로딩(높이 61px)·지연(1.8초)·타임아웃(81px, `다시 확인`)·HTTP 503(81px, `다시 확인`)·오프라인(100px, `다시 확인`)·화면 오류(`showRuntimeError`, 실제 uncaught error 로 발동 · `새로고침` · 뒤늦은 offline 이벤트가 덮지 않는 잠금 확인)를 모두 재현했어요. `다시 확인`·`online` 자동 재확인·`새로고침` 리로드 뒤 배너가 사라지고 꼬리말이 `정상 연결`로 돌아오는 복구 4가지를 확인했어요(28/28 검사 통과 · `qa-max-loop-r2/scripts/repro_states.py`·`state-repro-report.json`). 캡처 `docs/screenshots/10-offline-notice.png`(오프라인 배너)·`17-error-notice.png`(503 오류 배너)는 이번 새 디자인 빌드에서 찍은 것이고, 모두 같은 후보 캡처예요.

## GenRank.com 연결 — 숫자·모델 바로 옆 인라인 원문 링크 (2026-12-29)

| 화면 | 숫자 | 바로 옆 GenRank.com 원문 링크 |
|---|---|---|
| 인사이트 카드 | 발볼 언급 **27/36편 · 75%** | 질문별 개수 링크 6개 — `러닝 입문자에게 좋은 러… 6/6 ↗` · `요즘 많이 신는 러닝화 4/6 ↗` · `가성비 좋은 러닝화는 6/6 ↗` · `무릎 부담 적은 쿠션 러… 4/6 ↗` · `마라톤 대회용 카본 러닝화 5/6 ↗` · `러닝과 근력 운동을 같이… 2/6 ↗` |
| 인사이트 카드 | 2E·4E 폭 표기 **6/36편 · 17%** | 질문별 개수 링크 4개 — `러닝 입문자 1/6` · `요즘 많이 신는 1/6` · `가성비 2/6` · `무릎 부담 2/6` |
| 인사이트 카드 | 추천 모델 30개 · 근거 등급 4·3·1·17·5 | 근거를 붙인 모델 8개의 GenRank 모델 원문 링크 |
| AI별 비교 | 각 AI 줄 (예: `5/11개 · 45%`) | 그 AI가 답한 질문 6개의 GenRank 질문 원문 링크 |
| 브랜드별 비교 | 각 브랜드 줄 (예: `ASICS 3/9개 · 33%`) | 그 브랜드 모델 9개의 GenRank 모델 원문 링크 (아디다스 0/5는 5개) |
| 03 구매 전 꼭 확인할 것 | 6개 수치 각각 | fact별 GenRank 질문·카테고리 링크 (`unspokenLinks()` — u1·u2 질문별 개수, u3·u4 발볼 질문, u5 러닝화 질문 6개, u6 카테고리 2개) |
| 02 모델 행 | 모델마다 | `GenRank.com 모델 페이지 ↗` + `언급 질문 GenRank 원문: … ↗` |
| 답변 근거 드로어 | 답변마다 | `GenRank.com 질문 페이지 ↗` + 언급 모델 GenRank 링크 |
| 정적 /model/·/question/ 페이지 | 첫 HTML | `GenRank.com 모델 페이지 ↗` · `GenRank.com 질문 페이지 ↗` |

## 다시 찾아올 이유 — 매주 월요일 갱신 + 찜한 모델 변화 알림

- `.github/workflows/weekly-genrank-refresh.yml`이 **매주 월요일 09:00 KST(`0 0 * * 1`)**에 새 측정 주를 받아 스냅샷·정적 페이지·메타를 다시 만들고, 테스트가 통과하면 커밋·배포해요.
- 다음 방문에 `다시 오면 이어서`가 지난 방문과 지금 스냅샷을 비교해 새 주 알림과 새로 들어온·빠진 모델, 발볼 넓은 사이즈가 새로 확인된·빠진 모델을 보여 줘요.
- **찜한 모델에는 그 모델의 변화만 따로 붙어요** — `src/ui/revisit.ts` `favoriteChangeNote()`: `이번 주에 발볼 넓은 사이즈가 새로 확인됐어요` · `이번 주에 발볼 넓은 사이즈 확인이 빠졌어요` · `이번 주에 AI 추천 목록에 새로 들어왔어요` · `이번 주 추천 목록에서 빠졌어요`.
- `지난주 변화` 탭은 `data/genrank-*.snapshot.json`에서 최신 2주를 자동으로 골라 비교해요(하드코딩 숫자 0).

---

## 쓰는 GenRank.com API v2 경로 4종 (전부 GET · `language=ko`)

| 단계 | 경로 | 하는 일 |
|---|---|---|
| 1 | `GET /runs?language=ko&weeks=4` | 최신 `completed` 측정 주 확인 |
| 2 | `GET /categories/products-sports-running/questions?limit=200` | 카테고리 질문 7개(러닝화 6개·러닝 벨트 1개) 받기 |
| 3 | `GET /categories?q=신발` → `GET /categories/{key}/questions?limit=200` | 발볼 질문(`fashion-shoes-best-wide-feet`) 찾기 |
| 4 | `GET /questions/{slug}/results?week={weekStart}` ×8 (2026-53주 예: `2026-12-27`) | 답 원문·엔티티·인용·4주 셀 받기 |

## 주간 `/runs` 갱신 구조

1. 일요일마다 새 측정 주가 올라와요. `scripts/fetch-genrank.mjs`가 `GET /runs`로 최신 `completed` 주를 먼저 찾아요.
2. 같은 주면 질문과 답변을 다시 받지 않아요. 새 주의 답변 수, 패널, 모델 연결을 확인한 뒤에만 `src/data/snapshot.json`과 주별 사본을 바꿔요.
3. `npm run build`가 `public/snapshot-meta.json`·`sitemap.xml`(정적 주소 46개)을 스냅샷에서 같이 만들고, 빌드 뒤 `dist/model/<slug>/index.html` 30개·`dist/question/<slug>/index.html` 8개·`dist/width/<2e|4e>/index.html` 2개·`dist/brand/<slug>/index.html` 5개·`dist/404.html`을 생성해요.
4. `main`에 푸시하면 GitHub Actions가 `npm test` → `npm run build` → GitHub Pages 배포까지 해요.
5. 화면은 열릴 때 `snapshot-meta.json`을 한 번 확인해요. edition과 weekStart(실제 달력 날짜)를 함께 비교해서 더 새 주일 때만 "새 주 측정이 나왔어요" 안내와 새로고침 버튼을 띄우고,
   지난 방문에 본 추천 목록과 비교해 새로 들어온·빠진 모델을 보여 줘요. 오래된 응답·잘못된 날짜·충돌이면 새 주로 오표시하지 않고 기존 기록을 보존해요.
   예전 버전이 저장한 기록처럼 edition은 `2026-52주`로 유효한데 weekStart만 빠진 경우(`legacy_missing`)는 손상·충돌과 구분해서, 새 주 알림과 추가·삭제 목록 없이 지금 측정 주를 새 기준선으로 조용히 맞춰요. 찜한 모델·측정 기록·저장한 카드는 그대로 보존되고, 그 다음 주부터 새 주 알림이 다시 작동해요.

```bash
GENRANK_API_KEY=<키> node scripts/fetch-genrank.mjs          # /runs로 최신 completed 주를 찾아 수집
cp data/genrank-<주>.snapshot.json src/data/snapshot.json    # 화면용 스냅샷 교체
npm run og && npm run og:pages                               # 대표·상세 공유 그림과 주소 매핑 (Python Playwright와 Chromium 필요)
npm run build                                                # 메타·사이트맵과 정적 페이지 생성
```

## 주간 자동 갱신

매주 월요일 09:00 KST(00:00 UTC)에 `.github/workflows/weekly-genrank-refresh.yml`이 돌아요. `workflow_dispatch`로 수동 실행할 수 있고, `week` 입력에 측정 주 시작일(`YYYY-MM-DD`)을 넣으면 그 주를 지정해 확인해요.

1. `GENRANK_API_KEY` 시크릿으로 `node scripts/weekly-refresh.mjs`를 실행해 `scripts/fetch-genrank.mjs`가 최신 완료 주를 받아 `data/genrank-<주>.snapshot.json`을 만들어요.
2. 새 주에만 `src/data/snapshot.json`을 바꾸고 `npm run og`와 `npm run og:pages`로 대표·상세 공유 그림과 주소 매핑을 다시 만들어요. 이어서 `npm run build`로 사이트맵, 주차 정보와 정적 페이지를 갱신해요.
3. 새 스냅샷으로 `npm test`가 통과하면 `github-actions[bot]`이 스냅샷·메타·sitemap·공유 그림과 매핑을 커밋·푸시하고, `gh workflow run deploy-pages.yml`로 Pages 배포를 이어서 실행해요. `GITHUB_TOKEN` 푸시는 다른 워크플로를 깨우지 않아서 배포를 따로 호출해요.
4. `npm test`가 실패하면 main에는 커밋하지 않고, 새 스냅샷을 `genrank-snapshot-<주>` 아티팩트로 남겨요. 고정 수치 회귀 테스트는 2026-52주 기준선(`skipIf`)에서만 돌고, 일반 불변조건 테스트(스키마·집계 정합·정적 생성 일치)는 새 주에서도 그대로 돌아서 정상적인 새 주 데이터(`2026-53주` 등)면 그대로 통과해요. 확인표(`data/wide-options.json`)에 아직 없는 새 모델이 들어오면 wide는 `확인 못 함`·빈 옵션으로 두고, 브랜드는 모델 이름 앞부분에서 읽어요(확인표 `brand` 값이 있으면 그것을 먼저 씀). prebuild가 `index.html`의 설명·OG·JSON-LD도 새 스냅샷 수치로 맞추고 커밋에 포함해요.
5. `--week` 입력은 일요일 날짜(실제 달력)만 받고, 값 없는 `--week`·`--week=`·알 수 없는 인자는 API 호출·파일 쓰기 전에 종료 코드 2로 바로 끝나요. `fetch-genrank.mjs`가 실제로 새로 쓴 스냅샷 파일 경로 하나만 임시 경로 파일로 돌려받아 그 파일에 요청 주차를 직접 대조해요(data 폴더 전체를 다시 훑지 않음). 요청한 주차와 새로 받은 스냅샷의 `weekStart`가 다르면 스냅샷을 바꾸지 않고 실패로 끝나요. 후보 스냅샷은 `weekStart`(일요일)·`edition`(YYYY-NN주, 연도 일치)·모델·질문 배열이 비어 있지 않아야 해요.
6. 커밋·푸시는 `github.ref == 'refs/heads/main'`일 때만 해요. 다른 브랜치에서 `workflow_dispatch`를 돌리면 안내만 남기고 `HEAD:main`으로 푸시하지 않아요.
7. `GENRANK_API_KEY` 시크릿이 없으면 건너뛰고 안내만 남겨요. GenRank API v2는 키 없이 401을 돌려줘서 공개 엔드포인트로 대체할 수 없어요. Settings → Secrets and variables → Actions → New repository secret에 `GENRANK_API_KEY`를 등록해 주세요.

로컬에서 같은 일을 하려면 `GENRANK_API_KEY=<키> npm run refresh:weekly` (또는 `-- --week 2026-12-27`)를 실행해요.

## 테스트

2027-01-02 로컬 빌드에서 Node 24.24.0으로 확인한 결과예요.

```
Test Files  34 passed (34)
Tests       488 passed | 49 skipped (537)
```

(2026-12-29 당시에는 32 files · 406 passed + 48 skipped(454)였어요.)

건너뛴 49건 중 48건은 52주 데이터에서 별도로 통과했어요. 나머지 1건은 저장소에 포함하지 않는 원본 응답 파일이 필요해요.

---

## 1. 왜 만들었나

러닝화를 사기 전에 AI에게 물어보면 모델 이름은 잘 알려 줘요. 그런데 그 모델에 2E·4E 같은 발볼 넓은 사이즈가 있는지는 거의 말해 주지 않아요.

발볼이 넓은 사람은 매장에 가서야 "이 모델은 발볼 넓은 사이즈가 없어요"를 듣거나, 길이를 키워 사서 뒤꿈치가 뜨는 신발을 사게 돼요.

한치수는 두 조각을 이어 붙여요.

1. 신용카드 한 장으로 발 길이·발볼을 재고 발볼 등급(보통·넓음·아주 넓음)을 감 잡아요.
2. GenRank.com이 AI 답변에서 집계한 러닝화 30개에 옵션·성별별로 확인한 **발볼 넓은 사이즈 입증 등급(제조사 공식 / 판매처 참고 / 과거 확인 / 확인 못 함 / 없음)** 을 나란히 놓아요.
3. 내 발볼 등급에 맞는 모델만 골라, 매장에서 그대로 보여 줄 **말하기 카드**("ASICS Novablast 6, 2E 270mm 있나요?")를 복사해 줘요.

---

## 2. GenRank 실측이 가설을 바꾼 지점 (2026-52주 기준선 · 2026-12-20 주, 방법론 7.2)

처음 가설은 "러닝화 추천 답변은 발볼을 말하지 않는다(0편)"였는데, GenRank API v2 원문을 세어 보니 달랐어요.

> 이 절의 실측 표와 성적표·브랜드 비교 표는 **2026-52주 기준선(2026-12-20)** 기록이에요. 2026-53주(2026-12-27) 기준 기록 값은 발볼 언급 **27/36(75%)** · 2E·4E 표기 **6/36(17%)**, 모델 **30개** = 제조사 공식 4 · 판매처 참고 3 · 과거 확인 1 · 확인 못 함 17 · 없음 5, 인용 269건·89도메인이에요. 아래 52주 표 뒤에 2026-53주 현행 성적표·브랜드 비교 표를 따로 적었어요.

| 지표 | 실측 |
|---|---|
| 러닝화 질문 6개·답변 36편 중 '발볼·넓은 사이즈'를 말한 답 | **28/36편 (78%)** — 대부분 "발볼이 넓으면 넓은 사이즈를 고르라"는 일반 조언 또는 발볼 정보 요청 |
| 그중 **'2E·4E' 폭 표기까지 꺼낸 답** | **5/36편 (14%)** — 예: "아식스 젤 컨텐드 8처럼 와이드(4E 등) 옵션"(Claude), "뉴발란스 480 (4E)" |
| '발볼 넓은 사람' 질문 답변 중 2E·4E·넓은 사이즈를 말한 답 | **6/6편 (100%)** — 넓은 사이즈 전용 모델명 14개 등장 |
| 러닝화 질문 모델 150개 ↔ 발볼 질문 모델 40개 교집합 | **8개** (AI 3곳 이상이 부른 러닝화 모델 15개 중 교집합은 **2개** — 호카 본디 9, NB 1080 시리즈) |
| 러닝화 질문 6개 중 '발볼'을 물은 질문 | **0개** |
| GenRank에 '러닝화 × 발볼'을 함께 물은 질문 | **0개** (러닝화·발볼 질문이 서로 다른 카테고리로 분리) |
| 인용 출처 | 답변 48편 전부 인용(총 **313건**, 도메인 99곳) — 상위 `product.shopping.naver.com` 69 · `blog.naver.com` 33 · `youtube.com` 24 |

그래서 화면 첫 흐름에 **AI 추천에 빠진 것** 카드를 넣었어요. 2026-52주 기준선에서는 발볼 언급 78% vs 2E·4E 표기 14%, 추천 28개 = 제조사 공식 5 · 판매처 참고 7 · 과거 확인 1 · 확인 못 함 10 · 없음 5였고, 2026-53주 기준 기록에서는 발볼 언급 75% vs 2E·4E 표기 17%, 추천 30개 = 제조사 공식 4 · 판매처 참고 3 · 과거 확인 1 · 확인 못 함 17 · 없음 5예요.
문장도 이렇게 바꿨어요: **"AI는 발볼을 안 말하는 게 아니라, 모델·사이즈별 2E/4E는 거의 말하지 않는다."**

### AI별 발볼 넓은 신발 추천 비교 (2026-52주 기준선 · 남성 2E 기준)

AI가 추천한 러닝화 중 두 곳 이상이 추천한 모델 28개 안에서, 각 AI가 부른 모델의 발볼 넓은 사이즈(남성 2E 기준)가 확인된 모델 수와 비율이에요. 분자는 `footEvidenceTier`가 `official`·`retailer`·`past_record`인 모델(제조사 공식·판매처 참고·과거 확인), 분모는 그 AI가 부른 28개 안의 모델이에요.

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

### 브랜드별 발볼 사각지대 (2026-52주 기준선 · 남성 2E 기준 · 모델 2개 이상 브랜드)

같은 28개 모델을 브랜드로 나눠 모델 수(분모)와 발볼 넓은 사이즈가 확인된 모델 수(분자)를 비교한 값이에요. 확인 수 = 제조사 공식 + 판매처 참고 + 과거 확인.

| 브랜드 | 모델 수 | 확인 | 비율 | 제조사 공식 | 판매처 참고 | 과거 확인 | 확인 못 함 | 없음 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 호카 | 3 | 3 | 100% | 0 | 2 | 1 | 0 | 0 |
| 나이키 | 8 | 4 | 50% | 2 | 2 | 0 | 2 | 2 |
| ASICS | 6 | 3 | 50% | 2 | 1 | 0 | 1 | 2 |
| 뉴발란스 | 4 | 2 | 50% | 1 | 1 | 0 | 2 | 0 |
| 아디다스 | 4 | 1 | 25% | 0 | 1 | 0 | 3 | 0 |

모델이 1개뿐인 3곳(브룩스 1/1 판매처 참고 · 리복 0/1 없음 · 미즈노 0/1 확인 못 함)은 비교에서 빼고 따로 적어요. 호카 3/3에는 과거 확인(본디 9)이 1개 포함돼요. 이 28개 표본 안에서만 집계한 값이라 브랜드 전체 제품군 비교가 아니에요.

### 2026-53주 현행 — AI별 발볼 넓은 신발 추천 비교 (남성 2E 기준)

2026-53주(2026-12-27) 기준 기록 스냅샷에서 계산한 값이에요. AI가 추천한 러닝화 중 두 곳 이상이 추천한 모델 **30개**가 기준이에요.

| AI (제공사) | 발볼 넓은 사이즈 확인 | 비율 | 제조사 공식 | 판매처 참고 | 과거 확인 | 확인 못 함 | 없음 |
|---|---:|---:|---:|---:|---:|---:|---:|
| GPT-6 Luna (OpenAI) | 5/11개 | 45% | 3 | 1 | 1 | 3 | 3 |
| Google AI Overviews (Google) | 4/12개 | 33% | 1 | 2 | 1 | 6 | 2 |
| Naver AI Briefing (Naver) | 4/12개 | 33% | 3 | 1 | 0 | 6 | 2 |
| Claude Haiku 5.5 (Anthropic) | 7/27개 | 26% | 3 | 3 | 1 | 16 | 4 |
| Gemini 3.5 Flash-Lite (Google) | 1/16개 | 6% | 1 | 0 | 0 | 12 | 3 |
| Naver AI Tab (Naver) | 0/5개 | 0% | 0 | 0 | 0 | 3 | 2 |

- 한 줄 인사이트: `이 30개 모델 안에서, 언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI는 GPT-6 Luna(11개 중 5개, 45%)이고, 비율이 가장 낮은 AI는 Naver AI Tab(5개 중 0개, 0%)예요. (확인된 모델 개수는 Claude Haiku 5.5가 7개로 가장 많아요.)`
- 분모 합 83 = 모델별 `aiCount` 합 83(모델 30개).

### 2026-53주 현행 — 브랜드별 발볼 사각지대 (남성 2E 기준 · 모델 2개 이상 브랜드)

| 브랜드 | 모델 수 | 확인 | 비율 | 제조사 공식 | 판매처 참고 | 과거 확인 | 확인 못 함 | 없음 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ASICS | 9 | 3 | 33% | 2 | 1 | 0 | 4 | 2 |
| 나이키 | 6 | 2 | 33% | 1 | 1 | 0 | 2 | 2 |
| 뉴발란스 | 3 | 1 | 33% | 1 | 0 | 0 | 2 | 0 |
| 호카 | 4 | 1 | 25% | 0 | 0 | 1 | 3 | 0 |
| 아디다스 | 5 | 0 | 0% | 0 | 0 | 0 | 5 | 0 |

모델이 1개뿐인 3곳(브룩스 1/1 판매처 참고 · 리복 0/1 없음 · 미즈노 0/1 확인 못 함)은 비교에서 빼요. 한 줄 인사이트: `이 30개 모델 안에서, 모델이 2개 이상인 브랜드 5곳 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 비율이 가장 높은 브랜드는 ASICS(9개 중 3개, 33%)이고, 가장 낮은 브랜드는 아디다스(5개 중 0개, 0%)예요. 나머지는 나이키 33% · 뉴발란스 33% · 호카 25%예요.` 확인 수 합은 8개(제조사 공식 4·판매처 참고 3·과거 확인 1)예요.

### 발볼 넓은 사이즈 확인 현황 (2026-53주 현행 · 2026-12-28 옵션·성별 근거 레코드 `optionEvidence` 일원화 · 단일 집계)

2026-53주 스냅샷 기준으로 AI가 추천한 러닝화는 **고유 모델 30개**예요(같은 품번 별칭 엔티티는 추천 목록에서 빼요). 2026-52주 기준선에서는 28개였어요.

| 근거 등급(남성·넓음 기준) | 모델 수 | 뜻 |
|---|---:|---|
| **제조사 공식** (`official`) | **4** | 클릭 가능한 최신 공식 링크가 그 성별·폭 옵션을 직접 입증 |
| **판매처 참고** (`retailer`) | **3** | 판매처·매물·리뷰·기사 참고(제조사 직접 입증 아님) |
| **과거 확인** (`past_record`) | **1** | 과거 확인 기록 — 링크 종료(호카 본디 9) |
| **확인 못 함** (`unconfirmed`) | **17** | 원문 차단(403)·아직 확인 전 |
| **없음** (`none`) | **5** | 제조사 공식 근거로 발볼 넓은 사이즈가 없다고 확인 |
| 합계 | **30** | 4 + 3 + 1 + 17 + 5 = 30 |

- **제조사 공식 4개**(남성 기준) — 아식스 노바블라스트5 2E, ASICS Novablast 6 2E, 나이키 페가수스42 와이드, 뉴발란스 1080 v15 2E·4E.
- **판매처 참고 3개** — 나이키 페가수스 41 와이드(엑스트라 와이드는 공식 가이드), 아식스 젤 님버스 28 2E(4E는 공식), Brooks Adrenaline GTS 2E·4E(2E는 250~300mm 확인, 4E는 범위 미확인).
- **과거 확인 1개** — 호카 본디 9: 2026-12-26 확인한 품번 기록은 남아 있지만 2026-12-27 접속 시 스토어 운영 종료 안내(`brand.naver.com/hoka`)가 떠서 지금은 원문을 열 수 없어요. 데이터는 지우지 않고 **과거 확인 · 링크 종료**로 분리해요.
- **확인 못 함 17개** — 링크 접근 차단(403) 2개(아디다스 아디오스 프로 4·Adidas Adizero Evo SL)는 공식몰 원문을 다시 열지 못해 **확인 못 함 (링크 차단 403)** 으로 두었어요. 나머지 15개는 세대 미특정 시리즈 5개(아식스 젤 님버스·아식스 젤 카야노 시리즈·아식스 노바블라스트 시리즈·뉴발란스 프레시폼 1080 시리즈·New Balance Fresh Foam X 1080 시리즈)와 아직 확인 전인 개별 모델 10개(아식스 젤 카야노·Nike Alphafly 3·Nike Vomero 18·아디다스 아디제로 드롭셋 프로·아디다스 슈퍼노바 라이즈 2·HOKA Bondi·호카 클리프톤·Hoka Clifton 10·미즈노 웨이브 라이더 30·Adidas Duramo Speed 2)예요.
- **없음 5개** — 제조사 공식 근거로 부재를 확인한 모델만 이렇게 표시해요: 나이키 하이브리드 RN, 나이키 줌X 베이퍼플라이 4, ASICS Metaspeed Sky Paris·Tokyo, 리복 나노 X5.
- **옵션·성별 입증 등급(`optionTier`)**: 모델 하나에 등급을 하나 붙이던 방식을 옵션·성별별 등급(`official` / `retailer` / `past_record` / `unconfirmed`)으로 나눴어요. 예: 젤 님버스 28은 `2E` 남성 `retailer`·`4E` 남성 `official`, 나이키 페가수스 41은 `와이드` 남성 `retailer`·`엑스트라 와이드` 남성 `official`, 호카 본디 9는 모두 `past_record`, Brooks Adrenaline GTS는 `2E`·`4E` 모두 `retailer`예요. 추천 판단(`fitsFoot`)과 표시(`wideSourceTier`)가 모두 이 등급을 먼저 봐요.
- **옵션·성별별 근거 레코드(`optionEvidence`)**: 옵션 → 성별 → `{ url, label, sku, checkedAt, linkStatus, tier, note, reference }`를 같은 레코드에 묶었어요. 링크 이름과 실제 이동 대상이 어긋나지 않게, 직접 입증 링크가 없는 옵션은 `url: null`로 두고 **`참고 근거 원문 미확인`**으로 표시해요. 다른 옵션·성별 링크는 `reference`에 정확한 이름으로만 붙여요 — 젤 님버스 28 남성 2E는 `다른 옵션 참고: 남성 4E 공식몰`, 페가수스 41 남성 와이드는 `다른 옵션 참고: 엑스트라 와이드 가이드`예요(2026-52주 기준선에서는 레볼루션 시리즈 8 남성 와이드가 `다른 옵션 참고: 여성 와이드 공식몰`이었어요). 교차표 행·모델 상세 패널·정적 30모델 페이지·매장 말하기 카드가 모두 같은 `resolveOptionEvidence()` / `evidenceViewOf()` 레코드를 읽어요.
- **과거 기록·링크 접근 상태·실제 재고 분리**: 링크 접근 불가(`past_record`·`closed`·`timeout`·`blocked`) 레코드는 확인 범위 안을 재고 보장처럼 말하지 않아요. 호카 본디 9는 **`과거 기록상 확인(실제 재고 미확인)`**과 별도 줄 `현재 링크 상태: 스토어 운영 종료 안내`로 나눠 보여 줘요.
- **단일 집계**: `scripts/lib/page-meta.mjs`의 `evidenceCountsForGrade()`가 성별·등급 기준 5버킷을 세고, 앱·정적 45페이지(+영문 별칭 4·404) + 첫 화면 메타·JSON-LD·README 수치가 모두 이 함수 결과를 써요. **남성 270mm/2E** 필터 기준 5버킷 합은 30(제조사 공식 4 + 판매처 참고 3 + 과거 확인 1 + 확인 못 함 17 + 없음 5), **남성 270mm/4E** 기준은 제조사 공식 3 + 판매처 참고 1 + 과거 확인 1 + 확인 못 함 17 + 없음 5 + 4E 옵션 없음 3 = 30이에요.
- **근거 링크 상태·입증 범위(2026-12-27 링크 점검 기록)**: 2026-53주 스냅샷 30개 모델의 대표 근거 상태는 별도 상태 기록 없음 27개(근거 URL 미기록 11개 포함), 종료 1개, 차단 2개, 시간초과 기록 0개; 실제 정상 응답 수 미확인이에요. 종료 1개는 스토어 운영 종료 안내(호카 본디 9), 차단 2개는 접근 차단(403)(아디다스 아디오스 프로 4·Adidas Adizero Evo SL)이고, 상태 기록 없는 27개 중 11개는 대표 근거 URL 자체가 없는 모델이에요(2026-52주 기준선에서는 28개 중 상태 미기록/정상 합계 24·종료 1·차단 2·시간 초과 1이었어요). `evidenceScope`에는 링크가 직접 입증하는 범위를 따로 적었어요(8개 모델) — 예: 젤 님버스 28 `남성 4E만 직접 입증(2E는 판매처 기준)`, 페가수스 41 `가이드는 일반·엑스트라 와이드만 명시(와이드는 판매처 매물 기준)`, 페가수스42 `남성·여성 와이드`, 1080 v15 `남성 2E·4E 공식 페이지 직접 확인(여성은 D만)`, Brooks Adrenaline GTS `남성 2E·4E(브룩스 남성 페이지 기준)`. 표시는 `현재 링크 상태: …`·`링크 입증 범위: …` 한 줄로 붙어요.
- **옵션별 사이즈 범위(`optionRanges`)**: 모델 공통 범위와 옵션별 범위가 다른 모델은 옵션별 `minMm`/`maxMm`을 따로 적었어요(ASICS Novablast 6 `2E` 250~290, 아식스 젤 님버스 28 `2E` 250~290·`4E` 250~295, 뉴발란스 1080 v15 `2E` 250~300·`4E` 255~300, Brooks Adrenaline GTS `2E` 250~300 — `4E`는 범위 미확인). 그래서 남성 250/118(4E)에서는 1080 v15가 범위 밖으로 빠지고 255/118(4E)에서는 범위 안에 들어가며, Brooks Adrenaline GTS 4E 250mm는 확인 범위 안이 아니라 미확인으로 표시돼요.

---

## 3. 쓰는 방법

1. **첫 화면**에서 남성 발볼과 사이즈를 고르면 위에서부터 일치한 모델 수, AI 답변 수, 폭 등급을 요구하면 빠지는 모델, 치수별 비교표가 나와요. 폭을 모르면 `내 발 재기 시작` 또는 `데모 사진으로 바로 해보기`를 눌러요.
2. **01 발 재기** — 평평한 바닥에 발과 신용카드를 나란히 두고 위에서 찍어요(또는 "데모 사진으로 해보기"). 사진 위 점 8개(카드 네 모서리 A–D, 발점 4개)를 맞추면 발 길이·발볼·±오차·발볼 등급이 나와요. 카메라 권한이 없으면 **줄자로 잰 값 직접 입력**.
3. **02 내 발에 맞는 신발** — 측정 전 기본 목록은 발볼 넓은 사이즈가 확인된 모델(제조사 공식·판매처 참고·과거 확인 8개)을 먼저 보여 주고 `없음`·`확인 못 함` 모델은 뒤로 모아요. 02 상단(모델 행의 첫 `2E` 배지보다 위)에 `2E = 넓음 · 4E = 아주 넓음 — 신발 회사 발볼 폭 표기예요.` 한 줄 풀이를 고정으로 보여 줘요. 측정하면 `발볼 넓은 버전(2E)이 나오는 신발` 필터가 자동으로 켜져요(버튼 문구는 남성 넓음 `2E`, 아주 넓음 `4E`, 여성은 `여성 ... D`·`2E`). 남성 2E·넓음 기준이면 전체 30개 중 **8개**, 남성 4E·아주 넓음 기준이면 **5개**만 남아요. 모델마다 `GenRank.com 모델 페이지 ↗`와 `모델 전용 주소`, `찜` 버튼, 그리고 옵션·성별별 근거 레코드의 링크(실제 대상 이름, 직접 링크가 없으면 `참고 근거 원문 미확인` + `다른 옵션 참고: …`)(등급·품번·확인일 2026-12-26)와 `링크 입증 범위: …`·`현재 링크 상태: …`·`과거 기록상 확인(실제 재고 미확인)` 메모가 붙어요. 필터가 켜지면 그 등급(2E·4E)에 맞는 옵션의 입증 등급을 보여 줘요. 요청 사이즈가 확인 범위 밖이면 "확인 범위를 넘어 추천에서 뺀 모델"로 따로 모아요.
4. **03 구매 전 꼭 확인할 것** — 위 실측 수치와 인용 출처 요약.
5. **04 매장 말하기 카드** — 측정값·사이즈 후보·"말해 보세요" 문구·확인 질문 3~4개를 한 장에 담았어요. `카드 문구 복사`·`카드 이미지 저장 (PNG)`·`이 카드 저장하기`·`결과 링크 복사` 버튼이 있어요. `결과 링크 복사`는 발 재기 결과 화면에도 있고, 숫자(발 길이·발볼 mm)·성별·고른 모델 slug만 주소에 담아요(`?len=268&width=107&gender=m&model=…` — 사진·이름 없음). 그 주소를 열면 같은 측정값·등급·추천·매장 카드가 그대로 복원돼요.
6. **다시 오면 이어서** — 최근 측정 숫자(최대 5개), 찜한 모델, 저장한 매장 카드(최대 6장)를 이 기기 브라우저에만 저장해요. 지난 측정과 비교한 변화와, 새 주 측정이 나왔을 때 바뀐 모델을 알려 줘요(오래된 캐시·충돌·날짜 누락이면 새 주 알림과 추가·삭제 목록을 만들지 않아요). 예전 버전처럼 weekStart만 빠진 기록은 알림 없이 지금 측정 주를 기준선으로 조용히 맞추고, 측정 기록·찜·카드는 그대로 둬요.
7. **모델·질문·브랜드·발볼 등급 전용 주소** — 모델마다 `/widefit/model/<slug>/`, 질문마다 `/widefit/question/<slug>/`, 발볼 등급마다 `/widefit/width/2e/`·`/widefit/width/4e/`, 주요 브랜드마다 `/widefit/brand/<slug>/`(모델 2개 이상인 5곳: 호카·나이키·ASICS·아디다스·뉴발란스) 정적 페이지가 따로 열려요(새로고침·직접 접근 OK, 예전 `?model=<slug>`·`?question=<slug>` 주소도 호환). 각 페이지에 고유 `<title>`·`description`·`canonical`·`OG`·`Twitter`·`JSON-LD`·첫 HTML 요약(실제 모델 목록·GenRank.com 링크)이 들어가고, 없는 slug는 안내와 `전체 목록으로`를 보여 줘요. `sitemap.xml`에 정적 주소 46개(첫 화면 + 발볼 등급 2 + 주요 브랜드 5 + 모델 30 + 질문 8)가 들어 있어요.
8. **브랜드별 발볼 사각지대 비교** — AI가 추천한 러닝화 30개를 브랜드로 나눠, 모델 수와 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델 수·비율을 비교해요(모델 2개 이상 5곳만 비교, 1개뿐인 3곳은 따로 적음). 줄을 누르면 `내 발에 맞는 신발` 목록이 그 브랜드만 남고, `전체 브랜드 보기`로 돌아와요. 표본 30개 안에서만 집계하고 남성 2E 기준이라고 적어요.

### 로컬 실행

```bash
npm ci
npm run dev          # http://127.0.0.1:5173
npm test             # Vitest로 계산·화면·경로·자료 검증
npm run build        # prebuild(메타·sitemap) → tsc --noEmit → vite build → postbuild(정적 페이지 45개: 모델 30·질문 8·발볼 2·브랜드 5 + 404.html) → dist/
npm run preview      # http://127.0.0.1:4173/widefit/ (dist 미리보기)
npm run refresh:weekly  # GENRANK_API_KEY=<키> 필요 — 최신 주 확인 후 새 주일 때만 스냅샷 교체
npm run screenshots  # 헤드리스 Chromium 390×844 · 1440×900 캡처 + 검증 (Playwright Python 필요)
npm run og           # public/og-image.png (1200×630) 다시 만들기
npm run og:fit       # npm run build 후 공유 전용 주소 116개의 그림 생성 (Python Playwright와 Chromium)
python3 scripts/check-ruler.py  # 주소, 5mm 이동, PNG, 저장·공유 분리, 미지원 측정 확인
```

공개 배포에는 `mode: LIVE`인 주간 자료를 사용해요. `MOCK`은 API 연결 전 로컬 화면 점검용이며 답변이 없어 규격별 비교와 공유 이미지를 제공하지 않아요. 샘플이나 알 수 없는 모드로 공개 배포를 시도하면 빌드 작업이 중단돼요.

`/fit/4E-265-official/`과 기존 `?fit=4E-265-official`에서 모델을 열고 새로고침해도 공개 조건이 유지돼요. 별도로 홈을 열면 내 기기의 저장 조건을 다시 써요. 모델·질문 주소는 실제 정적 경로와 공개 규격만으로 만들어요. 복사가 막힐 때도 발 실측값과 찜이 빠진 주소만 보여 줘요. 측정 결과를 직접 공유하는 버튼은 별개예요. 공유 조건을 임시로 바꾼 뒤 ‘링크 복사’를 누르면 바꾼 조건으로 링크를 만들어요. PNG 하단에도 선택한 조건의 공개 주소를 넣었어요.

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
- 사진은 저장하거나 보내지 않아요. 이 브라우저에 측정 숫자·찜·저장한 카드·비교용 모델 목록이 남아요. 폭과 사이즈를 복사한 링크에는 발 길이와 발볼 측정값이 들어가지 않아요.
- 정적 사이트라 서버가 없어요. 수집은 빌드 스크립트가 API 키를 환경변수로 받아 한 번 돌리는 구조이고, 브라우저에서는 GenRank API를 직접 호출하지 않아요(키 비노출).

---

## 5. 핵심 2 — GenRank API v2 수집 파이프라인

### 사용한 API 경로 (전부 GET + `language=ko`)

| 단계 | 경로 | 용도 |
|---|---|---|
| 1 | `/runs?language=ko&weeks=4` | 최신 `completed` 주 확인 |
| 2 | `/categories/products-sports-running/questions?limit=200` | 카테고리 질문 7개(러닝화 6개·러닝 벨트 1개) |
| 3 | `/categories?q=신발&limit=50` → `/categories/{key}/questions?limit=200` | 발볼 질문 찾기 (`fashion-shoes-best-wide-feet`) |
| 4 | `/questions/{slug}/results?week={weekStart}` ×8 (2026-53주 예: `2026-12-27`) | 답 원문·엔티티·인용·4주 셀 |

> 2026-52주 기준선 수집(2026-12-25)은 `GET /questions/{slug}/results?week=2026-12-20` ×8로 받았어요(52주 역사 기록 — 지금은 주 시작일 `weekStart`를 넣어요).

### 실제 호출 기록 (2026-52주 기준선 수집 · 2026-12-25 KST)

| 항목 | 결과 |
|---|---|
| 키 | 환경변수 `GENRANK_API_KEY`로만 주입(값은 출력·파일·로그 0건) |
| 한도 헤더(프로브) | `X-RateLimit-Limit=30` · `X-Quota-Limit=1000` · `X-Quota-Month=10000` → 30/분 · 1,000/일 · 10,000/월 |
| 최신 완료 주 | **2026-12-20 (2026년 12월 20일 주)** — status `completed`, 질문 2938/2938 |
| 총 요청 수 | **13회** (프로브 1 + 수집 12) → 남은 일 쿼터 987 / 월 9,987 |

> 2026-12-28 주간 자동 갱신(run `52234239520`, 커밋 `f891f25`)으로 2026-53주(2026-12-27, 방법론 7.3)로 넘어갔고, 12-28 재수집(fetchedAt `2026-12-28T06:12:26.247Z`, 모델 30개)으로 스냅샷을 갱신했어요.

- **재시도·레이트리밋 가드** (`scripts/lib/rate-limit.mjs`, `genrank-client.mjs`): KST 일요일 10/분·100/일, 평일 30/분·1,000/일 가정(서버 헤더 우선), 60초 슬라이딩 창, 429 `RATE_LIMITED`·5xx 지수 백오프 재시도(최대 4회), `QUOTA_EXCEEDED`는 즉시 중단, 키는 오류 메시지에도 남기지 않아요(테스트로 검증).
- **저장물**: `src/data/snapshot.json`(화면용, 키 없음) · `data/genrank-2026-12-20.snapshot.json` · `data/genrank-2026-12-27.snapshot.json`(2026-53주 사본) · `data/genrank-2026-12-20.raw.json`·`data/genrank-2026-12-27.raw.json`(원문, `.gitignore`·저장소에 없음).
- 스냅샷 meta에 `source: "GenRank.com"`, 주·방법론·수집시각을 기록해요. 화면 데이터 영역마다 `출처: GenRank.com · 2026년 12월 27일 주 측정`과 GenRank 원문 링크(질문·브랜드·모델)를 붙여요.
- **GenRank 데이터 이용**: API 키는 저장소·화면에 넣지 않았고, 지수 전체를 재배포하지 않아요. 표시 범위는 질문 8개·모델 30개·인용 요약이며 `출처: GenRank.com`을 화면과 README에 표기해요. AI 추천을 품질·판매 순위처럼 표현하지 않아요.

---

## 6. 핵심 3 — 화면과 디자인

모바일에서는 사이즈 선택 바로 밑에, 데스크톱에서는 오른쪽 신발 상자 라벨 위에 같은 눈금을 둬요. 가로 막대의 양 끝과 범위 숫자가 모델별 기록을 보여 주고, 체크와 곱표로 범위 안팎을 구분해요. 선택을 바꾼 직후에는 이전 선택과의 차이를 표기해요. 저장한 조건으로 다시 들어오면 주간 변화를 따로 표시하고 측정 기준이 달라진 경우 함께 알려요. 첫 화면에 모델 이름을 남기기 위해 긴 설명과 원문은 펼쳐서 읽게 했어요. 280px에서는 일부 모델명이 두 줄로 표시됩니다.

배포할 때마다 `npm run build`가 폭 2개 × 치수 29개 × 출처 2개에 해당하는 `fit/` 경로를 만들고 `npm run og:fit`이 1200×630 그림을 연결해요. 색인용 46개 주소와 중복되지 않게 공유 주소에는 `noindex,follow`를 적용해요. 메신저에서 이전 미리보기를 캐시할 수 있으니 실제 링크에서 측정 주를 확인하세요. 기존 `?fit=2E-270#fit` 주소도 계속 열립니다.


순서: **01 발 재기 → 02 내 발에 맞는 신발 → 03 구매 전 꼭 확인할 것 → 04 매장 말하기 카드 → AI 추천에 빠진 것 → 비교 카드(AI별 비교 | 브랜드별 비교 | 지난주 변화 전환 탭) → 다시 오면 이어서**. 첫 화면에서 폭과 신발 사이즈를 고르고, 폭을 모를 때 발 재기와 데모를 쓸 수 있어요. 이전 빌드의 모바일 390×844 첫 방문 길이는 **8,566px(10.2화면)** — 이전 13,440px(15.9화면)에서 약 5.8화면 줄였어요(탭 통합 · 교차표 상위 4개 + `더 보기` · 셈 기준·출처 접기 · 첫 방문 다시 오기 한 줄 · 02 상단 풀이 한 줄).

- **이전 디자인 검증 기록(2026-12-30 R3b 순백·코발트 블루)**: 순백 `#FFFFFF` 바탕 · 먹 `#111318` · 코발트 `#1D4ED8`(호버·진한 강조 `#1E40AF`) · 보조 표면 `#F4F6FA` · 선 `#E5E7EB` · 보조 글자 `#4B5563` · 강조 보조 `#E9F1FF` · 경고 배너 슬레이트 `#F1F5F9`/`#64748B`. Pretendard 가변 폰트 자체 호스팅, 큰 모서리 반경은 4px·알약 0개·그라데이션 0 · 유리 효과 0 · 이모지 0(실측: `qa-r3b-final/scripts/audit_design.py`). WCAG 2.1 AA 명도 대비는 390·1440·320px 각각 화면에 보이는 글자 790개와 503 배너 상태 792개를 전부 실측해 미달 0건(최저 6.05:1), 탭 대상 44px 미만 0건. 글자 12px 미만은 8개(인라인 SVG 라벨)뿐이에요. 새 디자인 캡처(`docs/screenshots/*`·`public/og/*`·`public/og-image.png`)는 같은 후보 로컬 빌드에서 다시 찍었어요(`scripts/screenshots.py`·`npm run og:pages`).
- **첫 화면**에서 남성 2E·4E와 사이즈를 고를 수 있어요. 두 줄의 눈금에서 치수별 변화를 확인해요. 모델 목록을 열면 매장 질문 복사와 답변별 막대가 나와요. 저장한 조건으로 돌아오면 지난주와 비교한 변화를 위에 먼저 보여 줘요.
- **AI 추천에 빠진 것(`06-insight.png` 2026-53주 로컬 캡처)**: 답변 36편 중 발볼 언급 **27/36(75%)** vs 2E·4E 표기 **6/36(17%)** 막대 2개, 추천 **30개** = 제조사 공식 4 · 판매처 참고 3 · 과거 확인 1 · 확인 못 함 17 · 없음 5 누적 막대. 제목 바로 아래에 `2E = 넓음 · 4E = 아주 넓음 — 신발 회사 발볼 폭 표기예요.` 한 줄 풀이를 붙여요(같은 풀이가 02 상단 — 모델 행 배지보다 위 — 과 03 안내 문단에도 고정으로 있어요). 두 숫자(`발볼·넓은 사이즈를 말한 답`, `그중 2E·4E 폭 표기까지 말한 답`)를 누르면 그 숫자를 만든 실제 답변 목록(27편·6편)이 근거 드로어로 열려요. 출처 `GenRank.com`은 러닝화 카테고리로 바로 가는 링크예요.
- **비교 카드 — `AI별 비교` | `브랜드별 비교` | `지난주 변화` 전환 탭**: AI별 발볼 추천 비교·브랜드별 비교·지난주 변화를 한 카드의 탭 3개로 묶어 한 번에 한 패널만 보여요(기본 `AI별 비교`, 탭 버튼은 `role=tab`·방향키 이동, 패널 ID `#ai-report-root`·`#brand-report-root`·`#week-diff-root`). 세 패널의 `출처: GenRank.com`은 실제 GenRank.com 러닝화 카테고리 클릭 링크예요.
- **지난주 변화 탭(`15-week-diff.png`는 같은 후보 로컬 새 디자인 캡처)**: `data/genrank-2026-12-20.snapshot.json`(2026-52주)과 `data/genrank-2026-12-27.snapshot.json`(2026-53주)을 `src/lib/week-diff.ts`가 **실제로 자동 비교**해요 — 숫자를 하드코딩하지 않고, `import.meta.glob`으로 빌드에 읽어 들인 `data/genrank-*.snapshot.json`에서 `pickWeekPair()`가 지금 측정 주와 바로 전 주를 고르므로 `2027-01주`·`2027-02주` 자료가 쌓이면 코드를 고치지 않아도 최신 2주를 비교해요. 표시 항목: ① AI가 추천한 러닝화 **28개 → 30개(▲ 2개)** ② 러닝화 답변 36편 중 발볼·넓은 사이즈를 말한 답 **28/36편 → 27/36편: 1건 감소(77.8%→75%, 표본 36편·2주라 추세 단정 불가)** ③ 그중 2E·4E 폭 표기까지 말한 답 **5/36편 → 6/36편: 1건 증가(13.9%→16.7%, 표본 36편·2주라 추세 단정 불가)** ④ 모델 변화 **새로 들어온 모델 12개 · 빠진 모델 10개 · 그대로 남은 모델 18개**(접힘 목록에 모델 이름·브랜드·추천 횟수, 예: Brooks Adrenaline GTS 새로 진입 · 나이키 보메로 플러스 빠짐) ⑤ **AI별 발볼 언급률·2E·4E 폭 표기율 변화(작은 표본이라 ▲▼ 칩은 %포인트 대신 건수)** — Naver AI Tab 발볼 언급률 3/6 50% → 2/6 33.3%(▼ 1건 감소), 2E·4E 폭 표기 1/6 16.7% → 0/6 0%(▼ 1건 감소) · GPT-6 Luna 0/6 0% → 1/6 16.7%(▲ 1건 증가) · Google AI Overviews 2/6 33.3% → 3/6 50%(▲ 1건 증가), 나머지 3곳은 그대로. 맨 아래 한 줄 요약과 셈 기준 문장도 계산값으로만 만들고, 표본이 작은 2주라(러닝화 질문 6개·답변 36편, AI별 6편 안팎) 비율 차이를 추세로 단정하지 않는다고 적어요. 측정이 빠진 14일 간격이면 `지난주` 대신 `직전 측정 주(14일 전)`로 부르고(7일이면 `지난주`), 이전 주 답이 없는 AI는 요약에서 빼고 `비교 가능한 N곳 기준 · 나머지 M곳 미확인`으로 밝혀요. 모델 이름은 출처에 적힌 이름 기준이라 표기만 다른 신발(예: 클리프턴/클리프톤)이 따로 잡힐 수 있다고 1줄 적고, 두 주의 측정 기준(방법론)이 다르면 상단에 `측정 기준 7.2 → 7.3 변경`을 붙여요. 비교할 이전 주가 아직 없으면 빈 안내만 남겨요. AI 답이 빠진 쪽은 지난주·이번 주·두 주 모두를 구분해 밝히고(`지난주 답이 없어`·`이번 주 답이 없어`·`두 주 모두 답이 없어`), 한쪽 측정 기준(방법론)이 미상이면 `7.3 동일`이라고 단정하지 않고 `이전 주 기준 미확인`·`이번 주 기준 미확인`으로 적어요. 두 주 답변 수(분모)가 다르면 셈 기준에 `답변이 36편 → 30편으로 달라 각 주 답변 수를 분모로 따로 센 값`처럼 양쪽 분모를 적어요.
- **AI별 발볼 넓은 신발 추천 비교(`11-ai-report.png` 2026-53주 로컬 캡처)**: AI가 추천한 러닝화 30개 안에서, 각 AI가 부른 모델 중 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델(제조사 공식·판매처 참고·과거 확인)의 개수와 비율을 막대로 비교해요. 스냅샷에서 계산한 실제 값만 써요 — AI마다 0/5개(0%)에서 5/11개(45%)까지 갈리고, 값은 위 2026-53주 표와 같아요. 한 줄 인사이트 `이 30개 모델 안에서, 언급 모델 중 발볼 넓은 사이즈가 확인된 비율이 가장 높은 AI는 GPT-6 Luna(11개 중 5개, 45%)이고, 비율이 가장 낮은 AI는 Naver AI Tab(5개 중 0개, 0%)예요. (확인된 모델 개수는 Claude Haiku 5.5가 7개로 가장 많아요.)` 각 줄을 누르면 그 AI의 러닝화 답변 6편이 근거 드로어로 열려요.
- **답변 근거 드로어(`12-evidence-drawer.png` 2026-53주 로컬 캡처)**: 인사이트의 27편·6편과 AI 성적표의 각 숫자를 누르면 `<dialog>` 하단 드로어가 열려, 스냅샷 `answers`(러닝화 답변 36편 각각의 AI·질문·발볼 언급·2E·4E 표기·언급 모델·원문 발췌)를 보여 줘요. 항목마다 AI 이름·질문과 `GenRank.com 질문 페이지 ↗`·`이 질문 전용 주소`·원문 발췌·언급 모델(근거 등급과 `GenRank.com` 모델 링크·`앱에서 보기`)이 붙어요. 발췌는 지어낸 요약이 아니라 `response_text`에서 2E·4E → 발볼·넓은 사이즈 → 첫 문장 순으로 고른 원문 일부이고, 줄인 부분은 말줄임표로 표시해요.
- **브랜드별 발볼 사각지대 비교(브랜드별 비교 탭)**: AI가 추천한 러닝화 30개를 브랜드로 나눠 모델 수와 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델 수·비율을 막대로 비교해요 — ASICS 3/9개(33%) · 나이키 2/6개(33%) · 뉴발란스 1/3개(33%) · 호카 1/4개(25%) · 아디다스 0/5개(0%), 1개뿐인 브랜드 3곳(브룩스 1/1 판매처 참고·리복 0/1 없음·미즈노 0/1 확인 못 함)은 비교에서 빼요. 한 줄 인사이트 `이 30개 모델 안에서, 모델이 2개 이상인 브랜드 5곳 중 발볼 넓은 사이즈(남성 2E 기준)가 확인된 비율이 가장 높은 브랜드는 ASICS(9개 중 3개, 33%)이고, 가장 낮은 브랜드는 아디다스(5개 중 0개, 0%)예요. 나머지는 나이키 33% · 뉴발란스 33% · 호카 25%예요.` 줄을 누르면 `내 발에 맞는 신발` 목록이 그 브랜드만 남고, **적용된 브랜드 필터 칩으로 화면을 맞춰 이동**해요. `브랜드 전용 주소: …` 링크로 `/widefit/brand/<slug>/`에 가요.
- **측정 주 배지**: 인사이트 카드·AI 성적표·교차표 상단·매장 카드의 본문 바로 옆에 `2026-53주 (2026-12-27 기준)`을 선명한 배지로 붙여요(`weekBadgeText` 한 곳에서 만들어요).
- **매장 카드 PNG 저장**: `카드 이미지 저장 (PNG)` 버튼을 누르면 외부 라이브러리 없이 Canvas 2D로 `한치수-매장카드-2026-53주.png`(268mm 데모 기준 1440×1454, 2배 해상도)를 그려 내려받아요. 화면 카드와 같은 측정값·말해 보세요 문장·확인 질문·근거 한 줄·발볼 표기·`출처: GenRank.com · 2026-53주 (2026-12-27 기준)`에 더해, 측정값 아래 강조 상자에 개인화 한 줄 **`AI 추천 30개 중 내 넓음(2E) 발 기준 후보 8개 · 사이즈 범위 확인 4개, 나머지 4개는 매장에서 확인`** 를 넣어요(발 재기 결과와 같은 필터 기준 · 4E 5개는 확인 2개·나머지 3개 · 사이즈 범위 확인이 0개인 235mm는 `매장 확인 후보 4개 (사이즈 범위 미확인)` · 여성 와이드는 추천 보류 · 보통·좁음은 전체 안내). `docs/screenshots/card-export.png`가 268mm 데모 기준 2026-53주 로컬 캡처(1440×1454·234,844B)이고, 235mm PNG는 1440×1482·242,102B로 같은 문구를 확인했어요.
- **꼬리말 데이터 연결 상태 줄**: 화면 맨 아래에 `정상 연결 · 2026-53주 · 오프라인/지연 시 자동 안내`를 항상 보여 주고, 첫 확인 전에는 `연결 확인 중 · …`, 지연·오프라인·확인 필요 상태면 그 자리에서 `응답 지연 확인 중 · …`·`오프라인 · … · 연결되면 자동으로 다시 확인해요`·`연결 확인 필요 · …`으로 바뀌어요(`connectionLineText`). 오프라인이 되면 진행 중인 확인 요청을 취소하고, 늦게 도착한 이전 응답이 상태를 되돌리지 않아요.
- **다시 오면 이어서(`07-revisit.png`)**: 첫 방문에 저장한 기록이 하나도 없으면 빈 카드 4장 대신 한 줄 안내로 접어요. 측정 주 배지(`2026-12-27 (2026-53주)`), 최근 측정 5개(각 `이 값 다시 보기`), 지난 측정 대비 변화 문장, 찜한 모델, 저장한 매장 카드, `이 기기의 저장 기록 지우기`. 새 주가 나오면 "새 주 측정이 나왔어요"와 새로 들어온·빠진 모델을 보여 줘요.
- **상태 안내**: 열릴 때 `snapshot-meta.json`을 확인해요. 응답이 느리면 "응답이 조금 느려요…", 6초 넘게 없으면 "확인하지 못했어요(응답 없음)" + `다시 확인`, 연결 오류·오프라인·화면 오류에도 기준일(`2026-12-27 (2026-53주)`)과 `다시 확인`/`새로고침` 버튼을 띄워요.
- **모델·질문 전용 주소**: `/widefit/model/<entitySlug>/`는 모델 패널(이름·브랜드·AI 언급 수·발볼 넓은 사이즈와 출처 등급·확인일·근거 링크·링크 입증 범위·링크 상태·메모·`GenRank.com 모델 페이지 ↗`·`이 모델 주소 복사`·`매장 말하기 카드에 담기`)과 강조 행을 보여 줘요. `/widefit/question/<slug>/`는 질문 요약과 그 질문 답변에 나온 모델만 보여 줘요. 정적 페이지마다 고유 `<title>`·`meta description`·`canonical`·`OG`·`Twitter`·`JSON-LD`·첫 HTML 요약이 있고, 예전 `?model=`·`?question=` 주소도 그대로 읽어요.
- **근거 링크**: 옵션·성별별 근거 레코드(`optionEvidence`)의 `url`·`label`·`sku`·`checkedAt`·`linkStatus`·`tier`·`note`를 교차표 행·모델 상세·정적 모델 페이지·매장 카드가 같은 `resolveOptionEvidence()`로 읽어요. 링크 이름은 실제 이동 대상 이름(예: `남성 2E 공식몰`) 또는 `참고 근거 원문 미확인`이고, 다른 옵션·성별 링크는 `다른 옵션 참고: 여성 와이드 공식몰`처럼 구분해요. 남성·넓음 기준 제조사 공식 4개 / 판매처 참고 3개 / 과거 확인 1개 / 확인 못 함 17개 / 없음 5개를 나누고, 확인 못 함은 검증 근거가 아니라 참고 링크로 표시해요. 링크가 직접 입증하는 범위(`evidenceScope`)와 링크 응답 상태(`linkStatus`: 스토어 운영 종료 안내·접근 차단(403)·응답 시간 초과)를 `링크 입증 범위: …`·`현재 링크 상태: …` 줄로 따로 적고, 과거 기록·접근 불가 레코드는 `과거 기록상 확인(실제 재고 미확인)` 줄을 따로 붙여요. GenRank 모델·질문 링크는 현재 공개 페이지이고 `당시 스냅샷 기준 · 고정 원문 링크 미확보`를 함께 적어요.
- **GenRank.com 연결**: 모델 행마다 `GenRank.com 모델 페이지 ↗`, 질문 목록마다 `GenRank.com 질문 페이지 ↗`와 `이 질문 전용 주소`, 꼬리말에 질문 8개·카테고리 2개 직행 링크(첫 HTML에 그대로 있음).
- **검색·공유**: `index.html` 4곳(description·og:description·twitter:description·JSON-LD)이 스냅샷에서 계산한 같은 문장(`러닝화 30개 중 발볼 넓은 사이즈 옵션이 있는 8개 모델(제조사 공식 4개·판매처 참고 3개·과거 확인 1개, 이 중 2E 5개·4E 3개 중복 포함)`)을 써요. prebuild(`scripts/write-seo-files.mjs`의 `syncIndexHtmlMeta`)가 이 4곳과 JSON-LD Dataset 이름·featureList 모델 수를 스냅샷 수치로 매번 맞춰서 새 주에도 메타가 낡지 않아요. `og:image`(1200×630 `public/og-image.png`)·`twitter:card`·`JSON-LD(WebApplication)`; 모델·질문·발볼 등급·브랜드 정적 페이지마다 고유 canonical·OG·JSON-LD(ItemList 포함); `public/robots.txt`(전체 허용 + 사이트맵), `public/sitemap.xml`(정적 주소 46개).
- **결과 공유 링크**: `결과 링크 복사` 버튼(발 재기 결과 화면·매장 카드)이 `https://zmrdltl.github.io/widefit/?len=268&width=107&gender=m&model=나이키-페가수스42` 형태의 주소를 만들어요. `src/lib/share-link.ts`가 숫자(180~330mm·65~140mm·발볼 < 길이)와 성별(m·w), 안전한 모델 slug만 받아요. 측정값(mm)은 **등급 분류·공유·저장·화면 표시가 모두 소수 첫째 자리 정밀도 하나로 통일**돼 있어요(`roundMeasuredMm`·`formatMeasuredMm`). 그래서 `235/101.2mm`는 화면 `101.2mm`·`2E · 넓음`, `235/101.04mm`는 `101mm`·`D · 보통`으로 어디서나 같고, 공유 링크를 열면 측정값·등급·추천·매장 카드를 **공유 조회 전용 모드**로 복원해요 — 수신자 개인 이력(`localStorage`)에 자동 저장하지 않고, 화면 안내도 `공유된 측정값으로 계산했어요.`로 적어요. 화면의 `이 결과 내 기록에 저장` 버튼을 눌렀을 때만 출처 `source: 'shared'`로 저장되고, 실제로 저장 공간에 쓰이지 못하면 성공 배지 대신 실패를 알려요. `다시 오면 이어서`에서 그 기록을 다시 열면 `공유로 저장한 측정값으로 계산했어요.`로 적고 `101.2mm · 2E · 넓음`이 그대로 유지돼요. 값이 빠졌거나 범위 밖·이상하면 아무것도 복원하지 않아요. 사진·이름은 링크에 넣지 않아요.
- **정적 랜딩 페이지**: `/widefit/width/2e/`(남성 2E 기준 확인 8개)·`/widefit/width/4e/`(남성 4E 기준 확인 5개)·`/widefit/brand/<slug>/`(모델 2개 이상 주요 브랜드 5곳)가 첫 HTML에 실제 모델 목록(옵션·근거 등급·모델 전용 주소·GenRank.com 링크)을 담아요. 브랜드·발볼 등급 페이지를 열면 `내 발에 맞는 신발` 목록도 그 브랜드/등급 기준으로 맞춰 보여 줘요. 영문 브랜드 예상 주소 `/widefit/brand/nike/`·`/widefit/brand/hoka/`·`/widefit/brand/new-balance/`·`/widefit/brand/adidas/`는 한글 브랜드 페이지로 보내는 안내 리다이렉트 HTML(`noindex`, `canonical`은 대표 한글 주소, sitemap에는 대표 주소만)이에요.
- **매장 말하기 카드**: 측정값, 사이즈 후보, 말해 보세요 문구, 대안 모델, 확인 질문 3~4개. 등급 경계 사진 추정값이면 작은 회색 한 줄. `카드 문구 복사`·`카드 이미지 저장 (PNG)`·`이 카드 저장하기`·`결과 링크 복사`.
- **04 카드 자간 수정**: Pretendard 가변 글꼴(굵기 780 이상)에서 앞에 따옴표가 오면 글꼴 `kern` 기능이 `A`–`S`를 벌려 `"A SICS`처럼 보이던 문제를, `.talk-say`에 `font-feature-settings: 'kern' 0`을 적용해 고쳤어요.
- **브랜드 맞춤 이동**: 모델 목록은 처음에 상위 4개만 보여 주고 `나머지 N개 모델 더 보기`로 펼쳐요. 첫 화면 `데모 사진으로 바로 해보기`는 발 재기 결과(readout)로, 브랜드 비교 줄 클릭은 `내 발에 맞는 신발`의 적용된 브랜드 필터 칩으로 화면을 맞춰 이동해요(웹폰트 로드 뒤 레이아웃을 잡고 즉시 스크롤).
- **03 구매 전 꼭 확인할 것**: 수치 6개의 셈 기준 문단은 목록 아래 `6개 수치를 어떻게 셌나 — 셈 기준 보기` 접힘 블록에 모아 모바일 길이를 줄였어요.
- **꼬리말 접기**: `GenRank.com 원문 페이지` 10개 링크와 `참고 출처 목록`은 `<details>`로 접혀 있어요(첫 HTML에 링크는 그대로 있음).
- **문체**: 화면 문구는 해요체. 03번 실측 문장(`snapshot.json`)은 데이터라 원문 그대로예요.
- **폴백·빌드**: 정적 빌드 `dist/` (index.html + JS 126KB/gzip 37KB + CSS 29KB/gzip 5.9KB + 폰트 + og-image). `mode: MOCK` 스냅샷이면 `[샘플 데이터 — API 프로브 대기]` 배지.

### 대표 스크린샷 (`docs/screenshots/` · 2026-53주 로컬 캡처)

아래 파일은 **2026-53주(2026-12-27) 로컬 빌드 화면 캡처**예요(2027-01-02).

데스크톱 1440×900 대표 컷: `docs/screenshots/desktop-01-first.png` · `desktop-02-insight.png` · `desktop-03-cross-table.png` · `desktop-04-store-card.png` · `desktop-05-revisit.png`.
모바일 대표 컷 경로: `docs/screenshots/06-insight.png` · `docs/screenshots/07-revisit.png` · `docs/screenshots/02-measure-demo.png` · `docs/screenshots/04-unspoken.png` · `docs/screenshots/12-evidence-drawer.png` · `docs/screenshots/14-slow-notice.png` · `docs/screenshots/16-brand-report.png`.

| 파일 | 화면 |
|---|---|
| `01-first-screen.png` | 모바일 첫 화면 (390×844) |
| `02-measure-demo.png` | 데모 사진 측정 (268mm · 107mm) |
| `03-cross-table.png` | 필터 적용 교차표 (30개 중 8개) |
| `04-unspoken.png` · `04b-citations.png` | 구매 전 꼭 확인할 것 · 인용 출처 펼침 |
| `05-store-card.png` | 매장 말하기 카드 (복사됨 · 저장됨 · `ASICS` 자간 정상) |
| `06-insight.png` | AI 추천에 빠진 것 (75% vs 17% · 근거 등급 4·3·1·17·5 · 답변 보기 버튼 · 측정 주 배지) |
| `07-revisit.png` | 다시 오면 이어서 (최근 측정 · 찜한 모델 · 저장한 카드) |
| `08-model-page.png` | 모델 전용 주소 (`/model/아식스-노바블라스트5/`) |
| `09-question-page.png` | 질문 전용 주소 (`/question/sports-running-best-general/`) |
| `10-offline-notice.png` | 오프라인 안내 배너 |
| `11-ai-report.png` | AI별 발볼 넓은 신발 추천 비교 |
| `12-evidence-drawer.png` | 답변 근거 드로어 (AI·질문·원문 발췌·언급 모델·GenRank 링크) |
| `14-slow-notice.png` | 느린 응답 안내 배너 |
| `15-week-diff.png` | 지난주 변화 탭 (2026-52주 → 2026-53주: 28개→30개 · 28/36→27/36 1건 감소 · 5/36→6/36 1건 증가(13.9%→16.7%, 추세 단정 불가) · 새 모델 12 · 빠진 모델 10 · AI별 1건 증감 칩) |
| `16-brand-report.png` | 브랜드별 비교 탭 (ASICS 3/9 33% ~ 아디다스 0/5 0% · 각 줄 옆 모델 GenRank 원문 링크) |
| `17-error-notice.png` | 503 응답 후 다시 확인 |
| `18-fit.png` | 남성 2E 270mm 두 주 비교 |
| `19-proof.png` | 사이즈 범위와 매장 문구 |
| `20-question.png` | 카본화 질문과 답변별 발췌 |
| `21-discovery.png` | 발볼 언급과 등급 표기를 비교해 찾은 모델 한 개와 근거 |
| `22-watch.png` | 저장한 4E 265mm 제조사 조건으로 새로 열어 두 주 비교 |
| `23-sizes.png` | 발볼을 언급한 답에서 폭 등급 표기가 있는 답으로 좁힐 때 남는 모델 수 |
| `24-return.png` | 저장한 2E 270mm에서 이번 주에 새로 포함된 모델 |
| `card-export.png` | 매장 말하기 카드 PNG 파일 (1440×1454 · 234,844B · 개인화 한 줄 포함) |
| `desktop-01-first.png` | 데스크톱 첫 화면 (1440×900) |
| `desktop-02-insight.png` | 데스크톱 인사이트 2단 |
| `desktop-03-cross-table.png` | 데스크톱 교차표 |
| `desktop-04-store-card.png` | 데스크톱 매장 말하기 카드 |
| `desktop-05-revisit.png` | 데스크톱 다시 오면 이어서 |

### 헤드리스 검증 결과 (2026-53주 · `screenshots/report.json`, 로컬)

아래 표는 이전 빌드의 검증 기록이에요(2026-12-28). 최신 빌드의 대조 결과와 캡처는 맨 위에 있어요.

| 항목 | 결과 |
|---|---|
| 콘솔 오류 / 페이지 오류 / 실패 요청 | **0 / 0 / 0** |
| 가로 넘침 (320·360·390·430px 로컬 · 320~1440px 라이브) | **0건** (scrollWidth = innerWidth) |
| 모바일 390×844 첫 방문 전체 길이 | **12,855px = 15.2화면** (비교·저장 기능 포함) |
| 폰트 | Pretendard 로드 확인 |
| 데모 측정 | 268mm · 107mm · `2E · 넓음` · `발 길이 ±6mm · 발볼 ±5mm` |
| 데모 착지 | `데모 사진으로 바로 해보기` → 발 재기 결과 readout top 12px (뷰포트 안) |
| 자동 필터 | 전체 30개 → **8개**, 첫 행 아식스 노바블라스트5 |
| 비교 탭 | 3탭(기본 `AI별 비교`, `브랜드별 비교`, `지난주 변화`) · 클릭하면 그 패널만 표시 · 방향키 이동 |
| 지난주 변화 탭 | `2026-52주 (2026-12-20 기준)` → `2026-53주 (2026-12-27 기준)` · 러닝화 28개→30개 · 발볼 언급 28/36편→27/36편 1건 감소(77.8%→75%, 표본 36편·2주라 추세 단정 불가) · 2E·4E 폭 표기 5/36편→6/36편 1건 증가(13.9%→16.7%, 표본 36편·2주라 추세 단정 불가) · 새 모델 12 · 빠진 모델 10 · 그대로 18 · AI 6줄 1건 증감 칩(Naver AI Tab ▼ 1건 감소, GPT-6 Luna·Google AI Overviews ▲ 1건 증가) · 접힘 모델 목록 22개 |
| 브랜드 줄 클릭 착지 | 브랜드 줄 클릭 → 필터 칩 `브랜드: …만 보는 중` 적용 · 목록이 그 브랜드만 남음 · 포커스 |
| 2E·4E 한 줄 풀이 | 02 상단(모델 행의 첫 2E 배지보다 위) · 03 안내 문단 · 인사이트 제목 아래 3곳 · `2E = 넓음 · 4E = 아주 넓음` — 본문 첫 2E가 02 풀이 |
| 공유 링크 235/101.2 | `?len=235&width=101.2&gender=m` → 화면 `235mm · 101.2mm` · `2E · 넓음` 보존 (대조: `width=101`은 `101mm`·`D · 보통`) · `235/101.04` 직접 입력은 `101mm`·`D · 보통`으로 공유·저장·재조회 모두 일치 |
| 공유 링크 열람 | 자동 저장 0건(localStorage 없음) · 안내 `공유된 측정값으로 계산했어요.` · `이 결과 내 기록에 저장` 클릭 시에만 source `shared`로 1건 저장 → `다시 오면 이어서`에 `235mm · 101.2mm · 2E · 넓음` → 재열기 `2E · 넓음` 유지 · 안내 `공유로 저장한 측정값으로 계산했어요.` · 저장 실패(QuotaExceeded) 시 성공 배지 0·실패 안내 |
| 영문 브랜드 별칭 | `/brand/nike/`·`hoka`·`new-balance`·`adidas` → 200 안내 리다이렉트(noindex) → 한글 `/brand/…/` 도착 |
| 매장 카드 기본 선택 | 확인 범위 안 우선으로 `ASICS Novablast 6` |
| 매장 카드 복사·저장 | 버튼 `복사됨`·`저장됨`, 클립보드에 plainText 복사 확인 |
| 이 기기 저장 | 측정 1 · 찜 1 · 카드 1 → 새로고침 뒤에도 유지 |
| 모델·질문 전용 주소 | `/model/<slug>/` 정적 페이지 직행·새로고침, `/question/<slug>/` 질문 패널 + 그 질문 모델만, 예전 `?model=`·`?question=` 호환 |
| 오프라인 안내 | 배너 표시 + 기준일 + `다시 확인`, 꼬리말 `오프라인 · 2026-53주 · 연결되면 자동으로 다시 확인해요` |
| AI 성적표 | 6줄 · 맨 위 `GPT-6 Luna 5/11개 · 45%` · 꼴찌 `Naver AI Tab 0/5개 · 0%` · 실제 스냅샷 계산값 |
| 답변 근거 드로어 | AI 줄 클릭 → 답변 6편, 인사이트 27편 클릭 → 27편, 6편 클릭 → 6편 · 닫기 동작 · 발췌 문장 사이 공백 정상 |
| 매장 카드 PNG | `한치수-매장카드-2026-53주.png` 234,844B · 1440×1454 PNG 다운로드 · `AI 추천 30개 중 내 넓음(2E) 발 기준 후보 8개 · 사이즈 범위 확인 4개, 나머지 4개는 매장에서 확인` (235mm 화면은 1440×1482 · 242,102B · `매장 확인 후보 4개 (사이즈 범위 미확인)`) |
| 측정 주 배지 | 인사이트 2 · AI 성적표 1 · 교차표 1 · 매장 카드 1 = `2026-53주 (2026-12-27 기준)` |
| 04 카드 `ASICS` 자간 | `font-feature-settings: "kern" 0` 적용 확인 |

---

## 7. 프로젝트 구조

```
widefit/
├── index.html                     정적 뼈대(히어로·한 줄 발견·예시 결과 카드·섹션·meta·JSON-LD·GenRank 직행 링크)
├── package.json / vite.config.ts / tsconfig.json
├── .github/workflows/deploy-pages.yml   GitHub Pages 배포(npm ci → test → build → deploy)
├── .github/workflows/weekly-genrank-refresh.yml   주간 자동 갱신(월 09:00 KST cron + workflow_dispatch)
├── public/
│   ├── favicon.svg
│   ├── og-image.png               1200×630 첫 화면 공유 그림 (scripts/make-og-image.py)
│   ├── og/                        주소별 1200×630 공유 그림 45장 (scripts/make-page-og.py)
│   ├── robots.txt · sitemap.xml   46개 주소 (scripts/write-seo-files.mjs)
│   └── snapshot-meta.json         측정 주 비교용 (scripts/write-seo-files.mjs)
├── docs/screenshots/              README용 대표 스크린샷 (모바일 20 · 카드 PNG 1 · 데스크톱 5)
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
│   │   ├── week-diff.ts           두 측정 주 스냅샷 자동 비교 · `pickWeekPair()` 최신 2주 선택 (모델 변화·언급률·AI별 Δpp)
│   │   └── url-state.ts           모델·질문·브랜드·발볼 등급 전용 주소 해석·생성
│   ├── ui/
│   │   ├── insight.ts             AI 추천에 빠진 것 (스냅샷 계산 — 2026-53주 75% vs 17% · 4·3·1·17·5)
│   │   ├── brand-report.ts        브랜드별 발볼 사각지대 비교 (모델 수 vs 남성 2E 확인 수·비율)
│   │   ├── compare-tabs.ts        `AI별 비교` | `브랜드별 비교` | `지난주 변화` 전환 탭
│   │   ├── week-diff-view.ts      지난주 변화 탭 렌더링 (수치 카드·AI별 Δpp·모델 변화·요약 문장)
│   │   ├── genrank-links.ts       숫자 옆 인라인 GenRank 원문 링크 (질문별 개수·AI별 질문·모델 질문·fact별)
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
│       ├── week-history.ts        `data/genrank-*.snapshot.json`을 `import.meta.glob`으로 빌드에 모음
│       ├── snapshot.ts / types.ts / *.test.ts
├── scripts/
│   ├── fetch-genrank.mjs          수집 CLI(--probe / 전체 / --from-raw)
│   ├── weekly-refresh.mjs         주간 자동 갱신 — 새 주일 때만 스냅샷 교체
│   ├── write-seo-files.mjs        robots.txt · sitemap.xml · snapshot-meta.json 생성 + index.html 메타 동기화(syncIndexHtmlMeta)
│   ├── build-static-pages.mjs     모델·질문·발볼 등급·브랜드 정적 HTML + 영문 브랜드 별칭 안내 리다이렉트 생성
│   ├── make-og-image.py           og-image.png 생성 (Playwright)
│   ├── export-og-specs.mjs        주소별 og:image 사양·매니페스트 (스냅샷에서 45개 주소)
│   ├── make-page-og.py            public/og/*.png 45장 생성 (Playwright · 1200×630)
│   ├── page-og-manifest.json      canonical 주소 → og 그림 파일 (build-static-pages가 읽음)
│   ├── og-manifest.json           앱 main.ts가 화면 이동 때 og:image를 바꾸는 매핑
│   ├── lib/genrank-client.mjs · rate-limit.mjs · adapt.mjs (+ 테스트)
│   └── screenshots.py             헤드리스 검증 + 모바일·데스크톱 캡처
├── tests/fetch-from-raw.test.mjs  CLI 회귀 테스트
└── data/
    ├── wide-options.json          발볼 넓은 사이즈 확인표(출처 등급·근거 URL·확인일)
    ├── genrank-2026-12-20.snapshot.json
    └── genrank-2026-12-27.snapshot.json
```

---

## 8. 테스트

2027-01-02 로컬 빌드에서 Node 24.24.0으로 확인한 결과예요.

```
Test Files  34 passed (34)
Tests       488 passed | 49 skipped (537)
```

(2026-12-29 당시에는 32 files · 406 passed + 48 skipped(454)였어요.)

건너뛴 49건 중 48건은 52주 데이터에서 별도로 통과했어요. 나머지 1건은 저장소에 포함하지 않는 원본 응답 파일이 필요해요.
새 회귀: `src/data/seo.test.ts` 첫 HTML 질문별 정적 표(질문 6개 + 발볼 질문 행·합계·GenRank 원문 링크)와 한 줄 발견 데이터 대조(AI 이름 나열 0건), 데스크톱 1440px 첫 화면 레이아웃 검사(`scripts/screenshots.py` `DESKTOP_LAYOUT_JS` — `.hero-cta .btn` 높이 120px 미만·가로 넘침 0·요소 겹침 0·예시 카드 오른쪽 열), `src/ui/genrank-links.test.ts`(숫자 옆 GenRank 원문 링크 개수·주소 정합), `src/data/seo.test.ts` 첫 화면 예시 결과·한 줄 발견 블록과 주소별 og:image PNG 1200×630·고유 파일, `src/ui/revisit.test.ts` 찜한 모델 변화 알림.

- `src/lib/storage.test.ts` — localStorage 읽기·쓰기·깨진 값 복구, 최근 5개 유지, 같은 측정 중복 방지, 지난 측정 비교, 찜 토글, 카드 저장·삭제, 새 주 변화 비교, 구버전 seen(`legacy_missing`) 기준선 복구 → 2027-01 → 2027-02 새 주 알림 회귀, 구버전 2027-02(weekStart 누락)에 2026-52·2027-01 역행 캐시가 와도 older로 보존하고 2027-03에서만 조용히 복구
- `src/lib/edition.test.ts` — edition·weekStart 분류(같음·이전·다음·연말연초·잘못된 날짜·충돌·구버전 누락 `legacy_missing`), 구버전 저장본 역순 3단계(2026-52 → 2027-01 → 2027-03에서만 legacy_missing)와 정상 순서 2026-51 → 2026-52 → 2027-01 → 2027-02
- `src/lib/url-state.test.ts` — `/model/`·`/question/`·`/brand/`·`/width/2e|4e/` 경로와 `?model=`·`?question=`·공유 query 해석·생성, 기록 갱신, 페이지 제목
- `src/lib/share-link.test.ts` — 결과 공유 링크 생성(숫자·성별·모델 slug만, 사진·이름 0건) · 소수 첫째 자리 보존(`235/101.2` 왕복에도 `2E · 넓음`, 대조 `101`은 `보통`) · `235/101.04` → `101`·보통 일관 · 경계 부근 소수 발볼 왕복 등급 유지 · 범위 밖·빠진 값·이상한 값 방어(소수 둘째 자리 거부 포함) · 공유 조회 전용 모드(`shared` 자동 저장 금지 · `공유된 측정값으로 계산했어요.` · `이 결과 내 기록에 저장`) · 저장 출처별 안내(`shared`는 `공유로 저장한 측정값으로 계산했어요.`)
- `src/lib/precision-pipeline.test.ts` — 공유 → 화면 표시 → 내 기록 저장 → revisit 재조회 전 구간 회귀: `235/101.2`는 어디서나 101.2mm·2E·넓음, `235/101.04`는 101mm·D·보통 · 매장 카드 줄·revisit 한 줄·공유 저장 출처 문구 일치 · 남/여 차트 경계 표본 등급 유지
- `src/lib/personal-fit.test.ts` — 매장 카드 PNG 개인화 한 줄(일반: 필터 결과와 같은 문구 · [고정] 2026-52주 기준선 268mm `후보 13개 · 사이즈 범위 확인 5개, 나머지 8개는 매장에서 확인` · 4E `5개 중 확인 2개` · 235mm `매장 확인 후보 8개 (사이즈 범위 미확인)` · 보통은 전체 안내 · 여성 와이드는 추천 보류)
- `src/ui/compare-tabs.test.ts` — AI/브랜드/지난주 변화 전환 탭 상태(한 번에 하나만 표시) · 2E·4E 한 줄 풀이 상수
- `src/lib/week-diff.test.ts` — 두 측정 주 스냅샷 자동 비교(최신 2주 자동 선택·모델 진입/이탈·언급률·AI별 Δpp·실제 52주 vs 53주 실측)
- `src/ui/week-diff-view.test.ts` — 지난주 변화 탭 요약·기준 문장·비율 표기·해요체 검사 + 양쪽 누락(지난주/이번 주/두 주 모두)·측정 기준 미상·분모 변경(36→30) 회귀 10건
- `src/ui/brand-report.test.ts` — 브랜드별 발볼 사각지대 집계(호카 3/3 · 나이키 4/8 · ASICS 3/6 · 뉴발란스 2/4 · 아디다스 1/4) · 확인 수 합 13 · 한 줄 인사이트 · 표본 28개 안·남성 2E 기준 · 샘플 폴백 ([일반] 새 주에서도 도는 불변조건 + [고정] 2026-52주 기준선 분리)
- `src/ui/insight.test.ts` — [고정] 2026-52주 기준선 78% vs 14%, 근거 등급 5·7·1·10·5(합 28) + [일반] 스냅샷 통계·모델 수 정합
- `src/ui/ai-report.test.ts` — AI별 발볼 추천 비교 계산(분모·분자·비율·정렬·1위/꼴찌 통찰·aiIds 정합·샘플 폴백)
- `src/ui/evidence.test.ts` — 답변 36편 중 발볼 언급·2E·4E 표기 수가 스냅샷 통계와 같음(2026-53주 27편·6편), 발췌의 2E·4E 포함, AI별 답변 수 = 실제 답한 러닝화 질문 수, 모델 합집합 = 분모, GenRank 링크
- `src/lib/card-image.test.ts` — 카드 PNG 문구·레이아웃 폭·줄바꿈·그리기 호출·파일 이름 · 개인화 한 줄 강조 상자
- `src/ui/week-badge.test.ts` — 측정 주 배지 `2026-53주 (2026-12-27 기준)`(스냅샷 meta 기준 · `2026-52주 (2026-12-20 기준)` 형식 예시)
- `src/ui/revisit.test.ts` — 찜한 모델 한 줄 요약(옵션 있는 모델만 `발볼 넓은 사이즈 …`, 없는 모델은 `없음 (제조사 공식)`·`확인 못 함 (링크 차단 403)`) · `발볼 넓은 사이즈 발볼 넓은 사이즈` 0건 · 저장 측정 한 줄 `101.2mm` 정밀도 보존
- `src/ui/status.test.ts` — 최신 주 안내 파일 해석(같음·새 주·잘못된 값) · 꼬리말 연결 상태 줄(확인 중·정상·지연·오프라인·확인 필요) · 본문 대기 중 offline 전환·다시 확인 뒤 역순 완료·navigator.onLine 재검사 회귀 4건 · 전체 본문까지 slow/deadline 유지 회귀 · 화면 오류(`error`·`unhandledrejection`)가 slow 뒤에 나도 진행 요청을 즉시 취소하고 deadline 뒤까지 새로고침 오류 배너를 유지하는 회귀 2건
- `src/data/seo.test.ts` — robots·sitemap·snapshot-meta·og-image(1200×630 PNG)·index.html 메타·JSON-LD·GenRank 직행 링크·정적 모델/질문/발볼 등급/브랜드 페이지 불변조건 · `syncIndexHtmlMeta` 새 주 멱등 · 영문 브랜드 별칭 리다이렉트(noindex·canonical·sitemap 미포함) · 섹션 순서·전환 탭·02 상단(본문 첫 2E) 풀이 (2026-52주 고정 회귀는 `skipIf` 분리)
- `scripts/lib/weekly-refresh.test.mjs` — 주간 자동 갱신 판정(newer만 changed · same/older/무효 거부) · `--week` 일요일 날짜 검증 · 값 없는 `--week`·`--week=`·알 수 없는 인자는 API 호출 전 종료 코드 2 · `readFetchedSnapshot`이 새로 받은 정확한 스냅샷 파일 하나에 요청 주차를 묶음(더 새 파일이 폴더에 있어도 무시·불일치 거부·경로/이름/계약 방어) · edition 연도 일치 · 스냅샷 계약 검증 · 요청 주차 일치 · data 스냅샷 최신 주 일치(고정 수치 없음) · 워크플로 계약(cron `0 0 * * 1`·workflow_dispatch·시크릿·빌드·테스트·커밋·배포·`main`에서만 push·키 없을 때 건너뜀) · README 절
- `src/data/snapshot.test.ts` — 2026-52주 고정 회귀(`skipIf`)와 별도로 일반 불변조건(meta·질문·모델·발볼 근거·집계 정합·optionEvidence 계약·원본 확인표 일치)은 새 주에서도 돎
- `src/lib/homography.test.ts` · `measure.test.ts` · `grade.test.ts` · `recommend.test.ts` · `store-card.test.ts` — 측정·등급·필터·카드 회귀
- `src/data/snapshot.test.ts` — [고정] 2026-52주 기준선 실측 스냅샷 불변식·회귀(링크 상태 4건·입증 범위 13개·확인표와 스냅샷 optionTier·optionEvidence 일치·남성 270mm/2E 5버킷 합 28·본디 9/레볼루션 8/님버스 28 제조사 공식 아님·아디다스 차단 2건 확인 못 함·optionEvidence 링크/대상 일치·레벨 v4 2E 270mm `과거 기록상 270mm 포함(실제 재고 미확인)` 분리·매장 카드 같은 레코드)
- `scripts/lib/*.test.mjs` · `src/ui/cross-table.test.ts` · `tests/fetch-from-raw.test.mjs` — 수집·레이트리밋·어댑터·문구 회귀

---

## 9. 쓴 도구·AI·외부 자료와 라이선스

| 구분 | 내용 |
|---|---|
| 데이터 | **GenRank.com API v2** (`https://www.genrank.com/api/v2`) — 측정 주 2026-53주(2026-12-27), 방법론 7.3(2026-52주 기준선: 2026-12-20, 7.2). 표기 `출처: GenRank.com`. 지수 전체 재배포 없음, 키 미노출. |
| 발볼 넓은 사이즈·등급 | 옵션·성별 입증 등급 5단계 — 제조사 공식(asics.co.kr, nike.com/kr, nbkorea.com, adidas.co.kr, reebok.co.kr, brand.naver.com/hoka, asics.com 기술시트 PDF) / 판매처 참고(다나와, KREAM, 렉스몬드, RunRepeat, Sneakerlens, HOKA 코리아 론칭 기사) / 과거 확인(운영 종료된 호카 브랜드스토어) / 확인 못 함 / 없음. 발볼 등급 기준: 뉴발란스 폭 차트 정리본(sizeruler.com/foot-width, 2026-12-25 열람). |
| 폰트 | Pretendard Variable — SIL Open Font License 1.1 |
| 코드 라이선스 | MIT ([LICENSE](./LICENSE)) — Copyright (c) 2026 zmrdltl |
| 런타임 의존성 | 0 |
| 개발 도구 | Vite 8.4.6 · TypeScript 7.1.2 · Vitest 5.1.2 · Node 26.15.1 · Playwright(Chromium headless) · ffmpeg |
| AI가 한 범위 | 설계 초안·코드 구현·테스트 작성·문구 다듬기·시연 영상 편집 스크립트는 AI 코딩 보조(Claude)와 함께 만들었어요. 답변별 사이즈 대조, 재방문 기능, 갱신 검증, 테스트와 문서 보완에는 Codex를 썼어요. 제품 결정, GenRank API 키 발급·수집 실행, 발볼 넓은 사이즈 출처 확인·최종 검수는 사람이 판단하고 확인했어요. |
| 비밀값 | API 키는 `GENRANK_API_KEY` 환경변수로만. 저장소·스냅샷·화면·빌드 산출물에 **키 0건**, `.env`는 `.gitignore`. |
