import { JsonFormatter } from '../../json/JsonFormatter.js';
import { JsonMinifier } from '../../json/JsonMinifier.js';
import { JsonPath, PathFormat } from '../../json/JsonPath.js';
import { FormattingProvider } from '../../editor/language/providers/FormattingProvider.js';
import { HoverProvider } from '../../editor/language/providers/HoverProvider.js';
import { t } from '../../shared/I18n.js';
import { DocumentView, JsonDocument } from '../documents/JsonDocument.js';
import { DocumentPane } from '../panes/DocumentPane.js';
import { TableModel } from '../panes/TableModel.js';
import { TablePane } from '../panes/TablePane.js';
import { Clipboard } from '../widgets/Clipboard.js';
import { CommandGroup } from './CommandGroup.js';

const QUICK = 'jsonCodeQuickKeys && !jsonCodeInputFocus && !inQuickInput && (!editorTextFocus || editorReadonly)';

export class JsonCommands extends CommandGroup {
  get commands() {
    const category = this.categories.json;
    const isReady = () => Boolean(this.document);
    const define = (id, key, run, options = {}) => ({ id: `jsonCode.${id}`, title: t(`command.${key}`), category, run, isAvailable: isReady, ...options });
    return [
      define('toggleRaw', 'toggleRaw', () => this.toggleRaw(), { keys: ['ctrl+alt+r'] }),
      define('showFormatted', 'showFormatted', () => this.document?.setView(DocumentView.Formatted), { keys: [{ key: 'p', when: QUICK }] }),
      define('showRaw', 'showRaw', () => this.document?.setView(DocumentView.Raw), { keys: [{ key: 'r', when: QUICK }] }),
      define('toggleEdit', 'toggleEdit', () => this.toggleEdit(), { keys: ['ctrl+alt+e'] }),
      define('format', 'format', () => this.document?.reformat(), { keys: [{ key: 'shift+alt+f', when: 'editorReadonly' }] }),
      define('minify', 'minify', () => this.document?.minify()),
      define('sortKeys', 'sortKeys', () => this.sortKeys()),
      define('repair', 'repair', () => this.repair()),
      define('copyPath', 'copyPath', (id) => this.copyPath(id), { keys: ['shift+alt+c'] }),
      define('copyPathAs', 'copyPathAs', (id) => this.copyPathAs(id)),
      define('copyKey', 'copyKey', (id) => this.copyKey(id)),
      define('copyValue', 'copyValue', (id) => this.copyValue(id), { keys: ['shift+alt+v'] }),
      define('copyMinified', 'copyMinified', (id) => this.copyValue(id, { isMinified: true })),
      define('copyAll', 'copyAll', () => this.copy(this.document?.text)),
      define('copyAddress', 'copyAddress', (url) => this.copy(url ?? this.document?.url), { isAvailable: () => Boolean(this.document?.url) }),
      define('goToPath', 'goToPath', () => this.goToPath(), { keys: ['ctrl+alt+g'] }),
      define('openAsTable', 'openAsTable', (id) => this.openAsTable(id), { keys: ['ctrl+alt+t'] }),
      define('openNode', 'openNode', (id) => this.openNode(id)),
      define('openEmbedded', 'openEmbedded', (id) => this.openEmbedded(id)),
      define('collapseAll', 'collapseAll', () => this.collapseAll(), { keys: [{ key: '[', when: QUICK }] }),
      define('expandAll', 'expandAll', () => this.pane?.codeEditor.getAction('editor.unfoldAll')?.run(), { keys: [{ key: ']', when: QUICK }] }),
      define('foldSiblings', 'foldSiblings', (id) => this.foldSiblings(id)),
      define('foldNode', 'foldNode', (id) => this.foldNode(id, true), { isListed: false }),
      define('unfoldNode', 'unfoldNode', (id) => this.foldNode(id, false), { isListed: false }),
      define('changeIndent', 'changeIndent', () => this.changeIndent()),
    ];
  }

  toggleRaw() {
    this.document?.setView(this.document.view === DocumentView.Raw ? DocumentView.Formatted : DocumentView.Raw);
  }

  toggleEdit() {
    const { document } = this;
    if (!document) return;
    document.setReadOnly(!document.isReadOnly);
    this.workbench.messages.info(t(document.isReadOnly ? 'document.locked' : 'document.unlocked'));
    this.pane.focus();
  }

  async collapseAll() {
    const { document, pane } = this;
    if (!document) return;
    await pane.codeEditor.getAction('editor.foldAll')?.run();
    const { tree } = document;
    if (!tree.isEmpty && !tree.hasManyRoots) await pane.codeEditor.getAction('editor.unfold')?.run({ levels: 1, selectionLines: [this.linesOf(0)] });
  }

  sortKeys() {
    const { document } = this;
    if (!document) return;
    if (document.tree.hasComments) this.workbench.messages.toast(t('document.commentsLost'), 'warning');
    document.sortKeys();
  }

  repair() {
    const { document } = this;
    if (!document) return;
    if (document.tree.errors.length === 0) {
      this.workbench.messages.info(t('document.noErrors'));
      return;
    }
    document.repair();
  }

  async copy(text, message = t('copy.done')) {
    if (text === undefined || text === null) return;
    await Clipboard.write(text);
    this.workbench.messages.info(message);
  }

  pathOf(id, format = this.workbench.settings.get('jsonCode.pathFormat')) {
    return new JsonPath(this.document.tree.path(id)).toString(format);
  }

  async copyPath(node) {
    const id = this.node(node);
    if (!this.document || id < 0) return;
    const path = this.pathOf(id);
    await this.copy(path, t('copy.path', { path }));
  }

  async copyPathAs(node) {
    const id = this.node(node);
    if (!this.document || id < 0) return;
    const items = Object.values(PathFormat).map((format) => ({ label: this.pathOf(id, format) || t('hover.root'), description: t(`setting.jsonCode.pathFormat.${format}`), format }));
    const picked = await this.workbench.pick(items, { placeHolder: t('command.copyPathAs') });
    if (picked) await this.copy(picked.label, t('copy.path', { path: picked.label }));
  }

  async copyKey(node) {
    const id = this.node(node);
    if (!this.document || id < 0) return;
    const { tree } = this.document;
    await this.copy(tree.hasKey(id) ? tree.key(id) : String(tree.index[id]));
  }

  async copyValue(node, { isMinified = false } = {}) {
    const id = this.node(node);
    if (!this.document || id < 0) return;
    const { tree } = this.document;
    if (!tree.isContainer(id)) return this.copy(String(typeof tree.value(id) === 'string' ? tree.value(id) : tree.raw(id)));
    const text = tree.raw(id);
    return this.copy(isMinified ? new JsonMinifier().minify(text) : new JsonFormatter({ ...FormattingProvider.options(this.workbench.settings), decodeEscapes: false }).format(text));
  }

  async goToPath() {
    if (!this.document) return;
    const { tree } = this.document;
    const find = (text) => {
      const path = JsonPath.parse(text);
      return path ? tree.resolve(path.segments) : -1;
    };
    const value = await this.workbench.input({
      prompt: t('path.prompt'),
      placeHolder: t('path.placeholder'),
      value: this.pathOf(this.node()),
      validateInput: async (text) => (find(text) < 0 ? t('path.notFound') : undefined),
    });
    if (value !== undefined) this.pane.reveal(find(value), { focus: true });
  }

  openAsTable(node) {
    const { document, pane } = this;
    if (!document) return;
    const { tree } = document;
    let id = this.node(node);
    while (id >= 0 && !tree.isContainer(id)) id = tree.parent[id];
    if (typeof node !== 'number') id = this.bestTable(tree, id);
    if (!TableModel.isSuitable(tree, id)) {
      this.workbench.messages.info(t('table.notSuitable'));
      return;
    }
    this.workbench.editorArea.open(new TablePane(this.workbench, { pane, tree, id }));
  }

  bestTable(tree, id) {
    const isRecords = (node) => {
      const children = tree.childList(node).slice(0, 50);
      return children.length > 1 && children.every((child) => tree.type[child] === 1);
    };
    for (let node = id; node >= 0; node = tree.parent[node]) if (isRecords(node)) return node;
    if (id > 0) return id;
    const largest = tree.childList(0).filter((child) => tree.isContainer(child)).sort((left, right) => tree.count[right] - tree.count[left])[0];
    return largest !== undefined && tree.count[largest] > tree.count[0] ? largest : Math.max(id, 0);
  }

  openNode(node) {
    const { document, pane } = this;
    if (!document) return;
    const { tree } = document;
    let id = this.node(node);
    while (id > 0 && !tree.isContainer(id)) id = tree.parent[id];
    if (id < 0) return;
    this.openText(tree.raw(id), this.pathOf(id, PathFormat.JavaScript) || pane.title);
  }

  openEmbedded(node) {
    if (!this.document) return;
    const id = this.node(node);
    const value = this.document.tree.value(id);
    if (typeof value !== 'string' || !HoverProvider.isJson(value)) {
      this.workbench.messages.info(t('document.noEmbedded'));
      return;
    }
    this.openText(value, this.pathOf(id, PathFormat.JavaScript));
  }

  openText(text, name) {
    const document = new JsonDocument(this.workbench, { name, text, origin: this.pane.title, view: DocumentView.Formatted });
    this.workbench.editorArea.open(new DocumentPane(this.workbench, document));
  }

  linesOf(id) {
    const { tree } = this.document;
    const lines = this.workbench.trees.lines(this.document.model);
    return lines.lineAt(tree.start[id]) - 1;
  }

  async foldNode(id, isFolded) {
    const editor = this.pane?.codeEditor;
    await editor?.getAction(isFolded ? 'editor.fold' : 'editor.unfoldRecursively')?.run({ selectionLines: [this.linesOf(id)] });
    this.pane?.reveal(id);
  }

  async foldSiblings(node) {
    if (!this.document) return;
    const { tree } = this.document;
    let id = this.node(node);
    while (id >= 0 && !tree.isContainer(id)) id = tree.parent[id];
    if (id < 0) return;
    const siblings = tree.childList(tree.parent[id]).filter((child) => tree.count[child] > 0);
    await this.pane.codeEditor.getAction('editor.fold')?.run({ selectionLines: siblings.map((child) => this.linesOf(child)) });
  }

  async changeIndent() {
    const { settings } = this.workbench;
    const items = [2, 3, 4, 8].map((size) => ({ label: t('indent.spaces', { count: size }), size }));
    const picked = await this.workbench.pick([...items, { label: t('indent.tabs'), size: 0 }], { placeHolder: t('command.changeIndent') });
    if (!picked) return;
    await settings.set('editor.insertSpaces', picked.size > 0);
    if (picked.size > 0) await settings.set('editor.tabSize', picked.size);
  }
}

export { QUICK };
