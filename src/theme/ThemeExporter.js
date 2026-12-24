import { ThemeType } from './ThemeNormalizer.js';

const TYPES = Object.freeze({ [ThemeType.Dark]: 'dark', [ThemeType.Light]: 'light', [ThemeType.HighContrastDark]: 'hcDark', [ThemeType.HighContrastLight]: 'hcLight' });

const SCOPES = Object.freeze({
  key: ['support.type.property-name.json', 'support.type.property-name'],
  string: ['string.quoted.double.json', 'string'],
  number: ['constant.numeric.json', 'constant.numeric'],
  true: ['constant.language.json', 'constant.language'],
  escape: ['constant.character.escape.json', 'constant.character.escape'],
  punctuation: ['punctuation.separator.dictionary.key-value.json', 'punctuation.separator.dictionary.pair.json', 'punctuation.separator.array.json'],
  comment: ['comment'],
});

export class ThemeExporter {
  constructor(theme) {
    this.theme = theme;
  }

  toVsCode() {
    const { label, type, colors, rules, tokens = {} } = this.theme;
    const own = Object.entries(SCOPES)
      .filter(([name]) => tokens[name])
      .map(([name, scope]) => ({ name: `JSON ${name}`, scope, settings: tokens[name] }));
    return {
      $schema: 'vscode://schemas/color-theme',
      name: label,
      type: TYPES[type],
      semanticHighlighting: true,
      colors: Object.fromEntries(Object.entries(colors).filter(([id]) => !id.startsWith('jsonCode.'))),
      tokenColors: [...rules, ...own],
    };
  }
}
