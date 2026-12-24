import { t } from '../../shared/I18n.js';

const PROJECT = () => chrome.runtime.getManifest().homepage_url;

export class Menus {
  constructor(workbench) {
    this.workbench = workbench;
  }

  get main() {
    return ['file', 'edit', 'selection', 'view', 'go', 'help'].map((id) => ({ id, label: t(`menu.${id}`), items: () => this[id]() }));
  }

  get commands() {
    return this.workbench.commands;
  }

  get settings() {
    return this.workbench.settings;
  }

  get document() {
    return this.workbench.activeDocumentPane?.document ?? null;
  }

  command(id, label, options = {}) {
    const { isAvailable } = this.commands.get(id);
    return { ...this.commands.menuItem(id, label && t(label)), isEnabled: isAvailable ? isAvailable() : true, ...options };
  }

  editorAction(id, label) {
    return this.command(id, label, { isEnabled: Boolean(this.document) });
  }

  toggle(id, label, isChecked) {
    return this.command(id, label, { isChecked: Boolean(isChecked) });
  }

  setting(key, label, on = true, off = false) {
    const isChecked = this.settings.get(key) === on;
    return { id: key, label: t(label), isChecked, run: () => this.settings.set(key, isChecked ? off : on) };
  }

  choices(key, options) {
    const current = this.settings.get(key);
    return options.map(([value, label]) => ({ id: `${key}.${value}`, label: t(label), isChecked: value === current, run: () => this.settings.set(key, value) }));
  }

  file() {
    const { host, editorArea } = this.workbench;
    const isClosable = Boolean(editorArea.active?.isClosable);
    return [
      ...(host.isPage
        ? [this.command('jsonCode.openInEditor'), this.command('jsonCode.openEditor')]
        : [this.command('jsonCode.newFile'), this.command('jsonCode.openFile', 'menu.openFile'), this.command('jsonCode.openClipboard'), this.command('jsonCode.openUrl', 'menu.openUrl')]),
      null,
      this.command('jsonCode.save'),
      this.command('jsonCode.saveAs'),
      null,
      { label: t('settings.title'), items: this.preferences() },
      host.isPage && this.command('jsonCode.disableSite'),
      null,
      this.command('workbench.action.closeActiveEditor', undefined, { isEnabled: isClosable }),
    ];
  }

  edit() {
    const isEditing = Boolean(this.document && !this.document.isReadOnly);
    const change = (id, label) => this.command(id, label, { isEnabled: isEditing });
    return [
      this.toggle('jsonCode.toggleEdit', 'menu.allowEditing', isEditing),
      null,
      change('undo', 'menu.undo'),
      change('redo', 'menu.redo'),
      null,
      this.editorAction('actions.find', 'menu.find'),
      change('editor.action.startFindReplaceAction', 'menu.replace'),
      null,
      this.command('jsonCode.format'),
      this.command('jsonCode.minify'),
      this.command('jsonCode.sortKeys'),
      this.command('jsonCode.repair'),
      null,
      { label: t('menu.copy'), items: ['copyPath', 'copyPathAs', 'copyKey', 'copyValue', 'copyMinified', 'copyAll'].map((name) => this.command(`jsonCode.${name}`)) },
      { label: t('menu.compare'), items: this.compare() },
    ];
  }

  compare() {
    return [
      this.command('jsonCode.compareWithClipboard'),
      this.command('jsonCode.compareWithFile'),
      this.command('jsonCode.compareWithFresh'),
      this.command('jsonCode.compareWithOriginal'),
    ];
  }

  selection() {
    const isEditing = Boolean(this.document && !this.document.isReadOnly);
    const change = (id) => this.command(id, undefined, { isEnabled: isEditing });
    return [
      this.editorAction('editor.action.selectAll', 'menu.selectAll'),
      this.editorAction('editor.action.smartSelect.expand'),
      this.editorAction('editor.action.smartSelect.shrink'),
      null,
      change('editor.action.copyLinesUpAction'),
      change('editor.action.copyLinesDownAction'),
      change('editor.action.moveLinesUpAction'),
      change('editor.action.moveLinesDownAction'),
      null,
      this.editorAction('editor.action.insertCursorAbove'),
      this.editorAction('editor.action.insertCursorBelow'),
      this.editorAction('editor.action.addSelectionToNextFindMatch'),
      this.editorAction('editor.action.selectHighlights'),
    ];
  }

  view() {
    const isRaw = this.document?.view === 'raw';
    const hasHints = ['size', 'closingKey', 'arrayIndex'].some((name) => this.settings.get(`jsonCode.hints.${name}`));
    return [
      this.command('workbench.action.showCommands', 'menu.palette'),
      null,
      { label: t('menu.appearance'), items: this.appearance() },
      null,
      this.command('workbench.view.explorer', 'view.structure'),
      this.command('workbench.view.search', 'view.search'),
      this.command('workbench.view.themes', 'view.themes'),
      this.command('jsonCode.openAsTable'),
      null,
      this.toggle('jsonCode.showFormatted', 'menu.formatted', this.document && !isRaw),
      this.toggle('jsonCode.showRaw', 'menu.raw', isRaw),
      null,
      this.toggle('editor.action.toggleWordWrap', 'menu.wrap', this.workbench.activeDocumentPane?.isWrapped),
      this.toggle('editor.action.toggleMinimap', 'menu.minimap', this.settings.get('editor.minimap.enabled')),
      this.toggle('editor.action.toggleRenderWhitespace', 'menu.whitespace', this.settings.get('editor.renderWhitespace') === 'all'),
      this.toggle('jsonCode.toggleHints', 'menu.hints', hasHints),
      this.toggle('jsonCode.toggleKeyColors', 'menu.keyColors', this.settings.get('jsonCode.keysByBracketColor')),
      this.toggle('jsonCode.toggleRainbow', 'menu.rainbow', this.settings.get('jsonCode.indentRainbow')),
      null,
      this.command('jsonCode.collapseAll'),
      this.command('jsonCode.expandAll'),
    ];
  }

  go() {
    const { history } = this.workbench;
    return [
      this.command('workbench.action.navigateBack', undefined, { isEnabled: history.canGo(-1) }),
      this.command('workbench.action.navigateForward', undefined, { isEnabled: history.canGo(1) }),
      null,
      this.editorAction('editor.action.quickOutline', 'menu.goToKey'),
      this.command('jsonCode.goToPath'),
      this.editorAction('editor.action.gotoLine', 'menu.goToLine'),
      this.editorAction('editor.action.jumpToBracket', 'menu.goToBracket'),
      null,
      this.editorAction('editor.action.marker.nextInFiles', 'menu.nextProblem'),
      this.editorAction('editor.action.marker.prevInFiles', 'menu.previousProblem'),
      null,
      this.command('workbench.action.nextEditor'),
      this.command('workbench.action.previousEditor'),
    ];
  }

  help() {
    const { version } = chrome.runtime.getManifest();
    return [
      this.command('workbench.action.showCommands', 'menu.allCommands'),
      this.command('workbench.action.openGlobalKeybindings', 'keys.title'),
      null,
      this.update(),
      { label: t('menu.project'), run: () => window.open(PROJECT(), '_blank', 'noopener') },
      null,
      { label: t('menu.version', { version }), isEnabled: false, run: () => {} },
    ];
  }

  appearance() {
    return [
      this.command('workbench.action.toggleZenMode'),
      null,
      this.setting('window.customTitleBarVisibility', 'menu.titleBar', 'auto', 'never'),
      this.toggle('workbench.action.toggleActivityBarVisibility', 'menu.activityBar', this.settings.get('workbench.activityBar.location') !== 'hidden'),
      this.toggle('workbench.action.toggleSidebarVisibility', 'menu.sideBar', this.workbench.sideBar.isVisible),
      this.toggle('workbench.action.toggleStatusbarVisibility', 'menu.statusBar', this.settings.get('workbench.statusBar.visible')),
      this.toggle('breadcrumbs.toggle', 'menu.breadcrumbs', this.settings.get('breadcrumbs.enabled')),
      this.setting('workbench.editor.showTabs', 'menu.tabs', 'multiple', 'none'),
      null,
      this.setting('workbench.sideBar.location', 'menu.sideRight', 'right', 'left'),
      this.setting('workbench.activityBar.compact', 'menu.smallIcons'),
      { label: t('menu.density'), items: this.density() },
    ];
  }

  density() {
    return this.choices('window.density.layout', [
      ['default', 'menu.density.default'],
      ['compact', 'menu.density.compact'],
    ]);
  }

  themes() {
    return [
      this.command('workbench.action.selectTheme'),
      this.command('workbench.action.toggleLightDarkThemes'),
      null,
      this.command('jsonCode.createTheme'),
      this.command('jsonCode.importTheme'),
      this.command('jsonCode.browseThemes'),
      this.command('jsonCode.exportTheme'),
    ];
  }

  preferences() {
    return [
      this.command('workbench.action.openSettings', 'settings.title'),
      this.command('workbench.action.openSettingsJson'),
      this.command('workbench.action.openGlobalKeybindings', 'keys.title'),
      { label: t('menu.themes'), items: this.themes() },
      null,
      this.command('jsonCode.exportSettings'),
      this.command('jsonCode.importSettings'),
    ];
  }

  manage() {
    return [
      this.command('workbench.action.showCommands', 'menu.palette'),
      null,
      this.command('workbench.action.openSettings', 'settings.title'),
      this.command('workbench.action.openGlobalKeybindings', 'keys.title'),
      { label: t('menu.themes'), items: this.themes() },
      { label: t('menu.density'), items: this.density() },
      null,
      this.command('jsonCode.exportSettings'),
      this.command('jsonCode.importSettings'),
      this.workbench.host.isPage && this.command('jsonCode.disableSite'),
      null,
      this.update(),
    ];
  }

  update() {
    const { updates } = this.workbench;
    return { ...this.command('update.checkForUpdate'), label: updates?.label ?? t('command.checkForUpdate') };
  }
}
