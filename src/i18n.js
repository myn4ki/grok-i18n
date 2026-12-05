// Pure helpers for grok-i18n: flatten/rebuild JSON, placeholder safety, prompts and reply parsing.

/** Flatten every string leaf into [{ path, value }], preserving order. Arrays are supported. */
export function flatten(obj, prefix = []) {
  const out = [];
  if (typeof obj === 'string') return [{ path: prefix, value: obj }];
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      out.push(...flatten(v, [...prefix, Array.isArray(obj) ? Number(k) : k]));
    }
  }
  return out;
}

export const pathKey = (path) => JSON.stringify(path);

export function getAt(obj, path) {
  return path.reduce((node, k) => (node == null ? undefined : node[k]), obj);
}

/**
 * Build the target object following the source structure.
 * `translations` maps pathKey -> translated string; missing ones fall back to `existing`, then the source.
 */
export function rebuild(source, translations, existing = {}) {
  const walk = (node, path) => {
    if (typeof node === 'string') {
      const key = pathKey(path);
      if (translations.has(key)) return translations.get(key);
      const prev = getAt(existing, path);
      return typeof prev === 'string' ? prev : node;
    }
    if (Array.isArray(node)) return node.map((v, i) => walk(v, [...path, i]));
    if (node && typeof node === 'object') {
      return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, [...path, k])]));
    }
    return node;
  };
  return walk(source, []);
}

/** Entries that still need translation: missing or non-string in the target, or all with force. */
export function pendingEntries(source, existing = {}, { force = false } = {}) {
  return flatten(source).filter(({ path, value }) => {
    if (!value.trim()) return false;
    return force || typeof getAt(existing, path) !== 'string';
  });
}

const PLACEHOLDER = /\{\{\s*[\w.-]+\s*\}\}|\{[\w.-]+\}|%(?:\d+\$)?[sdifu@]|<\/?[a-zA-Z][\w-]*[^>]*>|\$\{[\w.]+\}/g;

export function placeholders(text) {
  return (String(text).match(PLACEHOLDER) || []).map((p) => p.replace(/\s+/g, '')).sort();
}

export function placeholdersMatch(source, translated) {
  const a = placeholders(source);
  const b = placeholders(translated);
  return a.length === b.length && a.every((p, i) => p === b[i]);
}

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function buildPrompt({ items, from = 'auto', to, context = '' }) {
  const system = [
    'You are Grok, a professional software localization translator.',
    `Translate UI strings ${from === 'auto' ? '' : `from ${from} `}into the language with code or name "${to}".`,
    'Rules:',
    '- Keep every placeholder exactly as-is: {name}, {{count}}, %s, %1$d, ${value}, and HTML/XML tags like <b> or <a href="...">.',
    '- Do not translate brand names, code, URLs, file paths or keyboard keys.',
    '- Keep the tone short and natural for app UI, and match the punctuation style of the target language.',
    '- Preserve leading/trailing whitespace and line breaks.',
    '- Reply with ONLY a JSON object that maps each input id to its translation. Use the same ids. No commentary.',
  ].join('\n');

  const payload = Object.fromEntries(items.map((it, i) => [String(i + 1), it.value]));
  const prompt = `${context ? `App context: ${context}\n\n` : ''}Translate these strings:\n${JSON.stringify(payload, null, 2)}`;
  return { system, prompt };
}

/** Parse a JSON object from the model reply, tolerating code fences or surrounding text. */
export function parseReply(text) {
  let s = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('Reply did not contain a JSON object');
  s = s.slice(start, end + 1);
  const obj = JSON.parse(s);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Reply was not a JSON object');
  return obj;
}

/**
 * Match a reply back to the batch. Returns { ok: Map(pathKey -> text), failed: items[] }.
 */
export function applyReply(items, reply) {
  const ok = new Map();
  const failed = [];
  items.forEach((item, i) => {
    const t = reply[String(i + 1)];
    if (typeof t === 'string' && t.trim() && placeholdersMatch(item.value, t)) ok.set(pathKey(item.path), t);
    else failed.push(item);
  });
  return { ok, failed };
}

/** Resolve the output path for a language: "{lang}" is replaced; default is "<dir>/<lang>.json". */
export function outputPath(sourcePath, lang, pattern = '') {
  if (pattern) return pattern.replaceAll('{lang}', lang);
  const sep = sourcePath.includes('\\') && !sourcePath.includes('/') ? '\\' : '/';
  const idx = sourcePath.lastIndexOf(sep);
  const dir = idx === -1 ? '.' : sourcePath.slice(0, idx);
  return `${dir}${sep}${lang}.json`;
}

export function parseArgs(argv) {
  const opts = { source: '', to: [], from: 'auto', out: '', batch: 40, force: false, dryRun: false, context: '', model: '', help: false, version: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value for ${a}`);
      return v;
    };
    switch (a) {
      case '-t': case '--to': opts.to.push(...next().split(',').map((s) => s.trim()).filter(Boolean)); break;
      case '--from': opts.from = next(); break;
      case '-o': case '--out': opts.out = next(); break;
      case '-b': case '--batch': opts.batch = Math.max(1, Number.parseInt(next(), 10) || 40); break;
      case '-c': case '--context': opts.context = next(); break;
      case '-m': case '--model': opts.model = next(); break;
      case '--force': opts.force = true; break;
      case '--dry-run': opts.dryRun = true; break;
      case '-h': case '--help': opts.help = true; break;
      case '-v': case '--version': opts.version = true; break;
      default:
        if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
        if (opts.source) throw new Error(`Unexpected argument: ${a}`);
        opts.source = a;
    }
  }
  return opts;
}
