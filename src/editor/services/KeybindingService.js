import { ContextKeyExpr, IContextKeyService } from 'monaco-editor/platform/contextkey/common/contextkey.js';
import { ICommandService } from 'monaco-editor/platform/commands/common/commands.js';
import { ITelemetryService } from 'monaco-editor/platform/telemetry/common/telemetry.js';
import { INotificationService } from 'monaco-editor/platform/notification/common/notification.js';
import { ILogService } from 'monaco-editor/platform/log/common/log.js';
import { ICodeEditorService } from 'monaco-editor/editor/browser/services/codeEditorService.js';
import { KeybindingResolver } from 'monaco-editor/platform/keybinding/common/keybindingResolver.js';
import { KeybindingsRegistry } from 'monaco-editor/platform/keybinding/common/keybindingsRegistry.js';
import { StandaloneKeybindingService } from 'monaco-editor/editor/standalone/browser/standaloneServices.js';
import { StandardKeyboardEvent } from 'monaco-editor/base/browser/keyboardEvent.js';
import { inject } from './inject.js';
import { Keystroke } from './Keystroke.js';

const EDITORS = '.monaco-editor, .monaco-diff-editor';

export class KeybindingService extends StandaloneKeybindingService {
  constructor(...services) {
    super(...services);
    this.workbenchRules = [];
    this.userRules = [];
    window.addEventListener('keydown', (event) => this.dispatchOutsideEditors(event));
  }

  dispatchOutsideEditors(event) {
    if (event.defaultPrevented || event.target?.closest?.(EDITORS)) return;
    const keyboardEvent = new StandardKeyboardEvent(event);
    const target = event.target instanceof HTMLElement ? event.target : document.body;
    if (!this._dispatch(keyboardEvent, target)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  addWorkbenchRule(rule) {
    this.workbenchRules.push(KeybindingService.toItem(rule));
    this.updateResolver();
  }

  setUserRules(rules) {
    this.userRules = rules.map((rule) => KeybindingService.toItem(rule)).filter(Boolean);
    this.updateResolver();
  }

  static toItem({ key, command, when, args }) {
    const keybinding = key ? Keystroke.parse(key) : null;
    if ((key && !keybinding) || !command) return null;
    return { keybinding, command, commandArgs: args, when: when ? ContextKeyExpr.deserialize(when) : undefined };
  }

  _getResolver() {
    if (!this._cachedResolver) {
      const defaults = this._toNormalizedKeybindingItems([...KeybindingsRegistry.getDefaultKeybindings(), ...(this.workbenchRules ?? [])], true);
      const overrides = this._toNormalizedKeybindingItems([...this._dynamicKeybindings, ...(this.userRules ?? [])], false);
      this._cachedResolver = new KeybindingResolver(defaults, overrides, (text) => this._log(text));
    }
    return this._cachedResolver;
  }

  allItems() {
    return this._getResolver().getKeybindings();
  }
}

inject(KeybindingService, [IContextKeyService, ICommandService, ITelemetryService, INotificationService, ILogService, ICodeEditorService]);
