// Typed facade over the shared pure-JS core (also used by scripts/kankara.mjs).
// @ts-expect-error core.mjs ships without declarations; types are declared below.
import * as core from './core.mjs';

export interface Stats { chars: number; words: number; lines: number; bytes: number; tokens: number }
export interface Step { id: string; count: number }
export interface CompressResult { output: string; presetUsed: string; level: string; steps: Step[]; before: Stats; after: Stats }
export interface HistoryItem { id: string; title: string; preset: string; level: string; input: string; output: string; savedPct: number; createdAt: number }
export interface Settings { lang: 'en' | 'ha'; pricePerGb: number }

export const MAX_TEXT_CHARS: number = core.MAX_TEXT_CHARS;
export const MAX_IMPORT_BYTES: number = core.MAX_IMPORT_BYTES;
export const estimateTokens = core.estimateTokens as (t: string) => number;
export const textStats = core.textStats as (t: string) => Stats;
export const savingsEstimate = core.savingsEstimate as (b: Stats, a: Stats, p?: number) =>
  { savedBytes: number; savedTokens: number; pct: number; naira: number; nairaPer100: number; kbSaved: number };
export const compress = core.compress as (t: string, o?: { preset?: string; level?: string }) => CompressResult;
export const validateImport = core.validateImport as (raw: string) => { history: HistoryItem[]; settings: Settings };
export const buildExport = core.buildExport as (h: HistoryItem[], s: Settings) => string;
