import { ThemeExporter } from '../../theme/ThemeExporter.js';
import { ThemeImporter } from '../../theme/ThemeImporter.js';
import { ThemeType } from '../../theme/ThemeNormalizer.js';
import { t } from '../../shared/I18n.js';
import { Clipboard } from '../widgets/Clipboard.js';
import { FilePicker } from '../widgets/FilePicker.js';
import { CommandGroup } from './CommandGroup.js';

const GROUPS = [
  ['themes.own', (theme) => theme.source !== 'builtin'],
  ['themes.dark', (theme) => theme.source === 'builtin' && theme.type === ThemeType.Dark],
  ['themes.light', (theme) => theme.source === 'builtin' && theme.type === ThemeType.Light],
  ['themes.contrast', (theme) => theme.source === 'builtin' && theme.type.startsWith('hc')],
];

export class ThemeCommands extends CommandGroup {
  get commands() {
    const define = (id, key, run, keys = []) => ({ id, title: t(`command.${key}`), category: this.categories.theme, run, keys });
    return [
      define('workbench.action.selectTheme', 'selectTheme', () => this.select(), ['ctrl+k t']),
      define('jsonCode.createTheme', 'createTheme', () => this.create()),
      define('jsonCode.importTheme', 'importTheme', () => this.import()),
      define('jsonCode.exportTheme', 'exportTheme', () => this.export()),
      define('jsonCode.browseThemes', 'browseThemes', () => this.browse()),
    ];
  }

  async select() {
    const { themes, workbench } = { themes: this.workbench.themes, workbench: this.workbench };
    const initial = themes.current;
    const list = await themes.list();
    const items = GROUPS.flatMap(([title, accepts]) => {
      const matching = list.filter(accepts).map((theme) => ({ label: theme.label, entry: theme }));
      return matching.length > 0 ? [{ type: 'separator', label: t(title) }, ...matching] : [];
    });
    let request = 0;
    const picked = await workbench.pick(items, {
      placeHolder: t('themes.pick'),
      activeItem: items.find((item) => item.label === initial.label),
      onDidFocus: async (item) => {
        const ticket = ++request;
        if (!item?.entry) return;
        const theme = await themes.load(item.entry);
        if (ticket === request) themes.apply(theme);
      },
    });
    request++;
    if (picked) await themes.choose(picked.label);
    else themes.apply(initial);
  }

  async create() {
    const { themes, sideBar } = this.workbench;
    const label = await this.workbench.input({ prompt: t('themes.namePrompt'), value: themes.uniqueLabel(t('themes.defaultName')) });
    if (!label?.trim()) return;
    const theme = await themes.createFrom(themes.current, themes.uniqueLabel(label.trim()));
    await themes.choose(theme.label);
    sideBar.showView('themes', { focus: false });
    sideBar.views.get('themes').open('colors');
  }

  async import() {
    const items = [
      { label: `$(file) ${t('themes.importFile')}`, description: '.json, .jsonc, .vsix', run: () => this.importFiles() },
      { label: `$(clippy) ${t('themes.importClipboard')}`, description: t('themes.importClipboardHint'), run: () => this.importClipboard() },
      { label: `$(cloud-download) ${t('command.browseThemes')}`, description: 'open-vsx.org', run: () => this.browse() },
    ];
    const picked = await this.workbench.pick(items, { placeHolder: t('command.importTheme') });
    await picked?.run();
  }

  async importFiles() {
    const files = await FilePicker.pick('.json,.jsonc,.vsix', { multiple: true });
    await this.workbench.importThemeFiles(files);
  }

  async importClipboard() {
    try {
      await this.workbench.installThemes([new ThemeImporter().fromText(await Clipboard.read(), t('themes.pastedName'))]);
    } catch {
      this.workbench.messages.error(t('themes.notATheme'));
    }
  }

  export() {
    const { current } = this.workbench.themes;
    const theme = new ThemeExporter(current).toVsCode();
    FilePicker.save(`${JSON.stringify(theme, null, 2)}\n`, `${current.label.replace(/[^\p{L}\p{N}._-]+/gu, '-')}-color-theme.json`);
  }

  browse() {
    this.workbench.sideBar.showView('themes', { focus: false });
    this.workbench.sideBar.views.get('themes').open('catalog');
  }
}
