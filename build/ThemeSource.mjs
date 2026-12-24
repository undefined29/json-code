import fs from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'jsonc-parser';
import { themes as catalog } from 'tm-themes';

const OFFICIAL = [
  ['dark-2026', 'Dark 2026', 'vs-dark', '2026-dark.json'],
  ['light-2026', 'Light 2026', 'vs', '2026-light.json'],
  ['dark-modern', 'Dark Modern', 'vs-dark', 'dark_modern.json'],
  ['light-modern', 'Light Modern', 'vs', 'light_modern.json'],
  ['dark-plus', 'Dark+', 'vs-dark', 'dark_plus.json'],
  ['light-plus', 'Light+', 'vs', 'light_plus.json'],
  ['dark-vs', 'Dark (Visual Studio)', 'vs-dark', 'dark_vs.json'],
  ['light-vs', 'Light (Visual Studio)', 'vs', 'light_vs.json'],
  ['hc-dark', 'Dark High Contrast', 'hc-black', 'hc_black.json'],
  ['hc-light', 'Light High Contrast', 'hc-light', 'hc_light.json'],
  ['abyss', 'Abyss', 'vs-dark', 'abyss-color-theme.json'],
  ['kimbie-dark', 'Kimbie Dark', 'vs-dark', 'kimbie-dark-color-theme.json'],
  ['monokai', 'Monokai', 'vs-dark', 'monokai-color-theme.json'],
  ['monokai-dimmed', 'Monokai Dimmed', 'vs-dark', 'dimmed-monokai-color-theme.json'],
  ['quiet-light', 'Quiet Light', 'vs', 'quietlight-color-theme.json'],
  ['red', 'Red', 'vs-dark', 'Red-color-theme.json'],
  ['solarized-dark', 'Solarized Dark', 'vs-dark', 'solarized-dark-color-theme.json'],
  ['solarized-light', 'Solarized Light', 'vs', 'solarized-light-color-theme.json'],
  ['tomorrow-night-blue', 'Tomorrow Night Blue', 'vs-dark', 'tomorrow-night-blue-color-theme.json'],
];

const ALLOWED_LICENSES = new Set(['MIT', 'Apache-2.0']);

export class ThemeSource {
  constructor(officialDirectory, catalogDirectory) {
    this.officialDirectory = officialDirectory;
    this.catalogDirectory = catalogDirectory;
  }

  async load() {
    const official = await Promise.all(OFFICIAL.map(([id, label, type, file]) => this.loadOfficial(id, label, type, file)));
    const taken = new Set(official.map((theme) => theme.id));
    const community = await Promise.all(
      catalog.filter((theme) => !taken.has(theme.name) && ALLOWED_LICENSES.has(theme.license)).map((theme) => this.loadCommunity(theme)),
    );
    return [...official, ...community];
  }

  async loadOfficial(id, label, type, file) {
    return { id, label, type, raw: await this.readWithIncludes(path.join(this.officialDirectory, file)) };
  }

  async loadCommunity(theme) {
    const raw = JSON.parse(await fs.readFile(path.join(this.catalogDirectory, 'themes', `${theme.name}.json`), 'utf8'));
    return { id: theme.name, label: theme.displayName, type: raw.colors?.['editor.background'] && theme.name.includes('high-contrast') ? `hc${theme.type === 'dark' ? 'Dark' : 'Light'}` : theme.type, raw };
  }

  async readWithIncludes(file) {
    const raw = parse(await fs.readFile(file, 'utf8'));
    if (!raw.include) return raw;
    const parent = await this.readWithIncludes(path.join(path.dirname(file), raw.include));
    return {
      ...parent,
      ...raw,
      colors: { ...parent.colors, ...raw.colors },
      tokenColors: [...(parent.tokenColors ?? []), ...(raw.tokenColors ?? [])],
    };
  }
}
