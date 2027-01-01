/**
 * 01 발 재기 — 사진 불러오기/촬영 → 캔버스 위 8개 기준점 드래그 → mm 측정.
 * 사진은 이 브라우저 메모리에서만 canvas로 그려지며 어디에도 전송·저장하지 않는다.
 */

import { createDemoScene } from '../lib/demo-scene';
import {
  chartLookupLengthMm,
  classifyWidth,
  formatMeasuredMm,
  photoReferenceNote,
  roundMeasuredMm,
  type GradeResult,
  type Sex,
} from '../lib/grade';
import { GeometryError, type Pt } from '../lib/homography';
import {
  applyFineAdjust,
  isPlausibleMeasurement,
  measureFootFromQuad,
  measureFromManual,
  plausibilityWarnings,
  roundUpMm,
  type CardQuad,
  type FootLandmarks,
  type MeasurementResult,
} from '../lib/measure';
import { qs, qsa } from './dom';
import {
  isReadOnlyShareMode,
  savedMeasureNote,
  SHARED_MEASURE_NOTE,
  SHARED_READONLY_MODE,
  SHARED_SAVE_LABEL,
} from '../lib/share-link';
import type { MeasurementSource } from '../lib/storage';

export interface MeasureChange {
  measurement: MeasurementResult | null;
  grade: GradeResult | null;
  /** 현재 선택한 성별 기준 */
  sex: Sex;
  /** 측정을 시작한 방법 — 저장할 측정 기록의 출처로 쓴다 */
  mode: Mode;
}

export interface MeasureViewHandle {
  reset: () => void;
  /** 첫 화면의 '데모 사진으로 바로 해보기' 버튼에서 호출 */
  startDemo: () => void;
  /** 저장해 둔 측정 숫자로 다시 보기 (내 기록에서 불러올 때) */
  applySaved: (input: { lengthMm: number; widthMm: number; sex: Sex; source?: MeasurementSource }) => void;
  /** 공유 링크로 연 측정값 — 조회 전용 모드라서 개인 이력에 자동 저장하지 않는다 */
  applyShared: (input: { lengthMm: number; widthMm: number; sex: Sex }) => void;
}

export type Mode = 'idle' | 'photo' | 'demo' | 'manual' | 'shared';
type HandleKey = 'card.tl' | 'card.tr' | 'card.br' | 'card.bl' | 'toe' | 'heel' | 'ballInner' | 'ballOuter';

interface HandleMeta {
  key: HandleKey;
  title: string;
  glyph: string;
  group: 'card' | 'foot';
}

const HANDLES: HandleMeta[] = [
  { key: 'card.tl', title: '카드 A (좌상)', glyph: 'A', group: 'card' },
  { key: 'card.tr', title: '카드 B (우상)', glyph: 'B', group: 'card' },
  { key: 'card.br', title: '카드 C (우하)', glyph: 'C', group: 'card' },
  { key: 'card.bl', title: '카드 D (좌하)', glyph: 'D', group: 'card' },
  { key: 'toe', title: '발끝', glyph: '발끝', group: 'foot' },
  { key: 'heel', title: '뒤꿈치', glyph: '뒤꿈치', group: 'foot' },
  { key: 'ballInner', title: '발볼 안쪽', glyph: '발볼 안', group: 'foot' },
  { key: 'ballOuter', title: '발볼 밖', glyph: '발볼 밖', group: 'foot' },
];

const MAX_PHOTO_SIDE = 1400;

const TEMPLATE = `
<div class="measure-stage" data-stage="empty">
  <div class="stage-empty">
    <svg class="stage-diagram" viewBox="0 0 320 190" role="img" aria-label="발 옆에 신용카드를 나란히 놓고 위에서 찍는 그림">
      <rect x="4" y="4" width="312" height="182" fill="#FFFFFF"/>
      <path d="M 74.9 18.0 L 69.2 18.9 L 63.9 23.3 L 61.2 31.2 L 59.9 42.2 L 59.0 55.4 L 57.7 68.6 L 55.5 81.8 L 52.0 97.2 L 53.3 106.9 L 56.8 115.7 L 61.7 123.6 L 65.6 128.9 L 69.6 132.8 L 73.1 135.5 L 76.2 135.9 L 79.7 135.0 L 83.2 132.4 L 87.2 127.1 L 91.2 119.2 L 94.2 110.4 L 97.8 97.2 L 99.1 84.0 L 99.1 69.9 L 97.3 56.7 L 94.7 44.4 L 92.0 33.4 L 88.5 24.6 L 83.2 19.8 L 78.8 18.0 Z" fill="#DCE6F7" stroke="#475569" stroke-width="2"/>
      <line x1="52" y1="97" x2="99" y2="97" stroke="#111318" stroke-width="1.5" stroke-dasharray="4 3"/>
      <line x1="75" y1="18" x2="76" y2="136" stroke="#111318" stroke-width="1.5" stroke-dasharray="4 3"/>
      <g transform="rotate(-4 205 100)">
        <rect x="158" y="71" width="94" height="59" rx="6" fill="#F4F6FA" stroke="#111318" stroke-width="2.5"/>
        <rect x="168" y="88" width="16" height="12" rx="2" fill="#BFD3FA" stroke="#1D4ED8" stroke-width="1"/>
        <line x1="192" y1="92" x2="238" y2="92" stroke="#CBD2DC" stroke-width="3"/>
        <line x1="192" y1="102" x2="228" y2="102" stroke="#CBD2DC" stroke-width="3"/>
        <text x="205" y="122" text-anchor="middle" font-size="8" fill="#111318" letter-spacing="0.5">85.60 × 53.98 mm</text>
      </g>
      <g font-size="9" font-weight="700" fill="#111318">
        <circle cx="158" cy="71" r="7" fill="#F4F6FA" stroke="#111318" stroke-width="1.5"/><text x="158" y="74" text-anchor="middle">A</text>
        <circle cx="252" cy="71" r="7" fill="#F4F6FA" stroke="#111318" stroke-width="1.5"/><text x="252" y="74" text-anchor="middle">B</text>
        <circle cx="252" cy="130" r="7" fill="#F4F6FA" stroke="#111318" stroke-width="1.5"/><text x="252" y="133" text-anchor="middle">C</text>
        <circle cx="158" cy="130" r="7" fill="#F4F6FA" stroke="#111318" stroke-width="1.5"/><text x="158" y="133" text-anchor="middle">D</text>
      </g>
      <text x="76" y="156" text-anchor="middle" font-size="9" font-weight="600" fill="#111318">발</text>
      <text x="205" y="160" text-anchor="middle" font-size="9" font-weight="600" fill="#111318">신용카드 (같은 바닥면)</text>
      <text x="76" y="14" text-anchor="middle" font-size="8" fill="#4B5563">발끝·뒤꿈치·발볼 양끝</text>
    </svg>
    <ol class="stage-steps">
      <li>평평한 바닥에 발을 올리고, 발 옆에 <strong>신용카드</strong>를 바짝 붙여 나란히 둬요. 카드와 발은 같은 바닥면에 놓아야 해요.</li>
      <li>카드 네 모서리가 모두 보이게 위에서 한 장 찍어요.</li>
      <li>카드 모서리 <strong>A–D</strong>와 <strong>발 위 점 4개</strong>를 사진에 맞춰요.</li>
    </ol>
  </div>
  <canvas class="stage-canvas" aria-label="발과 신용카드 사진 위에서 기준점을 끌어 맞추는 영역" hidden></canvas>
  <p class="stage-caption" data-out="caption" hidden></p>
</div>

<div class="measure-actions">
  <button type="button" class="btn btn-primary" data-act="camera">사진 찍기</button>
  <button type="button" class="btn" data-act="library">앨범에서 고르기</button>
  <button type="button" class="btn btn-ghost" data-act="demo">데모 사진으로 해보기</button>
  <input type="file" accept="image/*" capture="environment" data-input="camera" hidden>
  <input type="file" accept="image/*" data-input="library" hidden>
</div>
<p class="privacy-note"><span class="privacy-mark" aria-hidden="true">기기 안에서만</span> 사진은 서버로 보내거나 기기에 저장하지 않아요. 측정 숫자·찜한 모델만 이 기기 브라우저에 저장돼요.</p>

<div class="readout" aria-live="polite">
  <div class="readout-head">
    <p class="micro">측정값</p>
    <fieldset class="sex-toggle">
      <legend class="sr-only">발볼 등급 기준</legend>
      <label><input type="radio" name="sex" value="men" checked><span>남성 기준</span></label>
      <label><input type="radio" name="sex" value="women"><span>여성 기준</span></label>
    </fieldset>
  </div>
  <div class="figures">
    <div class="figure">
      <p class="micro">발 길이</p>
      <p class="figure-num"><span data-out="length">—</span><span class="unit">mm</span></p>
      <p class="figure-sub">뒤꿈치부터 가장 긴 발끝까지</p>
    </div>
    <div class="figure">
      <p class="micro">발볼</p>
      <p class="figure-num"><span data-out="width">—</span><span class="unit">mm</span></p>
      <p class="figure-sub">발볼 안쪽에서 바깥쪽까지</p>
    </div>
  </div>
  <p class="grade-line" data-out="grade" hidden>
    <span class="grade-chip" data-out="gradeChip"></span>
    <span class="grade-detail" data-out="gradeDetail"></span>
  </p>
  <p class="uncertainty" data-out="uncertainty" hidden></p>
  <ul class="warnings" data-out="warnings" hidden></ul>
  <p class="readout-hint" data-out="hint">사진을 넣으면 측정이 바로 시작돼요. 카메라 권한이 없거나 줄자로 잰 값이 있으면 아래 <strong>직접 입력</strong>으로도 계산할 수 있어요.</p>

  <details class="panel fine-adjust" data-panel="adjust" hidden>
    <summary>미세 보정 <span class="summary-note">사진이 살짝 기울었거나 값을 더 다듬고 싶을 때 펼쳐 보세요</span></summary>
    <label class="slider-row">
      <span class="slider-label">길이 보정 <b data-out="lenDelta">+0.0</b>mm</span>
      <input type="range" min="-15" max="15" step="0.5" value="0" data-input="lenDelta" aria-label="발 길이 미세 보정(mm)">
    </label>
    <label class="slider-row">
      <span class="slider-label">발볼 보정 <b data-out="widDelta">+0.0</b>mm</span>
      <input type="range" min="-10" max="10" step="0.5" value="0" data-input="widDelta" aria-label="발볼 미세 보정(mm)">
    </label>
    <button type="button" class="btn btn-small" data-act="reset-adjust">보정 되돌리기</button>
  </details>

  <details class="panel manual-entry" data-panel="manual">
    <summary>줄자로 잰 값 직접 입력</summary>
    <form data-form="manual" novalidate>
      <label class="field">발 길이
        <span class="field-input"><input type="number" inputmode="numeric" name="lengthMm" min="150" max="350" step="1" placeholder="예: 268"><span class="unit">mm</span></span>
      </label>
      <label class="field">발볼
        <span class="field-input"><input type="number" inputmode="numeric" name="widthMm" min="60" max="150" step="1" placeholder="예: 104"><span class="unit">mm</span></span>
      </label>
      <button type="submit" class="btn btn-primary">이 값으로 계산</button>
    </form>
    <p class="field-note">발볼은 엄지발가락 뿌리와 새끼발가락 뿌리 사이의 가장 넓은 직선 거리(mm)예요. 둘레가 아니에요.</p>
  </details>

  <button type="button" class="btn btn-ghost btn-reset" data-act="reset" hidden>처음부터 다시</button>

  <div class="result-share" data-out="shareRow" hidden>
    <button type="button" class="btn btn-small" data-act="share-result">결과 링크 복사</button>
    <button type="button" class="btn btn-small btn-primary" data-act="save-shared" data-out="saveShared" hidden>${SHARED_SAVE_LABEL}</button>
    <p class="copy-status" data-out="shareStatus" role="status" aria-live="polite"></p>
  </div>
</div>
`;

interface State {
  mode: Mode;
  source: HTMLCanvasElement | null;
  srcW: number;
  srcH: number;
  handles: { card: CardQuad; foot: FootLandmarks } | null;
  sex: Sex;
  adjust: { lengthDeltaMm: number; widthDeltaMm: number };
  manual: { lengthMm: number; widthMm: number } | null;
  base: MeasurementResult | null;
  measurement: MeasurementResult | null;
  grade: GradeResult | null;
  errorHint: string | null;
  demoTruth: { lengthMm: number; widthMm: number } | null;
  /** 저장 기록에서 불러온 측정값이면 그 출처 — 공유로 저장한 값을 '줄자로 직접 잰 값'으로 단정하지 않는다 */
  savedSource: MeasurementSource | null;
  /** '다시 오면 이어서'에서 저장 기록을 불러온 화면인지 — 이미 저장한 공유값에 저장 버튼을 다시 보이지 않는다 */
  savedFromRevisit: boolean;
}

function defaultHandles(w: number, h: number): { card: CardQuad; foot: FootLandmarks } {
  return {
    card: {
      tl: { x: w * 0.08, y: h * 0.1 },
      tr: { x: w * 0.38, y: h * 0.1 },
      br: { x: w * 0.38, y: h * 0.28 },
      bl: { x: w * 0.08, y: h * 0.28 },
    },
    foot: {
      heel: { x: w * 0.62, y: h * 0.84 },
      toe: { x: w * 0.66, y: h * 0.22 },
      ballInner: { x: w * 0.52, y: h * 0.58 },
      ballOuter: { x: w * 0.78, y: h * 0.58 },
    },
  };
}

export function mountMeasureView(
  root: HTMLElement,
  options: {
    onChange: (change: MeasureChange) => void;
    /** '결과 링크 복사' — 성공하면 true. 링크에는 숫자·성별·모델 slug만 들어간다. */
    onShareResult?: () => Promise<boolean>;
    /** '이 결과 내 기록에 저장' — 공유 링크로 연 결과를 명시적으로 개인 이력에 저장한다. 성공하면 true */
    onSaveShared?: () => boolean;
  },
): MeasureViewHandle {
  root.innerHTML = TEMPLATE;

  const stage = qs(root, '.measure-stage');
  const canvas = qs<HTMLCanvasElement>(root, '.stage-canvas');
  const stageEmpty = qs(root, '.stage-empty');
  const caption = qs(root, '[data-out="caption"]');
  const inputCamera = qs<HTMLInputElement>(root, '[data-input="camera"]');
  const inputLibrary = qs<HTMLInputElement>(root, '[data-input="library"]');

  const out = {
    length: qs(root, '[data-out="length"]'),
    width: qs(root, '[data-out="width"]'),
    grade: qs(root, '[data-out="grade"]'),
    gradeChip: qs(root, '[data-out="gradeChip"]'),
    gradeDetail: qs(root, '[data-out="gradeDetail"]'),
    uncertainty: qs(root, '[data-out="uncertainty"]'),
    warnings: qs(root, '[data-out="warnings"]'),
    hint: qs(root, '[data-out="hint"]'),
    lenDelta: qs(root, '[data-out="lenDelta"]'),
    widDelta: qs(root, '[data-out="widDelta"]'),
    shareRow: qs(root, '[data-out="shareRow"]'),
    shareStatus: qs(root, '[data-out="shareStatus"]'),
    saveShared: qs<HTMLButtonElement>(root, '[data-out="saveShared"]'),
  };
  const shareButton = qs<HTMLButtonElement>(root, '[data-act="share-result"]');
  const panelAdjust = qs(root, '[data-panel="adjust"]') as HTMLDetailsElement;
  const sliderLength = qs<HTMLInputElement>(root, '[data-input="lenDelta"]');
  const sliderWidth = qs<HTMLInputElement>(root, '[data-input="widDelta"]');
  const resetButton = qs(root, '[data-act="reset"]');
  const manualForm = qs<HTMLFormElement>(root, '[data-form="manual"]');

  const state: State = {
    mode: 'idle',
    source: null,
    srcW: 0,
    srcH: 0,
    handles: null,
    sex: 'men',
    adjust: { lengthDeltaMm: 0, widthDeltaMm: 0 },
    manual: null,
    base: null,
    measurement: null,
    grade: null,
    errorHint: null,
    demoTruth: null,
    savedSource: null,
    savedFromRevisit: false,
  };

  let dragKey: HandleKey | null = null;
  let rafPending = false;
  /** 공유 결과를 이미 내 기록에 저장했는지 — 같은 화면에서 두 번 저장하지 않는다. */
  let sharedSaved = false;

  // ── 핸들 접근 ────────────────────────────────────────────────
  function getHandle(key: HandleKey): Pt {
    const h = state.handles;
    if (!h) throw new Error('기준점이 없어요.');
    if (key === 'toe') return h.foot.toe;
    if (key === 'heel') return h.foot.heel;
    if (key === 'ballInner') return h.foot.ballInner;
    if (key === 'ballOuter') return h.foot.ballOuter;
    if (key === 'card.tl') return h.card.tl;
    if (key === 'card.tr') return h.card.tr;
    if (key === 'card.br') return h.card.br;
    return h.card.bl;
  }

  function setHandle(key: HandleKey, p: Pt): void {
    const h = state.handles;
    if (!h) return;
    const x = Math.min(state.srcW, Math.max(0, p.x));
    const y = Math.min(state.srcH, Math.max(0, p.y));
    if (key === 'toe') h.foot.toe = { x, y };
    else if (key === 'heel') h.foot.heel = { x, y };
    else if (key === 'ballInner') h.foot.ballInner = { x, y };
    else if (key === 'ballOuter') h.foot.ballOuter = { x, y };
    else if (key === 'card.tl') h.card.tl = { x, y };
    else if (key === 'card.tr') h.card.tr = { x, y };
    else if (key === 'card.br') h.card.br = { x, y };
    else h.card.bl = { x, y };
  }

  function displayScale(): number {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return 1;
    return canvas.width / rect.width;
  }

  function canvasPoint(ev: PointerEvent): Pt {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) * canvas.width) / rect.width,
      y: ((ev.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  // ── 그리기 ───────────────────────────────────────────────────
  function strokeHaloedLine(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, s: number): void {
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = 5.5 * s;
    ctx.stroke();
    ctx.strokeStyle = '#111318';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();
  }

  function draw(): void {
    const src = state.source;
    const ctx = canvas.getContext('2d');
    if (!src || !ctx || !state.handles) return;
    const s = displayScale();

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);

    const { card, foot } = state.handles;

    // 카드 외곽
    ctx.beginPath();
    ctx.moveTo(card.tl.x, card.tl.y);
    ctx.lineTo(card.tr.x, card.tr.y);
    ctx.lineTo(card.br.x, card.br.y);
    ctx.lineTo(card.bl.x, card.bl.y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 5 * s;
    ctx.stroke();
    ctx.strokeStyle = '#111318';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();

    // 길이선 · 발볼선
    strokeHaloedLine(ctx, foot.heel, foot.toe, s);
    strokeHaloedLine(ctx, foot.ballInner, foot.ballOuter, s);

    // 값 라벨 — 길이 라벨은 선의 위쪽(뒤꿈치에서 30% 지점) 오른편, 발볼 라벨은 발볼선 위쪽 가운데.
    if (state.measurement) {
      const ctxFontWeight = 700;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const lLen = {
        x: foot.heel.x + (foot.toe.x - foot.heel.x) * 0.3,
        y: foot.heel.y + (foot.toe.y - foot.heel.y) * 0.3,
      };
      const lWid = mid(foot.ballInner, foot.ballOuter);
      const labels: Array<{ p: Pt; text: string }> = [
        { p: { x: lLen.x + 34 * s, y: lLen.y }, text: `${formatMeasuredMm(state.measurement.lengthMm)}mm` },
        { p: { x: lWid.x, y: lWid.y - 22 * s }, text: `${formatMeasuredMm(state.measurement.widthMm)}mm` },
      ];
      ctx.font = `${ctxFontWeight} ${14 * s}px Pretendard, "Noto Sans KR", sans-serif`;
      for (const l of labels) {
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 5 * s;
        ctx.strokeText(l.text, l.p.x, l.p.y);
        ctx.fillStyle = '#111318';
        ctx.fillText(l.text, l.p.x, l.p.y);
      }
    }

    // 핸들
    for (const h of HANDLES) {
      const p = getHandle(h.key);
      const active = dragKey === h.key;
      const r = (active ? 15 : h.group === 'card' ? 12 : 11) * s;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = h.group === 'card' ? '#F4F6FA' : '#1D4ED8';
      ctx.fill();
      ctx.strokeStyle = '#111318';
      ctx.lineWidth = (active ? 3.2 : 2.2) * s;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (h.group === 'card') {
        ctx.font = `800 ${13 * s}px Pretendard, "Noto Sans KR", sans-serif`;
        ctx.fillStyle = '#111318';
        ctx.fillText(h.glyph, p.x, p.y + 0.5 * s);
      } else {
        ctx.font = `700 ${11.5 * s}px Pretendard, "Noto Sans KR", sans-serif`;
        const labelOnLeft = h.key === 'heel' || h.key === 'ballInner';
        // 다른 점을 가리지 않는 쪽에 글자를 둔다. 양옆에 카드가 있으면 위·아래도 살핀다.
        const half = ctx.measureText(h.glyph).width / 2;
        const gap = r + 5 * s + half;
        const left = {x:p.x-gap, y:p.y}, right = {x:p.x+gap, y:p.y};
        const candidates = [labelOnLeft ? left : right,
          {x:p.x,y:p.y+r+14*s}, {x:p.x,y:p.y-r-14*s}, labelOnLeft ? right : left];
        const place = candidates.find(({x,y}) =>
          x-half>=3*s && x+half<=canvas.width-3*s && y>=10*s && y<=canvas.height-10*s &&
          HANDLES.every(other=>{
            const pt = getHandle(other.key);
            const radius = other.key === dragKey ? 15 : 12;
            return Math.abs(pt.x-x)>=half+(radius+3)*s || Math.abs(pt.y-y)>=(radius+10)*s;
          }));
        if (!place) continue;
        const {x:lx,y:ly}=place;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 4.5 * s;
        ctx.strokeText(h.glyph, lx, ly);
        ctx.fillStyle = '#111318';
        ctx.fillText(h.glyph, lx, ly);
      }
    }
  }

  function scheduleDraw(): void {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      draw();
    });
  }

  // ── 계산·표시 ────────────────────────────────────────────────
  function recompute(): void {
    state.errorHint = null;
    state.base = null;
    if ((state.mode === 'photo' || state.mode === 'demo') && state.handles) {
      try {
        state.base = measureFootFromQuad(state.handles.card, state.handles.foot);
      } catch (err) {
        state.errorHint = err instanceof GeometryError ? err.message : '측정값을 계산하지 못했어요. 점을 다시 맞춰 주세요.';
      }
    } else if ((state.mode === 'manual' || isReadOnlyShareMode(state.mode)) && state.manual) {
      try {
        state.base = measureFromManual(state.manual);
      } catch (err) {
        state.errorHint = err instanceof GeometryError ? err.message : '입력값을 확인해 주세요.';
      }
    }

    // 등급 분류·저장·표시가 모두 같은 소수 첫째 자리 정밀도를 쓰도록 계산 경계에서 먼저 맞춘다.
    let measurement: MeasurementResult | null = null;
    if (state.base) {
      const adjusted = state.mode === 'manual' || isReadOnlyShareMode(state.mode) ? state.base : applyFineAdjust(state.base, state.adjust);
      const lengthMm = roundMeasuredMm(adjusted.lengthMm);
      const widthMm = roundMeasuredMm(adjusted.widthMm);
      measurement = {
        ...adjusted,
        lengthMm,
        widthMm,
        ratioPct: (widthMm / lengthMm) * 100,
      };
    }
    // 보통 범위를 벗어난 값(발볼 ≥ 길이, 150/150·1/150·340/150 같은 값)은 등급·추천·매장 카드를 만들지 않고 안내만 보여 준다.
    let usable: MeasurementResult | null = null;
    let grade: GradeResult | null = null;
    if (measurement) {
      if (isPlausibleMeasurement(measurement.lengthMm, measurement.widthMm)) {
        usable = measurement;
        grade = classifyWidth(measurement.lengthMm, measurement.widthMm, state.sex);
      }
    }
    state.measurement = measurement;
    state.grade = grade;

    updateReadout();
    scheduleDraw();
    options.onChange({ measurement: usable, grade, sex: state.sex, mode: state.mode });
  }

  /** 직전 결과·추천·매장 카드를 지우고 처음 상태로 돌린다. message가 있으면 안내로 보여 준다. */
  function clearResults(message: string | null): void {
    state.mode = 'idle';
    state.source = null;
    state.handles = null;
    state.manual = null;
    state.base = null;
    state.adjust = { lengthDeltaMm: 0, widthDeltaMm: 0 };
    state.demoTruth = null;
    state.savedSource = null;
    state.savedFromRevisit = false;
    sharedSaved = false;
    sliderLength.value = '0';
    sliderWidth.value = '0';
    showEmpty();
    recompute();
    if (message) {
      state.errorHint = message;
      updateReadout();
    }
  }

  /** 기준 발볼 값 표시 — 정수면 그대로, 소수면 첫째 자리까지 (예: 103.2mm). */
  function basisMmText(value: number): string {
    return formatMeasuredMm(value);
  }

  function gradeDetailText(measurement: MeasurementResult, grade: GradeResult, codes: string[]): string {
    const t = grade.thresholds;
    const lenText = formatMeasuredMm(measurement.lengthMm);
    // 차트 범위 밖이면 실제 조회에 쓴 clamped 길이(예: 320mm → 300mm)를 기준 발볼 값에 표기한다.
    const refLenText = grade.chartClamped ? basisMmText(chartLookupLengthMm(measurement.lengthMm, grade.sex)) : lenText;
    const prefix =
      grade.chartClamped === 'over'
        ? `${lenText}mm는 차트 상한 ${grade.chartMaxLengthMm}mm를 넘어 ${grade.chartMaxLengthMm}mm 기준값으로 계산했어요. `
        : grade.chartClamped === 'under'
          ? `${lenText}mm는 차트 하한 ${grade.chartMinLengthMm}mm보다 짧아 ${grade.chartMinLengthMm}mm 기준값으로 계산했어요. `
          : '';
    const ref =
      `${prefix}${refLenText}mm 기준 발볼 값은 ` +
      `보통(${codes[1]}) ${basisMmText(t.standard)}mm, 넓음(${codes[2]}) ${basisMmText(t.wide)}mm, 아주 넓음(${codes[3]}) ${basisMmText(t.extraWide)}mm이고, `;
    const delta = Math.round(grade.deltaFromStandardMm * 10) / 10;
    const compare =
      delta > 0
        ? `내 발볼은 보통 기준보다 ${Math.abs(delta)}mm 넓어요.`
        : delta < 0
          ? `내 발볼은 보통 기준보다 ${Math.abs(delta)}mm 좁아요.`
          : '내 발볼은 보통 기준과 같아요.';
    return ref + compare;
  }

  function updateReadout(): void {
    const { measurement, grade, mode, errorHint } = state;
    const reading = mode !== 'idle';

    out.length.textContent = measurement ? formatMeasuredMm(measurement.lengthMm) : '—';
    out.width.textContent = measurement ? formatMeasuredMm(measurement.widthMm) : '—';

    if (measurement && grade) {
      out.grade.hidden = false;
      out.gradeChip.textContent = grade.label;
      const codes = state.sex === 'men' ? ['B', 'D', '2E', '4E'] : ['2A', 'B', 'D', '2E'];
      out.gradeDetail.textContent = gradeDetailText(measurement, grade, codes);
    } else {
      out.grade.hidden = true;
      out.gradeChip.textContent = '';
      out.gradeDetail.textContent = '';
    }

    if (measurement && isReadOnlyShareMode(mode)) {
      // 공유 링크로 연 화면 — 사진 추정인지 줄자 값인지 공유 링크만으로 단정하지 않는다.
      // '다시 오면 이어서'에서 공유 저장 기록을 다시 열었으면 그 출처를 정확히 밝힌다.
      out.uncertainty.hidden = false;
      out.uncertainty.textContent = state.savedFromRevisit ? savedMeasureNote(state.savedSource) : SHARED_MEASURE_NOTE;
    } else if (measurement && (mode === 'photo' || mode === 'demo')) {
      out.uncertainty.hidden = false;
      out.uncertainty.textContent = photoReferenceNote(
        roundUpMm(measurement.uncertaintyLengthMm),
        roundUpMm(measurement.uncertaintyWidthMm),
      );
    } else if (measurement && mode === 'manual') {
      out.uncertainty.hidden = false;
      out.uncertainty.textContent = state.savedFromRevisit ? savedMeasureNote(state.savedSource) : '줄자로 직접 잰 값을 그대로 계산했어요.';
    } else {
      out.uncertainty.hidden = true;
      out.uncertainty.textContent = '';
    }

    const warnings = measurement ? plausibilityWarnings(measurement.lengthMm, measurement.widthMm) : [];
    out.warnings.hidden = warnings.length === 0;
    out.warnings.replaceChildren(
      ...warnings.map((w) => {
        const li = document.createElement('li');
        li.textContent = w;
        return li;
      }),
    );

    if (errorHint) {
      out.hint.hidden = false;
      out.hint.textContent = errorHint;
      out.hint.dataset.tone = 'error';
    } else if (!reading) {
      out.hint.hidden = false;
      out.hint.dataset.tone = 'idle';
      out.hint.textContent =
        "사진을 넣으면 측정이 바로 시작돼요. 카메라 권한이 없거나 줄자로 잰 값이 있으면 아래 '직접 입력'으로도 계산할 수 있어요.";
    } else {
      out.hint.hidden = true;
      out.hint.textContent = '';
    }

    panelAdjust.hidden = !(mode === 'photo' || mode === 'demo');
    resetButton.hidden = !reading;
    const canShare = Boolean(measurement && grade);
    out.shareRow.hidden = !canShare;
    // 공유 링크 조회 전용 모드일 때만 '이 결과 내 기록에 저장' 버튼을 보여 준다.
    // '다시 오면 이어서'에서 이미 저장한 공유값을 다시 열었을 때는 이미 저장된 값이라 버튼을 숨긴다.
    const showSaveShared = canShare && isReadOnlyShareMode(mode) && !state.savedFromRevisit;
    out.saveShared.hidden = !showSaveShared;
    out.saveShared.textContent = sharedSaved ? '내 기록에 저장됨' : SHARED_SAVE_LABEL;
    out.saveShared.disabled = sharedSaved;
    out.saveShared.dataset.state = sharedSaved ? 'saved' : '';
    if (!canShare) {
      out.shareStatus.textContent = '';
      shareButton.dataset.state = '';
    }

    out.lenDelta.textContent = formatSigned(state.adjust.lengthDeltaMm);
    out.widDelta.textContent = formatSigned(state.adjust.widthDeltaMm);
  }

  function formatSigned(n: number): string {
    const v = Math.round(n * 10) / 10;
    if (v > 0) return `+${v.toFixed(1)}`;
    if (v < 0) return `−${Math.abs(v).toFixed(1)}`;
    return '0.0';
  }

  // ── 모드 전환 ────────────────────────────────────────────────
  function showCanvas(): void {
    stageEmpty.hidden = true;
    canvas.hidden = false;
    caption.hidden = false;
    stage.dataset.stage = 'loaded';
  }

  function showEmpty(): void {
    stageEmpty.hidden = false;
    canvas.hidden = true;
    caption.hidden = true;
    caption.textContent = '';
    stage.dataset.stage = 'empty';
  }

  function resetAll(): void {
    manualForm.reset();
    clearResults(null);
  }

  function startDemo(): void {
    const scene = createDemoScene();
    state.source = scene.canvas;
    state.srcW = scene.canvas.width;
    state.srcH = scene.canvas.height;
    state.handles = { card: scene.cardCorners, foot: scene.landmarks };
    state.mode = 'demo';
    state.adjust = { lengthDeltaMm: 0, widthDeltaMm: 0 };
    state.manual = null;
    state.demoTruth = scene.truth;
    state.savedSource = null;
    state.savedFromRevisit = false;
    sliderLength.value = '0';
    sliderWidth.value = '0';
    canvas.width = state.srcW;
    canvas.height = state.srcH;
    caption.textContent = '데모용으로 만든 합성 사진이라 실제 촬영이 아니에요. 기준점을 끌어 옮겨 보세요.';
    showCanvas();
    recompute();
  }

  function loadPhotoFile(file: File): void {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(img.naturalWidth * scale));
      off.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const octx = off.getContext('2d');
      if (!octx) return;
      octx.drawImage(img, 0, 0, off.width, off.height);
      state.source = off;
      state.srcW = off.width;
      state.srcH = off.height;
      state.handles = defaultHandles(off.width, off.height);
      state.mode = 'photo';
      state.adjust = { lengthDeltaMm: 0, widthDeltaMm: 0 };
      state.manual = null;
      state.demoTruth = null;
      state.savedSource = null;
      state.savedFromRevisit = false;
      sliderLength.value = '0';
      sliderWidth.value = '0';
      canvas.width = off.width;
      canvas.height = off.height;
      caption.textContent = '카드 모서리 A–D와 발 위 점 4개(발끝·뒤꿈치·발볼 안/밖)를 끌어서 맞춰 주세요.';
      showCanvas();
      recompute();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      out.hint.hidden = false;
      out.hint.dataset.tone = 'error';
      out.hint.textContent = '사진을 열지 못했어요. 다른 사진을 골라 주세요.';
    };
    img.src = url;
  }

  // ── 이벤트 ───────────────────────────────────────────────────
  qs(root, '[data-act="camera"]').addEventListener('click', () => inputCamera.click());
  qs(root, '[data-act="library"]').addEventListener('click', () => inputLibrary.click());
  qs(root, '[data-act="demo"]').addEventListener('click', () => startDemo());
  resetButton.addEventListener('click', () => resetAll());
  shareButton.addEventListener('click', async () => {
    if (!state.measurement || !state.grade || !options.onShareResult) return;
    const ok = await options.onShareResult();
    shareButton.dataset.state = ok ? 'copied' : 'failed';
    out.shareStatus.textContent = ok
      ? '결과 링크를 클립보드에 복사했어요. 열면 같은 측정값·추천·매장 카드가 복원돼요.'
      : '복사가 막혔어요. 이 화면을 캡처하거나 주소창의 주소를 복사해 주세요.';
    window.setTimeout(() => {
      if (shareButton.dataset.state === 'copied') shareButton.dataset.state = '';
    }, 2600);
  });
  qs(root, '[data-act="reset-adjust"]').addEventListener('click', () => {
    state.adjust = { lengthDeltaMm: 0, widthDeltaMm: 0 };
    sliderLength.value = '0';
    sliderWidth.value = '0';
    recompute();
  });
  // 공유 링크로 연 결과 — 명시적으로 눌렀을 때만 개인 이력에 저장한다.
  out.saveShared.addEventListener('click', () => {
    if (!isReadOnlyShareMode(state.mode) || sharedSaved || !state.measurement || !state.grade) return;
    const ok = options.onSaveShared ? options.onSaveShared() : false;
    sharedSaved = ok;
    updateReadout();
    if (ok) {
      out.shareStatus.textContent = '이 결과를 내 기록에 저장했어요. "다시 오면 이어서"에서 다시 볼 수 있어요.';
    } else {
      // 저장 공간이 막혀 실제로 쓰지 못했으면 성공 배지('내 기록에 저장됨')를 띄우지 않고 실패를 알린다.
      out.shareStatus.textContent = '이 기기 저장 공간이 막혀 기록에 저장하지 못했어요. 브라우저 저장 공간을 비운 뒤 다시 눌러 주세요.';
    }
  });

  inputCamera.addEventListener('change', () => {
    const f = inputCamera.files?.[0];
    if (f) loadPhotoFile(f);
    inputCamera.value = '';
  });
  inputLibrary.addEventListener('change', () => {
    const f = inputLibrary.files?.[0];
    if (f) loadPhotoFile(f);
    inputLibrary.value = '';
  });

  for (const radio of qsa<HTMLInputElement>(root, 'input[name="sex"]')) {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        state.sex = radio.value === 'women' ? 'women' : 'men';
        recompute();
      }
    });
  }

  sliderLength.addEventListener('input', () => {
    state.adjust.lengthDeltaMm = Number(sliderLength.value);
    recompute();
  });
  sliderWidth.addEventListener('input', () => {
    state.adjust.widthDeltaMm = Number(sliderWidth.value);
    recompute();
  });

  manualForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const data = new FormData(manualForm);
    const lengthMm = Number(String(data.get('lengthMm') ?? '').trim());
    const widthMm = Number(String(data.get('widthMm') ?? '').trim());
    if (!Number.isFinite(lengthMm) || !Number.isFinite(widthMm) || lengthMm <= 0 || widthMm <= 0) {
      // 270/0 처럼 입력이 실패하면 직전 결과·추천·매장 카드를 지우고 안내만 남긴다.
      clearResults('발 길이와 발볼을 mm 숫자로 둘 다 넣어 주세요.');
      return;
    }
    state.mode = 'manual';
    state.manual = { lengthMm, widthMm };
    state.adjust = { lengthDeltaMm: 0, widthDeltaMm: 0 };
    state.savedSource = null;
    state.savedFromRevisit = false;
    sliderLength.value = '0';
    sliderWidth.value = '0';
    showEmpty();
    caption.hidden = true;
    recompute();
  });

  // 캔버스 드래그
  canvas.addEventListener('pointerdown', (ev) => {
    if (!state.handles) return;
    const p = canvasPoint(ev);
    const s = displayScale();
    const hit = 26 * s;
    let best: { key: HandleKey; d: number } | null = null;
    for (const h of HANDLES) {
      const hp = getHandle(h.key);
      const d = Math.hypot(hp.x - p.x, hp.y - p.y);
      if (d <= hit && (!best || d < best.d)) best = { key: h.key, d };
    }
    if (!best) return;
    ev.preventDefault();
    dragKey = best.key;
    canvas.setPointerCapture(ev.pointerId);
    canvas.style.cursor = 'grabbing';
    scheduleDraw();
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!dragKey) return;
    ev.preventDefault();
    setHandle(dragKey, canvasPoint(ev));
    recompute();
  });

  const endDrag = (ev: PointerEvent) => {
    if (!dragKey) return;
    dragKey = null;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      /* 이미 풀렸으면 무시 */
    }
    canvas.style.cursor = 'grab';
    scheduleDraw();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', scheduleDraw);

  // 첫 렌더
  updateReadout();

  function applySaved(input: { lengthMm: number; widthMm: number; sex: Sex; source?: MeasurementSource }): void {
    const fromShared = input.source === 'shared';
    // 공유로 저장한 기록은 조회 전용(자동 저장 없음)으로 다시 열고, 출처 안내를 '공유로 저장한 측정값'으로 보여 준다.
    state.mode = fromShared ? SHARED_READONLY_MODE : 'manual';
    state.savedSource = input.source ?? 'manual';
    state.savedFromRevisit = true;
    sharedSaved = fromShared;
    out.shareStatus.textContent = '';
    state.sex = input.sex;
    for (const radio of qsa<HTMLInputElement>(root, 'input[name="sex"]')) {
      radio.checked = radio.value === input.sex;
    }
    state.manual = { lengthMm: input.lengthMm, widthMm: input.widthMm };
    state.adjust = { lengthDeltaMm: 0, widthDeltaMm: 0 };
    sliderLength.value = '0';
    sliderWidth.value = '0';
    showEmpty();
    caption.hidden = true;
    recompute();
  }

  /** 공유 링크로 연 측정값 — 조회 전용(shared) 모드라서 onChange를 불러도 자동 저장하지 않는다. */
  function applyShared(input: { lengthMm: number; widthMm: number; sex: Sex }): void {
    sharedSaved = false;
    state.savedSource = null;
    state.savedFromRevisit = false;
    state.sex = input.sex;
    for (const radio of qsa<HTMLInputElement>(root, 'input[name="sex"]')) {
      radio.checked = radio.value === input.sex;
    }
    state.mode = SHARED_READONLY_MODE;
    state.manual = { lengthMm: input.lengthMm, widthMm: input.widthMm };
    state.adjust = { lengthDeltaMm: 0, widthDeltaMm: 0 };
    sliderLength.value = '0';
    sliderWidth.value = '0';
    showEmpty();
    caption.hidden = true;
    recompute();
  }

  return { reset: resetAll, startDemo, applySaved, applyShared };
}
