import { parse } from 'jsonc-parser';
import { ThemeNormalizer } from './ThemeNormalizer.js';
import { ZipReader } from '../shared/ZipReader.js';

export class ThemeImporter {
  constructor(normalizer = new ThemeNormalizer()) {
    this.normalizer = normalizer;
  }

  async fromBuffer(buffer, name) {
    return ZipReader.isZip(buffer) ? this.fromExtension(buffer) : [this.fromText(new TextDecoder().decode(buffer), name)];
  }

  fromText(text, name) {
    const raw = parse(text, [], { allowTrailingComma: true });
    return this.normalizer.normalize(raw, { label: ThemeImporter.labelOf(raw, name) });
  }

  static labelOf(raw, fileName = '') {
    const own = raw?.displayName ?? raw?.name;
    if (typeof own === 'string' && own.trim()) return own.trim();
    const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').replace(/[-_ ]?color[-_ ]?theme$/i, '').replace(/[-_]+/g, ' ').trim();
    return base ? base[0].toUpperCase() + base.slice(1) : undefined;
  }

  async fromExtension(buffer) {
    const zip = new ZipReader(buffer);
    const manifest = parse(await zip.text('extension/package.json'));
    const strings = zip.has('extension/package.nls.json') ? parse(await zip.text('extension/package.nls.json')) : {};
    const contributed = manifest?.contributes?.themes ?? [];
    const themes = [];
    for (const item of contributed) {
      const file = ThemeImporter.resolve('extension', item.path);
      if (!/\.jsonc?$/i.test(file) || !zip.has(file)) continue;
      const raw = await this.readWithIncludes(zip, file);
      const label = ThemeImporter.localized(item.label ?? item.id, strings);
      themes.push(this.normalizer.normalize(raw, { label, type: item.uiTheme }));
    }
    if (themes.length === 0) throw new Error('no-themes');
    return themes;
  }

  async readWithIncludes(zip, file, depth = 0) {
    const raw = parse(await zip.text(file), [], { allowTrailingComma: true });
    if (!raw?.include || depth > 5) return raw;
    const parentFile = ThemeImporter.resolve(file.slice(0, file.lastIndexOf('/')), raw.include);
    if (!zip.has(parentFile)) return raw;
    const parent = await this.readWithIncludes(zip, parentFile, depth + 1);
    return {
      ...parent,
      ...raw,
      colors: { ...parent.colors, ...raw.colors },
      tokenColors: [...(Array.isArray(parent.tokenColors) ? parent.tokenColors : []), ...(Array.isArray(raw.tokenColors) ? raw.tokenColors : [])],
    };
  }

  static localized(label, strings) {
    const key = /^%(.+)%$/.exec(label ?? '')?.[1];
    const value = key ? strings?.[key] : label;
    return (typeof value === 'string' ? value : value?.message) ?? key;
  }

  static resolve(directory, path) {
    const parts = directory.split('/');
    for (const part of String(path).split('/')) {
      if (part === '..') parts.pop();
      else if (part !== '.' && part !== '') parts.push(part);
    }
    return parts.join('/');
  }
}
