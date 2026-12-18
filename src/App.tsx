import { useEffect, useMemo, useRef, useState } from 'react';
import { compress, savingsEstimate, textStats, validateImport, buildExport, MAX_TEXT_CHARS, MAX_IMPORT_BYTES } from './lib';
import type { HistoryItem, Settings } from './lib';

const T = {
  en: {
    tag: 'Freeze your AI chats smaller. Paste a long chat, code, logs or article — Kankara squeezes out repeats and filler on your phone, so you send fewer tokens and spend less data. Nothing leaves this device.',
    paste: 'Paste text, chat export, code or logs…', compress: 'Compress', preset: 'Preset', level: 'Strength',
    auto: 'Auto', chat: 'Chat', code: 'Code', logs: 'Logs', article: 'Article',
    light: 'Light', balanced: 'Balanced', aggressive: 'Aggressive',
    sample: 'Try a sample (demo data)', upload: 'Upload .txt/.md/.log/.json', clear: 'Clear',
    before: 'Before', after: 'After', tokens: 'tokens (est.)', saved: 'smaller', copy: 'Copy compressed',
    copied: 'Copied ✓', download: 'Download .txt', whatRemoved: 'What was removed',
    history: 'History (on this device only)', restore: 'Restore', del: 'Delete', emptyHist: 'No saved compressions yet.',
    export: 'Export JSON', import: 'Import JSON', price: 'Your data price (₦ per GB, for the estimate)',
    honest: 'Honest numbers: token counts are estimates (not a real tokenizer), and the ₦ figure uses your price above. Real savings depend on the text — Kankara shows what it removed, and never promises 99%.',
    privacy: 'Local-only · No account · No telemetry · Works offline', per100: 'if you send this 100×',
    chars: 'chars', lines: 'lines', detected: 'Detected', tooBig: 'File too large (max 1 MB of text).',
    steps: { 'boilerplate': 'boilerplate lines', 'timestamps': 'bare timestamps', 'dedupe-lines': 'repeated lines', 'dedupe-blocks': 'repeated blocks', 'summary': 'lower-value sentences', 'code-elide': 'code body/comment lines elided', 'log-group': 'similar log lines grouped' } as Record<string, string>,
  },
  ha: {
    tag: 'Daskare hirar AI ɗinka ta zama ƙarama. Liƙa doguwar hira, lamba, rajista ko labari — Kankara zai matse maimaituwa da ciko a wayarka, don ka aika ƙananan tokens ka kashe ƙarancin data. Babu abin da zai bar wannan na’ura.',
    paste: 'Liƙa rubutu, hira, lamba ko rajista…', compress: 'Matse', preset: 'Nau’i', level: 'Ƙarfi',
    auto: 'Kai tsaye', chat: 'Hira', code: 'Lamba', logs: 'Rajista', article: 'Labari',
    light: 'Sauƙi', balanced: 'Matsakaici', aggressive: 'Mai ƙarfi',
    sample: 'Gwada samfuri (bayanan gwaji)', upload: 'Ɗora .txt/.md/.log/.json', clear: 'Share',
    before: 'Kafin', after: 'Bayan', tokens: 'tokens (kimantawa)', saved: 'ƙarami', copy: 'Kwafi wanda aka matse',
    copied: 'An kwafa ✓', download: 'Sauke .txt', whatRemoved: 'Abin da aka cire',
    history: 'Tarihi (a wannan na’ura kawai)', restore: 'Mayar', del: 'Goge', emptyHist: 'Babu abin da aka ajiye tukuna.',
    export: 'Fitar da JSON', import: 'Shigo da JSON', price: 'Farashin data ɗinka (₦ a kowace GB, don kimantawa)',
    honest: 'Lambobi na gaskiya: ƙididdigar tokens kimantawa ce (ba ainihin tokenizer ba), kuma adadin ₦ yana amfani da farashinka a sama. Ainihin tanadi ya dogara da rubutun — Kankara yana nuna abin da ya cire, kuma ba ya alkawarin 99%.',
    privacy: 'A na’ura kawai · Babu asusu · Babu telemetry · Yana aiki ba tare da intanet ba', per100: 'idan ka aika sau 100',
    chars: 'haruffa', lines: 'layuka', detected: 'An gano', tooBig: 'Fayil ya yi girma (ƙarshe 1 MB na rubutu).',
    steps: { 'boilerplate': 'layukan ciko', 'timestamps': 'lokuta kawai', 'dedupe-lines': 'layuka masu maimaituwa', 'dedupe-blocks': 'sassa masu maimaituwa', 'summary': 'jimloli marasa muhimmanci', 'code-elide': 'layukan jikin lamba da aka ɓoye', 'log-group': 'layukan rajista masu kama da juna' } as Record<string, string>,
  },
} as const;

const SAMPLES: Record<string, string> = {
  chat: `[10:02] Amina: Assalamu alaikum, the bag is ₦18,500, delivery to Kano is ₦1,500.
[10:02] Amina: Assalamu alaikum, the bag is ₦18,500, delivery to Kano is ₦1,500.
[10:03] Bello: Wa alaikumus salam. Can you do ₦16,000 including delivery?
[10:05] Amina: I can do ₦17,000 total if you pay today, because stock is finishing.
[10:05] Amina: I can do ₦17,000 total if you pay today, because stock is finishing.
[10:06] Bello: Okay I agree. Send your account details please.
[10:07] Amina: I will send the details now and confirm once payment lands.
Sent from my iPhone
Best regards,`,
  code: `import { readFile } from 'node:fs/promises';
// Loads users from disk and validates each record carefully
export async function loadUsers(path: string) {
  const raw = await readFile(path, 'utf8');
  const parsed = JSON.parse(raw);
  const users = parsed.users.filter((u) => u.id && u.name);
  return users;
}
export class UserStore {
  private cache = new Map();
  async save(user) { this.cache.set(user.id, user); return true; }
  async find(id) { return this.cache.get(id) ?? null; }
}`,
  logs: Array.from({ length: 14 }, (_, i) => `2026-12-18T09:1${i % 10}:0${i % 10} INFO GET /api/products 200 in ${40 + i * 13}ms`).join('\n')
    + '\n2026-12-18T09:20:01 WARN slow query took 2400ms\n2026-12-18T09:21:44 ERROR payment webhook failed: timeout',
  article: `# Why context size matters\n\nSending a very long chat history to an AI assistant costs more tokens on every single request. Tokens are the units AI services charge for, so a bloated history quietly raises the bill for small businesses. Many people paste entire conversations, including greetings, repeated lines and signatures, without realising how much filler is inside.\n\nCompressing that history locally, before sending it, removes repeats and keeps the sentences that carry decisions, prices and deadlines. Because the compression happens on the phone, private chats never need to be uploaded to another server just to be shortened. Therefore a small offline tool can save both money and data for everyday AI users in Nigeria.`,
};

const LS_KEY = 'kankara-context-v1';
function loadState(): { history: HistoryItem[]; settings: Settings } {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return validateImport(JSON.stringify({ app: 'kankara-context', ...JSON.parse(raw) }));
  } catch { /* corrupted local state -> start fresh */ }
  return { history: [], settings: { lang: 'en', pricePerGb: 300 } };
}

export default function App() {
  const initial = useMemo(loadState, []);
  const [lang, setLang] = useState<'en' | 'ha'>(initial.settings.lang);
  const [price, setPrice] = useState(initial.settings.pricePerGb);
  const [history, setHistory] = useState<HistoryItem[]>(initial.history);
  const [input, setInput] = useState('');
  const [preset, setPreset] = useState('auto');
  const [level, setLevel] = useState('balanced');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const t = T[lang];

  useEffect(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ history, settings: { lang, pricePerGb: price } })); } catch { /* storage full */ }
  }, [history, lang, price]);

  const result = useMemo(() => (input.trim() ? compress(input, { preset, level }) : null), [input, preset, level]);
  const savings = result ? savingsEstimate(result.before, result.after, price) : null;
  const liveStats = useMemo(() => textStats(input), [input]);

  const saveToHistory = () => {
    if (!result) return;
    const item: HistoryItem = {
      id: `${Date.now()}`, title: input.trim().split('\n')[0].slice(0, 80) || 'Untitled',
      preset: result.presetUsed, level, input, output: result.output,
      savedPct: savings?.pct ?? 0, createdAt: Date.now(),
    };
    setHistory((h) => [item, ...h].slice(0, 50));
    setMsg(lang === 'ha' ? 'An ajiye a tarihi ✓' : 'Saved to history ✓');
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_TEXT_CHARS) { setMsg(t.tooBig); return; }
    setInput((await f.text()).slice(0, MAX_TEXT_CHARS));
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) { setMsg(t.tooBig); return; }
    try {
      const data = validateImport(await f.text());
      setHistory(data.history); setLang(data.settings.lang); setPrice(data.settings.pricePerGb);
      setMsg(lang === 'ha' ? 'An shigo da bayanai ✓' : 'Import complete ✓');
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Import failed.'); }
  };
  const download = (name: string, content: string, type = 'text/plain') => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  };

  const btn = 'rounded-full px-4 py-2 text-sm font-semibold transition active:scale-95';
  const chip = (active: boolean) => `${btn} ${active ? 'bg-cyan-300 text-slate-950' : 'bg-white/10 text-cyan-50 hover:bg-white/20'}`;

  return (
    <div className="min-h-screen bg-[#04121f] text-cyan-50" style={{ backgroundImage: 'radial-gradient(60rem 30rem at 80% -10%, rgba(34,211,238,.25), transparent), radial-gradient(40rem 24rem at -10% 30%, rgba(56,189,248,.15), transparent)' }}>
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 pt-5">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="h-11 w-11 rounded-2xl" />
          <div>
            <h1 className="text-xl font-black tracking-tight">Kankara Context</h1>
            <p className="text-xs text-cyan-200/70">MercuReal Tech Solutions · Kano, Nigeria</p>
          </div>
        </div>
        <div className="flex gap-1 rounded-full bg-white/10 p-1" role="group" aria-label="Language">
          {(['en', 'ha'] as const).map((l) => (
            <button key={l} onClick={() => setLang(l)} className={`rounded-full px-3 py-1 text-sm font-bold ${lang === l ? 'bg-cyan-300 text-slate-950' : ''}`}>
              {l === 'en' ? 'EN' : 'Hausa'}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-16">
        <section className="animate-fade-up py-8">
          <h2 className="max-w-2xl text-4xl font-black leading-tight sm:text-5xl">❄️ {lang === 'ha' ? 'Matse hira. Ajiye data.' : 'Compress the chat. Keep the meaning.'}</h2>
          <p className="mt-3 max-w-2xl text-cyan-100/80">{t.tag}</p>
          <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-cyan-300/80">{t.privacy}</p>
        </section>

        <section className="rounded-3xl border border-white/10 bg-white/5 p-4 backdrop-blur sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-200/60">{t.sample}:</span>
            {Object.keys(SAMPLES).map((k) => (
              <button key={k} className={chip(false)} onClick={() => { setInput(SAMPLES[k]); setPreset(k); }}>{t[k as keyof typeof t] as string}</button>
            ))}
          </div>

          <textarea value={input} onChange={(e) => setInput(e.target.value.slice(0, MAX_TEXT_CHARS))}
            placeholder={t.paste} rows={9} aria-label={t.paste}
            className="mt-4 w-full resize-y rounded-2xl border border-white/10 bg-slate-950/60 p-4 font-mono text-sm leading-relaxed outline-none focus:border-cyan-300/60" />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-cyan-200/60">
            <span>{liveStats.chars.toLocaleString()} {t.chars} · {liveStats.lines} {t.lines} · ~{liveStats.tokens.toLocaleString()} {t.tokens}</span>
            <span className="flex gap-2">
              <button className={chip(false)} onClick={() => fileRef.current?.click()}>📎 {t.upload}</button>
              <button className={chip(false)} onClick={() => { setInput(''); setMsg(''); }}>{t.clear}</button>
            </span>
          </div>
          <input ref={fileRef} type="file" accept=".txt,.md,.log,.json,text/plain" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-200/60">{t.preset}</p>
              <div className="flex flex-wrap gap-2">
                {['auto', 'chat', 'code', 'logs', 'article'].map((p) => (
                  <button key={p} className={chip(preset === p)} onClick={() => setPreset(p)}>{t[p as keyof typeof t] as string}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-200/60">{t.level}</p>
              <div className="flex flex-wrap gap-2">
                {['light', 'balanced', 'aggressive'].map((l) => (
                  <button key={l} className={chip(level === l)} onClick={() => setLevel(l)}>{t[l as keyof typeof t] as string}</button>
                ))}
              </div>
            </div>
          </div>
          <label className="mt-5 block text-xs font-bold uppercase tracking-wider text-cyan-200/60">
            {t.price}
            <input type="number" min={0} max={100000} value={price}
              onChange={(e) => setPrice(Math.min(100000, Math.max(0, Number(e.target.value) || 0)))}
              className="ml-3 w-28 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-cyan-50 outline-none focus:border-cyan-300/60" />
          </label>
        </section>

        {result && savings && (
          <section className="animate-fade-up mt-6 rounded-3xl border border-cyan-300/20 bg-cyan-300/5 p-4 sm:p-6" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-5xl font-black text-cyan-300">{savings.pct}%</p>
                <p className="text-sm text-cyan-100/70">{t.saved} · ~{result.before.tokens.toLocaleString()} → ~{result.after.tokens.toLocaleString()} {t.tokens}</p>
                <p className="mt-1 text-xs text-cyan-200/60">{t.detected}: {t[result.presetUsed as keyof typeof t] as string} · {savings.kbSaved.toFixed(1)} KB · ≈ ₦{savings.naira.toFixed(4)} ({t.per100}: ≈ ₦{savings.nairaPer100.toFixed(2)})</p>
              </div>
              <div className="w-full max-w-xs space-y-2 text-xs">
                {[['before', result.before.tokens], ['after', result.after.tokens]].map(([label, v]) => (
                  <div key={label as string}>
                    <div className="flex justify-between"><span>{t[label as 'before' | 'after']}</span><span>~{(v as number).toLocaleString()}</span></div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                      <div className={`h-full rounded-full ${label === 'before' ? 'bg-slate-400' : 'bg-cyan-300'}`}
                        style={{ width: `${Math.max(2, ((v as number) / Math.max(1, result.before.tokens)) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {result.steps.length > 0 && (
              <p className="mt-4 text-sm text-cyan-100/80"><strong>{t.whatRemoved}:</strong>{' '}
                {result.steps.map((s) => `${s.count} ${t.steps[s.id] ?? s.id}`).join(' · ')}</p>
            )}
            <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-slate-950/70 p-4 font-mono text-sm leading-relaxed">{result.output}</pre>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className={`${btn} bg-cyan-300 text-slate-950`} onClick={async () => {
                try { await navigator.clipboard.writeText(result.output); setCopied(true); setTimeout(() => setCopied(false), 2000); }
                catch { setMsg('Copy blocked by browser — long-press the text instead.'); }
              }}>{copied ? t.copied : `📋 ${t.copy}`}</button>
              <button className={chip(false)} onClick={() => download('kankara-compressed.txt', result.output)}>⬇ {t.download}</button>
              <button className={chip(false)} onClick={saveToHistory}>💾 {lang === 'ha' ? 'Ajiye a tarihi' : 'Save to history'}</button>
            </div>
          </section>
        )}

        {msg && <p className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-sm" role="status">{msg}</p>}
        <p className="mt-6 text-xs leading-relaxed text-cyan-200/50">{t.honest}</p>

        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-black">{t.history}</h3>
            <span className="flex gap-2">
              <button className={chip(false)} onClick={() => download('kankara-export.json', buildExport(history, { lang, pricePerGb: price }), 'application/json')}>{t.export}</button>
              <button className={chip(false)} onClick={() => importRef.current?.click()}>{t.import}</button>
              <input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => onImport(e.target.files?.[0])} />
            </span>
          </div>
          {history.length === 0 ? <p className="mt-3 text-sm text-cyan-200/60">{t.emptyHist}</p> : (
            <ul className="mt-3 space-y-2">
              {history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{h.title}</p>
                    <p className="text-xs text-cyan-200/60">{h.preset} · {h.level} · {h.savedPct}% {t.saved} · {new Date(h.createdAt).toLocaleString()}</p>
                  </div>
                  <span className="flex shrink-0 gap-2">
                    <button className={chip(false)} onClick={() => { setInput(h.input); setPreset(h.preset); setLevel(h.level); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t.restore}</button>
                    <button className={chip(false)} aria-label={t.del} onClick={() => setHistory((x) => x.filter((y) => y.id !== h.id))}>✕</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <footer className="mt-12 border-t border-white/10 pt-5 text-xs text-cyan-200/50">
          Kankara (ƙanƙara = ice) Context · Built by Ahmad Nasir Sadiq, MercuReal Tech Solutions, Kano, Nigeria · MIT · CLI: <code>node scripts/kankara.mjs --help</code>
        </footer>
      </main>
    </div>
  );
}
