import { h, icon } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { Sash } from '../widgets/Sash.js';
import { Part } from './Part.js';

const SNAP_DISTANCE = 4;

export class ActivityBar extends Part {
  constructor(workbench) {
    super(workbench, h('nav', { class: 'jc-activity-bar', 'aria-label': t('part.activityBar') }));
    this.buttons = new Map();
    this.top = h('div', { class: 'jc-activity-group' });
    this.bottom = h('div', { class: 'jc-activity-group' });
    this.manage = this.button('settings-gear', t('view.manage'), () => this.showMenu());
    this.sash = this.register(new Sash(workbench.root, { onStart: () => this.beginResize() }));
    this.bottom.append(this.manage);
    this.element.append(this.top, this.bottom, this.sash.element);
    this.listen(this.element, 'contextmenu', (event) => workbench.showAppearanceMenu(event));
    this.onSetting(['workbench.activityBar.location', 'workbench.activityBar.compact'], () => {
      this.element.hidden = !this.isVisible;
      workbench.root.classList.toggle('no-rail', !this.isVisible);
      workbench.root.classList.toggle('small-icons', this.isCompact);
    });
  }

  get isVisible() {
    return this.settings.get('workbench.activityBar.location') !== 'hidden';
  }

  get isCompact() {
    return this.settings.get('workbench.activityBar.compact');
  }

  button(iconName, title, onClick) {
    return h('button', { class: 'jc-activity', type: 'button', title, 'aria-label': title, onclick: onClick }, icon(iconName));
  }

  addView(view) {
    const button = this.button(view.icon, view.title, () => this.workbench.sideBar.toggleView(view.id));
    this.buttons.set(view.id, button);
    this.top.append(button);
  }

  refreshTitles() {
    for (const [id, button] of this.buttons) {
      const view = this.workbench.sideBar.views.get(id);
      const keys = this.workbench.commands.keyLabel(view.command);
      button.title = keys ? `${view.title} (${keys})` : view.title;
    }
  }

  setActive(id) {
    for (const [key, button] of this.buttons) {
      button.classList.toggle('active', key === id);
      button.setAttribute('aria-pressed', String(key === id));
    }
  }

  setBadge(text) {
    this.manage.querySelector('.jc-activity-badge')?.remove();
    if (text) this.manage.append(h('span', { class: 'jc-activity-badge' }, text));
  }

  beginResize() {
    const wasCompact = this.isCompact;
    const direction = this.workbench.sideBar.isOnRight ? -1 : 1;
    return (offset) => this.dragBy(offset * direction, wasCompact);
  }

  dragBy(offset, wasCompact) {
    const isCompact = wasCompact ? offset < SNAP_DISTANCE : offset < -SNAP_DISTANCE;
    if (this.isVisible && isCompact !== this.isCompact) this.settings.set('workbench.activityBar.compact', isCompact);
  }

  showMenu() {
    this.workbench.showMenu(this.manage, this.workbench.menus.manage(), { isBeside: true });
  }
}
