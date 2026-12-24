import { parse } from 'jsonc-parser';
import { Emitter } from './Emitter.js';
import { StoreKey } from './Store.js';

const EMPTY = '[\n]\n';

export class Keybindings {
  constructor(store) {
    this.store = store;
    this.text = EMPTY;
    this.rules = [];
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
    store.onDidChange(({ key, value }) => {
      if (key === StoreKey.Keybindings) this.accept(value ?? EMPTY);
    });
  }

  async load() {
    const stored = await this.store.read(StoreKey.Keybindings);
    this.accept(stored[StoreKey.Keybindings] ?? EMPTY);
    return this;
  }

  accept(text) {
    this.text = text;
    this.rules = Keybindings.parse(text);
    this.changed.fire();
  }

  async write(text) {
    this.accept(text);
    await this.store.write(StoreKey.Keybindings, text);
  }

  static parse(text) {
    const rules = parse(text, [], { allowTrailingComma: true });
    return Array.isArray(rules) ? rules.filter((rule) => typeof rule?.command === 'string') : [];
  }

  static print(rules) {
    if (rules.length === 0) return EMPTY;
    return `[\n${rules.map((rule) => `  ${JSON.stringify(rule).replace(/","/g, '", "').replace(/":"/g, '": "')}`).join(',\n')}\n]\n`;
  }

  async assign(command, key, defaults, when) {
    const others = this.rules.filter((rule) => rule.command !== command && rule.command !== `-${command}`);
    const removed = defaults.filter((item) => item !== key).map((item) => ({ key: item, command: `-${command}` }));
    const added = key && !defaults.includes(key) ? [{ key, command, ...(when ? { when } : {}) }] : [];
    await this.write(Keybindings.print([...others, ...added, ...removed]));
  }

  async reset(command) {
    await this.write(Keybindings.print(this.rules.filter((rule) => rule.command !== command && rule.command !== `-${command}`)));
  }

  isChanged(command) {
    return this.rules.some((rule) => rule.command === command || rule.command === `-${command}`);
  }
}
