import { h, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';

const FONTS = ["Consolas, 'Courier New', monospace", "'Cascadia Code', Consolas, monospace", "'JetBrains Mono', Consolas, monospace", "'Fira Code', Consolas, monospace", "'Source Code Pro', Consolas, monospace"];
const THEME_KEYS = new Set(['workbench.colorTheme', 'workbench.preferredDarkColorTheme', 'workbench.preferredLightColorTheme']);

class SettingControl {
  constructor({ definition, settings, workbench }) {
    this.definition = definition;
    this.settings = settings;
    this.workbench = workbench;
  }

  get value() {
    return this.settings.get(this.definition.key);
  }

  save(value) {
    this.settings.set(this.definition.key, value);
  }
}

class CheckboxControl extends SettingControl {
  render() {
    this.input = h('input', { type: 'checkbox', class: 'jc-checkbox', onchange: () => this.save(this.input.checked) });
    this.sync();
    return this.input;
  }

  sync() {
    this.input.checked = this.value;
  }
}

class SelectControl extends SettingControl {
  get options() {
    const { key } = this.definition;
    const values = this.definition.enum ?? this.definition.suggestions;
    return values.map((value) => {
      const own = t(`setting.${key}.${value}`);
      return { value, label: own === `setting.${key}.${value}` ? String(value) : own };
    });
  }

  render() {
    this.input = h('select', { class: 'jc-select', onchange: () => this.save(this.options[this.input.selectedIndex].value) });
    this.sync();
    return this.input;
  }

  sync() {
    const current = JSON.stringify(this.value);
    this.input.replaceChildren(...this.options.map(({ value, label }, index) => h('option', { value: String(index), selected: JSON.stringify(value) === current }, label)));
  }
}

class ThemeControl extends SettingControl {
  render() {
    this.input = h('select', { class: 'jc-select', onchange: () => this.save(this.input.value) });
    this.sync();
    return this.input;
  }

  async sync() {
    const themes = await this.workbench.themes.list();
    this.input.replaceChildren(...themes.map(({ label }) => h('option', { value: label, selected: label === this.value }, label)));
  }
}

class NumberControl extends SettingControl {
  render() {
    const { minimum, maximum, type } = this.definition;
    this.input = h('input', { type: 'number', class: 'jc-input', min: minimum, max: maximum, step: type === 'integer' ? 1 : 'any', onchange: () => this.apply() });
    this.sync();
    return this.input;
  }

  apply() {
    const { minimum = -Infinity, maximum = Infinity } = this.definition;
    const number = Number(this.input.value);
    if (this.input.value === '' || !Number.isFinite(number)) return this.sync();
    this.save(Math.min(maximum, Math.max(minimum, number)));
    this.sync();
  }

  sync() {
    this.input.value = this.value ?? '';
  }
}

class TextControl extends SettingControl {
  render() {
    const listId = `list-${this.definition.key}`;
    this.input = h('input', { type: 'text', class: 'jc-input jc-input-wide', spellcheck: false, onchange: () => this.save(this.input.value) });
    this.sync();
    if (this.definition.key !== 'editor.fontFamily') return this.input;
    this.input.setAttribute('list', listId);
    return h('span', {}, this.input, h('datalist', { id: listId }, FONTS.map((font) => h('option', { value: font }))));
  }

  sync() {
    const { value } = this;
    this.input.value = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  }
}

class ListControl extends SettingControl {
  render() {
    this.items = h('div', { class: 'jc-setting-list' });
    this.input = h('input', { type: 'text', class: 'jc-input', placeholder: this.definition.key === 'jsonCode.disabledSites' ? t('settings.addItem') : '', onkeydown: (event) => event.key === 'Enter' && this.add() });
    this.sync();
    return h('div', {}, this.items, h('div', { class: 'jc-setting-list-add' }, this.input, h('button', { class: 'jc-button', type: 'button', onclick: () => this.add() }, t('settings.add'))));
  }

  add() {
    const text = this.input.value.trim();
    if (!text || this.value.includes(text)) return;
    this.input.value = '';
    this.save([...this.value, text]);
  }

  sync() {
    this.items.replaceChildren(
      ...this.value.map((item) => h('div', { class: 'jc-setting-list-item' }, h('span', {}, String(item)), iconButton('close', t('settings.remove'), () => this.save(this.value.filter((other) => other !== item))))),
    );
  }
}

class FileControl extends SettingControl {
  render() {
    return h('button', { class: 'jc-link-button', type: 'button', onclick: () => this.workbench.openSettingsFile(this.definition.key) }, t('settings.editInFile'));
  }

  sync() {}
}

export const createControl = (context) => {
  const { key, type, enum: options, suggestions } = context.definition;
  if (THEME_KEYS.has(key)) return new ThemeControl(context);
  if (options) return new SelectControl(context);
  if (type === 'boolean') return new CheckboxControl(context);
  if (type === 'number' || type === 'integer') return new NumberControl(context);
  if (suggestions?.length > 0 && ![type].flat().includes('object')) return new SelectControl(context);
  if (type === 'string' || key === 'editor.fontLigatures' || key === 'editor.fontWeight') return new TextControl(context);
  if (type === 'array' && Array.isArray(context.definition.default) && context.definition.default.every((item) => typeof item === 'string')) return new ListControl(context);
  return new FileControl(context);
};
