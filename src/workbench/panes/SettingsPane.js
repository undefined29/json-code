import { COMMON_KEYS, SettingGroup } from '../../shared/SettingsSchema.js';
import { debounce, h, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { InlineMarkdown } from '../widgets/InlineMarkdown.js';
import { Pane } from './Pane.js';
import { createControl } from './SettingControl.js';

const GROUPS = [SettingGroup.Common, SettingGroup.Json, SettingGroup.Hints, SettingGroup.Format, SettingGroup.Sites, SettingGroup.Workbench, SettingGroup.Editor, SettingGroup.Diff, SettingGroup.Update];

const simplify = (text) => text.toLowerCase().replace(/-/g, '').replace(/ё/g, 'е');

class SettingItem {
  constructor(pane, definition) {
    this.pane = pane;
    this.definition = definition;
    this.control = createControl({ definition, settings: pane.settings, workbench: pane.workbench });
    this.element = this.render();
    this.sync();
  }

  static titleOf(key) {
    const own = t(`setting.${key}`);
    if (own !== `setting.${key}`) return { category: '', label: own };
    const words = (text) => text.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
    const parts = key.split('.');
    const label = words(parts.pop());
    return { category: `${parts.map(words).join(' › ')}: `, label };
  }

  static descriptionOf(definition) {
    const own = t(`setting.${definition.key}.description`);
    return own === `setting.${definition.key}.description` ? definition.description ?? '' : own;
  }

  render() {
    const { key, type } = this.definition;
    const { category, label } = SettingItem.titleOf(key);
    this.haystack = simplify(`${key} ${category} ${label} ${SettingItem.descriptionOf(this.definition)}`);
    const description = h('div', { class: 'jc-setting-description' }, this.pane.markdown.render(SettingItem.descriptionOf(this.definition)));
    const control = this.control.render();
    this.hint = h('div', { class: 'jc-setting-hint' });
    const isToggle = type === 'boolean' && !this.definition.enum;
    const id = `setting-${key}`;
    if (isToggle) control.id = id;
    return h(
      'div',
      { class: 'jc-setting', dataset: { key } },
      h(
        'div',
        { class: 'jc-setting-title' },
        h('span', { class: 'jc-setting-category' }, category),
        h('span', { class: 'jc-setting-label' }, label),
        h('span', { class: 'jc-setting-tools' }, iconButton('discard', t('settings.reset'), () => this.pane.settings.set(key, undefined)), iconButton('json', t('settings.editInFile'), () => this.pane.workbench.openSettingsFile(key))),
      ),
      isToggle ? h('label', { class: 'jc-setting-toggle', htmlFor: id }, control, description) : [description, control, this.hint],
    );
  }

  sync() {
    this.control.sync();
    this.element.classList.toggle('modified', this.pane.settings.isModified(this.definition.key));
    const index = this.definition.enum?.indexOf(this.pane.settings.get(this.definition.key)) ?? -1;
    this.hint.replaceChildren(...this.pane.markdown.render(this.definition.enumDescriptions?.[index] ?? ''));
  }

  matches(words) {
    return words.every((word) => this.haystack.includes(word));
  }
}

export class SettingsPane extends Pane {
  constructor(workbench) {
    super(workbench, { id: 'settings', title: t('settings.title'), icon: 'settings-gear' });
    this.markdown = new InlineMarkdown({ onSetting: (key) => this.search(key) });
    this.items = [];
  }

  get actions() {
    return [{ ...this.workbench.commands.action('workbench.action.openSettingsJson'), icon: 'go-to-file' }];
  }

  create() {
    this.input = h('input', { class: 'jc-input jc-settings-search', type: 'search', placeholder: t('settings.search'), oninput: debounce(() => this.filter(), 80) });
    this.contents = h('nav', { class: 'jc-settings-toc' });
    this.list = h('div', { class: 'jc-settings-list' });
    this.sections = GROUPS.map((group) => this.createSection(group)).filter(Boolean);
    this.contents.append(...this.sections.map((section) => section.link));
    this.list.append(...this.sections.map((section) => section.element), h('p', { class: 'jc-settings-tip' }, t('settings.tip')));
    this.element.append(h('div', { class: 'jc-settings' }, h('div', { class: 'jc-settings-header' }, this.input), h('div', { class: 'jc-settings-body' }, this.contents, this.list)));
    this.listen(this.list, 'scroll', () => this.highlightSection(), { passive: true });
    this.register(this.settings.onDidChange(({ keys }) => this.items.filter((item) => keys.has(item.definition.key)).forEach((item) => item.sync())));
    this.register(this.workbench.themes.onDidChangeList(() => this.items.forEach((item) => item.sync())));
    this.highlightSection();
  }

  createSection(group) {
    const { definitions } = this.settings;
    const chosen = group === SettingGroup.Common ? COMMON_KEYS.map((key) => definitions.get(key)).filter(Boolean) : [...definitions.values()].filter((definition) => definition.group === group);
    if (chosen.length === 0) return null;
    const items = chosen.map((definition) => new SettingItem(this, definition));
    this.items.push(...items);
    const element = h('section', { class: 'jc-settings-section' }, h('h2', {}, t(`settings.group.${group}`)), items.map((item) => item.element));
    const link = h('button', { class: 'jc-settings-link', type: 'button', onclick: () => element.scrollIntoView({ block: 'start' }) }, t(`settings.group.${group}`));
    return { group, items, element, link };
  }

  highlightSection() {
    const { top } = this.list.getBoundingClientRect();
    const visible = this.sections.filter((section) => !section.element.hidden);
    const current = visible.findLast((section) => section.element.getBoundingClientRect().top <= top + 40) ?? visible[0];
    for (const section of this.sections) section.link.classList.toggle('active', section === current);
  }

  search(text) {
    this.input.value = text;
    this.filter();
  }

  filter() {
    const words = simplify(this.input.value).split(/\s+/).filter(Boolean);
    for (const { group, items, element, link } of this.sections) {
      let count = 0;
      for (const item of items) {
        const isVisible = item.matches(words);
        item.element.hidden = !isVisible;
        if (isVisible) count++;
      }
      element.hidden = count === 0 || (words.length > 0 && group === SettingGroup.Common);
      link.hidden = element.hidden;
    }
    this.list.scrollTop = 0;
    this.highlightSection();
  }

  focus() {
    this.input?.focus();
  }
}
