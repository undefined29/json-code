import { CommandsRegistry, ICommandService } from 'monaco-editor/platform/commands/common/commands.js';
import { ICodeEditorService } from 'monaco-editor/editor/browser/services/codeEditorService.js';
import { IKeybindingService } from 'monaco-editor/platform/keybinding/common/keybinding.js';
import { service } from '../../editor/Services.js';
import { Keystroke } from '../../editor/services/Keystroke.js';
import { t } from '../../shared/I18n.js';

export class CommandCenter {
  constructor(workbench) {
    this.workbench = workbench;
    this.commands = new Map();
  }

  addGroup(group) {
    for (const definition of group.commands) this.add(definition);
  }

  add({ id, title, category = '', keys = [], when, run, isListed = true, isAvailable = () => true }) {
    const command = { id, title, category, when, run, isListed, isAvailable };
    this.commands.set(id, command);
    if (run) CommandsRegistry.registerCommand(id, (_, ...values) => run(...values));
    for (const key of [keys].flat()) {
      const rule = typeof key === 'string' ? { key, when } : key;
      service(IKeybindingService).addWorkbenchRule({ command: id, when: rule.when, key: Keystroke.forPlatform(rule.key) });
    }
  }

  get(id) {
    return this.commands.get(id) ?? this.editorAction(id);
  }

  editorAction(id) {
    const action = service(ICodeEditorService).listCodeEditors().map((editor) => editor.getAction(id)).find(Boolean);
    return action ? { id, title: action.label } : { id, title: id };
  }

  titleOf(id) {
    return this.get(id).title;
  }

  async run(id, ...values) {
    try {
      return await service(ICommandService).executeCommand(id, ...values);
    } catch (error) {
      if (error?.name !== 'Canceled') this.workbench.messages.error(error?.message ?? String(error));
      return undefined;
    }
  }

  keyLabel(id) {
    return service(IKeybindingService).lookupKeybinding(id)?.getLabel() ?? '';
  }

  action(id) {
    const keys = this.keyLabel(id);
    const title = this.titleOf(id);
    return { title: keys ? `${title} (${keys})` : title, run: () => this.run(id) };
  }

  menuItem(id, label = this.titleOf(id), ...values) {
    return { id, label, keybinding: service(IKeybindingService).lookupKeybinding(id) ?? undefined, run: () => this.run(id, ...values) };
  }

  palette() {
    return [...this.commands.values()]
      .filter((command) => command.isListed && command.isAvailable())
      .map((command) => ({ commandId: command.id, commandAlias: command.id, label: command.category ? `${command.category}: ${command.title}` : command.title }));
  }

  listWithKeys() {
    const bindings = new Map();
    for (const item of service(IKeybindingService).allItems()) {
      if (!item.command || !item.resolvedKeybinding) continue;
      if (!bindings.has(item.command)) bindings.set(item.command, []);
      bindings.get(item.command).push(item);
    }
    const titles = new Map(this.palette().map((pick) => [pick.commandId, pick.label]));
    const editor = this.workbench.activeDocumentPane?.codeEditor ?? service(ICodeEditorService).listCodeEditors()[0];
    for (const action of editor?.getSupportedActions() ?? []) if (!titles.has(action.id)) titles.set(action.id, action.label);
    return [...titles]
      .map(([id, title]) => {
        const items = bindings.get(id) ?? [];
        const keys = items.map((item) => ({ label: item.resolvedKeybinding.getLabel(), text: item.resolvedKeybinding.getUserSettingsLabel() }));
        return {
          id,
          title,
          keys,
          defaults: items.filter((item) => item.isDefault).map((item) => item.resolvedKeybinding.getUserSettingsLabel()),
          when: items[0]?.when?.serialize(),
          haystack: `${title} ${id} ${keys.map((key) => `${key.label} ${key.text}`).join(' ')}`.toLowerCase(),
        };
      })
      .sort((left, right) => Number(right.keys.length > 0) - Number(left.keys.length > 0) || left.title.localeCompare(right.title));
  }

  static categories() {
    return { json: 'JSON', view: t('category.view'), theme: t('category.theme'), settings: t('category.settings'), file: t('category.file') };
  }
}
