import { applyEdits, modify } from 'jsonc-parser';
import { IContextKeyService } from 'monaco-editor/platform/contextkey/common/contextkey.js';
import { IContextMenuService, IContextViewService } from 'monaco-editor/platform/contextview/browser/contextView.js';
import { IKeybindingService } from 'monaco-editor/platform/keybinding/common/keybinding.js';
import { IQuickInputService } from 'monaco-editor/platform/quickinput/common/quickInput.js';
import { EditorSettings } from '../editor/EditorSettings.js';
import { DocumentTrees } from '../editor/language/DocumentTrees.js';
import { Diagnostics } from '../editor/language/Diagnostics.js';
import { JsonLanguage, Language } from '../editor/language/JsonLanguage.js';
import { KEYBINDINGS_FILE, SETTINGS_FILE, SettingsLanguage } from '../editor/language/SettingsLanguage.js';
import { MonacoHost } from '../editor/MonacoHost.js';
import { service } from '../editor/Services.js';
import { ThemeService } from '../editor/theme/ThemeService.js';
import { WorkbenchColors } from '../editor/theme/WorkbenchColors.js';
import { Disposable } from '../shared/Disposables.js';
import { Emitter } from '../shared/Emitter.js';
import { I18n, t } from '../shared/I18n.js';
import { Keybindings } from '../shared/Keybindings.js';
import { Settings } from '../shared/Settings.js';
import { Store, StoreKey } from '../shared/Store.js';
import { h, icon } from '../shared/dom.js';
import { TokenName } from '../theme/JsonScopes.js';
import { ThemeImporter } from '../theme/ThemeImporter.js';
import { ThemeType } from '../theme/ThemeNormalizer.js';
import { CommandPalette } from './CommandPalette.js';
import { CommandCenter } from './commands/CommandCenter.js';
import { FileCommands } from './commands/FileCommands.js';
import { JsonCommands } from './commands/JsonCommands.js';
import { SettingsCommands } from './commands/SettingsCommands.js';
import { ThemeCommands } from './commands/ThemeCommands.js';
import { ViewCommands } from './commands/ViewCommands.js';
import { CursorTracker } from './documents/CursorTracker.js';
import { NavigationHistory } from './documents/NavigationHistory.js';
import { DocumentView } from './documents/JsonDocument.js';
import { DocumentPane } from './panes/DocumentPane.js';
import { ConfigPane } from './panes/ConfigPane.js';
import { ResponseInfo } from './hosts/ResponseInfo.js';
import { EditorMenu } from './EditorMenu.js';
import { JsonPathLabel } from './JsonPathLabel.js';
import { LayoutState } from './LayoutState.js';
import { MenuActions } from './menus/MenuActions.js';
import { Menus } from './menus/Menus.js';
import { ActivityBar } from './parts/ActivityBar.js';
import { EditorArea } from './parts/EditorArea.js';
import { Messages } from './parts/Messages.js';
import { SideBar } from './parts/SideBar.js';
import { StatusBar } from './parts/StatusBar.js';
import { TitleBar } from './parts/TitleBar.js';
import { SearchQuickAccess } from './SearchQuickAccess.js';
import { UpdateNotifier } from './UpdateNotifier.js';
import { SearchView } from './views/SearchView.js';
import { StructureView } from './views/StructureView.js';
import { ThemesView } from './views/ThemesView.js';

const ROOT_CLASSES = ['jc-workbench', 'monaco-workbench', 'monaco-component', 'modern-ui', 'modern-ui-frosted-glass'];
const THEME_CLASSES = { [ThemeType.Dark]: 'vs-dark', [ThemeType.Light]: 'vs', [ThemeType.HighContrastDark]: 'hc-black', [ThemeType.HighContrastLight]: 'hc-light' };

export class Workbench extends Disposable {
  static async launch(host) {
    const store = await new Store().preload();
    const settings = await new Settings(store).load();
    const keybindings = await new Keybindings(store).load();
    const saved = await store.read(StoreKey.Layout, StoreKey.Editor, StoreKey.Update);
    I18n.use(settings.get('jsonCode.language'));
    const workbench = new Workbench({ host, store, settings, keybindings, saved });
    await workbench.start();
    return workbench;
  }

  constructor({ host, store, settings, keybindings, saved }) {
    super();
    this.host = host;
    this.store = store;
    this.settings = settings;
    this.keybindings = keybindings;
    this.saved = saved;
    this.layoutState = new LayoutState(store, saved[StoreKey.Layout]);
    this.messages = new Messages();
    this.menus = new Menus(this);
    this.history = new NavigationHistory();
    this.main = h('div', { class: 'jc-main' });
    this.root = h('div', { class: ROOT_CLASSES, lang: I18n.locale }, this.main, this.messages.element);
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.treeChanged = new Emitter();
    this.onDidChangeTree = this.treeChanged.event;
  }

  async start() {
    this.host.prepare(this.root);
    WorkbenchColors.register();
    this.monacoHost = new MonacoHost({ container: this.root, messages: this.messages, store: this.store, savedStorage: this.saved[StoreKey.Editor] });
    this.settings.define(EditorSettings.definitions());
    this.editorSettings = new EditorSettings(this.settings);
    this.editorSettings.publish();
    this.themes = new ThemeService(this.store, this.settings);
    await this.themes.start();
    this.trees = new DocumentTrees();
    this.diagnostics = new Diagnostics(this.trees);
    this.cursor = new CursorTracker();
    this.commands = new CommandCenter(this);
    new JsonLanguage({ trees: this.trees, settings: this.settings }).register();
    new SettingsLanguage({ trees: this.trees, settings: this.settings, commands: this.commands, themes: this.themes }).register(Language.Settings);
    this.createParts();
    this.registerCommands();
    this.connect();
    this.sideBar.restore();
    await this.host.open(this);
    this.host.reveal();
    this.editorArea.focus();
    this.updates = this.register(new UpdateNotifier(this, this.saved[StoreKey.Update]));
  }

  createParts() {
    this.activityBar = this.register(new ActivityBar(this));
    this.sideBar = this.register(new SideBar(this));
    this.editorArea = this.register(new EditorArea(this));
    this.statusBar = this.register(new StatusBar(this));
    this.titleBar = this.register(new TitleBar(this));
    this.messages.statusBar = this.statusBar;
    this.main.append(this.activityBar.element, this.sideBar.element, this.sideBar.sash.element, this.editorArea.element);
    this.main.before(this.titleBar.element);
    this.main.after(this.statusBar.element);
    this.monacoHost.layout.offset = () => this.titleBar.offset;
    for (const View of [StructureView, SearchView, ThemesView]) this.sideBar.addView(this.register(new View(this)));
  }

  registerCommands() {
    for (const Group of [JsonCommands, ViewCommands, ThemeCommands, SettingsCommands, FileCommands]) this.commands.addGroup(new Group(this));
    CommandPalette.install(this);
    SearchQuickAccess.install(this);
    EditorMenu.install(this.commands);
    const applyKeys = () => {
      service(IKeybindingService).setUserRules(this.keybindings.rules);
      this.activityBar.refreshTitles();
      this.titleBar.menuBar.refresh();
    };
    this.keybindings.onDidChange(applyKeys);
    applyKeys();
  }

  connect() {
    this.trackContext();
    this.editorArea.onDidActivate((pane) => this.handleActivation(pane));
    this.diagnostics.onDidChange(({ model, errors, warnings }) => this.handleDiagnostics(model, { errors, warnings }));
    this.cursor.onDidChange(({ pane }) => {
      if (pane) this.history.record(pane, pane.codeEditor?.getPosition());
      this.refreshPath();
    });
    this.settings.onDidChange((change) => {
      if (change.affects('editor') || change.affects('diffEditor')) this.editorSettings.publish();
      if (change.affects('jsonCode.quickKeys')) this.quickKeys.set(this.settings.get('jsonCode.quickKeys'));
      if (change.affects('jsonCode.pathFormat')) this.refreshPath();
      if (change.affects('workbench.tree') || change.affects('window.density')) this.applyLayoutStyle();
      if (change.affects('jsonCode.language')) this.messages.toast(t('settings.languageChanged'), 'info', [{ label: t('settings.reload'), run: () => location.reload() }]);
      this.refreshStatus();
    });
    this.applyLayoutStyle();
    this.applyMotion();
    this.applyTheme();
    this.themes.onDidChange(() => this.applyTheme());
    this.listen(this.motion, 'change', () => this.applyMotion());
    this.monacoHost.layout.focusTarget = () => this.editorArea.focus();
  }

  trackContext() {
    const contexts = service(IContextKeyService);
    this.quickKeys = contexts.createKey('jsonCodeQuickKeys', this.settings.get('jsonCode.quickKeys'));
    const inputFocus = contexts.createKey('jsonCodeInputFocus', false);
    const update = () => inputFocus.set(Boolean(document.activeElement?.matches?.('input, textarea:not(.inputarea), select')));
    this.listen(document, 'focusin', update);
    this.listen(document, 'focusout', () => setTimeout(update));
  }

  applyLayoutStyle() {
    this.root.style.setProperty('--jc-tree-indent', `${this.settings.get('workbench.tree.indent')}px`);
    this.root.dataset.guides = this.settings.get('workbench.tree.renderIndentGuides');
    this.root.classList.toggle('compact', this.settings.get('window.density.layout') === 'compact');
  }

  applyMotion() {
    this.root.classList.toggle('monaco-enable-motion', !this.motion.matches);
    this.root.classList.toggle('monaco-reduce-motion', this.motion.matches);
  }

  applyTheme() {
    this.root.classList.remove(...Object.values(THEME_CLASSES));
    this.root.classList.add(THEME_CLASSES[this.themes.current.type]);
    this.root.classList.toggle('status-on-shell', this.colorOf('statusBar-background') === (this.colorOf('modernUI-shellBackground') || this.colorOf('titleBar-activeBackground')));
    this.root.style.colorScheme = this.themes.isDark ? 'dark' : 'light';
    const colors = new Map(this.themes.compiled.rules.map((rule) => [rule.token, `#${rule.foreground}`]));
    const names = { key: TokenName.key(0), string: TokenName.string, number: TokenName.number, literal: TokenName.true };
    for (const [name, token] of Object.entries(names)) this.root.style.setProperty(`--jc-token-${name}`, colors.get(token));
  }

  colorOf(name) {
    return getComputedStyle(this.root).getPropertyValue(`--vscode-${name}`).trim();
  }

  get isZen() {
    return this.root.classList.contains('zen');
  }

  get activeDocumentPane() {
    const pane = this.editorArea?.active;
    if (pane instanceof DocumentPane) return pane;
    return pane?.origin && this.editorArea.panes.includes(pane.origin) ? pane.origin : null;
  }

  get shownDocumentPane() {
    return this.activeDocumentPane ?? this.editorArea?.history.findLast((pane) => pane instanceof DocumentPane) ?? null;
  }

  handleActivation(pane) {
    this.history.record(pane, pane.codeEditor?.getPosition?.());
    this.cursor.follow(pane instanceof DocumentPane ? pane : null);
    this.editorArea.breadcrumbs.refreshVisibility();
    this.notifyTree();
    this.refreshStatus();
  }

  handleDiagnostics(model, counts) {
    const pane = this.editorArea.active;
    if (pane?.model !== model) return;
    this.statusBar.setProblems(counts);
    if (!(pane instanceof DocumentPane)) return;
    this.notifyTree();
    const isFirstCheck = !pane.isChecked;
    pane.isChecked = true;
    if (counts.errors > 0 && isFirstCheck && !pane.document.isFile) {
      pane.showNotice(t('document.hasErrors', { count: counts.errors }), [
        { label: t('document.showError'), run: () => this.commands.run('editor.action.marker.nextInFiles') },
        { label: t('command.repair'), run: () => this.commands.run('jsonCode.repair') },
      ]);
    } else if (counts.errors === 0) {
      pane.hideNotice();
    }
  }

  notifyTree() {
    this.treeChanged.fire();
  }

  refreshStatus() {
    const pane = this.editorArea.active;
    const isDocument = pane instanceof DocumentPane;
    this.refreshPosition();
    this.refreshPath();
    if (!isDocument) {
      for (const id of ['size', 'language', 'mode', 'response', 'indent', 'problems']) this.statusBar.set(id, []);
      return;
    }
    const { document } = pane;
    const { model } = document;
    this.statusBar.setProblems(Diagnostics.count(model));
    const size = ResponseInfo.formatSize(new Blob([document.source]).size);
    this.statusBar.set('size', size, t('status.size', { count: document.tree.size, size }));
    this.statusBar.set('language', [icon('json'), document.view === DocumentView.Raw && !document.isFile ? t('status.raw') : 'JSON'], this.commands.action('jsonCode.toggleRaw').title);
    this.statusBar.set('mode', [icon(document.isReadOnly ? 'lock' : 'edit'), t(document.isReadOnly ? 'status.readOnly' : 'status.editing')], this.commands.action('jsonCode.toggleEdit').title);
    const { insertSpaces, tabSize } = model.getOptions();
    this.statusBar.set('indent', insertSpaces ? t('status.spaces', { count: tabSize }) : t('status.tabs'), t('command.changeIndent'));
    const response = this.host.isPage && document.url === this.host.url ? this.host.response : null;
    this.statusBar.set('response', response?.summary ? [icon('pulse'), response.summary] : [], response?.details);
  }

  refreshPosition() {
    const editor = this.editorArea.active?.codeEditor;
    const selection = editor?.getSelection();
    if (!selection) return this.statusBar.set('position', []);
    const { positionLineNumber: line, positionColumn: column } = selection;
    const selected = selection.isEmpty() ? 0 : editor.getModel().getValueLengthInRange(selection);
    return this.statusBar.set('position', t(selected > 0 ? 'status.positionSelected' : 'status.position', { line, column, count: selected }), t('status.goToLine'));
  }

  refreshPath() {
    const { cursor } = this;
    if (!cursor.pane || cursor.id < 0) return this.statusBar.set('path', []);
    const path = String(new JsonPathLabel(cursor.tree, cursor.id, this.settings.get('jsonCode.pathFormat')));
    return this.statusBar.set('path', path || t('hover.root'), this.commands.action('jsonCode.copyPath').title);
  }

  showPalette() {
    service(IQuickInputService).quickAccess.show('>');
  }

  async pick(items, options = {}) {
    return service(IQuickInputService).pick(items, { matchOnDescription: true, ...options });
  }

  async input(options) {
    return service(IQuickInputService).input(options);
  }

  showSearch() {
    service(IQuickInputService).quickAccess.show('');
  }

  showMenu(anchor, items, { isBeside = false, onHide } = {}) {
    service(IContextMenuService).showContextMenu({
      getAnchor: () => anchor,
      getActions: () => MenuActions.from(items),
      getKeyBinding: (action) => action.keybinding,
      anchorAxisAlignment: isBeside ? 1 : 0,
      anchorAlignment: isBeside && this.sideBar.isOnRight ? 0 : Number(isBeside),
      onHide,
    });
  }

  hideMenu() {
    service(IContextViewService).hideContextView();
  }

  showAppearanceMenu(event) {
    event.preventDefault();
    this.showMenu({ x: event.clientX, y: event.clientY }, this.menus.appearance());
  }

  travel(direction) {
    this.history.go(direction, ({ pane, position }) => {
      this.editorArea.activate(pane);
      if (!position || !pane.codeEditor) return;
      pane.codeEditor.setPosition(position, 'jsonCode');
      pane.codeEditor.revealPositionInCenterIfOutsideViewport(position);
    });
  }

  async openSettingsFile(key) {
    if (key && this.settings.user[key] === undefined) {
      const formattingOptions = { insertSpaces: true, tabSize: 2, eol: '\n' };
      await this.settings.write(applyEdits(this.settings.text, modify(this.settings.text, [key], this.settings.get(key) ?? null, { formattingOptions })));
    }
    const pane = this.editorArea.open(new ConfigPane(this, { id: 'settings-file', title: SETTINGS_FILE, source: this.settings }));
    if (key) pane.revealKey(key);
  }

  openKeybindingsFile() {
    this.editorArea.open(new ConfigPane(this, { id: 'keybindings-file', title: KEYBINDINGS_FILE, source: this.keybindings }));
  }

  async importThemeFiles(files) {
    const themes = [];
    for (const file of files) {
      try {
        themes.push(...(await new ThemeImporter().fromBuffer(await file.arrayBuffer(), file.name)));
      } catch {
        this.messages.error(t('themes.fileFailed', { name: file.name }));
      }
    }
    await this.installThemes(themes);
  }

  async installThemes(themes) {
    const added = [];
    for (const theme of themes) added.push(await this.themes.add({ ...theme, source: 'import' }));
    if (added.length === 0) return;
    this.messages.info(t('themes.added', { count: added.length }));
    if (added.length === 1) {
      await this.themes.choose(added[0].label);
      return;
    }
    const initial = this.themes.current;
    const picked = await this.pick(
      added.map((theme) => ({ label: theme.label, theme })),
      { placeHolder: t('themes.pick'), onDidFocus: (item) => item?.theme && this.themes.apply(item.theme) },
    );
    if (picked) await this.themes.choose(picked.label);
    else this.themes.apply(initial);
  }

  toggleZen() {
    const isZen = this.root.classList.toggle('zen');
    if (isZen) this.messages.toast(t('view.zen', { keys: this.commands.keyLabel('workbench.action.toggleZenMode') }));
    this.editorArea.focus();
  }
}
