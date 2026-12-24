import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ThemeNormalizer } from '../src/theme/ThemeNormalizer.js';
import { ThemeCompiler } from '../src/theme/ThemeCompiler.js';
import { ColorValue } from '../src/theme/ColorValue.js';
import { ThemeSource } from '../build/ThemeSource.mjs';

const require = createRequire(import.meta.url);
const textmate = require('vscode-textmate');
const oniguruma = require('vscode-oniguruma');

const SAMPLE = [
  '{',
  '  "key0": "text \\u0041 tail",',
  '  "num": -12.5e3,',
  '  "flag": true,',
  '  "nothing": null,',
  '  "list": [1, "s", {"inList": 1}],',
  '  "obj1": {"key1": {"key2": {"key3": {"key4": {"key5": {"key6": {"key7": {"key8": {"key9": 1}}}}}}}}}',
  '}',
];

class ReferenceTheme {
  static async registry() {
    const wasm = await fs.readFile(require.resolve('vscode-oniguruma/release/onig.wasm'));
    await oniguruma.loadWASM(wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength));
    const grammar = await fs.readFile(new URL('./fixtures/JSON.tmLanguage.json', import.meta.url), 'utf8');
    return new textmate.Registry({
      onigLib: Promise.resolve({ createOnigScanner: (sources) => new oniguruma.OnigScanner(sources), createOnigString: (text) => new oniguruma.OnigString(text) }),
      loadGrammar: async () => textmate.parseRawGrammar(grammar, 'JSON.tmLanguage.json'),
    });
  }

  constructor(registry, grammar, theme) {
    registry.setTheme({ settings: [{ settings: { foreground: theme.colors['editor.foreground'], background: theme.colors['editor.background'] } }, ...theme.tokenColors] });
    this.colors = registry.getColorMap();
    this.grammar = grammar;
    this.lines = [];
    let state = textmate.INITIAL;
    for (const line of SAMPLE) {
      const result = grammar.tokenizeLine2(line, state);
      this.lines.push(result.tokens);
      state = result.ruleStack;
    }
  }

  at(needle, shift = 0) {
    const row = SAMPLE.findIndex((line) => line.includes(needle));
    const column = SAMPLE[row].indexOf(needle) + shift;
    const tokens = this.lines[row];
    let metadata = 0;
    for (let index = 0; index < tokens.length && tokens[index] <= column; index += 2) metadata = tokens[index + 1];
    const styles = ['italic', 'bold', 'underline', 'strikethrough'].filter((_, bit) => (metadata >>> 11) & (1 << bit));
    return { foreground: this.colors[(metadata & 0b00000000111111111000000000000000) >>> 15], fontStyle: styles.join(' ') };
  }
}

test('compiled colors equal VS Code TextMate colors for every bundled theme', async () => {
  const registry = await ReferenceTheme.registry();
  const grammar = await registry.loadGrammar('source.json');
  const sources = await new ThemeSource(path.resolve('themes/vscode'), path.resolve('node_modules/tm-themes')).load();
  assert.ok(sources.length > 70);
  for (const { id, label, type, raw } of sources) {
    const theme = new ThemeNormalizer().normalize(raw, { id, label, type, source: 'builtin' });
    const compiled = new ThemeCompiler(theme);
    const background = ColorValue.parse(compiled.colors['editor.background']);
    const reference = new ReferenceTheme(registry, grammar, { colors: compiled.colors, tokenColors: raw.tokenColors ?? [] });
    const rules = new Map(compiled.compile().rules.map((rule) => [rule.token, rule]));
    const check = (token, expected) => {
      const actual = rules.get(token);
      assert.equal(`#${actual.foreground}`, ColorValue.parse(expected.foreground).over(background).rgb, `${id} ${token} color`);
      assert.equal(actual.fontStyle, expected.fontStyle, `${id} ${token} style`);
    };
    check('string.value', reference.at('text '));
    check('string.quote', reference.at('"text'));
    check('string.escape', reference.at('\\u0041', 2));
    check('number', reference.at('-12.5', 1));
    check('literal.true', reference.at('true'));
    check('literal.null', reference.at('null'));
    check('delimiter.brace', reference.at('{'));
    check('delimiter.bracket', reference.at('[1'));
    check('delimiter.colon', reference.at('": -12', 1));
    check('delimiter.comma', reference.at('e3,', 2));
    for (let level = 0; level < 10; level++) {
      check(`string.key.l${level}`, reference.at(`key${level}`));
      check(`string.keyquote.l${level}`, reference.at(`"key${level}`));
    }
  }
});

test('customizations follow VS Code rules', () => {
  const theme = new ThemeNormalizer().normalize(
    { name: 'My Theme', type: 'dark', colors: { 'editor.background': '#000', 'editor.foreground': '#fff' }, tokenColors: [{ scope: 'string', settings: { foreground: '#111111' } }] },
  );
  const compiled = new ThemeCompiler(theme, {
    colorCustomizations: { 'editor.background': '#101010', '[My *]': { 'editor.background': '#202020' }, '[Other]': { 'editor.background': '#303030' }, broken: 'red' },
    tokenCustomizations: { strings: '#222222', numbers: { foreground: '#333333', fontStyle: 'bold' }, textMateRules: [{ scope: 'support.type.property-name.json', settings: { foreground: '#444444' } }] },
  }).compile();
  const rule = (token) => compiled.rules.find((item) => item.token === token);
  assert.equal(compiled.colors['editor.background'], '#202020');
  assert.equal(compiled.colors.broken, undefined);
  assert.equal(rule('string.value').foreground, '222222');
  assert.deepEqual([rule('number').foreground, rule('number').fontStyle], ['333333', 'bold']);
  assert.equal(rule('string.key.l3').foreground, '444444');
});

test('theme type is guessed from the background', () => {
  const normalizer = new ThemeNormalizer();
  assert.equal(normalizer.normalize({ colors: { 'editor.background': '#fafafa' } }).type, 'light');
  assert.equal(normalizer.normalize({ colors: { 'editor.background': '#24292e' } }).type, 'dark');
  assert.throws(() => normalizer.normalize({ foo: 1 }));
});

test('color values', () => {
  assert.equal(ColorValue.normalize('#abc'), '#aabbcc');
  assert.equal(ColorValue.normalize('#ABCD'), '#aabbccdd');
  assert.equal(ColorValue.normalize('red'), null);
  assert.equal(ColorValue.parse('#ffffff80').over(ColorValue.parse('#000000')).rgb, '#808080');
});
