/**
 * 매장 말하기 카드 문구 생성 — 측정값 + 후보 모델 + 2E/4E 체크 질문을 한 장의 글로 묶는다.
 * 화면 렌더와 클립보드 복사가 같은 문자열을 쓰도록 plainText를 단일 출처로 둔다.
 */

import type { RecommendationModel } from '../data/types';
import type { GradeResult, Sex } from './grade';
import {
  formatMeasuredMm,
  GRADE_BOUNDARY_CARD_NOTE,
  gradeBoundary,
  needsWideOption,
  resolveBoundaryTolerances,
  suggestShoeSizes,
} from './grade';
import type { MeasurementResult } from './measure';
import {
  effectiveSizeRange,
  evidenceViewOf,
  matchedOptionsForGrade,
  resolveEvidenceForGrade,
  sizeRangeStatus,
  wideRequestCode,
} from './recommend';

export interface StoreCardInput {
  measurement: MeasurementResult | null;
  grade: GradeResult | null;
  model: RecommendationModel | null;
  /** 후보가 없을 때 대신 부를 다음 모델 (선택) */
  alternate: RecommendationModel | null;
  mock: boolean;
  /** 현재 선택한 성별 기준 — 측정 전·초기화 상태의 첫 질문에도 반영한다. */
  sex?: Sex;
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
  /** 등급 경계가 측정 오차(±) 안에 걸치는 사진 추정값일 때만 카드 하단·복사본에 남기는 작은 한 줄 — 아니면 null */
  boundaryNote: string | null;
  /** 옵션·성별별 근거 레코드(resolveOptionEvidence)에서 만든 근거 한 줄 — 링크 이름·대상·재고 확인 여부·링크 상태 */
  evidenceLine: string | null;
}

/**
 * 매장 말하기 카드 하단 발볼 표기 안내 — 선택한 성별의 뉴발란스 폭 표기.
 * 남성은 보통(D)·넓음(2E)·아주 넓음(4E), 여성은 보통(B)·넓음(D)·아주 넓음(2E).
 */
export function footWidthLegend(sex: Sex): string {
  if (sex === 'women') {
    return '발볼 표기(여성): 보통(B) · 넓음(D) · 아주 넓음(2E)';
  }
  return '발볼 표기(남성): 보통(D) · 넓음(2E) · 아주 넓음(4E)';
}

function wideWord(grade: GradeResult, model: RecommendationModel): string {
  // 여성 넓음(D)·아주 넓음(2E): 남성 기준 4E를 권하지 않고 여성 폭 표기로 말한다.
  if (grade.sex === 'women' && needsWideOption(grade.grade)) {
    return grade.grade === 'extraWide' ? '여성 2E' : '여성 D(넓음)';
  }
  const options = model.wide.options.map((o) => o.trim()).filter((o) => o.length > 0);
  if (needsWideOption(grade.grade)) {
    // 이 모델이 실제로 표시하는 옵션 이름을 그대로 묻는다 — 페가수스 41 4E는 '엑스트라 와이드',
    // 젤 님버스 28·1080 v15 4E는 '4E', 노바블라스트 6 2E는 '2E', 페가수스 41 2E는 '와이드'다.
    // 요청 등급 옵션이 없는 모델(예: 4E 미확인 레벨 v4)은 요청 등급 코드로 묻는다.
    const matched = matchedOptionsForGrade(options, grade.grade);
    const option = matched[0];
    return option ?? wideRequestCode(grade.grade);
  }
  return options[0] ?? '발볼 넓은 사이즈';
}

export function buildStoreCard(input: StoreCardInput): StoreCardContent {
  const { measurement, grade, model, alternate, mock } = input;
  const mockNote = mock ? '샘플 데이터로 만든 카드예요. API를 연결하면 실제 추천으로 바뀌어요.' : null;

  if (!measurement || !grade) {
    // 측정 전에도 선택한 성별에 맞는 폭 표기로 첫 질문을 만든다(여성은 보통(B)·넓음(D)·아주 넓음(2E)).
    const women = (input.sex ?? 'men') === 'women';
    const checks = [
      women ? '이 모델에 여성 발볼 넓은 사이즈(D·2E)가 있나요?' : '이 모델에 발볼 넓은 사이즈(2E·4E)가 있나요?',
      '발 길이에 맞는 사이즈 두 개를 나란히 신어볼 수 있나요?',
      '발볼 넓은 사이즈가 없으면, 그 사이즈가 있는 다른 모델을 보여주실 수 있나요?',
    ];
    const lines = [
      '[한치수 · 매장 말하기 카드]',
      '내 발: 아직 재지 않았어요. 발 길이와 발볼을 재면 여기에 채워져요.',
      '매장에서 확인할 것',
      ...checks.map((c, i) => `${i + 1}. ${c}`),
    ];
    if (mock) lines.push(`(${mockNote})`);
    return {
      ready: false,
      measurementLine: '내 발: 아직 재지 않았어요',
      sizeLine: null,
      say: '',
      fallback: null,
      checks,
      plainText: lines.join('\n'),
      mockNote,
      boundaryNote: null,
      evidenceLine: null,
    };
  }

  const measurementLine = `발 ${formatMeasuredMm(measurement.lengthMm)}mm · 발볼 ${formatMeasuredMm(measurement.widthMm)}mm · ${grade.label}`;
  const [sizeA, sizeB] = suggestShoeSizes(measurement.lengthMm);
  const sizeLine = `신발 사이즈 후보 ${sizeA} / ${sizeB}mm`;
  // 사진(또는 데모 사진) 추정값이 등급 경계에 걸칠 때만 작은 한 줄을 남긴다. 줄자 직접 입력에는 넣지 않는다.
  const fromPhoto = measurement.source !== 'manual';
  const tol = resolveBoundaryTolerances(measurement.uncertaintyLengthMm, measurement.uncertaintyWidthMm);
  const boundary = fromPhoto
    ? gradeBoundary(measurement.lengthMm, measurement.widthMm, grade.sex, tol.widthMm, tol.lengthMm)
    : null;
  const boundaryNote = boundary?.near ? GRADE_BOUNDARY_CARD_NOTE : null;

  let say = '';
  let fallback: string | null = null;
  if (model) {
    const word = wideWord(grade, model);
    say = `"${model.name}, ${word} ${sizeA}mm 있나요?"`;
    if (alternate) {
      const altWord = wideWord(grade, alternate);
      fallback = `없으면 "${alternate.name} ${altWord} ${sizeA}mm도 보여주세요."`;
    }
  }

  const women = grade.sex === 'women';
  const wideGrade = needsWideOption(grade.grade);
  const checks: string[] = [];
  // 교차표 행·모델 상세·정적 페이지와 같은 옵션·성별 근거 레코드를 카드에서도 읽는다.
  const evidenceView = model ? evidenceViewOf(model.wide, grade.sex, grade.grade) : null;
  const evidenceRecord = model ? resolveEvidenceForGrade(model.wide, grade.sex, grade.grade) : null;
  let evidenceLine: string | null = null;
  if (evidenceView?.hasRecord) {
    const rec = evidenceView.record;
    const hasEvidenceContext = Boolean(rec && (rec.fromOptionEvidence || rec.url || rec.unavailable || rec.reference));
    if (hasEvidenceContext) {
      const parts: string[] = [`근거: ${evidenceView.tierLabel}`];
      if (evidenceView.link) parts.push(evidenceView.link.text);
      else if (evidenceView.missingText) parts.push(evidenceView.missingText);
      if (evidenceView.reference) parts.push(evidenceView.reference.text);
      if (evidenceView.availability) parts.push(evidenceView.availability);
      if (evidenceView.statusLine) parts.push(evidenceView.statusLine);
      evidenceLine = parts.join(' · ');
    }
  }
  // 발볼 넓은 사이즈가 제조사 근거로 확인되고 요청 사이즈가 확인 범위 안(ok)인 모델은
  // '발볼 넓은 사이즈가 있나요?' 대신 매장 재고를 묻는다.
  let confirmedInRange = false;
  if (women) {
    checks.push(model ? `${model.name}에 여성 발볼 넓은 사이즈(D·2E)가 있나요?` : '이 모델에 여성 발볼 넓은 사이즈(D·2E)가 있나요?');
    if (wideGrade) {
      checks.push(`확인된 발볼 넓은 사이즈는 남성 기준 표기라서, 제조사에 여성 ${grade.gradeCode} 표기가 있는지 확인해야 해요.`);
    }
  } else {
    const status = model && wideGrade ? sizeRangeStatus(model.wide, sizeA, grade.grade) : null;
    const okModel = model && wideGrade && status === 'ok' ? model : null;
    confirmedInRange = okModel !== null;
    if (okModel) {
      if (evidenceRecord?.unavailable) {
        // 과거 기록·링크 접근 불가 레코드는 '확인 범위 안'을 재고 보장처럼 말하지 않는다.
        checks.push(
          `과거 기록상 ${wideWord(grade, okModel)} ${sizeA}mm 포함(실제 재고 미확인)이에요. 매장에 ${wideWord(grade, okModel)} ${sizeA}mm 재고가 있나요?`,
        );
      } else {
        checks.push(`매장에 ${wideWord(grade, okModel)} ${sizeA}mm 재고가 있나요?`);
      }
    } else if (model && wideGrade && status === 'optionUnconfirmed') {
      const code = wideRequestCode(grade.grade);
      const confirmed = model.wide.options.filter((o) => o.trim().length > 0).join(' · ');
      const confirmedNote = confirmed ? ` 확인된 옵션은 ${confirmed}예요.` : '';
      checks.push(
        `이 모델은 ${code} 옵션이 확인되지 않았어요.${confirmedNote} 매장에 ${code} ${sizeA}mm 재고가 있는지 물어보세요.`,
      );
    } else {
      checks.push(model ? `${model.name}에 발볼 넓은 사이즈(2E·4E)가 있나요?` : '이 모델에 발볼 넓은 사이즈(2E·4E)가 있나요?');
    }
    if (model && wideGrade) {
      // optionUnconfirmed는 다른 폭의 확인 범위를 빌리지 않으므로 위 첫 항목에서 안내를 마친다.
      const range = effectiveSizeRange(model.wide, grade.grade);
      if (status === 'above') {
        checks.push(`확인 범위 최대 ${range.maxMm}mm보다 요청 ${sizeA}mm가 커요. 다른 모델을 고르세요.`);
      } else if (status === 'below') {
        checks.push(`확인 범위 최소 ${range.minMm}mm보다 요청 ${sizeA}mm가 작아요. 다른 모델을 고르세요.`);
      } else if (status === 'unknown') {
        checks.push(`이 모델은 발볼 넓은 사이즈 범위를 확인하지 못했어요. ${sizeA}mm 재고가 있는지 매장에 물어보세요.`);
      }
    }
  }
  checks.push(`${sizeA}mm와 ${sizeB}mm 중 발볼이 편한 쪽으로 신어볼 수 있나요?`);
  checks.push(
    confirmedInRange
      ? '재고가 없으면, 발볼 넓은 사이즈 재고가 있는 다른 모델을 보여주실 수 있나요?'
      : '발볼 넓은 사이즈가 없으면, 그 사이즈가 있는 다른 모델을 보여주실 수 있나요?',
  );

  const lines: string[] = ['[한치수 · 매장 말하기 카드]', `내 ${measurementLine}`, sizeLine];
  if (say) lines.push(`말해 보세요: ${say}`);
  if (fallback) lines.push(fallback);
  lines.push('매장에서 확인할 것');
  lines.push(...checks.map((c, i) => `${i + 1}. ${c}`));
  if (evidenceLine) lines.push(evidenceLine);
  if (boundaryNote) lines.push(boundaryNote);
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
    boundaryNote,
    evidenceLine,
  };
}
