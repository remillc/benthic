// The interface language applies at once, without a restart (30 November 2026): t() and the formats read it as Svelte
// state (lib/language-state.svelte.js), and no text, locale or format of the language is computed once, when a module
// or a component starts.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { flushSync } from 'svelte';
import { currentLanguage, currentLocale, formatLocale, onLanguageChange, setLanguage, t } from '../../app/src/lib/i18n.js';
import { formatDate, formatNumber, formatFullDate, dateFormatOf } from '../../app/src/lib/format.js';
import { settings } from '../../app/src/lib/settings.svelte.js';

const src = fileURLToPath(new URL('../../app/src/', import.meta.url));
const appRequire = createRequire(path.join(src, '../package.json'));

test('t() follows the language at once', async () => {
  await setLanguage('fr');
  assert.equal(currentLanguage(), 'fr');
  assert.equal(t('dialog.cancel'), 'Annuler');
  await setLanguage('en');
  assert.equal(currentLanguage(), 'en');
  assert.equal(t('dialog.cancel'), 'Cancel');
  await setLanguage('fr-CA');
  assert.equal(currentLocale(), 'fr-CA');
});

test('a year parameter is never grouped like a number (« 2026 · 3 plongées », not « 2 026 »)', async () => {
  await setLanguage('fr');
  assert.equal(t('logbook.yearHeader', { year: 2026, n: 3 }), '2026 · 3 plongées');
  await setLanguage('en');
  assert.match(t('logbook.yearHeader', { year: 2026, n: 1353 }), /^2026 · 1,353/);
});

test('the formats follow the locale: dates and numbers made again for the new one', async () => {
  const before = settings.dateFormat;
  settings.dateFormat = 'system';
  try {
    await setLanguage('fr-CA');
    const fr = formatFullDate('2026-04-26T10:30:00');
    assert.match(fr, /dimanche/);
    assert.equal(dateFormatOf({ month: 'long', timeZone: 'UTC' }).resolvedOptions().locale, 'fr-CA');
    assert.equal(formatNumber(1234.5, 1), new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(1234.5));
    await setLanguage('en');
    // English: the device's region (navigator.language) with English words (formatLocale: en-CA on a fr-CA device).
    assert.equal(currentLocale(), formatLocale('en', globalThis.navigator?.language));
    assert.equal(formatFullDate('2026-04-26T10:30:00').split(' ')[0], new Intl.DateTimeFormat(currentLocale(), { weekday: 'long', timeZone: 'UTC' }).format(new Date('2026-04-26T00:00:00Z')));
    assert.equal(formatDate('2026-04-26'), new Intl.DateTimeFormat(currentLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date('2026-04-26T00:00:00Z')));
  } finally {
    settings.dateFormat = before;
  }
});

test('what reads t() in an effect is drawn again; the listeners get the language before', async () => {
  await setLanguage('fr');
  // A Svelte effect, as a template makes one: compiled from a few lines of runes.
  const { compileModule } = appRequire('svelte/compiler');
  const i18n = pathToFileURL(path.join(src, 'lib/i18n.js')).href;
  const code = compileModule(
    `import { t } from '${i18n}';
     export const watch = (seen) => $effect.root(() => { $effect(() => { seen.push(t('dialog.cancel')); }); });`,
    { filename: 'watch.svelte.js', generate: 'client' },
  ).js.code;
  const { watch } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
  /** @type {string[]} */
  const seen = [];
  /** @type {string[]} */
  const previous = [];
  const off = onLanguageChange((p) => previous.push(p));
  const stop = watch(seen);
  flushSync();
  await setLanguage('en');
  flushSync();
  stop();
  off();
  assert.deepEqual(seen, ['Annuler', 'Cancel']);
  assert.deepEqual(previous, ['fr']);
});

test('several changes in a row: the last one wins', async () => {
  await setLanguage('fr');
  const a = setLanguage('en');
  const b = setLanguage('fr-CA');
  assert.deepEqual([await a, await b], [false, true]);
  assert.equal(currentLanguage(), 'fr-CA');
  assert.equal(await setLanguage('fr-CA'), false);
  await setLanguage('system');
});

// ------------------------------------------------------------------------------------------------------------------
// Nothing frozen: a source scan.

/** @type {string[]} */
const files = [];
(function scan(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) scan(p);
    else if (/\.(js|svelte)$/.test(f)) files.push(p);
  }
})(src);

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
// t() and the formats of lib/format.js (formatDate, formatNumber…) read the language.
const LANGUAGE_CALLS = new Set(['t', 'tIfExists', 'currentLocale', 'currentLanguage']);
const RUNES = /^\$(derived|effect)/;
// Methods that call their function at once: `Array.from({ length: 12 }, (_, m) => ….toLocaleDateString(locale))` is frozen too.
const AT_ONCE = new Set(['from', 'map', 'flatMap', 'filter', 'forEach', 'reduce', 'sort', 'find', 'findIndex', 'some', 'every']);
// Read once on purpose: the first text of a field the diver then types in.
const ALLOWED = new Set([
  'components/DatePickerDialog.svelte: formatDateInput(selected, locale, settings.dateFormat)',
  'components/DesktopBestMix.svelte: formatNumber(logbook.prefs.bestMixEndMm / mmPerUnit, feet ? 0 : 1)',
  'pages/GasBestMix.svelte: formatNumber(logbook.prefs.bestMixEndMm / mmPerUnit, feet ? 0 : 1)',
  "components/DesktopNewLogbook.svelte: t('desktopLogbooks.new.defaultName')",
  "lib/first-launch.svelte.js: t('welcomeSteps.defaultName')",
]);
// Where the language is first read.
const OWN = new Set(['lib/i18n.js', 'lib/language.js', 'lib/language-state.svelte.js']);

/**
 * Calls and reads of the language that run once, when the module or the component starts.
 * @param {any} program @param {string} source @param {string} file
 */
function frozen(program, source, file) {
  /** @type {string[]} */
  const found = [];
  /** @param {any} node */
  const note = (node) => {
    const text = `${file}: ${source.slice(node.start, node.end).split('\n')[0]}`;
    if (!ALLOWED.has(text)) found.push(`${text} (line ${source.slice(0, node.start).split('\n').length})`);
  };
  /** @param {any} node */
  const visit = (node, atOnce = false) => {
    if (!node || typeof node.type !== 'string' || (FUNCTIONS.has(node.type) && !atOnce)) return;
    if (node.type === 'CallExpression') {
      const c = node.callee;
      if (c.type === 'MemberExpression' && !c.computed && AT_ONCE.has(c.property.name)) {
        visit(c.object);
        for (const a of node.arguments) visit(a, FUNCTIONS.has(a.type));
        return;
      }
      if (FUNCTIONS.has(c.type)) {
        // (() => …)(): runs at once.
        visit(c, true);
        node.arguments.forEach((a) => visit(a));
        return;
      }
      const name = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && c.object.type === 'Identifier' ? c.object.name : '';
      if (RUNES.test(name)) return;
      if (c.type === 'Identifier' && (LANGUAGE_CALLS.has(c.name) || /^format[A-Z]/.test(c.name))) return note(node);
      if (c.type === 'MemberExpression' && !c.computed && /^toLocale/.test(c.property.name)) return note(node);
    }
    if (node.type === 'NewExpression' && node.callee.type === 'MemberExpression' && node.callee.object.name === 'Intl') {
      const first = node.arguments[0];
      if (first && !(first.type === 'Identifier' && first.name === 'undefined')) return note(node);
    }
    if (node.type === 'Identifier' && (node.name === 'locale' || node.name === 'language')) return note(node);
    for (const [key, value] of Object.entries(node)) {
      if (key === 'parent' || key === 'loc') continue;
      if (node.type === 'VariableDeclarator' && key === 'id') continue;
      if ((node.type === 'Property' || node.type === 'MemberExpression') && (key === 'key' || key === 'property') && !node.computed) continue;
      if (Array.isArray(value)) value.forEach((v) => visit(v));
      else if (value && typeof value.type === 'string') visit(value);
    }
  };
  for (const statement of program.body) if (statement.type !== 'ImportDeclaration') visit(statement);
  return found;
}

test('no text, locale or format of the language is computed once at start (module or component)', () => {
  const acorn = appRequire('acorn');
  const { parse } = appRequire('svelte/compiler');
  /** @type {string[]} */
  const found = [];
  for (const file of files) {
    const rel = path.relative(src, file).split(path.sep).join('/');
    if (OWN.has(rel)) continue;
    const source = readFileSync(file, 'utf8');
    if (file.endsWith('.js')) found.push(...frozen(acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), source, rel));
    else {
      const ast = parse(source, { modern: true });
      for (const script of [ast.instance, ast.module]) if (script) found.push(...frozen(script.content, source, rel));
    }
  }
  assert.deepEqual(found, []);
});

test('the language and the locale are read through currentLanguage() and currentLocale(), never imported as values', () => {
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /import \{[^}]*\b(locale|language)\b[^}]*\} from '[./]*(lib\/)?(i18n|format)\.js'/, path.relative(src, file));
  }
});
