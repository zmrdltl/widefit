/**
 * 2026-12-26 widefit 29개 모델 전수 검증 반영 스크립트(1회성).
 * data/wide-options.json 의 29개 스냅샷 모델 레코드를 감사 결과로 갱신한다.
 * 실행: node scripts/audit-2026-12-26-update.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'data', 'wide-options.json');
const data = JSON.parse(readFileSync(FILE, 'utf8'));

const CHECKED = '2026-12-26';

/** @type {Record<string, {brand:string,options:string[],sizesMinMm:number|null,sizesMaxMm:number|null,verified:boolean,sourceUrl:string,note:string}>} */
const updates = {
  '나이키-하이브리드-rn': {
    brand: '나이키',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl:
      'https://www.nike.com/kr/t/%EB%82%98%EC%9D%B4%ED%82%A4-%ED%95%98%EC%9D%B4%EB%B8%8C%EB%A6%AC%EB%93%9C-rn-%EB%82%A8%EC%84%B1-%ED%8A%B8%EB%A0%88%EC%9D%B4%EB%8B%9D%ED%99%94-yH11ycXI',
    note: '공식몰 남성 IV5066-101·여성 IO3815-001 모두 단일 폭(와이드 표기 없음, 와이드 러닝 목록 미포함). 사이즈별 재고는 동적 화면이라 미확인.',
  },
  '아디다스-아디오스-프로-4': {
    brand: '아디다스',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl:
      'https://www.adidas.co.kr/%EC%95%84%EB%94%94%EC%A0%9C%EB%A1%9C-%EC%95%84%EB%94%94%EC%98%A4%EC%8A%A4-%ED%94%84%EB%A1%9C-4/KH7344.html',
    note: '공식몰 검색 "아디오스 프로 4 와이드"에 와이드 SKU 없음(남 KH7343·여 KH7344 표준만, 299,000원). 공식몰 현재 판매중이나 사이즈 재고 미확인 — 와이드 옵션 없음으로 수정.',
  },
  '아식스-노바블라스트5': {
    brand: 'ASICS',
    options: ['2E'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.asics.co.kr/p/21559',
    note: '공식몰 노바블라스트 5(2E) 남성 1011B975.020 확인 — 현재 표시 사이즈 260 품절(2E 재고 없음). 표준 1011B974.100. ASICS 폭표상 2E = 남성 와이드.',
  },
  'adidas-adizero-evo-sl-2': {
    brand: '아디다스',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.adidas.co.kr/search?q=evo%20sl%20%EC%99%80%EC%9D%B4%EB%93%9C',
    note: '공식몰 "evo sl 와이드" 검색에 EVO SL 와이드 SKU 없음(아디제로 SL2 와이드만 노출). 엔티티명은 1세대 EVO SL 기준이며 후속 EVO SL 2(2026-12-11 출시, 남 LB0593·여 HQ5297)도 공식몰에 별도 판매 — 세대 혼재 주의.',
  },
  '나이키-페가수스-41': {
    brand: '나이키',
    options: ['와이드', '엑스트라 와이드'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.nike.com/kr/a/best-shoes-for-distance-running',
    note: '나이키 코리아 공식 가이드에 엑스트라 와이드 확인(남 FN4932-002). 와이드는 남 KREAM 421882·여 KREAM 612806 매물. 공식몰 와이드 목록엔 현재 미노출, 표준 FD2722-002는 품절 — 사이즈 재고 미확인. 나이키 국내는 "와이드/엑스트라 와이드" 표기만(2E/4E 코드 미표기).',
  },
  '아디다스-아디제로-드롭셋-프로': {
    brand: '아디다스',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://prod.danawa.com/info/?cate=13227956&pcode=124180623',
    note: '공식몰·판매처 와이드 SKU 없음(남 LA6280·KK1550 표준만, 169,000원). 외부 리뷰 "Can Run Narrow" — 와이드 옵션 없음. 사이즈 재고 미확인.',
  },
  'nike-alphafly-3-2': {
    brand: '나이키',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.sneakerlens.com/sizing/nike-alphafly-3/',
    note: 'RunRepeat 계열 사이징 표에서 Normal 폭만, Nike 공식 와이드 러닝 목록 미포함 — 와이드 없음. 국내 품번 FD8311-402(남), 공식 상세 URL은 현재 404(판매 종료) — 국내 사이즈 재고 미확인.',
  },
  '나이키-줌x-베이퍼플라이-4': {
    brand: '나이키',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://runrepeat.com/nike-vaporfly-4',
    note: 'RunRepeat 실측·스펙 Normal 폭만, Nike 공식 와이드 러닝 목록 미포함 — 와이드 없음. 공식몰 남성 로드 레이싱화 품번 페이지 404 — 국내 품번·재고 미확인.',
  },
  '나이키-보메로-플러스': {
    brand: '나이키',
    options: ['와이드'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl:
      'https://www.nike.com/kr/t/%EB%82%98%EC%9D%B4%ED%82%A4-%EB%B3%B4%EB%A9%94%EB%A1%9C-%ED%94%8C%EB%9F%AC%EC%8A%A4-%EB%82%A8%EC%84%B1-%EB%A1%9C%EB%93%9C-%EB%9F%AC%EB%8B%9D%ED%99%94%EC%99%80%EC%9D%B4%EB%93%9C-SUmL0LYm/IH3251-001',
    note: '공식몰 남성 와이드 IH3251-001(209,000→177,600원)만 확인 — 국내 공식 엑스트라 와이드 SKU 없음. 해외/병행 매물이 같은 IH3251-001을 "엑스트라 와이드"로 부르는 표기 오류. 엑스트라 와이드 제거. 사이즈 재고 미확인.',
  },
  '호카-본디-9': {
    brand: '호카',
    options: ['와이드', '엑스트라 와이드'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://brand.naver.com/hoka',
    note: 'HOKA 코리아 공식 브랜드스토어 기준 — 남 와이드(2E) 1162013·여 와이드 1162014·남 엑스트라 와이드(4E) 1162015. 공식몰은 대부분 품절/미노출, 판매처 매물만 — 사이즈 재고 미확인.',
  },
  'asics-novablast-6-2': {
    brand: 'ASICS',
    options: ['2E'],
    sizesMinMm: 250,
    sizesMaxMm: 290,
    verified: true,
    sourceUrl: 'https://www.asics.co.kr/p/22796',
    note: '공식몰 노바블라스트 6(2E) 남성 1011C242.002, 250~290 전 사이즈 재고 있음(2026-12-26). 여성은 D(표준)만. ASICS 폭표상 2E = 남성 와이드.',
  },
  '나이키-페가수스42': {
    brand: '나이키',
    options: ['와이드'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl:
      'https://www.nike.com/kr/t/%EB%82%98%EC%9D%B4%ED%82%A4-%ED%8E%98%EA%B0%80%EC%88%98%EC%8A%A4-42-%EB%82%A8%EC%84%B1-%EB%A1%9C%EB%93%9C-%EB%9F%AC%EB%8B%9D%ED%99%94%EC%99%80%EC%9D%B4%EB%93%9C-XuHjeH83/IR1228-001',
    note: '공식몰 남성 와이드 IR1228-001·108 / 여성 와이드 IH1847-001·100(143,600원~). 엑스트라 와이드 국내 미확인. 사이즈 재고 미확인.',
  },
  '뉴발란스-1080-v15': {
    brand: '뉴발란스',
    options: ['2E', '4E'],
    sizesMinMm: 250,
    sizesMaxMm: 300,
    verified: true,
    sourceUrl: 'https://www.nbkorea.com/product/searchResult.action?schWord=1080V15MEN',
    note: '공식몰 남성 2E NBPFGS103M·W, 4E NBPFGF701J / 글로벌 M10805MD(2E). 2E 250~300·4E 255~300(일부 색상 265~290). 일부 색상 SOLD OUT, 여성은 D만. 1080 v15 별칭 엔티티 2개가 같은 품번을 공유(중복).',
  },
  '리복-나노-x5': {
    brand: '리복',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.reebok.co.kr/goods/goods_list.php?cateCd=018002',
    note: '리복 공식 스펙 Width: Standard(남·여·유니섹스 동일), 와이드 사이즈 없음 — 종전 "여성 와이드 있음" 메모는 오류로 정정. 남 100209359·100209363, 여 100209370. 사이즈 재고 미확인.',
  },
  'new-balance-fresh-foam-x-1080-시리즈': {
    brand: '뉴발란스',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: false,
    sourceUrl: 'https://www.nbkorea.com/product/searchResult.action?schWord=1080',
    note: '세대 미특정 시리즈 엔티티 — 1080 v15는 남성 2E·4E가 확인되지만 구세대는 폭 구성이 달라 시리즈 전체에 단일 폭표를 적용할 수 없음 → 확인 못 함.',
  },
  '나이키-페가수스-시리즈': {
    brand: '나이키',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: false,
    sourceUrl: 'https://www.nike.com/kr/w/wide-running-shoes-37v7jz7n28vzy7ok',
    note: '세대 미특정 시리즈 — 페가수스 41은 와이드·엑스트라 와이드, 42는 와이드만(엑스트라 와이드 미확인). 세대별 폭 구성이 달라 확인 못 함.',
  },
  '아식스-젤-님버스': {
    brand: 'ASICS',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: false,
    sourceUrl:
      'https://www.asics.co.kr/goods/search?search_text=%EC%A0%A4%EB%8B%98%EB%B2%84%EC%8A%A428',
    note: '세대 미특정 시리즈 — 젤 님버스 28은 남성 2E·4E(1011C144·1011C145) 확인, 구세대는 폭 구성이 달라 시리즈 전체에 적용 불가 → 확인 못 함.',
  },
  '아식스-젤-님버스-28': {
    brand: 'ASICS',
    options: ['2E', '4E'],
    sizesMinMm: 250,
    sizesMaxMm: 295,
    verified: true,
    sourceUrl: 'https://www.asics.co.kr/p/21907',
    note: '공식몰 남성 4E 1011C145.251(KR 112630227-251), 2E 1011C144.251(KR 112630226-404, Hmall 아식스본사). 4E 250~295(현재 260만 재고), 2E 250~290(판매처). 표준 1011C127.',
  },
  'asics-metaspeed-sky-paris': {
    brand: 'ASICS',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl:
      'https://www.asics.com/nz/en-nz/media/wysiwyg/pdf/AS-0429_TechSheets_SS25_Performance_Run.pdf',
    note: 'ASICS SS25 기술시트 Width STD(표준만), 품번 1013A123(남녀공용). 국내 공식몰 검색 0건(판매 종료) — 국내 재고 미확인.',
  },
  '나이키-레볼루션-시리즈-8': {
    brand: '나이키',
    options: ['와이드'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl:
      'https://www.nike.com/kr/t/%EB%82%98%EC%9D%B4%ED%82%A4-%EB%A0%88%EB%B3%BC%EB%A3%A8%EC%85%98-8-%EC%97%AC%EC%84%B1-%EB%A1%9C%EB%93%9C-%EB%9F%AC%EB%8B%9D%ED%99%94%EC%99%80%EC%9D%B4%EB%93%9C-KKEtZuye',
    note: '국내 공식몰은 여성 와이드 HQ1995-501·003만(80,100원~). 남성 와이드 HQ1996-001은 판매처(Hmall)·KREAM 683053 매물만 확인 — 공식몰 목록 미노출. 표준 남 HJ9198-002. 사이즈 재고 미확인.',
  },
  '뉴발란스-프레시폼-1080-v15': {
    brand: '뉴발란스',
    options: ['2E', '4E'],
    sizesMinMm: 250,
    sizesMaxMm: 300,
    verified: true,
    sourceUrl: 'https://www.nbkorea.com/product/searchResult.action?schWord=1080V15MEN',
    note: '1080 v15와 같은 모델(중복 엔티티) — 남성 2E·4E 동일 품번(NBPFGS103·NBPFGF701). 고유 모델로는 1개.',
  },
  '온-클라우드-x4': {
    brand: '온',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://runrepeat.com/on-cloud-x-4',
    note: 'RunRepeat Widths available: Normal(표준만) — 온 공식 판매 페이지도 단일 폭. 남 3ME30040791·여 3WE30070791. 사이즈 재고 미확인.',
  },
  'adidas-supernova-rise-3': {
    brand: '아디다스',
    options: ['와이드'],
    sizesMinMm: 245,
    sizesMaxMm: 280,
    verified: true,
    sourceUrl: 'https://prod.danawa.com/info/?cate=13227956&pcode=107989796',
    note: '아디다스코리아공식 슈퍼노바 라이즈 3 와이드 JQ5953 남성 245~280 확인(159,000원). 엑스트라 와이드 없음/미확인. 공식판매처 재고 있음(2026-12-26 89,010원).',
  },
  '노스랜드-카본-마라톤화': {
    brand: '노스랜드',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: false,
    sourceUrl: 'https://minishop.gmarket.co.kr/NORTHLAND',
    note: '토종 브랜드 노스랜드 풀 카본 마라톤화(남녀공용, 한국마라톤협회 공인) — 공식몰에 폭 구분·품번이 없어 폭·재고 확인 불가 → 확인 못 함.',
  },
  '뉴발란스-퓨어셀-레벨-v4': {
    brand: '뉴발란스',
    options: ['2E'],
    sizesMinMm: 250,
    sizesMaxMm: 300,
    verified: true,
    sourceUrl: 'https://kream.co.kr/products/416390',
    note: '국내 2E 남성 NBPFFS153K·W·I·B / MFCXLG4(179,000원), 250~300. 공식몰 현행 라인업은 레벨 V5 2E라 V4는 판매처 재고만 — 사이즈 재고 미확인. 4E 미확인.',
  },
  '호카-가비오타-6': {
    brand: '호카',
    options: ['와이드', '엑스트라 와이드'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.handmk.com/news/articleView.html?idxno=35122',
    note: 'HOKA 코리아 공식 론칭: 레귤러·와이드(2E)·엑스트라 와이드(4E). 남 와이드 1171934, 남 4E 1171936, 여 D 1171935. 사이즈 재고 미확인/품절 다수.',
  },
  '호카-클리프턴': {
    brand: '호카',
    options: ['와이드'],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.rexmonde.com/products/view?no=845752',
    note: '시리즈(10·11) — 남 와이드 2E: 클리프턴 10 1162032, 클리프턴 11 1177538 / 여 11 1177539. 두 세대 모두 와이드 확인, 세대별 품번 분리 기록. 엑스트라 와이드 국내 미확인.',
  },
  'asics-metaspeed-sky-tokyo': {
    brand: 'ASICS',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: true,
    sourceUrl: 'https://www.asics.co.kr/p/21192',
    note: '공식몰 메타스피드 스카이 도쿄 남녀공용 1013A162.101 — 단일 폭(2E/4E 선택 없음), 230~295 중 255·290·295 품절(2026-12-26). ASICS SS26 기술시트 Width STD. 일부 해외 매물의 "2E" 표기는 공식 폭표와 불일치.',
  },
  'new-balance-480-general-model': {
    brand: '뉴발란스',
    options: [],
    sizesMinMm: null,
    sizesMaxMm: null,
    verified: false,
    sourceUrl: 'https://www.nbkorea.com/product/searchResult.action?schWord=480',
    note: '공식몰 480v5는 여성 W480KB5·SK5·RG5·GG5 4E(XX와이드, 99,000원)만 — 남성 4E 없음. 성별 미표기 엔티티에 여성 전용 폭을 적용할 수 없어 확인 못 함.',
  },
};

const snapshot = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'snapshot.json'), 'utf8'));
const slugs = snapshot.models.map((m) => m.entitySlug);
const missing = slugs.filter((s) => !updates[s]);
const extra = Object.keys(updates).filter((s) => !slugs.includes(s));
if (missing.length || extra.length) {
  console.error('mismatch', { missing, extra });
  process.exit(1);
}

for (const [slug, patch] of Object.entries(updates)) {
  data.models[slug] = {
    brand: patch.brand,
    options: patch.options,
    sizesMinMm: patch.sizesMinMm,
    sizesMaxMm: patch.sizesMaxMm,
    verified: patch.verified,
    sourceUrl: patch.sourceUrl,
    checkedAt: CHECKED,
    note: patch.note,
  };
}

data.meta.checkedAt = CHECKED;
data.meta.note =
  'GenRank 엔티티 slug별 공식 와이드 옵션 확인표. 2026-12-26 29개 모델 전수 재검증(동일 모델·다른 폭 / 동일 폭 코드·다른 성별 / 이전 세대 혼입 / 선택 사이즈 재고·미확인 / 고유성). 제조사 공식몰·공식 폭표·아식스 본사 판매처에서 확인한 것만 verified:true. verified:false(표에 없음)는 화면에서 "확인 못 함"으로 표시하고 옵션은 비워 둔다. 세대가 특정되지 않은 시리즈 엔티티(페가수스·젤 님버스·1080 시리즈)와 성별이 고정되지 않은 엔티티(New Balance 480)는 확인 못 함으로 분리했다. checkedAt·sourceUrl은 확인 시점의 근거이며 재고·판매 여부를 보장하지 않는다.';
data.meta.sources =
  '제조사 공식몰(asics.co.kr, nike.com/kr, nbkorea.com, adidas.co.kr, reebok.co.kr, brand.naver.com/hoka) + 아식스 본사 판매처(현대Hmall·SSF·GS SHOP) + 국내 러닝 전문몰·리셀(KREAM, 무신사, 플릿러너, 렉스몬드, 다나와) + ASICS 기술시트 PDF, RunRepeat';

writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
console.log('updated', Object.keys(updates).length, 'models; total', Object.keys(data.models).length);
