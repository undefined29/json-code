import { ColorValue } from './ColorValue.js';
import { JsonScopes, MAX_LEVEL, TokenName } from './JsonScopes.js';
import { ScopeTheme } from './ScopeTheme.js';
import { ThemeType } from './ThemeNormalizer.js';

const BASES = Object.freeze({
  [ThemeType.Dark]: { name: 'vs-dark', background: '#1e1e1e', foreground: '#bbbbbb' },
  [ThemeType.Light]: { name: 'vs', background: '#ffffff', foreground: '#333333' },
  [ThemeType.HighContrastDark]: { name: 'hc-black', background: '#000000', foreground: '#ffffff' },
  [ThemeType.HighContrastLight]: { name: 'hc-light', background: '#ffffff', foreground: '#292929' },
});

const BRACKET_DEFAULTS = Object.freeze({
  [ThemeType.Dark]: ['#ffd700', '#da70d6', '#179fff'],
  [ThemeType.Light]: ['#0431fa', '#319331', '#7b3814'],
  [ThemeType.HighContrastDark]: ['#ffd700', '#da70d6', '#87cefa'],
  [ThemeType.HighContrastLight]: ['#0431fa', '#319331', '#7b3814'],
});

const MAX_DEPTH = 30;

const TOKEN_GROUPS = Object.freeze({
  comments: ['comment', 'punctuation.definition.comment'],
  strings: ['string', 'meta.embedded.assembly'],
  keywords: ['keyword - keyword.operator', 'keyword.control', 'storage', 'storage.type'],
  numbers: ['constant.numeric'],
  types: ['entity.name.type', 'entity.name.class', 'support.type', 'support.class'],
  functions: ['entity.name.function', 'support.function'],
  variables: ['variable', 'entity.name.variable'],
});

export class ThemeCompiler {
  constructor(theme, { colorCustomizations = {}, tokenCustomizations = {}, keysByBrackets = false } = {}) {
    this.theme = theme;
    this.base = BASES[theme.type] ?? BASES[ThemeType.Dark];
    this.colors = this.mergeColors(colorCustomizations);
    this.rules = [...theme.rules, ...this.customRules(tokenCustomizations)];
    this.keysByBrackets = keysByBrackets;
  }

  mergeColors(customizations) {
    const colors = { 'editor.background': this.base.background, 'editor.foreground': this.base.foreground, ...this.theme.colors };
    for (const [key, value] of this.applicable(customizations)) {
      const color = ColorValue.normalize(value);
      if (color) colors[key] = color;
    }
    return colors;
  }

  applicable(customizations) {
    const entries = Object.entries(customizations ?? {});
    const shared = entries.filter(([key]) => !key.startsWith('['));
    const own = entries.filter(([key, value]) => key.startsWith('[') && value && typeof value === 'object' && this.matchesLabel(key)).flatMap(([, value]) => Object.entries(value));
    return [...shared, ...own];
  }

  matchesLabel(key) {
    return [...key.matchAll(/\[([^\]]+)\]/g)].some(([, pattern]) => {
      const source = pattern.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
      return new RegExp(`^${source}$`, 'i').test(this.theme.label);
    });
  }

  customRules(customizations) {
    return this.applicable(customizations).flatMap(([key, value]) => {
      if (key === 'textMateRules') return Array.isArray(value) ? value : [];
      const scope = TOKEN_GROUPS[key];
      if (!scope || !value) return [];
      return [{ scope, settings: typeof value === 'string' ? { foreground: value } : value }];
    });
  }

  static swatch(theme) {
    const compiler = new ThemeCompiler(theme);
    const rules = new Map(compiler.tokenRules().map((rule) => [rule.token, `#${rule.foreground}`]));
    return {
      background: compiler.colors['editor.background'],
      foreground: compiler.colors['editor.foreground'],
      key: rules.get(TokenName.key(0)),
      string: rules.get(TokenName.string),
      number: rules.get(TokenName.number),
      literal: rules.get(TokenName.true),
      bracket: compiler.bracketPalette()[0],
    };
  }

  compile() {
    return { base: this.base.name, inherit: false, colors: this.colors, rules: this.tokenRules() };
  }

  tokenRules() {
    const scopes = new ScopeTheme(this.rules, { foreground: this.colors['editor.foreground'] });
    const styles = Object.fromEntries(Object.entries(JsonScopes.tokens).map(([name, stack]) => [name, scopes.style(stack)]));
    const rules = [];
    const add = (token, style, override) => rules.push(this.rule(token, { ...style, ...override }));
    const custom = this.theme.tokens ?? {};

    add(TokenName.bareKey, scopes.style(JsonScopes.key(0)), custom.key);
    add(TokenName.string, styles.string, custom.string);
    add(TokenName.stringQuote, styles.stringQuote, custom.string);
    add(TokenName.escape, styles.escape, custom.escape);
    add(TokenName.number, styles.number, custom.number);
    add(TokenName.true, styles.literal, custom.true);
    add(TokenName.false, styles.literal, custom.false);
    add(TokenName.null, styles.literal, custom.null);
    add(TokenName.brace, styles.brace, custom.punctuation);
    add(TokenName.bracket, styles.bracket, custom.punctuation);
    add(TokenName.colon, styles.colon, custom.punctuation);
    add(TokenName.comma, styles.comma, custom.punctuation);
    add(TokenName.comment, styles.comment, custom.comment);
    add(TokenName.invalid, styles.invalid);

    for (let level = 0; level < MAX_LEVEL; level++) {
      const key = scopes.style(JsonScopes.key(level));
      const quote = scopes.style(JsonScopes.keyQuote(level));
      add(TokenName.key(level), key, custom.key);
      add(TokenName.keyQuote(level), quote, custom.key);
      if (this.keysByBrackets) this.addBracketRules(level, key, quote, add);
    }
    return rules;
  }

  addBracketRules(level, key, quote, add) {
    const palette = this.bracketPalette();
    for (let depth = level; depth < MAX_DEPTH; depth++) {
      const foreground = palette[depth % palette.length];
      add(`${TokenName.key(level)}.b${depth}`, key, { foreground });
      add(`${TokenName.keyQuote(level)}.b${depth}`, quote, { foreground });
    }
  }

  bracketPalette() {
    const defaults = BRACKET_DEFAULTS[this.theme.type] ?? BRACKET_DEFAULTS[ThemeType.Dark];
    const palette = [1, 2, 3, 4, 5, 6]
      .map((index) => this.colors[`editorBracketHighlight.foreground${index}`] ?? defaults[index - 1])
      .filter((color) => color && ColorValue.parse(color).alpha > 0);
    return palette.length > 0 ? palette : defaults;
  }

  rule(token, { foreground, fontStyle }) {
    const rule = { token, fontStyle: fontStyle ?? '' };
    const color = ColorValue.parse(foreground);
    if (color) rule.foreground = color.over(ColorValue.parse(this.colors['editor.background'])).rgb.slice(1);
    return rule;
  }
}
