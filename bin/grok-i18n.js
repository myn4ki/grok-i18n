#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { askGrok, DEFAULT_MODEL } from '../src/grok.js';
import { applyReply, buildPrompt, chunk, outputPath, parseArgs, parseReply, pendingEntries, rebuild } from '../src/i18n.js';

const HELP = `grok-i18n: translate JSON locale files with Grok, keeping keys and placeholders intact.

Usage:
  grok-i18n <source.json> --to <lang[,lang...]> [options]

Examples:
  grok-i18n locales/en.json --to vi,ja,fr
  grok-i18n src/i18n/en/common.json --to de --out "src/i18n/{lang}/common.json"

Options:
  -t, --to <langs>       Target languages, comma-separated (repeatable)
      --from <lang>      Source language (default: auto-detect)
  -o, --out <pattern>    Output path; "{lang}" is replaced (default: <source dir>/<lang>.json)
  -c, --context <text>   Describe your app for better word choice
  -b, --batch <n>        Strings per request (default: 40)
      --force            Re-translate everything, not only missing keys
      --dry-run          Show what would be translated without calling the API
  -m, --model <id>       Grok model (default: $GROK_MODEL or ${DEFAULT_MODEL})
  -v, --version          Print version
  -h, --help             Show this help

Environment:
  XAI_API_KEY            Your xAI API key (required)
`;

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    throw new Error(`Could not read JSON from ${path}: ${err.message}`);
  }
};

async function translateBatch(items, { from, to, context, model }) {
  const { system, prompt } = buildPrompt({ items, from, to, context });
  const reply = await askGrok({ prompt, system, temperature: 0.1, maxOutputTokens: 16000, ...(model ? { model } : {}) });
  return applyReply(items, parseReply(reply));
}

async function translateLanguage(source, lang, opts) {
  const target = outputPath(opts.source, lang, opts.out);
  const existing = existsSync(target) ? readJson(target) : {};
  const pending = pendingEntries(source, existing, { force: opts.force });

  if (pending.length === 0) {
    console.log(`✓ ${lang}: up to date (${target})`);
    return;
  }
  if (opts.dryRun) {
    console.log(`• ${lang}: ${pending.length} string(s) to translate → ${target}`);
    return;
  }

  const translations = new Map();
  const failedAll = [];
  const batches = chunk(pending, opts.batch);
  for (const [i, items] of batches.entries()) {
    process.stderr.write(`  ${lang}: batch ${i + 1}/${batches.length} (${items.length} strings)\n`);
    let result;
    try {
      result = await translateBatch(items, { ...opts, to: lang });
    } catch (err) {
      process.stderr.write(`  ${lang}: batch failed (${err.message}), retrying once...\n`);
      result = { ok: new Map(), failed: items };
    }
    // Retry strings whose reply was missing or broke a placeholder, one more time.
    if (result.failed.length) {
      try {
        const retry = await translateBatch(result.failed, { ...opts, to: lang });
        for (const [k, v] of retry.ok) result.ok.set(k, v);
        result.failed = retry.failed;
      } catch {
        // keep failures
      }
    }
    for (const [k, v] of result.ok) translations.set(k, v);
    failedAll.push(...result.failed);
  }

  const output = rebuild(source, translations, existing);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`✓ ${lang}: ${translations.size} translated → ${target}`);
  for (const f of failedAll) {
    console.warn(`  ⚠ ${lang}: kept source text for ${f.path.join('.')} (placeholder mismatch or no reply)`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) return void process.stdout.write(HELP);
  if (opts.version) {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return void console.log(pkg.version);
  }
  if (!opts.source) throw new Error('Missing source file. Run grok-i18n --help');
  if (opts.to.length === 0) throw new Error('Missing --to <lang>. Example: --to vi,ja');

  const source = readJson(opts.source);
  for (const lang of opts.to) await translateLanguage(source, lang, opts);
}

main().catch((err) => {
  process.stderr.write(`grok-i18n: ${err.message}\n`);
  process.exitCode = 1;
});
