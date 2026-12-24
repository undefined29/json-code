import { ColorValue } from './ColorValue.js';
import { JsonScopes } from './JsonScopes.js';
import { ScopeTheme } from './ScopeTheme.js';

export const ThemeType = Object.freeze({ Dark: 'dark', Light: 'light', HighContrastDark: 'hcDark', HighContrastLight: 'hcLight' });

const TYPE_NAMES = new Map([
  ['dark', ThemeType.Dark],
  ['vs-dark', ThemeType.Dark],
  ['light', ThemeType.Light],
  ['vs', ThemeType.Light],
  ['hc', ThemeType.HighContrastDark],
  ['hcdark', ThemeType.HighContrastDark],
  ['hc-black', ThemeType.HighContrastDark],
  ['hclight', ThemeType.HighContrastLight],
  ['hc-light', ThemeType.HighContrastLight],
]);

export class ThemeNormalizer {
  constructor({ isKnownColor = () => true } = {}) {
    this.isKnownColor = isKnownColor;
  }

  normalize(raw, { id, label, type, source = 'import' } = {}) {
    if (!raw || typeof raw !== 'object' || (!raw.colors && !raw.tokenColors && !raw.settings)) throw new Error('not-a-theme');
    const colors = this.colors(raw.colors);
    const name = label ?? raw.displayName ?? raw.name ?? id ?? 'Theme';
    return {
      id: id ?? ThemeNormalizer.slug(name),
      label: name,
      type: this.type(type ?? raw.type, colors),
      source,
      colors,
      rules: this.rules(raw.tokenColors ?? raw.settings),
    };
  }

  colors(raw) {
    const colors = {};
    for (const [key, value] of Object.entries(raw ?? {})) {
      const color = ColorValue.normalize(value);
      if (color && this.isKnownColor(key)) colors[key] = color;
    }
    return colors;
  }

  type(name, colors) {
    const known = TYPE_NAMES.get(String(name ?? '').toLowerCase());
    if (known) return known;
    const background = ColorValue.parse(colors['editor.background']);
    return background && !background.isDark ? ThemeType.Light : ThemeType.Dark;
  }

  rules(tokenColors) {
    if (!Array.isArray(tokenColors)) return [];
    return tokenColors.flatMap((entry) => {
      const scope = ScopeTheme.selectors(entry?.scope)
        .map((selector) => selector.trim())
        .filter((selector) => ScopeTheme.isRelevant(selector, JsonScopes.names));
      const settings = {};
      const foreground = ColorValue.normalize(entry?.settings?.foreground);
      if (foreground) settings.foreground = foreground;
      if (typeof entry?.settings?.fontStyle === 'string') settings.fontStyle = entry.settings.fontStyle;
      return scope.length > 0 && Object.keys(settings).length > 0 ? [{ scope, settings }] : [];
    });
  }

  static slug(name) {
    const slug = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
    return slug || 'theme';
  }
}
