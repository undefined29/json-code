import { Emitter } from './Emitter.js';

export const StoreKey = Object.freeze({
  Settings: 'settings',
  Keybindings: 'keybindings',
  Themes: 'themes',
  ActiveTheme: 'activeTheme',
  Layout: 'layout',
  Editor: 'editorStorage',
  PageRules: 'pageRules',
  Cover: 'cover',
  Update: 'update',
});

const sortKeys = (_, value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([left], [right]) => (left < right ? -1 : 1)))
    : value;

const signatureOf = (value) => JSON.stringify(value, sortKeys);

export class Store {
  constructor(area = chrome.storage.local) {
    this.area = area;
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
    this.own = new Map();
    this.values = null;
    chrome.storage.onChanged.addListener((changes, name) => {
      if (name === 'local') this.receive(changes);
    });
  }

  async preload() {
    this.values = await this.area.get(null);
    return this;
  }

  receive(changes) {
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (this.values) this.values[key] = newValue;
      if (this.own.get(key) === signatureOf(newValue)) continue;
      this.own.delete(key);
      this.changed.fire({ key, value: newValue });
    }
  }

  async read(...keys) {
    return this.values ?? this.area.get(keys);
  }

  async write(key, value) {
    if (this.values) this.values[key] = value;
    this.own.set(key, signatureOf(value));
    await this.area.set({ [key]: value });
  }
}
