import { applyEdits, modify, parse } from 'jsonc-parser';
import { Emitter } from './Emitter.js';
import { StoreKey } from './Store.js';
import { EDITOR_DEFAULTS, OWN_SETTINGS } from './SettingsSchema.js';

const FORMATTING = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' } };
const EMPTY = '{\n}\n';

export class Settings {
  constructor(store) {
    this.store = store;
    this.text = EMPTY;
    this.user = {};
    this.definitions = new Map(OWN_SETTINGS.map((definition) => [definition.key, definition]));
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
    store.onDidChange(({ key, value }) => {
      if (key === StoreKey.Settings) this.accept(value ?? EMPTY);
    });
  }

  async load() {
    const stored = await this.store.read(StoreKey.Settings);
    this.text = stored[StoreKey.Settings] ?? EMPTY;
    this.user = Settings.parse(this.text);
    return this;
  }

  define(definitions) {
    for (const definition of definitions) {
      if (this.definitions.has(definition.key)) continue;
      const override = EDITOR_DEFAULTS[definition.key];
      this.definitions.set(definition.key, override === undefined ? definition : { ...definition, default: override });
    }
  }

  get(key) {
    const value = this.user[key];
    return value === undefined || !this.accepts(key, value) ? this.default(key) : value;
  }

  default(key) {
    return this.definitions.get(key)?.default ?? EDITOR_DEFAULTS[key];
  }

  accepts(key, value) {
    const definition = this.definitions.get(key);
    if (!definition) return true;
    if (definition.enum) return definition.enum.includes(value);
    const types = [definition.type].flat().filter(Boolean);
    return types.length === 0 || types.some((type) => Settings.hasType(value, type));
  }

  isModified(key) {
    return this.user[key] !== undefined && JSON.stringify(this.user[key]) !== JSON.stringify(this.default(key));
  }

  async set(key, value) {
    const next = value === undefined || JSON.stringify(value) === JSON.stringify(this.default(key)) ? undefined : value;
    if (next === undefined && this.user[key] === undefined) return;
    await this.write(applyEdits(this.text, modify(this.text, [key], next, FORMATTING)));
  }

  async write(text) {
    this.accept(text);
    await this.store.write(StoreKey.Settings, text);
    await this.store.write(StoreKey.PageRules, this.pageRules());
  }

  pageRules() {
    return {
      enabled: this.get('jsonCode.enabled'),
      disabledSites: this.get('jsonCode.disabledSites'),
      maxFileSize: this.get('jsonCode.maxFileSize'),
    };
  }

  accept(text) {
    if (text === this.text) return;
    const previous = this.user;
    this.text = text;
    this.user = Settings.parse(text);
    const keys = new Set([...Object.keys(previous), ...Object.keys(this.user)]);
    for (const key of keys) if (JSON.stringify(previous[key]) === JSON.stringify(this.user[key])) keys.delete(key);
    this.changed.fire({ keys, affects: (prefix) => [...keys].some((key) => key === prefix || key.startsWith(`${prefix}.`)) });
  }

  static parse(text) {
    const value = parse(text, [], { allowTrailingComma: true });
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  static hasType(value, type) {
    switch (type) {
      case 'integer':
      case 'number':
        return typeof value === 'number' && Number.isFinite(value);
      case 'array':
        return Array.isArray(value);
      case 'object':
        return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
      case 'null':
        return value === null;
      default:
        return typeof value === type;
    }
  }
}
