/**
 * 4점 원근 변환(호모그래피) 최소 구현. 외부 라이브러리 없음.
 *
 * 신용카드 네 모서리(이미지 px) ↔ 카드 실측 직사각형(mm) 사이의 사영 변환을 구해,
 * 같은 바닥면 위의 발끝·뒤꿈치·발볼 점을 mm 좌표로 되돌린다. 사영 변환은 한 평면의
 * 계량(거리·각)을 보존하므로, 카드 비율로 복원한 mm 평면에서 두 점 사이 유클리드 거리가
 * 실제 길이(mm)가 된다.
 */

export interface Pt {
  x: number;
  y: number;
}

/** 행 우선(row-major) 3×3 행렬: [a, b, c, d, e, f, g, h, i]. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

export class GeometryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeometryError';
  }
}

/** 가우스 소거(부분 피벗팅)로 선형계 A·x = b 를 푼다. 특이행렬이면 GeometryError. */
function solveLinearSystem(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i] as number]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let row = col + 1; row < n; row++) {
      const candidate = a[row]!;
      const current = a[pivotRow]!;
      if (Math.abs(candidate[col]!) > Math.abs(current[col]!)) pivotRow = row;
    }
    const pivot = a[pivotRow]!;
    if (Math.abs(pivot[col]!) < 1e-12) {
      throw new GeometryError('점이 한 줄에 있거나 겹쳐서 평면 변환을 계산할 수 없습니다.');
    }
    if (pivotRow !== col) {
      const tmp = a[col]!;
      a[col] = a[pivotRow]!;
      a[pivotRow] = tmp;
    }
    const pivotValue = a[col]![col]!;
    for (let row = col + 1; row < n; row++) {
      const r = a[row]!;
      const factor = r[col]! / pivotValue;
      if (factor === 0) continue;
      for (let k = col; k <= n; k++) {
        r[k] = r[k]! - factor * a[col]![k]!;
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    const r = a[row]!;
    let sum = r[n]!;
    for (let k = row + 1; k < n; k++) sum -= r[k]! * x[k]!;
    x[row] = sum / r[row]!;
  }
  return x;
}

/**
 * src 4점 → dst 4점 호모그래피 H (dst = H · src).
 * 8원 연립방정식: u = (a x + b y + c)/(g x + h y + 1), v = (d x + e y + f)/(g x + h y + 1).
 */
export function computeHomography(src: readonly Pt[], dst: readonly Pt[]): Mat3 {
  if (src.length !== 4 || dst.length !== 4) {
    throw new GeometryError('호모그래피에는 4쌍의 점이 필요합니다.');
  }
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const s = src[i]!;
    const d = dst[i]!;
    const { x, y } = s;
    const { x: u, y: v } = d;
    if (![x, y, u, v].every(Number.isFinite)) {
      throw new GeometryError('점 좌표가 유효하지 않습니다.');
    }
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solveLinearSystem(A, b);
  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
}

export function applyHomography(H: Mat3, p: Pt): Pt | null {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  if (Math.abs(w) < 1e-12) return null;
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  };
}

/** 3×3 행렬의 역행렬(수반행렬/행렬식). 특이행렬이면 GeometryError. */
export function invertHomography(H: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = H;
  const c00 = e * i - f * h;
  const c01 = -(d * i - f * g);
  const c02 = d * h - e * g;
  const c10 = -(b * i - c * h);
  const c11 = a * i - c * g;
  const c12 = -(a * h - b * g);
  const c20 = b * f - c * e;
  const c21 = -(a * f - c * d);
  const c22 = a * e - b * d;
  const det = a * c00 + b * c01 + c * c02;
  if (Math.abs(det) < 1e-12) throw new GeometryError('역변환을 계산할 수 없습니다.');
  return [
    c00 / det, c10 / det, c20 / det,
    c01 / det, c11 / det, c21 / det,
    c02 / det, c12 / det, c22 / det,
  ];
}

export function distance(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function roundPt(p: Pt): Pt {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}
