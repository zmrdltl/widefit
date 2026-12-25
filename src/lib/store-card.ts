/**
 * 매장 말하기 카드 문구 생성 — 측정값 + 후보 모델 + 2E/4E 체크 질문을 한 장의 글로 묶는다.
 * 화면 렌더와 클립보드 복사가 같은 문자열을 쓰도록 plainText를 단일 출처로 둔다.
 */

import type { RecommendationModel } from '../data/types';
import type { GradeResult, WidthGrade } from './grade';
import { suggestShoeSizes } from './grade';
import type { MeasurementResult } from './measure';
import { wideFlagsOf } from './recommend';

export interface StoreCardInput {
  measurement: MeasurementResult | null;
  grade: GradeResult | null;
  model: RecommendationModel | null;
  /** 후보가 없을 때 대신 부를 다음 모델 (선택) */
  alternate: RecommendationModel | null;
  mock: boolean;
}

export interface StoreCardContent {
  ready: boolean;
  measurementLine: string;
  sizeLine: string | null;
  say: string;
  fallback: string | null;
  checks: string[];
  plainText: string;
  mockNote: string | null;
}

function wideWord(grade: WidthGrade | null, model: RecommendationModel): string {
  const flags = wideFlagsOf(model);
  if (grade === 'extraWide') return flags.has4E ? '4E' : flags.has2E ? '2E' : '와이드';
  if (grade === 'wide') {
    if (flags.has2E) return '2E';
    if (flags.hasWide) return '와이드';
    return flags.has4E ? '4E' : '와이드';
  }
  const first = model.wide.options.find((o) => o.trim().length > 0);
  return first ?? '와이드';
}

export function buildStoreCard(input: StoreCardInput): StoreCardContent {
  const { measurement, grade, model, alternate, mock } = input;
  const mockNote = mock ? '샘플 데이터 기준 — API 프로브 후 실제 추천으로 교체됩니다' : null;

  if (!measurement || !grade) {
    const checks = [
      '이 모델에 2E/4E 와이드 옵션이 있나요?',
      '발 길이에 맞는 사이즈 두 개를 나란히 신어볼 수 있나요?',
      '와이드 옵션이 없으면, 와이드 재고가 있는 다른 모델을 보여주실 수 있나요?',
    ];
    const lines = [
      '[한치수 · 매장 말하기 카드]',
      '내 발: 아직 재지 않았어요 — 발 길이·발볼을 재면 여기에 들어갑니다.',
      '매장에서 확인할 것',
      ...checks.map((c, i) => `${i + 1}. ${c}`),
    ];
    if (mock) lines.push(`(${mockNote})`);
    return {
      ready: false,
      measurementLine: '내 발: 아직 재지 않음',
      sizeLine: null,
      say: '',
      fallback: null,
      checks,
      plainText: lines.join('\n'),
      mockNote,
    };
  }

  const measurementLine = `발 ${Math.round(measurement.lengthMm)}mm · 발볼 ${Math.round(measurement.widthMm)}mm · ${grade.label}`;
  const [sizeA, sizeB] = suggestShoeSizes(measurement.lengthMm);
  const sizeLine = `신발 사이즈 후보 ${sizeA} / ${sizeB}mm`;

  let say = '';
  let fallback: string | null = null;
  if (model) {
    const word = wideWord(grade.grade, model);
    say = `"${model.name}, ${word} ${sizeA}mm 있나요?"`;
    if (alternate) {
      const altWord = wideWord(grade.grade, alternate);
      fallback = `없으면 "${alternate.name} ${altWord} ${sizeA}mm도 보여주세요."`;
    }
  }

  const checks = [
    model ? `${model.name}에 2E/4E 와이드 옵션이 있나요?` : '이 모델에 2E/4E 와이드 옵션이 있나요?',
    `${sizeA}mm와 ${sizeB}mm 중 발볼이 편한 쪽으로 신어볼 수 있나요?`,
    '와이드 옵션이 없으면, 와이드 재고가 있는 다른 모델을 보여주실 수 있나요?',
  ];

  const lines: string[] = ['[한치수 · 매장 말하기 카드]', `내 발 ${measurementLine}`, sizeLine];
  if (say) lines.push(`말해 보세요: ${say}`);
  if (fallback) lines.push(fallback);
  lines.push('매장에서 확인할 것');
  lines.push(...checks.map((c, i) => `${i + 1}. ${c}`));
  if (mock) lines.push(`(${mockNote})`);

  return {
    ready: true,
    measurementLine,
    sizeLine,
    say,
    fallback,
    checks,
    plainText: lines.join('\n'),
    mockNote,
  };
}
