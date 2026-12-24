import { JsonSearch } from '../../json/JsonSearch.js';
import { debounce, h, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { StructureTree } from '../widgets/StructureTree.js';
import { SideView } from './SideView.js';

const FILTER_LIMIT = 5000;

export class StructureView extends SideView {
  constructor(workbench) {
    super(workbench, { id: 'structure', title: t('view.structure'), icon: 'list-tree', command: 'workbench.view.explorer' });
    this.input = h('input', { class: 'jc-input', type: 'search', placeholder: t('structure.filter'), oninput: debounce(() => this.applyFilter(), 120) });
    this.empty = h('p', { class: 'jc-view-empty', hidden: true });
    this.structure = this.register(new StructureTree(workbench.settings, { onMenu: (id, event) => this.showMenu(id, event), actions: (id) => this.rowActions(id) }));
    this.element.append(h('div', { class: 'jc-view-tools' }, this.input), this.empty, this.structure.element);
    this.isOwnMove = false;
    this.isStale = true;
    this.shownTree = null;
    this.shownPane = null;
    this.register(this.structure.onDidReveal(({ id, focus }) => this.reveal(id, focus)));
    this.register(workbench.onDidChangeTree(() => this.refresh()));
    this.register(workbench.cursor.onDidChange(() => this.followCursor()));
    this.input.addEventListener('keydown', (event) => event.key === 'ArrowDown' && this.structure.element.focus());
  }

  get actions() {
    return [
      { icon: 'expand-all', title: t('structure.expandAll'), run: () => this.structure.expandAll() },
      { icon: 'collapse-all', title: t('structure.collapseAll'), run: () => this.structure.collapseAll() },
    ];
  }

  onShow() {
    super.onShow();
    if (this.isStale) this.refresh();
    else this.structure.list.paint();
    this.followCursor();
  }

  refresh() {
    if (!this.isShown) {
      this.isStale = true;
      return;
    }
    this.isStale = false;
    const pane = this.workbench.shownDocumentPane;
    const tree = pane?.document.tree ?? null;
    this.empty.hidden = Boolean(tree && !tree.isEmpty);
    this.empty.textContent = t(tree ? 'structure.empty' : 'structure.noDocument');
    this.structure.element.hidden = !this.empty.hidden;
    if (!tree || tree === this.shownTree) return;
    const keepExpanded = this.shownPane === pane;
    this.shownTree = tree;
    this.shownPane = pane;
    this.structure.setTree(tree, { keepExpanded });
    if (this.input.value) this.applyFilter();
    else this.followCursor();
  }

  applyFilter() {
    if (!this.shownTree) return;
    const { matches } = new JsonSearch(this.shownTree).find({ query: this.input.value, limit: FILTER_LIMIT });
    this.structure.setFilter(this.input.value ? matches : null);
  }

  followCursor() {
    const { cursor } = this.workbench;
    if (!this.isShown || this.isOwnMove || cursor.tree !== this.shownTree || cursor.id < 0) return;
    this.structure.show(cursor.id);
  }

  reveal(id, focus) {
    const { shownDocumentPane: pane } = this.workbench;
    if (!pane) return;
    this.isOwnMove = true;
    this.activatePane();
    pane.reveal(id, { focus });
    setTimeout(() => {
      this.isOwnMove = false;
    }, 120);
  }

  activatePane() {
    const { shownDocumentPane: pane, editorArea } = this.workbench;
    if (editorArea.active !== pane) editorArea.activate(pane, { focus: false });
  }

  prepareCommand() {
    if (!this.workbench.activeDocumentPane) this.activatePane();
  }

  rowActions(id) {
    const act = (command) => (event) => {
      event.stopPropagation();
      this.prepareCommand();
      this.workbench.commands.run(command, id);
    };
    return [
      this.shownTree.count[id] > 0 && iconButton('go-to-file', t('command.openNode'), act('jsonCode.openNode')),
      iconButton('link', t('command.copyPath'), act('jsonCode.copyPath')),
      iconButton('copy', t('command.copyValue'), act('jsonCode.copyValue')),
    ].filter(Boolean);
  }

  showMenu(id, event) {
    const { commands } = this.workbench;
    const isContainer = this.shownTree.count[id] > 0;
    this.prepareCommand();
    this.workbench.showMenu({ x: event.clientX, y: event.clientY }, [
      commands.menuItem('jsonCode.copyPath', undefined, id),
      commands.menuItem('jsonCode.copyPathAs', undefined, id),
      commands.menuItem('jsonCode.copyKey', undefined, id),
      commands.menuItem('jsonCode.copyValue', undefined, id),
      commands.menuItem('jsonCode.copyMinified', undefined, id),
      isContainer && null,
      isContainer && commands.menuItem('jsonCode.openNode', undefined, id),
      isContainer && commands.menuItem('jsonCode.openAsTable', undefined, id),
      isContainer && null,
      isContainer && commands.menuItem('jsonCode.foldNode', undefined, id),
      isContainer && commands.menuItem('jsonCode.unfoldNode', undefined, id),
    ]);
  }

  focus() {
    this.structure.element.focus();
  }
}
