import { Disposable } from '../../shared/Disposables.js';
import { h } from '../../shared/dom.js';

export class Popover extends Disposable {
  constructor(container, { className = '' } = {}) {
    super();
    this.container = container;
    this.element = h('div', { class: ['jc-popover', className], tabIndex: -1 });
    this.onHide = null;
  }

  show(anchor, content, { onHide } = {}) {
    this.hide();
    this.onHide = onHide;
    this.element.replaceChildren(content);
    this.container.append(this.element);
    this.place(anchor);
    const isOutside = (event) => !this.element.contains(event.target) && !anchor.contains(event.target);
    this.listen(document, 'mousedown', (event) => isOutside(event) && this.hide(), true);
    this.listen(this.element, 'keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.hide();
    });
    this.listen(window, 'blur', () => this.hide());
  }

  place(anchor) {
    const target = anchor.getBoundingClientRect();
    const bounds = this.container.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = this.element;
    const left = Math.min(target.left - bounds.left, bounds.width - offsetWidth - 8);
    const isBelow = target.bottom + offsetHeight + 8 < bounds.bottom;
    this.element.style.left = `${Math.max(8, left)}px`;
    this.element.style.top = `${isBelow ? target.bottom - bounds.top + 2 : Math.max(8, target.top - bounds.top - offsetHeight - 2)}px`;
  }

  get isOpen() {
    return this.element.isConnected;
  }

  hide() {
    if (!this.isOpen) return;
    this.element.remove();
    this.disposables.clear();
    this.onHide?.();
    this.onHide = null;
  }

  dispose() {
    this.hide();
    super.dispose();
  }
}
