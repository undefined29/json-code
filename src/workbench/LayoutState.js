import { debounce } from '../shared/dom.js';
import { StoreKey } from '../shared/Store.js';

const DEFAULTS = { sideBarVisible: true, sideBarWidth: 300, activeView: 'structure' };

export class LayoutState {
  constructor(store, saved) {
    this.values = { ...DEFAULTS, ...saved };
    this.isTemporary = false;
    this.save = debounce(() => store.write(StoreKey.Layout, this.values), 300);
  }

  get(key) {
    return this.values[key];
  }

  set(changes) {
    if (Object.entries(changes).every(([key, value]) => this.values[key] === value)) return;
    this.values = { ...this.values, ...changes };
    if (!this.isTemporary) this.save();
  }
}
