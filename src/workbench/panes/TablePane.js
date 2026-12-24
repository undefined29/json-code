import { JsonPath } from '../../json/JsonPath.js';
import { h, icon } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { Clipboard } from '../widgets/Clipboard.js';
import { FilePicker } from '../widgets/FilePicker.js';
import { VirtualList } from '../widgets/VirtualList.js';
import { Pane } from './Pane.js';
import { ROW_COLUMN, TableModel } from './TableModel.js';

const MAX_CELL = 300;
const MIN_COLUMN = 40;

export class TablePane extends Pane {
  constructor(workbench, { pane, tree, id }) {
    const path = new JsonPath(tree.path(id)).toString() || pane.title;
    super(workbench, { id: `table-${pane.id}-${path}`, title: path, description: `${pane.title} › ${path}`, icon: 'table' });
    this.origin = pane;
    this.model = new TableModel(tree, id);
  }

  static get names() {
    return { key: t('table.key'), value: t('table.value') };
  }

  get actions() {
    return [
      { icon: 'copy', title: t('table.copy'), run: () => this.copy() },
      { icon: 'desktop-download', title: t('table.saveCsv'), run: () => this.saveCsv() },
      { icon: 'go-to-file', title: t('table.showSource'), run: () => this.showSource(this.model.id) },
    ];
  }

  create() {
    this.input = h('input', { class: 'jc-input', type: 'search', placeholder: t('table.filter'), oninput: () => this.applyFilter() });
    this.counter = h('span', { class: 'jc-table-count' });
    this.head = h('div', { class: 'jc-table-head' });
    this.list = this.register(
      new VirtualList({ rowHeight: 26, className: 'jc-table', render: (index) => this.renderRow(index), onOpen: (index, { isDouble }) => !isDouble && this.showSource(this.model.rows[index]) }),
    );
    this.list.element.prepend(this.head);
    this.listen(this.list.element, 'dblclick', (event) => {
      const cell = event.target.closest('[data-node]');
      if (cell) this.showSource(Number(cell.dataset.node));
    });
    this.element.append(h('div', { class: 'jc-table-bar' }, this.input, this.counter), this.list.element);
    this.refresh();
  }

  applyFilter() {
    this.model.filter(this.input.value);
    this.refresh();
  }

  refresh() {
    this.renderHead();
    this.list.setCount(this.model.rows.length);
    const total = this.model.all.length;
    const shown = this.model.rows.length;
    this.counter.textContent = shown === total ? t('table.rows', { count: total }) : t('table.filtered', { shown, total });
  }

  get width() {
    return this.model.columns.reduce((total, column) => total + column.width, 0);
  }

  renderHead() {
    const { sorting } = this.model;
    this.list.space.style.width = `${this.width}px`;
    this.head.style.width = `${this.width}px`;
    this.head.replaceChildren(
      ...this.model.columns.map((column) => {
        const isSorted = sorting?.key === column.key;
        return h(
          'div',
          { class: ['jc-th', column.key === ROW_COLUMN && 'jc-row-key'], style: { width: `${column.width}px` }, onclick: () => this.sort(column.key) },
          h('span', { class: 'jc-th-label' }, this.model.label(column.key, TablePane.names)),
          isSorted ? icon(sorting.direction === 1 ? 'arrow-small-up' : 'arrow-small-down') : null,
          h('span', { class: 'jc-th-resize', onclick: (event) => event.stopPropagation(), onpointerdown: (event) => this.resize(event, column) }),
        );
      }),
    );
  }

  sort(key) {
    this.model.sort(key);
    this.refresh();
  }

  resize(event, column) {
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    const start = event.clientX - column.width;
    handle.setPointerCapture(event.pointerId);
    const move = ({ clientX }) => {
      column.width = Math.max(MIN_COLUMN, clientX - start);
      handle.parentElement.style.width = `${column.width}px`;
      this.head.style.width = `${this.width}px`;
      this.list.space.style.width = `${this.width}px`;
      this.list.refresh();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', () => handle.removeEventListener('pointermove', move), { once: true });
  }

  renderRow(index) {
    const row = this.model.rows[index];
    return h('div', { class: 'jc-tr', role: 'row' }, this.model.columns.map((column) => this.renderCell(row, column)));
  }

  renderCell(row, column) {
    const { tree } = this.model;
    const style = { width: `${column.width}px` };
    if (column.key === ROW_COLUMN) return h('div', { class: 'jc-td jc-row-key', style, dataset: { node: row } }, this.model.text(row, column.key));
    const id = this.model.cell(row, column.key);
    if (id < 0) return h('div', { class: 'jc-td jc-empty', style });
    if (tree.count[id] > 0) {
      const label = t(tree.type[id] === 1 ? 'hint.keys' : 'hint.items', { count: tree.count[id] });
      return h('div', { class: 'jc-td', style, dataset: { node: id } }, h('button', { class: 'jc-link-button', type: 'button', title: tree.raw(id).slice(0, 500), onclick: () => this.openNested(id) }, label));
    }
    const text = this.model.text(row, column.key);
    return h('div', { class: ['jc-td', `jc-value-${tree.type[id]}`], style, title: text.length > 30 ? text.slice(0, 1000) : null, dataset: { node: id } }, text.slice(0, MAX_CELL));
  }

  openNested(id) {
    this.workbench.editorArea.open(new TablePane(this.workbench, { pane: this.origin, tree: this.model.tree, id }));
  }

  showSource(id) {
    if (!this.workbench.editorArea.panes.includes(this.origin)) return;
    const { tree } = this.model;
    const target = this.origin.document.tree === tree ? id : this.origin.document.tree.resolve(tree.path(id));
    this.workbench.editorArea.activate(this.origin);
    this.origin.reveal(target, { focus: true });
  }

  async copy() {
    await Clipboard.write(this.model.toTsv(TablePane.names));
    this.workbench.messages.info(t('table.copied', { count: this.model.rows.length }));
  }

  saveCsv() {
    FilePicker.save(`\ufeff${this.model.toCsv(TablePane.names)}`, `${this.title.replace(/[^\p{L}\p{N}._-]+/gu, '_')}.csv`, 'text/csv');
  }

  focus() {
    this.list?.element.focus();
  }
}
