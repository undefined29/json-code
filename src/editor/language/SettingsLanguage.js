import { NodeType } from '../../json/NodeType.js';
import { t } from '../../shared/I18n.js';
import { monaco } from '../monaco.js';
import { DocumentTrees } from './DocumentTrees.js';
import { CompletionProvider } from './providers/CompletionProvider.js';

export const SETTINGS_FILE = 'settings.json';
export const KEYBINDINGS_FILE = 'keybindings.json';

export class SettingsLanguage {
  constructor({ trees, settings, commands, themes }) {
    this.trees = trees;
    this.settings = settings;
    this.commands = commands;
    this.themes = themes;
    this.triggerCharacters = ['"', ':', ' '];
  }

  register(language) {
    monaco.languages.registerCompletionItemProvider(language, this);
    monaco.languages.registerHoverProvider(language, this);
  }

  static descriptionOf(definition) {
    const key = `setting.${definition.key}`;
    const parts = [t(key), t(`${key}.description`)].filter((text) => !text.startsWith('setting.'));
    return (parts.length > 0 ? parts.join('. ') : definition.description ?? '').replace(/`#([^`#]+)#`/g, '`$1`');
  }

  async provideCompletionItems(model, position) {
    const tree = this.trees.of(model);
    const place = CompletionProvider.place(tree, model.getOffsetAt(position));
    if (!place) return { suggestions: [] };
    const range = DocumentTrees.rangeOf(model, place.start, place.end);
    const file = model.uri.path.slice(1);
    const items = file === SETTINGS_FILE ? await this.settingItems(tree, place) : file === KEYBINDINGS_FILE ? this.keyItems(place) : [];
    return { suggestions: items.map((item) => ({ filterText: item.insertText, range, ...item })) };
  }

  async settingItems(tree, place) {
    if (place.isKey) return place.container === 0 ? this.keySuggestions(place) : [];
    const definition = this.settings.definitions.get(place.key);
    if (!definition) return [];
    const isTheme = /ColorTheme$|\.colorTheme$/.test(definition.key);
    const values = isTheme ? (await this.themes.list()).map((theme) => theme.label) : definition.enum ?? definition.suggestions ?? (definition.type === 'boolean' ? [true, false] : [definition.default]);
    return values.map((value, index) => ({
      label: JSON.stringify(value),
      insertText: JSON.stringify(value),
      kind: monaco.languages.CompletionItemKind.Value,
      documentation: definition.enumDescriptions?.[index],
      sortText: String(index).padStart(3, '0'),
    }));
  }

  keySuggestions(place) {
    return [...this.settings.definitions.values()].map((definition) => ({
      label: definition.key,
      insertText: place.hasColon ? JSON.stringify(definition.key) : `${JSON.stringify(definition.key)}: ${JSON.stringify(definition.default ?? null)}`,
      filterText: JSON.stringify(definition.key),
      kind: monaco.languages.CompletionItemKind.Property,
      detail: JSON.stringify(definition.default),
      documentation: { value: SettingsLanguage.descriptionOf(definition) },
    }));
  }

  keyItems(place) {
    if (place.isKey) return ['key', 'command', 'when', 'args'].map((name) => ({ label: name, insertText: place.hasColon ? `"${name}"` : `"${name}": `, kind: monaco.languages.CompletionItemKind.Property }));
    if (place.key !== 'command') return [];
    return this.commands.listWithKeys().map(({ id, title }) => ({ label: id, detail: title, insertText: JSON.stringify(id), kind: monaco.languages.CompletionItemKind.Function }));
  }

  provideHover(model, position) {
    if (model.uri.path.slice(1) !== SETTINGS_FILE) return null;
    const { tree, id } = this.trees.nodeAt(model, position);
    if (id < 0 || tree.parent[id] !== 0 || tree.type[0] !== NodeType.Object) return null;
    const definition = this.settings.definitions.get(tree.key(id));
    if (!definition) return null;
    const lines = [SettingsLanguage.descriptionOf(definition), `${t('settings.default')}: \`${JSON.stringify(definition.default)}\``];
    return { contents: [{ value: lines.filter(Boolean).join('\n\n') }], range: DocumentTrees.keyRange(model, tree, id) };
  }
}
