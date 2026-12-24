import { NodeType } from '../../json/NodeType.js';
import { Disposable } from '../../shared/Disposables.js';
import { Emitter } from '../../shared/Emitter.js';
import { h, highlight, icon } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { VirtualList } from './VirtualList.js';
import { nodeIcon } from './NodeIcon.js';

const PREVIEW_LENGTH = 120;
const COUNTS = 'jsonCode.hints.size';

export class StructureTree extends Disposable {
  constructor(settings, { onMenu, actions } = {}) {
    super();
    this.tree = null;
    this.rows = [];
    this.levels = [];
    this.expanded = new Set();
    this.filter = null;
    this.settings = settings;
    this.actions = actions;
    this.revealed = new Emitter();
    this.onDidReveal = this.revealed.event;
    this.list = this.register(
      new VirtualList({
        render: (index) => this.renderRow(index),
        onSelect: (index, event) => this.handleSelect(index, event),
        onOpen: (index, { isDouble }) => (isDouble ? null : this.revealed.fire({ id: this.rows[index], focus: true })),
        onMenu: onMenu && ((index, event) => onMenu(this.rows[index], event)),
      }),
    );
    this.element = this.list.element;
    this.element.classList.add('jc-tree');
    this.element.addEventListener('keydown', (event) => this.handleKey(event), true);
    this.register(settings.onDidChange((change) => change.affects(COUNTS) && this.list.refresh()));
  }

  setTree(tree, { keepExpanded = false } = {}) {
    const paths = keepExpanded && this.tree ? [...this.expanded].map((id) => this.tree.path(id)) : null;
    this.tree = tree;
    this.expanded = new Set();
    if (paths) {
      for (const path of paths) {
        const id = tree.resolve(path);
        if (id >= 0) this.expanded.add(id);
      }
    } else if (!tree.isEmpty) {
      this.expandInitially();
    }
    this.rebuild();
  }

  expandInitially() {
    const { tree } = this;
    const roots = tree.hasManyRoots ? [] : [0];
    for (const root of roots) this.expanded.add(root);
    const children = tree.childList(roots[0] ?? -1);
    if (children.length <= 12) {
      for (const child of children) if (tree.isContainer(child) && tree.count[child] <= 40) this.expanded.add(child);
    }
  }

  setFilter(matches) {
    this.filter = matches ? this.buildFilter(matches) : null;
    this.rebuild();
  }

  buildFilter(matches) {
    const filter = { visible: new Set(), parents: new Set(), toggled: new Set(), found: new Map() };
    for (const match of matches) {
      if (!filter.found.has(match.id)) filter.found.set(match.id, []);
      filter.found.get(match.id).push(match);
      filter.visible.add(match.id);
      for (let id = this.tree.parent[match.id]; id >= 0 && !filter.parents.has(id); id = this.tree.parent[id]) {
        filter.parents.add(id);
        filter.visible.add(id);
      }
    }
    return filter;
  }

  isExpanded(id) {
    if (!this.filter) return this.expanded.has(id);
    return this.filter.parents.has(id) !== this.filter.toggled.has(id);
  }

  setExpanded(id, expand) {
    const set = this.filter ? this.filter.toggled : this.expanded;
    const isPresent = this.filter ? expand !== this.filter.parents.has(id) : expand;
    if (isPresent) set.add(id);
    else set.delete(id);
  }

  rebuild() {
    const selected = this.rows[this.list.selected];
    this.rows = [];
    this.levels = [];
    if (this.tree && !this.tree.isEmpty) this.collect(-1, 0, this.rows, this.levels);
    this.list.setCount(this.rows.length);
    const index = selected === undefined ? -1 : this.rows.indexOf(selected);
    if (index >= 0) this.list.select(index, { reveal: false });
    else this.list.clearSelection();
  }

  collect(parent, level, rows, levels) {
    const stack = [{ children: this.visibleChildren(parent), position: 0, level }];
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      if (frame.position === frame.children.length) {
        stack.pop();
        continue;
      }
      const id = frame.children[frame.position++];
      rows.push(id);
      levels.push(frame.level);
      if (this.tree.count[id] > 0 && this.isExpanded(id)) stack.push({ children: this.visibleChildren(id), position: 0, level: frame.level + 1 });
    }
  }

  visibleChildren(id) {
    const children = this.tree.childList(id);
    const isFiltered = this.filter && (id < 0 || this.filter.parents.has(id));
    return isFiltered ? children.filter((child) => this.filter.visible.has(child)) : children;
  }

  toggle(id, expand = !this.isExpanded(id)) {
    if (this.tree.count[id] === 0 || expand === this.isExpanded(id)) return;
    this.setExpanded(id, expand);
    const index = this.rows.indexOf(id);
    const level = this.levels[index];
    let end = index + 1;
    while (end < this.rows.length && this.levels[end] > level) end++;
    const rows = [];
    const levels = [];
    if (expand) this.collect(id, level + 1, rows, levels);
    const { selected } = this.list;
    this.rows = this.rows.slice(0, index + 1).concat(rows, this.rows.slice(end));
    this.levels = this.levels.slice(0, index + 1).concat(levels, this.levels.slice(end));
    if (selected > index) this.list.selected = selected < end ? index : selected + rows.length - (end - index - 1);
    this.list.setCount(this.rows.length);
  }

  expandAll(limit = 20000) {
    const { tree } = this;
    if (!tree) return;
    for (let id = 0; id < tree.size && this.expanded.size < limit; id++) if (tree.count[id] > 0) this.expanded.add(id);
    this.rebuild();
  }

  collapseAll() {
    this.expanded.clear();
    if (this.tree && !this.tree.hasManyRoots && !this.tree.isEmpty) this.expanded.add(0);
    this.rebuild();
  }

  show(id) {
    if (!this.tree || id < 0) return;
    let index = this.rows.indexOf(id);
    if (index < 0 && !this.filter) {
      for (let parent = this.tree.parent[id]; parent >= 0; parent = this.tree.parent[parent]) this.expanded.add(parent);
      this.rebuild();
      index = this.rows.indexOf(id);
    }
    if (index < 0) return;
    this.list.select(index, { reveal: false });
    this.list.reveal(index, true);
  }

  handleSelect(index, event) {
    const id = this.rows[index];
    const onTwistie = event?.target?.closest?.('.jc-twistie');
    if (event?.type === 'click' && this.tree.count[id] > 0 && (onTwistie || this.isExpanded(id) === false)) this.toggle(id);
    if (!onTwistie) this.revealed.fire({ id, focus: false });
  }

  handleKey(event) {
    if (event.target !== this.element || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== ' ')) return;
    const id = this.rows[this.list.selected];
    if (id === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === ' ') this.toggle(id);
    else if (event.key === 'ArrowRight') this.stepInto(id);
    else this.stepOut(id);
  }

  stepInto(id) {
    if (this.tree.count[id] === 0) return;
    if (this.isExpanded(id)) this.list.select(this.list.selected + 1, { open: true });
    else this.toggle(id, true);
  }

  stepOut(id) {
    if (this.tree.count[id] > 0 && this.isExpanded(id)) return this.toggle(id, false);
    const parent = this.rows.indexOf(this.tree.parent[id]);
    if (parent >= 0) this.list.select(parent, { open: true });
  }

  renderRow(index) {
    const { tree } = this;
    const id = this.rows[index];
    const isOpen = tree.count[id] > 0 && this.isExpanded(id);
    const twistie = tree.count[id] > 0 ? icon(isOpen ? 'chevron-down' : 'chevron-right', 'jc-twistie') : h('span', { class: 'jc-twistie' });
    const guides = Array.from({ length: this.levels[index] }, () => h('span', { class: 'jc-guide' }));
    return h(
      'div',
      { role: 'treeitem', 'aria-level': this.levels[index] + 1, 'aria-expanded': tree.count[id] > 0 ? String(isOpen) : null },
      guides,
      twistie,
      nodeIcon(tree.type[id]),
      h('span', { class: ['jc-label', !tree.hasKey(id) && 'jc-index'] }, this.nameOf(id)),
      h('span', { class: ['jc-value', `jc-value-${tree.type[id]}`] }, this.previewOf(id)),
      this.actions ? h('span', { class: 'jc-row-actions' }, this.actions(id)) : null,
    );
  }

  nameOf(id) {
    const { tree, filter } = this;
    if (!tree.hasKey(id)) return tree.parent[id] < 0 && !tree.hasManyRoots ? t('hover.root') : `[${tree.index[id]}]`;
    const key = tree.key(id);
    return highlight(key || '""', key ? StructureTree.rangesIn(filter?.found.get(id), tree.keyStart[id] + 1, key.length, true) : []);
  }

  previewOf(id) {
    const { tree, filter } = this;
    const count = tree.count[id];
    if (count > 0) return this.settings.get(COUNTS) ? t(tree.type[id] === NodeType.Object ? 'hint.keys' : 'hint.items', { count }) : '';
    const preview = tree.preview(id, PREVIEW_LENGTH);
    return highlight(preview, StructureTree.rangesIn(filter?.found.get(id), tree.start[id], preview.length, false));
  }

  static rangesIn(matches, offset, length, inKey) {
    return (matches ?? [])
      .filter((match) => match.inKey === inKey)
      .map((match) => [Math.max(0, match.start - offset), Math.min(length, match.end - offset)])
      .filter(([start, end]) => start < end);
  }
}
