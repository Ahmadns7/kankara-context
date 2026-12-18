# ❄️ Kankara Context

**Compress the chat. Keep the meaning. Save your data.**

*Kankara* (ƙanƙara = ice in Hausa) freezes long AI context down to a smaller,
denser block before you send it. Paste a chat export, code, logs or an article —
Kankara removes repeats and filler **on your device**, estimates the tokens and
data you saved, and gives you a clean copy to paste into any AI assistant.

Built by **Ahmad Nasir Sadiq, MercuReal Tech Solutions, Kano, Nigeria**.
English + Hausa UI. No account, no paid API, **zero telemetry** — nothing you
paste ever leaves your phone or computer.

## What it does

| Preset | How it compresses |
|---|---|
| **Chat** | Dedupes repeated messages (annotated `×3`), strips signatures/boilerplate and bare timestamps |
| **Code** | Keeps imports + function/class/interface signatures, elides bodies and comments (`// … 12 lines elided`) |
| **Logs** | Groups similar lines by template (timestamps/IDs/IPs masked, `×20`), always keeps ERROR/WARN |
| **Article** | Extractive summary — keeps the highest-value sentences (decisions, numbers, lead lines) in original order |
| **Auto** | Detects which of the above your text looks like |

Three strengths — **Light / Balanced / Aggressive** — plus:

- 📊 Token estimate before/after, % smaller, KB saved, and a **₦ data-cost
  estimate** using *your* price per GB (editable, with a ×100 projection)
- 🧾 A plain-language list of exactly what was removed — no black box
- 📋 Copy or download the compressed text (`.txt`)
- 🕘 Local history (restore/delete), full **JSON export/import**
- 📱 Installable **offline PWA**, mobile-first
- 🖥️ **CLI** for scripts and terminals (below)

## Honest numbers

Token counts are **estimates** from a character/word heuristic, not a real
tokenizer, and the ₦ figure is only as good as the price you enter. Real
savings depend on how repetitive your text is — a chat full of repeats shrinks
a lot, unique prose shrinks less. Kankara shows its working and never promises
"99% smaller".

## CLI

```bash
cat chat-export.txt | node scripts/kankara.mjs --preset chat --level aggressive --stats
node scripts/kankara.mjs --preset logs server.log
node scripts/kankara.mjs --json article.md
node scripts/kankara.mjs --help
```

## Run / build / test

```bash
npm install
npm run dev      # local development
npm test         # node --test — compression, tokens, import security, CLI
npm run build    # typecheck + production build to dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4. The compression core
(`src/core.mjs`) is dependency-free and shared by the web app and the CLI.

## Privacy & security

- Everything runs locally; history lives in your browser's local storage only.
- Imported JSON is schema-validated, size-capped (2 MB), and rejected if it
  contains prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
- Pasted/imported text is rendered as text only (React escaping, no raw HTML).
- Input is capped at ~1 MB of text.

## License

MIT — see [LICENSE](LICENSE). Original code and branding; no third-party code,
text or assets copied.
