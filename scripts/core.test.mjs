import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { compress, estimateTokens, detectPreset, validateImport, buildExport, savingsEstimate, textStats } from '../src/core.mjs';

test('token estimate grows with text and is zero for empty', () => {
  assert.equal(estimateTokens(''), 0);
  assert.ok(estimateTokens('hello world this is a longer sentence here') > estimateTokens('hi'));
});

test('chat: dedupes repeated lines, strips boilerplate, annotates repeats', () => {
  const chat = ['Amina: Price is 5000 naira for the bag.', 'Amina: Price is 5000 naira for the bag.',
    'Amina: Price is 5000 naira for the bag.', 'Bello: Okay, I will pay tomorrow morning.',
    'Sent from my iPhone', 'Best regards,'].join('\n');
  const r = compress(chat, { preset: 'chat', level: 'light' });
  assert.match(r.output, /×3/);
  assert.doesNotMatch(r.output, /Sent from my iPhone/);
  assert.ok(r.after.tokens < r.before.tokens);
});

test('logs: groups similar lines, keeps errors', () => {
  const log = Array.from({ length: 20 }, (_, i) => `2026-12-18T10:00:${String(i).padStart(2, '0')} INFO request handled in ${i * 7}ms`)
    .concat(['2026-12-18T10:01:00 ERROR database connection failed']).join('\n');
  const r = compress(log, { preset: 'logs', level: 'balanced' });
  assert.match(r.output, /×20/);
  assert.match(r.output, /ERROR database/);
  assert.ok(r.after.lines <= 3);
});

test('code: keeps signatures, elides bodies at balanced', () => {
  const code = `import { readFile } from 'fs';\nexport function loadUsers(path) {\n  const raw = readFile(path);\n  const parsed = JSON.parse(raw);\n  return parsed.users;\n}\n// a long explanatory comment that should go\nclass Store {\n  save() { this.dirty = true; }\n}`;
  const r = compress(code, { preset: 'code', level: 'balanced' });
  assert.match(r.output, /export function loadUsers/);
  assert.match(r.output, /class Store/);
  assert.match(r.output, /elided/);
  assert.doesNotMatch(r.output, /explanatory comment/);
});

test('article: extractive summary shrinks long prose, keeps heading', () => {
  const para = 'Data is expensive for many phone users in Nigeria. '.repeat(2)
    + 'Compressing chat context before sending it to an AI saves tokens and money. '
    + 'The weather in Kano is hot in the afternoon most days of the year. '
    + 'Because tokens cost money, shorter context means cheaper AI requests for everyone. '
    + 'A neighbour bought a new motorcycle last week and rode it to the market. '
    + 'Therefore local compression tools help small businesses use AI every day.';
  const r = compress(`# Saving data\n\n${para}`, { preset: 'article', level: 'aggressive' });
  assert.match(r.output, /# Saving data/);
  assert.ok(r.after.tokens < r.before.tokens);
});

test('auto-detect picks logs and code', () => {
  assert.equal(detectPreset('2026-01-01T00:00:00 INFO ok\n2026-01-01T00:00:01 ERROR bad\n2026-01-01T00:00:02 WARN slow'), 'logs');
  assert.equal(detectPreset('import x from "y";\nfunction f() {\n  return 1;\n}\nconst a = 2;'), 'code');
});

test('never returns empty output for non-empty input; savings math sane', () => {
  const r = compress('hello', { preset: 'chat', level: 'aggressive' });
  assert.ok(r.output.length > 0);
  const s = savingsEstimate(textStats('x'.repeat(4000)), textStats('x'.repeat(1000)), 300);
  assert.ok(s.pct > 50 && s.pct <= 100);
  assert.ok(s.naira >= 0);
});

test('import validation: round-trip, pollution, wrong app, oversize', () => {
  const json = buildExport([{ id: '1', title: 'T', preset: 'chat', level: 'light', input: 'a', output: 'b', savedPct: 10, createdAt: 1 }], { lang: 'ha', pricePerGb: 500 });
  const ok = validateImport(json);
  assert.equal(ok.history.length, 1);
  assert.equal(ok.settings.lang, 'ha');
  assert.throws(() => validateImport('{"app":"kankara-context","history":[],"__proto__":{"x":1}}'), /forbidden/);
  assert.throws(() => validateImport('{"app":"other","history":[]}'), /not exported/);
  assert.throws(() => validateImport('not json'), /not valid JSON/);
  assert.throws(() => validateImport('x'.repeat(2_000_001)), /too large/);
  // XSS-ish strings are kept as plain data (React escapes on render; never innerHTML).
  const evil = buildExport([{ id: '2', title: '<script>alert(1)</script>', preset: 'chat', level: 'light', input: '<img onerror=x>', output: 'y', savedPct: 0, createdAt: 1 }], {});
  assert.equal(validateImport(evil).history[0].title, '<script>alert(1)</script>');
});

test('CLI: stdin in, compressed out, --json stats', () => {
  const out = execFileSync('node', ['scripts/kankara.mjs', '--preset', 'chat', '--level', 'light'],
    { input: 'A: hello there friend\nA: hello there friend\nB: ok thanks a lot', encoding: 'utf8' });
  assert.match(out, /×2/);
  const json = JSON.parse(execFileSync('node', ['scripts/kankara.mjs', '--json'],
    { input: 'word '.repeat(200), encoding: 'utf8' }));
  assert.ok(json.before.tokens >= json.after.tokens);
  assert.ok('savings' in json);
});
