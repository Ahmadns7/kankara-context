#!/usr/bin/env node
// Kankara Context CLI — compress AI-chat context locally. No network, no telemetry.
// Usage:
//   node scripts/kankara.mjs [options] [file]     (reads stdin when no file)
//   cat chat.txt | node scripts/kankara.mjs --preset chat --level aggressive
// Options: --preset auto|chat|code|logs|article  --level light|balanced|aggressive
//          --stats (print stats to stderr)  --json (machine-readable output)  --help
import { readFileSync, statSync } from 'node:fs';
import { compress, savingsEstimate, MAX_TEXT_CHARS } from '../src/core.mjs';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Kankara Context — local context compressor (MercuReal Tech Solutions, MIT)
Usage: node scripts/kankara.mjs [--preset auto|chat|code|logs|article]
         [--level light|balanced|aggressive] [--stats] [--json] [file]
Reads stdin when no file is given. Token counts are estimates, not a real tokenizer.`);
  process.exit(0);
}
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const file = args.find((a) => !a.startsWith('--') && !['auto','chat','code','logs','article','light','balanced','aggressive'].includes(a));
let input = '';
try {
  if (file) {
    if (statSync(file).size > MAX_TEXT_CHARS * 2) { console.error('File too large (max ~2 MB).'); process.exit(1); }
    input = readFileSync(file, 'utf8');
  } else {
    input = readFileSync(0, 'utf8');
  }
} catch (e) { console.error(`Could not read input: ${e.message}`); process.exit(1); }
if (!input.trim()) { console.error('No input. Pipe text in or pass a file. See --help.'); process.exit(1); }

const result = compress(input, { preset: opt('preset', 'auto'), level: opt('level', 'balanced') });
const savings = savingsEstimate(result.before, result.after);
if (args.includes('--json')) {
  console.log(JSON.stringify({ ...result, savings }, null, 2));
} else {
  process.stdout.write(result.output + '\n');
  if (args.includes('--stats')) {
    console.error(`\n[kankara] preset=${result.presetUsed} level=${result.level} ` +
      `tokens ~${result.before.tokens} -> ~${result.after.tokens} (${savings.pct}% smaller, estimate) ` +
      `bytes ${result.before.bytes} -> ${result.after.bytes}`);
  }
}
