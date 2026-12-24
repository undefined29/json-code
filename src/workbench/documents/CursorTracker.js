import { Emitter } from '../../shared/Emitter.js';
import { debounce } from '../../shared/dom.js';

export class CursorTracker {
  constructor() {
    this.pane = null;
    this.tree = null;
    this.id = -1;
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
    this.refresh = debounce(() => this.update(), 40);
  }

  follow(pane) {
    this.pane = pane;
    if (pane) this.update();
    else this.reset();
  }

  reset() {
    this.tree = null;
    this.id = -1;
    this.changed.fire(this);
  }

  update() {
    const { pane } = this;
    if (!pane?.codeEditor?.getModel()) return;
    const model = pane.codeEditor.getModel();
    this.tree = pane.document.tree;
    this.id = this.tree.isEmpty ? -1 : this.tree.locate(model.getOffsetAt(pane.codeEditor.getPosition()));
    this.changed.fire(this);
  }
}
