import { h, icon } from '../../shared/dom.js';
import { fileIcon } from '../widgets/Images.js';
import { nodeIcon } from '../widgets/NodeIcon.js';
import { Popover } from '../widgets/Popover.js';
import { StructureTree } from '../widgets/StructureTree.js';
import { Part } from './Part.js';

export class Breadcrumbs extends Part {
  constructor(workbench) {
    super(workbench, h('nav', { class: 'jc-breadcrumbs' }));
    this.popover = this.register(new Popover(workbench.root, { className: 'jc-crumb-popover' }));
    this.onSetting('breadcrumbs.enabled', () => this.refreshVisibility());
    this.register(workbench.cursor.onDidChange(() => this.update()));
  }

  refreshVisibility() {
    this.element.hidden = !this.settings.get('breadcrumbs.enabled') || !this.workbench.activeDocumentPane;
  }

  update() {
    this.refreshVisibility();
    const { tree, id, pane } = this.workbench.cursor;
    if (!pane) return;
    const { origin } = pane.document;
    const crumbs = [h('span', { class: 'jc-crumb jc-crumb-file', title: pane.description }, fileIcon(), pane.title)];
    if (origin) crumbs.unshift(h('span', { class: 'jc-crumb jc-crumb-file' }, origin), icon('chevron-right', 'jc-crumb-separator'));
    if (tree && id >= 0) for (const node of tree.ancestors(id)) crumbs.push(icon('chevron-right', 'jc-crumb-separator'), this.renderNode(tree, node, node === id));
    this.element.replaceChildren(...crumbs);
    this.element.scrollLeft = this.element.scrollWidth;
  }

  renderNode(tree, id, isLast) {
    const isRoot = tree.parent[id] < 0 && !tree.hasManyRoots;
    const label = tree.hasKey(id) ? tree.key(id) : isRoot ? '' : `[${tree.index[id]}]`;
    return h(
      'button',
      { class: ['jc-crumb', isLast && 'last'], type: 'button', onclick: (event) => this.showSiblings(event.currentTarget, tree, id) },
      nodeIcon(tree.type[id]),
      label,
    );
  }

  showSiblings(anchor, tree, id) {
    const picker = new StructureTree(this.settings);
    picker.setTree(tree);
    const parent = tree.parent[id];
    picker.expanded = new Set(parent >= 0 ? tree.ancestors(parent) : [0]);
    picker.rebuild();
    picker.onDidReveal(({ id: chosen, focus }) => {
      this.workbench.activeDocumentPane?.reveal(chosen, { focus });
      if (focus) this.popover.hide();
    });
    this.popover.show(anchor, picker.element, { onHide: () => picker.dispose() });
    picker.show(id);
    picker.element.focus();
  }
}
