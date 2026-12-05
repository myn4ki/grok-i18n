import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReply,
  buildPrompt,
  chunk,
  flatten,
  outputPath,
  parseArgs,
  parseReply,
  pathKey,
  pendingEntries,
  placeholders,
  placeholdersMatch,
  rebuild,
} from '../src/i18n.js';

const source = {
  app: { title: 'My App', greeting: 'Hello, {name}!' },
  items: ['One', 'Two'],
  count: 3,
  empty: '',
};

test('flatten lists string leaves with paths', () => {
  assert.deepEqual(
    flatten(source).map((e) => e.path),
    [['app', 'title'], ['app', 'greeting'], ['items', 0], ['items', 1], ['empty']],
  );
});

test('pendingEntries only returns missing, non-empty strings unless forced', () => {
  const existing = { app: { title: 'Ứng dụng' } };
  assert.deepEqual(
    pendingEntries(source, existing).map((e) => e.value),
    ['Hello, {name}!', 'One', 'Two'],
  );
  assert.equal(pendingEntries(source, existing, { force: true }).length, 4);
});

test('rebuild follows the source structure and keeps existing translations', () => {
  const t = new Map([[pathKey(['app', 'greeting']), 'Xin chào, {name}!']]);
  const out = rebuild(source, t, { app: { title: 'Ứng dụng' }, stale: 'x' });
  assert.deepEqual(out, {
    app: { title: 'Ứng dụng', greeting: 'Xin chào, {name}!' },
    items: ['One', 'Two'],
    count: 3,
    empty: '',
  });
});

test('placeholders detects common formats', () => {
  assert.deepEqual(placeholders('Hi {name}, {{ count }} new, %s and %1$d, <b>bold</b> ${x}'), [
    '${x}', '%1$d', '%s', '</b>', '<b>', '{name}', '{{count}}',
  ].sort());
  assert.ok(placeholdersMatch('Hi {name}', 'Chào {name}'));
  assert.ok(!placeholdersMatch('Hi {name}', 'Chào {ten}'));
  assert.ok(!placeholdersMatch('<b>x</b>', 'x'));
});

test('parseReply tolerates fences and surrounding text', () => {
  assert.deepEqual(parseReply('```json\n{"1":"a"}\n```'), { 1: 'a' });
  assert.deepEqual(parseReply('Sure! {"1":"b"} done'), { 1: 'b' });
  assert.throws(() => parseReply('no json'), /JSON/);
});

test('applyReply rejects missing ids and broken placeholders', () => {
  const items = flatten(source).slice(0, 3);
  const { ok, failed } = applyReply(items, { 1: 'Ứng dụng', 2: 'Xin chào!' });
  assert.equal(ok.get(pathKey(['app', 'title'])), 'Ứng dụng');
  assert.deepEqual(failed.map((f) => f.value), ['Hello, {name}!', 'One']);
});

test('buildPrompt numbers the strings and names the target', () => {
  const { system, prompt } = buildPrompt({ items: flatten(source).slice(0, 2), to: 'vi', context: 'banking app' });
  assert.match(system, /"vi"/);
  assert.match(prompt, /banking app/);
  assert.match(prompt, /"1": "My App"/);
  assert.match(prompt, /"2": "Hello, \{name\}!"/);
});

test('outputPath and chunk helpers', () => {
  assert.equal(outputPath('locales/en.json', 'vi'), 'locales/vi.json');
  assert.equal(outputPath('en.json', 'ja'), './ja.json');
  assert.equal(outputPath('x/en/common.json', 'de', 'x/{lang}/common.json'), 'x/de/common.json');
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test('parseArgs collects languages and options', () => {
  const o = parseArgs(['en.json', '--to', 'vi, ja', '-t', 'fr', '--force', '-b', '10']);
  assert.equal(o.source, 'en.json');
  assert.deepEqual(o.to, ['vi', 'ja', 'fr']);
  assert.equal(o.force, true);
  assert.equal(o.batch, 10);
  assert.throws(() => parseArgs(['a.json', 'b.json']), /Unexpected argument/);
});
