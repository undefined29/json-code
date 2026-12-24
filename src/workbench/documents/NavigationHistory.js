import { Emitter } from '../../shared/Emitter.js';

const NEARBY_LINES = 10;
const LIMIT = 50;

export class NavigationHistory {
  constructor() {
    this.entries = [];
    this.index = -1;
    this.isTravelling = false;
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
  }

  get current() {
    return this.entries[this.index];
  }

  canGo(direction) {
    return this.index + direction >= 0 && this.index + direction < this.entries.length;
  }

  record(pane, position = null) {
    if (this.isTravelling) return;
    const entry = { pane, position };
    if (this.current && NavigationHistory.isNearby(this.current, entry)) {
      this.entries[this.index] = entry;
      return;
    }
    this.entries = [...this.entries.slice(0, this.index + 1), entry].slice(-LIMIT);
    this.index = this.entries.length - 1;
    this.changed.fire();
  }

  static isNearby(left, right) {
    if (left.pane !== right.pane) return false;
    return !left.position || !right.position || Math.abs(left.position.lineNumber - right.position.lineNumber) < NEARBY_LINES;
  }

  forget(pane) {
    const { current } = this;
    this.entries = this.entries.filter((entry) => entry.pane !== pane);
    this.index = Math.min(Math.max(this.entries.indexOf(current), 0), this.entries.length - 1);
    this.changed.fire();
  }

  go(direction, open) {
    if (!this.canGo(direction)) return;
    this.index += direction;
    this.isTravelling = true;
    try {
      open(this.current);
    } finally {
      this.isTravelling = false;
    }
    this.changed.fire();
  }
}
