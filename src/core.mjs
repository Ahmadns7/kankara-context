// Kankara Context core — original code by Ahmad Nasir Sadiq, MercuReal Tech Solutions (MIT).
// Pure, local-only text compression. No network, no telemetry, no AI API.
// Shared by the web app (src/lib.ts) and the CLI (scripts/kankara.mjs).

export const MAX_TEXT_CHARS = 1_000_000;      // ~1 MB of text
export const MAX_IMPORT_BYTES = 2_000_000;    // exported JSON cap
export const MAX_HISTORY = 50;
export const PRESETS = ['auto', 'chat', 'code', 'logs', 'article'];
export const LEVELS = ['light', 'balanced', 'aggressive'];

/** Heuristic token estimate (NOT a real tokenizer). Blends chars/4 with word count. */
export function estimateTokens(text) {
  if (!text) return 0;
  const chars = text.length;
  const words = (text.match(/\S+/g) || []).length;
  // Code / punctuation-heavy text tokenizes denser than prose.
  const punct = (text.match(/[^\w\s]/g) || []).length;
  const est = Math.max(chars / 4, words * 1.15 + punct * 0.35);
  return Math.max(1, Math.round(est));
}

export function textStats(text) {
  const bytes = new TextEncoder().encode(text).length;
  return {
    chars: text.length,
    words: (text.match(/\S+/g) || []).length,
    lines: text ? text.split('\n').length : 0,
    bytes,
    tokens: estimateTokens(text),
  };
}

/** ₦ estimate. pricePerGb is user-editable; default is only an assumption, labelled in UI. */
export function savingsEstimate(before, after, pricePerGb = 300) {
  const savedBytes = Math.max(0, before.bytes - after.bytes);
  const savedTokens = Math.max(0, before.tokens - after.tokens);
  const pct = before.tokens > 0 ? Math.round((savedTokens / before.tokens) * 1000) / 10 : 0;
  const naira = (savedBytes / 1e9) * Math.max(0, pricePerGb || 0);
  return { savedBytes, savedTokens, pct, naira, nairaPer100: naira * 100, kbSaved: savedBytes / 1024 };
}

export function detectPreset(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  if (!lines.length) return 'article';
  const logHits = lines.filter((l) => /\b(ERROR|WARN|INFO|DEBUG|FATAL|TRACE)\b|\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(l)).length;
  const codeHits = lines.filter((l) => /^\s*(import|export|function|class|const|let|var|def|return|if|for|while|public|private|interface|type)\b|[{};]\s*$/.test(l)).length;
  const chatHits = lines.filter((l) => /^[^:\n]{1,30}:\s/.test(l) || /^\[?\d{1,2}:\d{2}/.test(l)).length;
  const n = lines.length;
  if (logHits / n > 0.25) return 'logs';
  if (codeHits / n > 0.3) return 'code';
  if (chatHits / n > 0.3) return 'chat';
  return 'article';
}

const BOILERPLATE = [
  /^sent from my (iphone|android|phone|ipad)/i,
  /^get outlook for/i,
  /unsubscribe|manage (your )?preferences|view (this )?(email )?in (your )?browser/i,
  /^(copyright|©)\s*\d{4}/i,
  /^all rights reserved\.?$/i,
  /^(best regards|kind regards|warm regards|regards|thanks|thank you|cheers|sincerely)[,.!]?\s*$/i,
  /^--\s*$/,
  /^_{5,}$|^-{5,}$|^={5,}$/,
  /this (e-?mail|message) (and any attachments )?(is|are) confidential/i,
  /^do not reply/i,
  /^\[image(:|\])/i,
  /^(like|comment|share|follow us)\b.*$/i,
];

function normalize(text) {
  return text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\t/g, '  ');
}

function collapseBlank(lines) {
  const out = [];
  let blank = 0;
  for (const l of lines) {
    if (!l.trim()) { blank++; if (blank <= 1 && out.length) out.push(''); }
    else { blank = 0; out.push(l); }
  }
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}

/** Remove exact duplicate lines (non-consecutive too), annotating repeats when useful. */
function dedupeLines(lines, annotate) {
  const seen = new Map();
  const out = [];
  let removed = 0;
  for (const l of lines) {
    const key = l.trim();
    if (key.length < 4) { out.push(l); continue; }
    if (seen.has(key)) { seen.set(key, seen.get(key) + 1); removed++; continue; }
    seen.set(key, 1);
    out.push(l);
  }
  if (annotate && removed > 0) {
    return { lines: out.map((l) => {
      const c = seen.get(l.trim());
      return c > 1 ? `${l}  (×${c})` : l;
    }), removed };
  }
  return { lines: out, removed };
}

function dedupeBlocks(text) {
  const blocks = text.split(/\n{2,}/);
  const seen = new Set();
  let removed = 0;
  const kept = blocks.filter((b) => {
    const key = b.trim().toLowerCase();
    if (key.length < 40) return true;
    if (seen.has(key)) { removed++; return false; }
    seen.add(key);
    return true;
  });
  return { text: kept.join('\n\n'), removed };
}

const STOP = new Set('the a an and or but if then else of to in on for with as at by from is are was were be been it its this that these those i you he she we they my your our their me him her us them do does did have has had will would can could should not no yes so than too very just'.split(' '));

/** Extractive summary: score sentences by term frequency + position, keep top ratio in order. */
export function extractiveSummary(text, keepRatio = 0.45) {
  const paragraphs = text.split(/\n{2,}/);
  const freq = new Map();
  const words = text.toLowerCase().match(/[a-zà-ÿ']{3,}/gi) || [];
  for (const w of words) if (!STOP.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  let kept = 0, total = 0;
  const outParas = paragraphs.map((p) => {
    const trimmed = p.trim();
    if (/^#{1,6}\s/.test(trimmed) || trimmed.length < 160) return p; // headings/short paras stay
    const sentences = trimmed.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [trimmed];
    if (sentences.length <= 2) return p;
    total += sentences.length;
    const scored = sentences.map((s, i) => {
      const ws = s.toLowerCase().match(/[a-zà-ÿ']{3,}/gi) || [];
      let score = ws.reduce((a, w) => a + (freq.get(w) || 0), 0) / Math.max(1, ws.length);
      if (i === 0) score *= 1.6;                       // lead sentence bias
      if (/\d/.test(s)) score *= 1.25;                 // numbers often matter
      if (/\b(because|therefore|however|important|note|must|never|always)\b/i.test(s)) score *= 1.3;
      return { s: s.trim(), i, score };
    });
    const keepN = Math.max(1, Math.ceil(sentences.length * keepRatio));
    const chosen = [...scored].sort((a, b) => b.score - a.score).slice(0, keepN).sort((a, b) => a.i - b.i);
    kept += chosen.length;
    return chosen.map((c) => c.s).join(' ');
  });
  return { text: outParas.join('\n\n'), kept, total };
}

const SIGNATURE = /^\s*(export\s+)?(default\s+)?(async\s+)?(function|class|interface|type|enum|const|let|var|def|public|private|protected|static|fn|func|struct|impl|trait)\b/;
const KEEP_CODE = /^\s*(import|from|#include|using|package|require\()|^\s*(\/\/|#)\s*(TODO|FIXME|NOTE|IMPORTANT)/i;

/** Keep code signatures + imports; elide bodies at balanced/aggressive. */
export function compressCode(text, level) {
  const lines = text.split('\n');
  const out = [];
  let elided = 0, pending = 0;
  const flush = () => { if (pending > 0) { out.push(`  // … ${pending} line${pending === 1 ? '' : 's'} elided`); pending = 0; } };
  for (const line of lines) {
    const t = line.trim();
    if (!t) { if (level === 'light') out.push(''); continue; }
    if (level !== 'light' && /^(\/\/|#|\/\*|\*)/.test(t) && !KEEP_CODE.test(line)) { elided++; continue; }
    if (SIGNATURE.test(line) || KEEP_CODE.test(line) || /^\s*(@\w+|#\[)/.test(line)) { flush(); out.push(line.replace(/\s+$/, '')); continue; }
    if (level === 'light') { out.push(line); continue; }
    if (level === 'balanced' && /^\s*(return|throw|await|yield)\b/.test(line)) { flush(); out.push(line); continue; }
    pending++; elided++;
  }
  flush();
  return { text: collapseBlank(out).join('\n'), elided };
}

/** Group log lines by template (numbers/ids masked); errors/warnings always kept. */
export function compressLogs(text, level) {
  const lines = text.split('\n').filter((l) => l.trim());
  const groups = new Map();
  const out = [];
  let grouped = 0;
  for (const line of lines) {
    const important = /\b(ERROR|FATAL|WARN|CRITICAL|exception|failed|panic)\b/i.test(line);
    const template = line
      .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?/g, '<ts>')
      .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, '<uuid>')
      .replace(/\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b/g, '<ip>')
      .replace(/0x[0-9a-f]+/gi, '<hex>')
      .replace(/\b\d+(\.\d+)?(ms|s|kb|mb|%)?\b/gi, '<n>');
    if (important && level !== 'aggressive') { out.push(line.trim()); continue; }
    if (groups.has(template)) { groups.get(template).count++; grouped++; continue; }
    const entry = { line: level === 'light' ? line.trim() : template, count: 1, idx: out.length };
    groups.set(template, entry);
    out.push(entry);
  }
  const rendered = out.map((e) => typeof e === 'string' ? e : (e.count > 1 ? `${e.line}  (×${e.count})` : e.line));
  return { text: rendered.join('\n'), grouped };
}

/**
 * Main entry. Returns { output, presetUsed, steps:[{id,count}], before, after }
 * Honest by design: every removal is counted in `steps`; nothing is silently invented.
 */
export function compress(input, { preset = 'auto', level = 'balanced' } = {}) {
  const text = String(input ?? '').slice(0, MAX_TEXT_CHARS);
  const presetUsed = preset === 'auto' || !PRESETS.includes(preset) ? detectPreset(text) : preset;
  const lvl = LEVELS.includes(level) ? level : 'balanced';
  const steps = [];
  let work = normalize(text);

  if (presetUsed === 'code') {
    const r = compressCode(work, lvl);
    work = r.text;
    if (r.elided) steps.push({ id: 'code-elide', count: r.elided });
  } else if (presetUsed === 'logs') {
    const r = compressLogs(work, lvl);
    work = r.text;
    if (r.grouped) steps.push({ id: 'log-group', count: r.grouped });
  } else {
    let lines = work.split('\n');
    // Boilerplate strip (chat/article)
    const beforeBp = lines.length;
    lines = lines.filter((l) => !BOILERPLATE.some((re) => re.test(l.trim())));
    if (beforeBp - lines.length) steps.push({ id: 'boilerplate', count: beforeBp - lines.length });
    // Chat: drop bare timestamps / date dividers at balanced+
    if (presetUsed === 'chat' && lvl !== 'light') {
      const b = lines.length;
      lines = lines.filter((l) => !/^\[?\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?\]?$/i.test(l.trim())
        && !/^(today|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday),?\s+\d/i.test(l.trim()));
      if (b - lines.length) steps.push({ id: 'timestamps', count: b - lines.length });
    }
    const dd = dedupeLines(lines, presetUsed === 'chat');
    lines = dd.lines;
    if (dd.removed) steps.push({ id: 'dedupe-lines', count: dd.removed });
    work = collapseBlank(lines).join('\n');
    const db = dedupeBlocks(work);
    work = db.text;
    if (db.removed) steps.push({ id: 'dedupe-blocks', count: db.removed });
    if (lvl !== 'light') {
      const ratio = lvl === 'aggressive' ? 0.35 : 0.55;
      const s = extractiveSummary(work, ratio);
      if (s.total > 0 && s.kept < s.total) steps.push({ id: 'summary', count: s.total - s.kept });
      work = s.text;
    }
    // Whitespace squeeze
    work = work.replace(/[ ]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
  if (!work.trim()) work = text.trim().slice(0, 2000); // never return empty for non-empty input
  return { output: work, presetUsed, level: lvl, steps, before: textStats(text), after: textStats(work) };
}

// ---------- Import / export validation (security basics) ----------
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function assertNoPollution(value, depth = 0) {
  if (depth > 8) throw new Error('Import is nested too deeply.');
  if (Array.isArray(value)) { value.forEach((v) => assertNoPollution(v, depth + 1)); return; }
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      if (DANGEROUS_KEYS.has(k)) throw new Error(`Import contains a forbidden key: ${k}`);
      assertNoPollution(value[k], depth + 1);
    }
  }
}

const cleanStr = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Validate an exported Kankara JSON payload. Throws with a plain-language message. */
export function validateImport(raw) {
  if (typeof raw !== 'string') throw new Error('Import must be text.');
  if (new TextEncoder().encode(raw).length > MAX_IMPORT_BYTES) throw new Error('Import file is too large (max 2 MB).');
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('That file is not valid JSON.'); }
  assertNoPollution(data);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Import must be a Kankara export object.');
  if (data.app !== 'kankara-context') throw new Error('This JSON was not exported by Kankara Context.');
  if (!Array.isArray(data.history)) throw new Error('Export is missing its history list.');
  const history = data.history.slice(0, MAX_HISTORY).map((h, i) => {
    if (!h || typeof h !== 'object') throw new Error(`History item ${i + 1} is malformed.`);
    return {
      id: cleanStr(h.id, 64) || `imported-${i}`,
      title: cleanStr(h.title, 120) || 'Untitled',
      preset: PRESETS.includes(h.preset) ? h.preset : 'auto',
      level: LEVELS.includes(h.level) ? h.level : 'balanced',
      input: cleanStr(h.input, MAX_TEXT_CHARS),
      output: cleanStr(h.output, MAX_TEXT_CHARS),
      savedPct: Number.isFinite(h.savedPct) ? Math.min(100, Math.max(0, h.savedPct)) : 0,
      createdAt: Number.isFinite(h.createdAt) ? h.createdAt : Date.now(),
    };
  }).filter((h) => h.input || h.output);
  const settings = (data.settings && typeof data.settings === 'object') ? {
    lang: data.settings.lang === 'ha' ? 'ha' : 'en',
    pricePerGb: Number.isFinite(data.settings.pricePerGb)
      ? Math.min(100000, Math.max(0, data.settings.pricePerGb)) : 300,
  } : { lang: 'en', pricePerGb: 300 };
  return { history, settings };
}

export function buildExport(history, settings) {
  return JSON.stringify({
    app: 'kankara-context', version: 1, exportedAt: new Date().toISOString(),
    history: (history || []).slice(0, MAX_HISTORY), settings: settings || {},
  }, null, 2);
}
