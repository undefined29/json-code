import { DocumentTrees } from '../../editor/language/DocumentTrees.js';
import { monaco } from '../../editor/monaco.js';
import { debounce, h } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { BlockHighlighter } from '../decorations/BlockHighlighter.js';
import { IndentRainbow } from '../decorations/IndentRainbow.js';
import { DocumentView } from '../documents/JsonDocument.js';
import { ViewStates } from '../documents/ViewStates.js';
import { CodePane } from './CodePane.js';

const FLASH_DURATION = 1200;

export class DocumentPane extends CodePane {
  constructor(workbench, document, { isClosable = true, stateKey = null } = {}) {
    super(workbench, { id: document.id, title: document.name, description: document.url ?? document.name, isClosable });
    this.source = document;
    this.stateKey = stateKey;
    this.register(document);
    this.register(document.onDidChange((reason) => this.handleDocument(reason)));
  }

  get document() {
    return this.source;
  }

  get model() {
    return this.source.model;
  }

  get isDirty() {
    return this.source.isDirty;
  }

  get badge() {
    return !this.source.isFile && this.source.view === DocumentView.Raw ? t('tab.raw') : '';
  }

  get options() {
    const { isReadOnly, view, isFile } = this.source;
    const isRaw = view === DocumentView.Raw && !isFile;
    return {
      readOnly: isReadOnly,
      readOnlyMessage: { value: t('document.readOnly', { keys: this.workbench.commands?.keyLabel('jsonCode.toggleEdit') ?? '' }) },
      domReadOnly: isReadOnly,
      renderValidationDecorations: 'on',
      ...(isRaw ? { wordWrap: 'on' } : {}),
    };
  }

  get actions() {
    const { commands } = this.workbench;
    const { isFile, view } = this.source;
    return [
      !isFile && {
        ...commands.action('jsonCode.toggleRaw'),
        icon: 'code',
        title: t(view === DocumentView.Raw ? 'command.showFormatted' : 'command.showRaw'),
        isActive: view === DocumentView.Raw,
      },
      isFile && { ...commands.action('jsonCode.format'), icon: 'wand' },
      { ...commands.action('jsonCode.collapseAll'), icon: 'collapse-all' },
      { ...commands.action('jsonCode.expandAll'), icon: 'expand-all' },
      { ...commands.action('jsonCode.openAsTable'), icon: 'table' },
      { ...commands.action('editor.action.toggleWordWrap'), icon: 'word-wrap', isActive: this.isWrapped },
      { ...commands.action('jsonCode.save'), icon: isFile ? 'save' : 'desktop-download' },
      { icon: 'ellipsis', title: t('tab.more'), run: (event) => this.showMore(event.currentTarget) },
    ];
  }

  get isWrapped() {
    return this.editor?.getOption(monaco.editor.EditorOption.wordWrap) !== 'off';
  }

  create() {
    super.create();
    this.notice = h('div', { class: 'jc-notice', hidden: true });
    this.element.prepend(this.notice);
    this.block = this.register(new BlockHighlighter(this.editor, this.workbench));
    this.rainbow = this.register(new IndentRainbow(this.editor, this.settings));
    this.flash = this.editor.createDecorationsCollection();
    this.register(this.editor.onDidChangeCursorPosition(() => this.workbench.cursor.refresh()));
    this.register(this.editor.onDidChangeCursorSelection(() => this.workbench.refreshPosition()));
    this.register(this.editor.onDidChangeModelContent(() => this.workbench.cursor.refresh()));
    if (this.stateKey) this.trackState();
    this.prepareView();
  }

  async prepareView() {
    const saved = this.stateKey && this.settings.get('jsonCode.rememberView') ? await ViewStates.read(this.stateKey) : null;
    if (saved && saved.lines === this.model.getLineCount() && saved.view === this.source.view) {
      this.editor.restoreViewState(saved.state);
      return;
    }
    const level = this.settings.get('jsonCode.foldLevel');
    if (level > 0) await this.editor.getAction(`editor.foldLevel${Math.min(level, 7)}`)?.run();
  }

  trackState() {
    const save = debounce(() => {
      if (!this.settings.get('jsonCode.rememberView')) return;
      ViewStates.write(this.stateKey, { state: this.editor.saveViewState(), lines: this.model.getLineCount(), view: this.source.view });
    }, 600);
    this.register(this.editor.onDidScrollChange(save));
    this.register(this.editor.onDidChangeCursorPosition(save));
    this.register(this.editor.onDidChangeHiddenAreas(save));
  }

  handleDocument(reason) {
    if (this.editor && reason === 'view') this.switchModel();
    if (this.editor && reason !== 'content') this.applyOptions();
    this.changed.fire();
    if (reason !== 'content') this.workbench.refreshStatus();
  }

  switchModel() {
    const previous = this.workbench.cursor;
    const path = previous.pane === this && previous.id >= 0 ? previous.tree.path(previous.id) : null;
    this.editor.setModel(this.model);
    const id = path ? this.source.tree.resolve(path) : -1;
    if (id >= 0) this.reveal(id, { focus: true, isQuiet: true });
    this.workbench.cursor.update();
    this.workbench.notifyTree();
  }

  reveal(id, { focus = false, isQuiet = false } = {}) {
    const { tree } = this.source;
    if (id < 0 || id >= tree.size) return;
    const range = DocumentTrees.keyRange(this.model, tree, id);
    this.editor.setPosition({ lineNumber: range.startLineNumber, column: range.startColumn }, 'jsonCode');
    this.editor.revealRangeInCenterIfOutsideViewport(range, monaco.editor.ScrollType.Immediate);
    if (!isQuiet) this.flashRange(range);
    if (focus) this.editor.focus();
  }

  revealOffsets(start, end, { focus = false } = {}) {
    const range = DocumentTrees.rangeOf(this.model, start, end);
    this.editor.setSelection(range, 'jsonCode');
    this.editor.revealRangeInCenterIfOutsideViewport(range, monaco.editor.ScrollType.Immediate);
    this.flashRange(range);
    if (focus) this.editor.focus();
  }

  flashRange(range) {
    clearTimeout(this.flashTimer);
    this.flash.set([{ range, options: { isWholeLine: true, className: 'jc-flash' } }]);
    this.flashTimer = setTimeout(() => this.flash.clear(), FLASH_DURATION);
  }

  showNotice(text, actions = []) {
    this.notice.replaceChildren(
      h('span', {}, text),
      ...actions.map((action) => h('button', { class: 'jc-link-button', type: 'button', onclick: action.run }, action.label)),
    );
    this.notice.hidden = false;
  }

  hideNotice() {
    this.notice.hidden = true;
  }

  showMore(anchor) {
    const { commands } = this.workbench;
    const { isFile } = this.source;
    this.workbench.showMenu(anchor, [
      commands.menuItem('jsonCode.format'),
      commands.menuItem('jsonCode.minify'),
      commands.menuItem('jsonCode.sortKeys'),
      commands.menuItem('jsonCode.repair'),
      null,
      commands.menuItem('jsonCode.compareWithClipboard'),
      commands.menuItem('jsonCode.compareWithFile'),
      this.source.url && commands.menuItem('jsonCode.compareWithFresh'),
      isFile && commands.menuItem('jsonCode.compareWithOriginal'),
      null,
      commands.menuItem('jsonCode.goToPath'),
      commands.menuItem('jsonCode.copyAll'),
      commands.menuItem('jsonCode.toggleEdit'),
      this.workbench.host.isPage && commands.menuItem('jsonCode.openInEditor'),
    ]);
  }

  async canClose() {
    return !this.source.isFile || !this.source.isDirty || window.confirm(t('document.closeUnsaved', { name: this.title }));
  }

  dispose() {
    clearTimeout(this.flashTimer);
    super.dispose();
  }
}
