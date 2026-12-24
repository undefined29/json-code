import { ThemeCompiler } from '../../theme/ThemeCompiler.js';
import { ThemeType } from '../../theme/ThemeNormalizer.js';
import { Emitter } from '../../shared/Emitter.js';
import { StoreKey } from '../../shared/Store.js';
import { Messenger } from '../../shared/Messenger.js';
import { monaco } from '../monaco.js';

const MONACO_THEME = 'json-code';
const FALLBACK = Object.freeze({ id: 'fallback', label: 'GitHub Dark', type: ThemeType.Dark, source: 'builtin', colors: { 'editor.background': '#24292e', 'editor.foreground': '#e1e4e8' }, rules: [] });
const AFFECTING = ['workbench.colorTheme', 'window.autoDetectColorScheme', 'workbench.preferredDarkColorTheme', 'workbench.preferredLightColorTheme'];
const RECOMPILING = ['workbench.colorCustomizations', 'editor.tokenColorCustomizations', 'jsonCode.keysByBracketColor'];

export class ThemeService {
  constructor(store, settings) {
    this.store = store;
    this.settings = settings;
    this.current = FALLBACK;
    this.custom = {};
    this.builtin = null;
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
    this.listed = new Emitter();
    this.onDidChangeList = this.listed.event;
    this.systemScheme = matchMedia('(prefers-color-scheme: dark)');
  }

  async start() {
    const stored = await this.store.read(StoreKey.Themes, StoreKey.ActiveTheme);
    this.custom = stored[StoreKey.Themes] ?? {};
    const active = stored[StoreKey.ActiveTheme];
    if (active?.version === ThemeService.version && active.theme.label === this.wantedLabel) this.apply(active.theme);
    else await this.applyWanted();
    this.systemScheme.addEventListener('change', () => this.settings.get('window.autoDetectColorScheme') && this.applyWanted());
    this.settings.onDidChange((change) => {
      if (AFFECTING.some((key) => change.affects(key))) this.applyWanted();
      else if (RECOMPILING.some((key) => change.affects(key))) this.apply(this.current);
    });
    this.store.onDidChange(({ key, value }) => {
      if (key === StoreKey.Themes) this.receiveCustom(value ?? {});
    });
  }

  static get version() {
    return chrome.runtime.getManifest().version;
  }

  get wantedLabel() {
    if (!this.settings.get('window.autoDetectColorScheme')) return this.settings.get('workbench.colorTheme');
    return this.settings.get(this.systemScheme.matches ? 'workbench.preferredDarkColorTheme' : 'workbench.preferredLightColorTheme');
  }

  get activeSetting() {
    if (!this.settings.get('window.autoDetectColorScheme')) return 'workbench.colorTheme';
    return this.systemScheme.matches ? 'workbench.preferredDarkColorTheme' : 'workbench.preferredLightColorTheme';
  }

  async applyWanted() {
    const theme = await this.find(this.wantedLabel);
    this.apply(theme ?? (await this.find('GitHub Dark')) ?? FALLBACK);
    await this.remember();
  }

  async remember() {
    await this.store.write(StoreKey.ActiveTheme, { version: ThemeService.version, theme: this.current });
    await this.store.write(StoreKey.Cover, this.compiled.colors['editor.background']);
  }

  apply(theme) {
    this.current = theme;
    const compiler = new ThemeCompiler(theme, {
      colorCustomizations: this.settings.get('workbench.colorCustomizations'),
      tokenCustomizations: this.settings.get('editor.tokenColorCustomizations'),
      keysByBrackets: this.settings.get('jsonCode.keysByBracketColor'),
    });
    this.compiled = compiler.compile();
    monaco.editor.defineTheme(MONACO_THEME, this.compiled);
    monaco.editor.setTheme(MONACO_THEME);
    this.changed.fire(theme);
  }

  async list() {
    this.builtin ??= await Messenger.send('themes.list');
    const own = Object.values(this.custom).map((theme) => ({
      id: theme.id,
      label: theme.label,
      type: theme.type,
      source: theme.source,
      swatch: ThemeCompiler.swatch(theme),
    }));
    return [...own.sort((left, right) => left.label.localeCompare(right.label)), ...this.builtin];
  }

  async find(label) {
    const entry = (await this.list()).find((theme) => theme.label === label || theme.id === label);
    return entry ? this.load(entry) : null;
  }

  async load(entry) {
    return this.custom[entry.id] ?? Messenger.send('themes.get', { id: entry.id });
  }

  async choose(label) {
    await this.settings.set(this.activeSetting, label);
    if (this.current.label !== label) await this.applyWanted();
  }

  uniqueLabel(label) {
    const taken = new Set([...Object.values(this.custom), ...(this.builtin ?? [])].map((theme) => theme.label));
    let candidate = label;
    for (let index = 2; taken.has(candidate); index++) candidate = `${label} ${index}`;
    return candidate;
  }

  async add(theme) {
    await this.list();
    const known = Object.values(this.custom).find((item) => item.label === theme.label && item.source === 'import');
    const label = known ? theme.label : this.uniqueLabel(theme.label);
    const id = known?.id ?? `custom-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}-${Date.now().toString(36)}`;
    const saved = { ...theme, id, label };
    await this.saveCustom({ ...this.custom, [id]: saved });
    return saved;
  }

  async update(theme) {
    if (this.current.id === theme.id) this.apply(theme);
    await this.saveCustom({ ...this.custom, [theme.id]: theme });
    if (this.current.id === theme.id) await this.remember();
  }

  async rename(theme, label) {
    const wasActive = this.current.id === theme.id;
    const renamed = { ...theme, label: this.uniqueLabel(label) };
    await this.saveCustom({ ...this.custom, [theme.id]: renamed });
    if (wasActive) await this.choose(renamed.label);
    return renamed;
  }

  async remove(id) {
    const { [id]: removed, ...rest } = this.custom;
    await this.saveCustom(rest);
    if (removed && this.current.id === id) await this.choose('GitHub Dark');
  }

  async saveCustom(custom) {
    this.custom = custom;
    this.listed.fire();
    await this.store.write(StoreKey.Themes, custom);
  }

  receiveCustom(custom) {
    this.custom = custom;
    this.listed.fire();
    const active = custom[this.current.id];
    if (active) this.apply(active);
  }

  get isDark() {
    return this.current.type === ThemeType.Dark || this.current.type === ThemeType.HighContrastDark;
  }

  isCustom(theme = this.current) {
    return Boolean(this.custom[theme.id]);
  }

  async createFrom(theme, label) {
    return this.add({ ...theme, label, source: 'custom', tokens: theme.tokens ?? {} });
  }
}
