import { applyEdits, modify } from 'jsonc-parser';
import { SiteRules } from '../../shared/SiteRules.js';
import { t } from '../../shared/I18n.js';
import { KeybindingsPane } from '../panes/KeybindingsPane.js';
import { SettingsPane } from '../panes/SettingsPane.js';
import { FilePicker } from '../widgets/FilePicker.js';
import { CommandGroup } from './CommandGroup.js';

export class SettingsCommands extends CommandGroup {
  get commands() {
    const { workbench } = this;
    const define = (id, key, run, options = {}) => ({ id, title: t(`command.${key}`), category: this.categories.settings, run, ...options });
    return [
      define('workbench.action.openSettings', 'openSettings', () => workbench.editorArea.open(new SettingsPane(workbench)), { keys: ['ctrl+,'] }),
      define('workbench.action.openSettingsJson', 'openSettingsJson', () => workbench.openSettingsFile()),
      define('workbench.action.openGlobalKeybindings', 'openKeybindings', () => workbench.editorArea.open(new KeybindingsPane(workbench)), { keys: ['ctrl+k ctrl+s'] }),
      define('workbench.action.openGlobalKeybindingsFile', 'openKeybindingsJson', () => workbench.openKeybindingsFile()),
      define('jsonCode.exportSettings', 'exportSettings', () => this.export()),
      define('jsonCode.importSettings', 'importSettings', () => this.import()),
      define('update.checkForUpdate', 'checkForUpdate', () => workbench.updates.open()),
      define('jsonCode.disableSite', 'disableSite', () => this.disableSite(), { isAvailable: () => workbench.host.isPage }),
    ];
  }

  export() {
    const { settings, keybindings, themes } = this.workbench;
    const backup = { kind: 'json-code-backup', version: 1, settings: settings.text, keybindings: keybindings.text, themes: themes.custom };
    FilePicker.save(JSON.stringify(backup, null, 2), 'json-code-settings.json');
  }

  async import() {
    const [file] = await FilePicker.pick('.json,.jsonc');
    if (!file) return;
    const { settings, keybindings, themes, messages } = this.workbench;
    const text = await file.text();
    let backup = null;
    try {
      backup = JSON.parse(text);
    } catch {
      backup = null;
    }
    if (backup?.kind === 'json-code-backup') {
      if (backup.themes) await themes.saveCustom({ ...themes.custom, ...backup.themes });
      if (typeof backup.settings === 'string') await settings.write(backup.settings);
      if (typeof backup.keybindings === 'string') await keybindings.write(backup.keybindings);
      messages.toast(t('settings.imported'));
      return;
    }
    const { count, isMissingTheme } = await this.mergeVsCode(text);
    if (count === 0) messages.error(t('settings.nothingToImport'));
    else messages.toast(t(isMissingTheme ? 'settings.importedWithoutTheme' : 'settings.importedVsCode', { count, name: isMissingTheme }), isMissingTheme ? 'warning' : 'info');
  }

  async mergeVsCode(text) {
    const { settings, themes } = this.workbench;
    const incoming = settings.constructor.parse(text);
    let merged = settings.text;
    let count = 0;
    let isMissingTheme = '';
    for (const [key, value] of Object.entries(incoming)) {
      if (!settings.definitions.has(key) || !settings.accepts(key, value)) continue;
      if (/colorTheme$/i.test(key) && !(await themes.find(value))) {
        isMissingTheme = value;
        continue;
      }
      merged = applyEdits(merged, modify(merged, [key], value, { formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' } }));
      count++;
    }
    if (count > 0) await settings.write(merged);
    return { count, isMissingTheme };
  }

  async disableSite() {
    const { settings, host } = this.workbench;
    const site = SiteRules.nameOf(host.url);
    const sites = settings.get('jsonCode.disabledSites');
    if (site && !sites.includes(site)) await settings.set('jsonCode.disabledSites', [...sites, site]);
    location.reload();
  }
}
