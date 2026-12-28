import { describe, expect, it } from 'vitest';
import {
  adaptToSnapshot,
  editionLabelFromStart,
  excerptOf,
  inferBrandFromName,
  mentionsWide,
  mentionsWideGrade,
  weekLabelFromStart,
} from './adapt.mjs';

function response(modelId, text, entities = [], citations = [], status = 'ok') {
  return {
    model_id: modelId,
    response_text: text,
    status,
    entities: entities.map((e, i) => ({
      id: `id-${e.slug}`,
      slug: e.slug,
      name: e.name,
      rank: e.rank ?? i + 1,
      role: 'answer',
    })),
    citations: citations.map((c) => ({
      url: `https://${c.domain}/page`,
      domain: c.domain,
      title: 'title',
      type: c.type ?? 'other',
      status: 'ok',
    })),
  };
}

function result(slug, text, responses) {
  return {
    meta: { api_version: 'v2', language: 'ko' },
    question: { id: `qid-${slug}`, slug, text, status: 'active' },
    week_start: '2026-12-20',
    methodology_version: '7.3',
    models: [
      { model_id: 'm1', name: 'Model One', provider: 'A', weight: 0.25 },
      { model_id: 'm2', name: 'Model Two', provider: 'B', weight: 0.2 },
      { model_id: 'm3', name: 'Model Three', provider: 'C', weight: 0.1 },
    ],
    responses,
  };
}

const NOVA = { slug: '아식스-노바블라스트5', name: '아식스 노바블라스트5' };
const PEGASUS = { slug: '나이키-페가수스-41', name: '나이키 페가수스 41' };
const BONDI = { slug: '호카-본디-9', name: '호카 본디 9' };
const CLIFTON_WIDE = { slug: '호카-클리프톤-와이드', name: '호카 클리프톤 와이드' };
const BELT = { slug: '와이드-플립벨트', name: '와이드 플립벨트' };

function makeInput() {
  const resultsBySlug = {
    'shoe-q1': result('shoe-q1', '러닝 입문자에게 좋은 러닝화는?', [
      response(
        'm1',
        '발볼이 넓으면 아식스 노바블라스트5 2E 와이드와 호카 본디 9를 추천합니다.',
        [NOVA, BONDI],
        [
          { domain: 'blog.naver.com', type: 'portal' },
          { domain: 'youtube.com', type: 'social' },
        ],
      ),
      response('m2', '나이키 페가수스 41을 추천합니다. 발볼 정보를 알려 주세요.', [PEGASUS], [
        { domain: 'product.shopping.naver.com', type: 'shopping' },
      ]),
      response('m3', '가성비 좋은 러닝화로 아식스 노바블라스트5가 좋아요.', [NOVA], [
        { domain: 'blog.naver.com', type: 'portal' },
      ]),
    ]),
    'shoe-q2': result('shoe-q2', '무릎 부담 적은 쿠션 러닝화 추천해 줘', [
      response('m1', '나이키 페가수스 41이 무릎 부담이 적어요.', [PEGASUS], [{ domain: 'blog.naver.com', type: 'portal' }]),
      response('m2', '호카 본디 9의 넉넉한 쿠션을 추천합니다.', [BONDI], [{ domain: 'youtube.com', type: 'social' }]),
      response('m3', '발볼이 넓으면 와이드 옵션을 고르세요.', [], []),
    ]),
    'gear-q': result('gear-q', '러닝할 때 쓰기 좋은 러닝 벨트 추천해 줘', [
      response('m1', '와이드 플립벨트처럼 넓은 밴드가 흔들리지 않습니다.', [BELT], [
        { domain: 'blog.naver.com', type: 'portal' },
      ]),
    ]),
    'wide-q': result('wide-q', '발볼 넓은 사람한테 편한 운동화 추천해 줘', [
      response(
        'm1',
        '와이드(2E·4E) 옵션이 있는 호카 클리프톤 와이드, 아식스 노바블라스트5를 추천합니다.',
        [CLIFTON_WIDE, NOVA],
        [{ domain: 'blog.naver.com', type: 'portal' }],
      ),
    ]),
  };

  return {
    weekStart: '2026-12-20',
    fetchedAt: '2026-12-25T10:42:21.418Z',
    runningCategoryKey: 'products-sports-running',
    runningQuestions: [
      { slug: 'shoe-q1', text: '러닝 입문자에게 좋은 러닝화는?' },
      { slug: 'shoe-q2', text: '무릎 부담 적은 쿠션 러닝화 추천해 줘' },
      { slug: 'gear-q', text: '러닝할 때 쓰기 좋은 러닝 벨트 추천해 줘' },
    ],
    wideQuestion: {
      slug: 'wide-q',
      text: '발볼 넓은 사람한테 편한 운동화 추천해 줘',
      categoryKey: 'products-fashion-shoes',
      categoryName: '신발 및 스니커즈',
    },
    resultsBySlug,
    wideOptions: {
      [NOVA.slug]: {
        brand: 'ASICS',
        options: ['2E'],
        sizesMinMm: 250,
        sizesMaxMm: 300,
        verified: true,
        sourceUrl: 'https://example.com/novablast',
        checkedAt: '2026-12-25',
      },
    },
  };
}

describe('inferBrandFromName — 확인표에 없는 새 모델의 브랜드 이름 읽기', () => {
  it('한글·영문 모델 이름 앞부분의 브랜드만 읽고, 모르는 브랜드는 빈 문자열이다', () => {
    expect(inferBrandFromName('Nike Vomero 18')).toBe('나이키');
    expect(inferBrandFromName('아식스 젤 카야노')).toBe('ASICS');
    expect(inferBrandFromName('아디다스 슈퍼노바 라이즈 2')).toBe('아디다스');
    expect(inferBrandFromName('HOKA Bondi')).toBe('호카');
    expect(inferBrandFromName('호카 클리프턴')).toBe('호카');
    expect(inferBrandFromName('뉴발란스 프레시폼 1080 시리즈')).toBe('뉴발란스');
    expect(inferBrandFromName('미즈노 웨이브 라이더 30')).toBe('미즈노');
    expect(inferBrandFromName('Brandless Shoe')).toBe('');
    expect(inferBrandFromName('')).toBe('');
    // 이름 중간에 우연히 들어간 브랜드 글자로 오판하지 않는다
    expect(inferBrandFromName('가벼운 나이키풍 신발')).toBe('');
  });
});

describe('mentionsWide / mentionsWideGrade', () => {
  it("'발볼·와이드·2E/4E' 를 잡는다", () => {
    expect(mentionsWide('발볼이 넓은 분께')).toBe(true);
    expect(mentionsWide('2E 와이드 옵션')).toBe(true);
    expect(mentionsWide('4E로 나온 모델')).toBe(true);
    expect(mentionsWide('쿠션이 좋아요')).toBe(false);
    expect(mentionsWideGrade('2E 와이드 옵션')).toBe(true);
    expect(mentionsWideGrade('발볼이 넓으면 와이드로')).toBe(false);
    // 알파벳·숫자에 붙은 2e/4e 는 폭 표기가 아니다
    expect(mentionsWideGrade('size 24e variant')).toBe(false);
  });
});

describe('라벨 함수', () => {
  it('주 라벨·에디션 라벨', () => {
    expect(weekLabelFromStart('2026-12-20')).toBe('2026년 12월 20일 주');
    expect(editionLabelFromStart('2026-12-20')).toBe('2026-52주');
    expect(editionLabelFromStart('2026-12-27')).toBe('2026-53주');
  });
});

describe('excerptOf — 답 원문 발췌', () => {
  it('마크다운 장식을 걷어내고 2E·4E가 나온 문장을 고른다', () => {
    const t = '**기본 방향**\n- 첫 문장입니다.\n- **발볼**: 발볼이 넓다면 2E·4E 같은 와이드 옵션이 있는지 확인하세요.\n- 다음 문장.';
    const ex = excerptOf(t);
    expect(ex).toContain('2E·4E');
    expect(ex).not.toContain('**');
    expect(ex).not.toContain('\n');
  });

  it('2E·4E가 없으면 발볼·넓은 사이즈가 나온 문장을 고르고, 그것도 없으면 첫 문장을 쓴다', () => {
    expect(excerptOf('첫 문장. 두 번째로 발볼이 넓다면 와이드 버전을 고르세요. 셋째 문장.')).toBe(
      '두 번째로 발볼이 넓다면 와이드 버전을 고르세요.',
    );
    expect(excerptOf('첫 문장입니다. 둘째 문장입니다.')).toBe('첫 문장입니다.');
    expect(excerptOf('   ')).toBe('');
  });

  it('각주([5]) 뒤의 줄바꿈은 남겨서 다음 문장이 마침표에 붙지 않는다 (권장됩니다.러닝화 → 권장됩니다. 러닝화)', () => {
    const t =
      "가 모델보다는 편안한 '데일리 트레이너(기본 쿠션화)'로 시작하는 것이 권장됩니다.[5]\n*   러닝화 선택 시에는 남들이 좋다는 제품보다 자신의 발볼이나 발등에 편안한 신발을 고르는 것이 가장 중요합니다.[5]\n*   다음 문장.";
    const ex = excerptOf(t);
    expect(ex).toBe(
      '러닝화 선택 시에는 남들이 좋다는 제품보다 자신의 발볼이나 발등에 편안한 신발을 고르는 것이 가장 중요합니다.',
    );
    expect(ex).not.toMatch(/권장됩니다\.러닝화/);
    expect(ex).not.toContain('[5]');
  });

  it('긴 문장은 maxLen 안으로 잘라 말줄임표를 붙인다', () => {
    const long = `발볼이 넓다면 ${'아주 긴 설명 '.repeat(30)}끝.`;
    const ex = excerptOf(long, 60);
    expect(ex.length).toBeLessThanOrEqual(61);
    expect(ex).toContain('발볼');
    expect(ex.endsWith('…')).toBe(true);
  });
});

describe('adaptToSnapshot', () => {
  it('질문 역할(shoe/gear/wide)과 신발 통계는 장비 질문을 뺀다', () => {
    const snap = adaptToSnapshot(makeInput());
    expect(snap.meta.mode).toBe('LIVE');
    expect(snap.meta.source).toBe('GenRank.com');
    expect(snap.meta.mockLabel).toBeNull();
    expect(snap.meta.weekStart).toBe('2026-12-20');
    expect(snap.meta.weekLabel).toBe('2026년 12월 20일 주');
    expect(snap.meta.edition).toBe('2026-52주');
    expect(snap.meta.methodologyVersion).toBe('7.3');

    expect(snap.questions.map((q) => [q.id, q.role])).toEqual([
      ['shoe-q1', 'shoe'],
      ['shoe-q2', 'shoe'],
      ['gear-q', 'gear'],
      ['wide-q', 'wide'],
    ]);

    const s = snap.stats;
    expect(s.shoeQuestionCount).toBe(2);
    expect(s.shoeAnswers).toBe(6);
    // shoe-q1 m1, m2 + shoe-q2 m3 = 3편
    expect(s.shoeWideAny).toBe(3);
    // shoe-q1 m1 만 2E 표기
    expect(s.shoeWideGrade).toBe(1);
    expect(s.wideAnswers).toBe(1);
    expect(s.wideWideMentions).toBe(1);
    expect(s.wideGradeMentions).toBe(1);
    expect(s.wideNamedEntityCount).toBeGreaterThanOrEqual(1);
    expect(s.shoeEntityCount).toBe(3);
    expect(s.wideEntityCount).toBe(2);
    expect(s.intersectionCount).toBe(1);
  });

  it('모델 집계: 신발 질문 답변의 엔티티만, AI 호명 수로 내림차순, 와이드 옵션 병합', () => {
    const snap = adaptToSnapshot(makeInput());
    expect(snap.models.map((m) => m.name)).toEqual(['나이키 페가수스 41', '아식스 노바블라스트5', '호카 본디 9']);
    expect(snap.models.every((m) => m.aiCount === 2)).toBe(true);
    expect(snap.models.every((m) => m.aiTotal === 3)).toBe(true);

    const nova = snap.models.find((m) => m.name === '아식스 노바블라스트5');
    expect(nova.aiCount).toBe(2); // m1, m3
    expect(nova.brand).toBe('ASICS');
    expect(nova.wide).toMatchObject({ options: ['2E'], verified: true, sizesMinMm: 250, sizesMaxMm: 300 });
    expect(nova.inWideQuestion).toBe(true);
    expect(nova.url).toContain('https://www.genrank.com/ko-kr/e/');
    expect(nova.appearances.map((a) => a.questionId)).toEqual(['shoe-q1', 'wide-q']);
    expect(nova.appearances[0].responseCount).toBe(2);
    expect(nova.appearances[0].bestRank).toBe(1);

    // 장비 질문 엔티티·와이드 질문 전용 엔티티는 목록에서 빠진다
    expect(snap.models.some((m) => m.name.includes('플립벨트'))).toBe(false);
    expect(snap.models.some((m) => m.name.includes('클리프톤'))).toBe(false);

    // 모델을 부른 AI panel id 목록 — 패널 순서(m1→m2→m3)로 정렬돼 있다
    expect(nova.aiIds).toEqual(['m1', 'm3']);
    expect(snap.models.find((m) => m.name === '나이키 페가수스 41').aiIds).toEqual(['m1', 'm2']);
    expect(snap.models.every((m) => m.aiIds.length === m.aiCount)).toBe(true);

    // 확인 전 모델은 verified:false, 빈 옵션
    const bondi = snap.models.find((m) => m.name === '호카 본디 9');
    expect(bondi.wide).toMatchObject({ options: [], verified: false, sourceUrl: null });
    expect(bondi.inWideQuestion).toBe(false);
  });

  it('별칭 엔티티(aliasOf)는 추천 목록에서 빼고, 출처 등급(sourceKind)을 보존한다', () => {
    const input = makeInput();
    input.wideOptions[NOVA.slug] = { ...input.wideOptions[NOVA.slug], sourceKind: 'third_party' };
    input.wideOptions[BONDI.slug] = {
      brand: '호카',
      options: ['와이드'],
      sizesMinMm: null,
      sizesMaxMm: null,
      verified: true,
      sourceKind: 'manufacturer',
      sourceUrl: 'https://example.com/bondi',
      checkedAt: '2026-12-26',
      aliasOf: NOVA.slug,
    };
    const snap = adaptToSnapshot(input);
    expect(snap.models.map((m) => m.name)).toEqual(['나이키 페가수스 41', '아식스 노바블라스트5']);
    expect(snap.models.find((m) => m.name === '아식스 노바블라스트5').wide.sourceKind).toBe('third_party');
    expect(snap.models.find((m) => m.name === '나이키 페가수스 41').wide.sourceKind).toBe('none');
  });

  it('발견 문장(무언)과 인용 요약을 만든다', () => {
    const snap = adaptToSnapshot(makeInput());
    expect(snap.unspoken.length).toBe(6);
    expect(snap.unspoken.every((f) => f.kind === 'confirmed')).toBe(true);
    const u1 = snap.unspoken.find((f) => f.id === 'u1');
    expect(u1.stat).toBe('3/6편');
    expect(u1.statement).toContain('러닝화 질문 2개');
    const u5 = snap.unspoken.find((f) => f.id === 'u5');
    expect(u5.stat).toBe('0개');
    expect(u5.basis).toContain('러닝 입문자에게 좋은 러닝화는?');

    const c = snap.citationSummary;
    expect(c.answersTotal).toBe(8);
    expect(c.total).toBe(8);
    expect(c.answersWithCitations).toBe(7);
    expect(c.topDomains[0]).toEqual({ domain: 'blog.naver.com', count: 5 });
    expect(c.types.find((t) => t.type === 'social')?.count).toBe(2);
  });

  it('패널·출처·메타 문구', () => {
    const snap = adaptToSnapshot(makeInput());
    expect(snap.panel.map((p) => p.name)).toEqual(['Model One', 'Model Two', 'Model Three']);
    expect(snap.sources.some((s) => s.url.includes('/c/products-sports-running'))).toBe(true);
    expect(snap.sources.some((s) => s.url.includes('/q/wide-q'))).toBe(true);
    expect(snap.sources.some((s) => s.url.includes('/c/products-fashion-shoes'))).toBe(true);
  });

  it('답변별 근거(answers): 러닝화 답변만 질문→AI 순으로 담고, 소형 모델·발볼 언급·폭 표기·발췌를 맞춘다', () => {
    const snap = adaptToSnapshot(makeInput());
    expect(snap.answers).toHaveLength(6);
    expect(snap.answers.map((a) => [a.questionId, a.aiId])).toEqual([
      ['shoe-q1', 'm1'],
      ['shoe-q1', 'm2'],
      ['shoe-q1', 'm3'],
      ['shoe-q2', 'm1'],
      ['shoe-q2', 'm2'],
      ['shoe-q2', 'm3'],
    ]);
    expect(snap.answers.filter((a) => a.wideMention)).toHaveLength(snap.stats.shoeWideAny);
    expect(snap.answers.filter((a) => a.gradeMention)).toHaveLength(snap.stats.shoeWideGrade);
    const first = snap.answers[0];
    expect(first).toMatchObject({ wideMention: true, gradeMention: true });
    expect(first.modelSlugs).toEqual(['아식스-노바블라스트5', '호카-본디-9']);
    expect(first.excerpt).toContain('2E');
    // 엔티티가 없는 답변(shoe-q2 m3)도 목록에 남고 modelSlugs는 비어 있다
    expect(snap.answers[5]).toMatchObject({ wideMention: true, gradeMention: false, modelSlugs: [] });
    // 별칭·1곳 언급으로 목록에서 빠진 엔티티는 modelSlugs에 들어가지 않는다
    for (const a of snap.answers) {
      for (const slug of a.modelSlugs) {
        expect(snap.models.some((m) => m.entitySlug === slug)).toBe(true);
      }
    }
  });

  it('minAiCount 로 목록 길이를 조절할 수 있다', () => {
    const snap = adaptToSnapshot(makeInput());
    expect(snap.models.length).toBe(3);
  });

  it('응답이 실패(status failed)면 답변 수에서 뺀다', () => {
    const input = makeInput();
    input.resultsBySlug['shoe-q1'].responses[0].status = 'failed';
    const snap = adaptToSnapshot(input);
    expect(snap.stats.shoeAnswers).toBe(5);
    expect(snap.models.some((m) => m.name === '아식스 노바블라스트5')).toBe(false); // minAiCount 2 미만
  });

  it('옵션별 사이즈 범위(optionRanges)를 스냅샷으로 넘기고, 없으면 null이다', () => {
    const input = makeInput();
    input.wideOptions[NOVA.slug] = {
      ...input.wideOptions[NOVA.slug],
      optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
    };
    const snap = adaptToSnapshot(input);
    const nova = snap.models.find((m) => m.name === '아식스 노바블라스트5');
    expect(nova.wide.optionRanges).toEqual({ '2E': { minMm: 250, maxMm: 300 } });
    // 범위가 비어 있으면 null
    input.wideOptions[NOVA.slug] = { ...input.wideOptions[NOVA.slug], optionRanges: { '2E': { minMm: null, maxMm: null } } };
    expect(adaptToSnapshot(input).models.find((m) => m.name === '아식스 노바블라스트5').wide.optionRanges).toBeNull();
    // 옵션별 범위가 없는 모델
    const pegasus = snap.models.find((m) => m.name === '나이키 페가수스 41');
    expect(pegasus.wide.optionRanges).toBeNull();
  });

  it('근거 링크 접속 상태(linkStatus)와 입증 범위(evidenceScope)를 스냅샷으로 넘기고, 모르는 값은 null이다', () => {
    const input = makeInput();
    input.wideOptions[NOVA.slug] = {
      ...input.wideOptions[NOVA.slug],
      linkStatus: 'closed',
      evidenceScope: '남성 2E만',
    };
    const snap = adaptToSnapshot(input);
    const nova = snap.models.find((m) => m.name === '아식스 노바블라스트5');
    expect(nova.wide.linkStatus).toBe('closed');
    expect(nova.wide.evidenceScope).toBe('남성 2E만');
    // 적지 않은 모델은 null (정상 응답·범위 제한 없음)
    expect(snap.models.find((m) => m.name === '나이키 페가수스 41').wide.linkStatus).toBeNull();
    expect(snap.models.find((m) => m.name === '나이키 페가수스 41').wide.evidenceScope).toBeNull();
    // 모르는 상태 값·빈 범위는 버린다
    input.wideOptions[NOVA.slug] = { ...input.wideOptions[NOVA.slug], linkStatus: 'unknown', evidenceScope: '   ' };
    const again = adaptToSnapshot(input).models.find((m) => m.name === '아식스 노바블라스트5');
    expect(again.wide.linkStatus).toBeNull();
    expect(again.wide.evidenceScope).toBeNull();
  });

  it('옵션·성별 입증 등급(optionTier)을 스냅샷으로 넘기고, 모르는 값·빈 성별은 버린다', () => {
    const input = makeInput();
    input.wideOptions[NOVA.slug] = {
      ...input.wideOptions[NOVA.slug],
      optionTier: { '2E': { men: 'official', women: 'bogus' }, '4E': { men: 'retailer' } },
    };
    const snap = adaptToSnapshot(input);
    const nova = snap.models.find((m) => m.name === '아식스 노바블라스트5');
    expect(nova.wide.optionTier).toEqual({ '2E': { men: 'official' }, '4E': { men: 'retailer' } });
    // optionTier가 없는 모델은 null (부재 판정은 verified·sourceKind·linkStatus로 계산)
    expect(snap.models.find((m) => m.name === '호카 본디 9').wide.optionTier).toBeNull();
  });

  it('옵션·성별별 근거 레코드(optionEvidence)를 스냅샷으로 넘기고, optionTier는 그 tier에서 계산한다', () => {
    const input = makeInput();
    input.wideOptions[NOVA.slug] = {
      ...input.wideOptions[NOVA.slug],
      optionEvidence: {
        '2E': {
          men: {
            url: 'https://example.com/novablast-2e-men',
            label: '남성 2E 공식몰',
            sku: '1011C242.002',
            checkedAt: '2026-12-26',
            linkStatus: 'ok',
            tier: 'official',
            note: '공식몰 2E 페이지 확인',
          },
          women: {
            url: null,
            label: null,
            sku: null,
            checkedAt: '2026-12-26',
            linkStatus: null,
            tier: 'retailer',
            note: '판매처 매물만 확인',
            reference: {
              url: 'https://example.com/novablast-2e-men',
              label: '남성 2E 공식몰',
              option: '2E',
              sex: 'men',
              tier: 'official',
              sku: '1011C242.002',
              checkedAt: '2026-12-26',
              linkStatus: 'ok',
            },
          },
        },
        '4E': { men: { tier: 'bogus', url: 'https://example.com/x' } },
      },
    };
    const snap = adaptToSnapshot(input);
    const nova = snap.models.find((m) => m.name === '아식스 노바블라스트5');
    expect(nova.wide.optionEvidence['2E'].men).toEqual({
      url: 'https://example.com/novablast-2e-men',
      label: '남성 2E 공식몰',
      sku: '1011C242.002',
      checkedAt: '2026-12-26',
      linkStatus: 'ok',
      tier: 'official',
      note: '공식몰 2E 페이지 확인',
      reference: null,
    });
    expect(nova.wide.optionEvidence['2E'].women.url).toBeNull();
    expect(nova.wide.optionEvidence['2E'].women.linkStatus).toBeNull();
    expect(nova.wide.optionEvidence['2E'].women.reference.label).toBe('남성 2E 공식몰');
    // 모르는 tier는 버린다
    expect(nova.wide.optionEvidence['4E']).toBeUndefined();
    // optionTier는 optionEvidence의 tier에서 계산한다
    expect(nova.wide.optionTier).toEqual({ '2E': { men: 'official', women: 'retailer' } });
    expect(nova.wide.sourceUrl).toBe('https://example.com/novablast');
  });

  it('발견 문장은 서술어로 끝나는 완성 문장이다', () => {
    const snap = adaptToSnapshot(makeInput());
    for (const fact of snap.unspoken) {
      expect(fact.statement.endsWith('.')).toBe(true);
      expect(fact.basis.endsWith('.')).toBe(true);
      // 카드 본문은 해요체 — 딱딱한 ~습니다/입니다/합니다 종결 0건
      expect(fact.statement).not.toMatch(/습니다|입니다|합니다/);
      expect(fact.basis).not.toMatch(/습니다|입니다|합니다/);
    }
    const u3 = snap.unspoken.find((f) => f.id === 'u3');
    expect(u3.statement).toContain("답변 1편은 모두 2E·4E·넓은 사이즈를 언급했어요.");
    const u2 = snap.unspoken.find((f) => f.id === 'u2');
    // 폭 표기가 등장한 답의 수이지 모델별 폭·사이즈를 확인한 횟수가 아니라는 문구
    expect(u2.basis).toContain('모델별 폭·사이즈를 확인한 횟수는 아니에요');
    expect(u2.basis).toContain('일반적인 폭 안내도 포함돼요');
    const u6 = snap.unspoken.find((f) => f.id === 'u6');
    expect(u6.statement).toBe("GenRank에는 '러닝화 × 발볼'을 함께 물은 질문이 없어요.");
  });
});
