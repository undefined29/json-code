import { h, iconButton } from '../../shared/dom.js';
import { Sash } from '../widgets/Sash.js';
import { Part } from './Part.js';

const MIN_WIDTH = 170;
const DEFAULT_WIDTH = 300;
const EDITOR_WIDTH = 220;

export class SideBar extends Part {
  constructor(workbench) {
    super(workbench, h('aside', { class: 'jc-side-bar' }));
    this.views = new Map();
    this.title = h('h2', { class: 'jc-side-title' });
    this.toolbar = h('div', { class: 'jc-side-actions' });
    this.body = h('div', { class: 'jc-side-body' });
    this.element.append(h('header', { class: 'jc-side-header' }, this.title, this.toolbar), this.body);
    this.sash = this.register(new Sash(workbench.root, { hasGrip: true, onStart: () => this.beginResize(), onReset: () => this.reset() }));
    this.setWidth(workbench.layoutState.get('sideBarWidth'));
    this.onSetting('workbench.sideBar.location', () => workbench.root.classList.toggle('side-right', this.isOnRight));
  }

  get isOnRight() {
    return this.settings.get('workbench.sideBar.location') === 'right';
  }

  addView(view) {
    this.views.set(view.id, view);
    this.workbench.activityBar.addView(view);
  }

  get lastView() {
    const { layoutState } = this.workbench;
    return [this.activeId, layoutState.get('activeView')].find((id) => this.views.has(id)) ?? [...this.views.keys()][0];
  }

  restore() {
    if (this.workbench.layoutState.get('sideBarVisible')) this.showView(this.lastView, { focus: false });
    else this.hide({ focus: false });
  }

  get activeView() {
    return this.isVisible ? this.views.get(this.activeId) : null;
  }

  get isVisible() {
    return !this.element.hidden;
  }

  setVisible(isVisible) {
    this.element.hidden = !isVisible;
    this.sash.element.dataset.state = isVisible ? 'open' : 'closed';
    this.workbench.root.classList.toggle('no-side', !isVisible);
    this.workbench.layoutState.set({ sideBarVisible: isVisible });
    this.workbench.titleBar?.refreshLayout();
  }

  showView(id, { focus = true } = {}) {
    const view = this.views.get(id);
    const isSame = this.activeId === id && this.isVisible;
    if (!isSame) {
      this.views.get(this.activeId)?.onHide();
      this.activeId = id;
      this.setVisible(true);
      this.title.textContent = view.title;
      this.body.replaceChildren(view.element);
      this.refreshActions();
      this.workbench.activityBar.setActive(id);
      this.workbench.layoutState.set({ activeView: id });
      view.onShow();
    }
    if (focus) view.focus();
  }

  refreshActions() {
    const view = this.views.get(this.activeId);
    this.toolbar.replaceChildren(...view.actions.map(({ icon, title, run }) => iconButton(icon, title, run)));
  }

  toggleView(id) {
    if (this.isVisible && this.activeId === id) this.hide();
    else this.showView(id);
  }

  toggle() {
    if (this.isVisible) this.hide();
    else this.showView(this.lastView);
  }

  hide({ focus = true } = {}) {
    this.views.get(this.activeId)?.onHide();
    this.setVisible(false);
    this.workbench.activityBar.setActive(null);
    if (focus) this.workbench.editorArea?.focus();
  }

  setWidth(width) {
    const free = this.workbench.main.clientWidth || window.innerWidth;
    this.width = Math.round(Math.max(MIN_WIDTH, Math.min(width, free - EDITOR_WIDTH)));
    this.element.style.width = `${this.width}px`;
    this.workbench.layoutState.set({ sideBarWidth: this.width });
  }

  reset() {
    if (!this.isVisible) this.showView(this.lastView, { focus: false });
    this.setWidth(DEFAULT_WIDTH);
  }

  beginResize() {
    const { activityBar } = this.workbench;
    const start = this.isVisible ? this.element.offsetWidth : 0;
    const wasCompact = activityBar.isCompact;
    const direction = this.isOnRight ? -1 : 1;
    return (offset) => {
      const width = start + offset * direction;
      if (width >= MIN_WIDTH / 2) {
        if (!this.isVisible) this.showView(this.lastView, { focus: false });
        this.setWidth(width);
        return;
      }
      if (this.isVisible) this.hide({ focus: false });
      if (start === 0) activityBar.dragBy(width, wasCompact);
    };
  }
}
