import type { Snapshot, AnswerEvidence, RecommendationModel } from '../../src/data/types';
import type { ResolvedOptionEvidence } from './page-meta.mjs';

export type WidthCode = '2E' | '4E';
type Status = 'ok' | 'no-data' | 'inconsistent';
export interface Match {
  model: RecommendationModel;
  range: { minMm: number; maxMm: number };
  record: ResolvedOptionEvidence;
}
export interface Fit {
  rows: { answer: AnswerEvidence; matches: Match[] }[];
  matches: Match[];
  mentioned: number;
  hits: number;
}
export function panelStatus(snap: Snapshot): Status;
export function answerStatus(snap: Snapshot): Status;
export function answerFit(snap: Snapshot, code: WidthCode, mm: number, officialOnly?: boolean): Fit | null;
export function fitHeadline(result: Fit): string;
export function fitChange(previous: Fit | null, current: Fit | null): { entered: Match[]; dropped: Match[] } | null;
