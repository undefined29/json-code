import { Disposable } from '../../shared/Disposables.js';
import { h } from '../../shared/dom.js';

const OVERSCAN = 8;
const MAX_HEIGHT = 30e6;

export class VirtualList extends Disposable {
  constructor({ rowHeight = 22, render, onSelect, onOpen, onMenu, className = '' }) {
    super();
    this.rowHeight = rowHeight;
    this.render = render;
    this.onSelect = onSelect;
    this.onOpen = onOpen;
    this.count = 0;
    this.selected = -1;
    this.rows = new Map();
    this.space = h('div', { class: 'jc-list-space' });
    this.element = h('div', { class: ['jc-list', className], tabIndex: 0, role: 'tree' }, this.space);
    this.listen(this.element, 'scroll', () => this.paint(), { passive: true });
    this.listen(this.element, 'keydown', (event) => this.handleKey(event));
    this.listen(this.element, 'mousedown', (event) => event.button === 1 && event.preventDefault());
    this.listen(this.element, 'click', (event) => this.pick(event, (index) => this.select(index, { open: true, event })));
    this.listen(this.element, 'dblclick', (event) => this.pick(event, (index) => this.onOpen?.(index, { isDouble: true })));
    if (onMenu) {
      this.listen(this.element, 'contextmenu', (event) => {
        event.preventDefault();
        this.pick(event, (index) => {
          this.select(index);
          onMenu(index, event);
        });
      });
    }
    this.observer = this.register(VirtualList.observe(this.element, () => this.paint()));
  }

  static observe(element, callback) {
    const observer = new ResizeObserver(callback);
    observer.observe(element);
    return { dispose: () => observer.disconnect() };
  }

  pick(event, action) {
    const row = event.target.closest?.('.jc-row');
    if (row && this.element.contains(row)) action(Number(row.dataset.index));
  }

  setCount(count) {
    this.count = Math.min(count, Math.floor(MAX_HEIGHT / this.rowHeight));
    if (this.selected >= this.count) this.selected = -1;
    this.space.style.height = `${this.count * this.rowHeight}px`;
    this.refresh();
  }

  refresh() {
    for (const row of this.rows.values()) row.remove();
    this.rows.clear();
    this.paint();
  }

  paint() {
    const { scrollTop, clientHeight } = this.element;
    if (clientHeight === 0) return;
    const first = Math.max(0, Math.floor(scrollTop / this.rowHeight) - OVERSCAN);
    const last = Math.min(this.count - 1, Math.ceil((scrollTop + clientHeight) / this.rowHeight) + OVERSCAN);
    for (const [index, row] of this.rows) {
      if (index < first || index > last) {
        row.remove();
        this.rows.delete(index);
      }
    }
    const fragment = document.createDocumentFragment();
    for (let index = first; index <= last; index++) {
      if (this.rows.has(index)) continue;
      const row = this.render(index);
      row.classList.add('jc-row');
      row.classList.toggle('selected', index === this.selected);
      row.dataset.index = index;
      row.style.top = `${index * this.rowHeight}px`;
      row.style.height = `${this.rowHeight}px`;
      this.rows.set(index, row);
      fragment.append(row);
    }
    this.space.append(fragment);
  }

  select(index, { open = false, reveal = true, event } = {}) {
    if (index < 0 || index >= this.count) return;
    this.rows.get(this.selected)?.classList.remove('selected');
    this.selected = index;
    this.rows.get(index)?.classList.add('selected');
    if (reveal) this.reveal(index);
    if (open) this.onSelect?.(index, event);
  }

  clearSelection() {
    this.rows.get(this.selected)?.classList.remove('selected');
    this.selected = -1;
  }

  reveal(index, isCentered = false) {
    const top = index * this.rowHeight;
    const { scrollTop, clientHeight } = this.element;
    if (top >= scrollTop && top + this.rowHeight <= scrollTop + clientHeight) return;
    if (isCentered) this.element.scrollTop = top - clientHeight / 2;
    else this.element.scrollTop = top < scrollTop ? top : top + this.rowHeight - clientHeight;
  }

  get pageSize() {
    return Math.max(1, Math.floor(this.element.clientHeight / this.rowHeight) - 1);
  }

  handleKey(event) {
    if (event.target !== this.element || event.ctrlKey || event.metaKey || event.altKey) return;
    const moves = { ArrowDown: 1, ArrowUp: -1, PageDown: this.pageSize, PageUp: -this.pageSize, Home: -this.count, End: this.count };
    if (event.key in moves) {
      const from = this.selected < 0 ? (moves[event.key] > 0 ? -1 : this.count) : this.selected;
      this.select(Math.min(this.count - 1, Math.max(0, from + moves[event.key])), { open: true, event });
    } else if (event.key === 'Enter') {
      if (this.selected >= 0) this.onOpen?.(this.selected, { isDouble: false });
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
}
