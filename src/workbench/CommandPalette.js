import { Extensions } from 'monaco-editor/platform/quickinput/common/quickAccess.js';
import { Registry } from 'monaco-editor/platform/registry/common/platform.js';
import { StandaloneCommandsQuickAccessProvider } from 'monaco-editor/editor/standalone/browser/quickAccess/standaloneCommandsQuickAccess.js';

const HIDDEN = /^editor\.action\.(?:quickCommand|diffReview|accessib|inspect|toggleHighContrast|showAccess)/;

export class CommandPalette extends StandaloneCommandsQuickAccessProvider {
  static workbench = null;

  static install(workbench) {
    CommandPalette.workbench = workbench;
    const registry = Registry.as(Extensions.Quickaccess);
    const descriptor = registry.getQuickAccessProviders({ contextMatchesRules: () => true }).find((provider) => provider.prefix === StandaloneCommandsQuickAccessProvider.PREFIX);
    descriptor.ctor = CommandPalette;
  }

  async getCommandPicks() {
    const own = CommandPalette.workbench.commands.palette();
    const taken = new Set(own.map((pick) => pick.commandId));
    return [...own, ...this.getCodeEditorCommandPicks().filter((pick) => !taken.has(pick.commandId) && !HIDDEN.test(pick.commandId))];
  }

  toCommandPick(...values) {
    const pick = super.toCommandPick(...values);
    if (!pick.accept) return pick;
    return {
      ...pick,
      accept: async (...details) => {
        await pick.accept(...details);
        CommandPalette.workbench.monacoHost.storage.remember();
      },
    };
  }
}
