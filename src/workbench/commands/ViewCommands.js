import { t } from '../../shared/I18n.js';
import { CommandGroup } from './CommandGroup.js';
import { QUICK } from './JsonCommands.js';

export class ViewCommands extends CommandGroup {
  get commands() {
    const { workbench } = this;
    const { settings, sideBar, editorArea } = workbench;
    const define = (id, key, run, keys = []) => ({ id, title: t(`command.${key}`), category: this.categories.view, run, keys });
    const flip = (key, on = true, off = false) => settings.set(key, settings.get(key) === on ? off : on);
    return [
      { id: 'workbench.action.showCommands', title: t('command.palette'), keys: ['f1', 'ctrl+shift+p'], isListed: false, run: () => workbench.showPalette() },
      { id: 'workbench.action.quickOpen', title: t('search.anything'), category: this.categories.view, keys: ['ctrl+p'], run: () => workbench.showSearch() },
      define('workbench.action.navigateBack', 'goBack', () => workbench.travel(-1)),
      define('workbench.action.navigateForward', 'goForward', () => workbench.travel(1)),
      define('workbench.action.toggleSidebarVisibility', 'toggleSideBar', () => sideBar.toggle(), [{ key: 't', when: QUICK }, 'ctrl+b']),
      define('workbench.view.explorer', 'showStructure', () => sideBar.showView('structure'), ['ctrl+shift+e']),
      define('workbench.view.search', 'showSearch', () => sideBar.showView('search'), ['ctrl+shift+f']),
      define('workbench.view.themes', 'showThemes', () => sideBar.showView('themes')),
      define('editor.action.toggleWordWrap', 'toggleWrap', () => this.toggleWrap(), ['alt+z']),
      define('editor.action.toggleMinimap', 'toggleMinimap', () => flip('editor.minimap.enabled')),
      define('editor.action.toggleRenderWhitespace', 'toggleWhitespace', () => flip('editor.renderWhitespace', 'all', 'selection')),
      define('breadcrumbs.toggle', 'toggleBreadcrumbs', () => flip('breadcrumbs.enabled')),
      define('workbench.action.toggleStatusbarVisibility', 'toggleStatusBar', () => flip('workbench.statusBar.visible')),
      define('workbench.action.toggleActivityBarVisibility', 'toggleActivityBar', () => flip('workbench.activityBar.location', 'default', 'hidden')),
      define('workbench.action.toggleSidebarPosition', 'toggleSideBarPosition', () => flip('workbench.sideBar.location', 'left', 'right')),
      define('workbench.action.toggleZenMode', 'toggleZen', () => workbench.toggleZen(), ['ctrl+k z']),
      define('workbench.action.toggleActivityBarSize', 'toggleSmallIcons', () => flip('workbench.activityBar.compact')),
      define('workbench.action.toggleDensity', 'toggleDensity', () => flip('window.density.layout', 'default', 'compact')),
      define('jsonCode.toggleTitleBar', 'toggleTitleBar', () => flip('window.customTitleBarVisibility', 'auto', 'never')),
      define('jsonCode.toggleHints', 'toggleHints', () => this.toggleHints()),
      define('jsonCode.toggleRainbow', 'toggleRainbow', () => flip('jsonCode.indentRainbow')),
      define('jsonCode.toggleKeyColors', 'toggleKeyColors', () => flip('jsonCode.keysByBracketColor')),
      define('workbench.action.closeActiveEditor', 'closeTab', () => editorArea.close(), ['ctrl+k w']),
      define('workbench.action.nextEditor', 'nextTab', () => editorArea.step(1), ['alt+pagedown']),
      define('workbench.action.previousEditor', 'previousTab', () => editorArea.step(-1), ['alt+pageup']),
      {
        id: 'workbench.action.toggleLightDarkThemes',
        title: t('command.toggleLightDark'),
        category: this.categories.theme,
        keys: [{ key: 'd', when: QUICK }],
        run: () => this.toggleLightDark(),
      },
    ];
  }

  async toggleWrap() {
    const pane = this.workbench.activeDocumentPane;
    if (!pane) return;
    await this.workbench.settings.set('editor.wordWrap', pane.isWrapped ? 'off' : 'on');
    if (pane.document.view === 'raw' && !pane.document.isFile) pane.codeEditor.updateOptions({ wordWrap: this.workbench.settings.get('editor.wordWrap') });
    this.workbench.editorArea.refreshActions();
  }

  async toggleHints() {
    const { settings } = this.workbench;
    const keys = ['jsonCode.hints.size', 'jsonCode.hints.closingKey', 'jsonCode.hints.arrayIndex'];
    const isOn = keys.some((key) => settings.get(key));
    for (const key of keys) await settings.set(key, !isOn);
  }

  async toggleLightDark() {
    const { themes, settings } = this.workbench;
    const { isDark } = themes;
    await settings.set(isDark ? 'workbench.preferredDarkColorTheme' : 'workbench.preferredLightColorTheme', themes.current.label);
    const label = settings.get(isDark ? 'workbench.preferredLightColorTheme' : 'workbench.preferredDarkColorTheme');
    if (settings.get('window.autoDetectColorScheme')) await settings.set('window.autoDetectColorScheme', false);
    await themes.choose(label);
  }
}
