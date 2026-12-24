import { Disposable } from '../../shared/Disposables.js';
import { h, keepFocus } from '../../shared/dom.js';

export class Sash extends Disposable {
  constructor(root, { hasGrip = false, onStart, onReset }) {
    super();
    this.root = root;
    this.onStart = onStart;
    this.element = h('div', { class: 'jc-sash', role: 'separator', 'aria-orientation': 'vertical', onmousedown: keepFocus }, h('div', { class: 'jc-sash-line' }), hasGrip ? h('div', { class: 'jc-sash-grip' }) : null);
    this.listen(this.element, 'pointerdown', (event) => this.start(event));
    if (onReset) this.listen(this.element, 'dblclick', onReset);
  }

  start(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    const { pointerId, clientX: origin } = event;
    const move = this.onStart();
    const drag = new AbortController();
    const { signal } = drag;
    const stop = () => {
      drag.abort();
      this.element.classList.remove('active');
      this.root.classList.remove('resizing');
    };
    this.element.setPointerCapture(pointerId);
    this.element.classList.add('active');
    this.root.classList.add('resizing');
    this.element.addEventListener('pointermove', ({ clientX }) => move(clientX - origin), { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) this.element.addEventListener(type, stop, { signal });
  }
}
