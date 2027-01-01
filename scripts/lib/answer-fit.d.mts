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

interface Slice { answers: number; hits: number; models: Match[] }
export interface GradeComparison {
  broad: Slice;
  narrow: Slice;
  missed: {hit: Match; answers: AnswerEvidence[]}[];
}
export function compareGradeFilter(result: Fit): GradeComparison;
export function comparisonTitle(comparison: GradeComparison): string;

export const fitSizes: readonly number[];
export interface SizeCoverage {
  code: WidthCode;
  sizes: { mm: number; before: number; after: number; missing: string[] }[];
  comparable: number;
  affected: number;
}
export function sizeCoverage(snap: Snapshot, officialOnly?: boolean): SizeCoverage[] | null;
export function coverageLabel(row: SizeCoverage): string;

export interface ModelRuler {
  entries: {id:string; name:string; minMm:number; maxMm:number; inside:boolean;
    wide:boolean; grade:boolean; missed:boolean; source:string}[];
  start:number;
  end:number;
  mm:number;
  code:WidthCode;
  officialOnly:boolean;
  edition:string;
}
export function modelRuler(snap: Snapshot, code: WidthCode, mm: number, officialOnly?: boolean): ModelRuler | null;
