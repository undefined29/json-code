import { h, icon, keepFocus } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { Part } from './Part.js';

export class MenuBar extends Part {
  constructor(workbench) {
    super(workbench, h('nav', { class: 'jc-menu-bar', role: 'menubar', 'aria-label': t('part.menuBar') }));
    this.menus = [];
    this.opened = null;
    this.width = 0;
    this.sizes = [];
    this.onSetting('window.menuBarVisibility', () => this.refresh());
    const observer = new ResizeObserver(([entry]) => this.resize(entry.contentRect.width));
    observer.observe(this.element);
    this.register({ dispose: () => observer.disconnect() });
    this.listen(workbench.root, 'keydown', (event) => this.handleKey(event));
  }

  get mode() {
    return this.settings.get('window.menuBarVisibility');
  }

  refresh() {
    this.element.hidden = this.mode === 'hidden';
    this.titles = this.workbench.menus.main.map((menu) => this.createTitle(menu, h('span', {}, menu.label)));
    this.more = this.createTitle({ id: 'more', label: t('tab.more'), items: () => this.overflow() }, icon('menu'));
    this.element.replaceChildren(...this.titles.map(({ element }) => element), this.more.element);
    this.sizes = [];
    this.arrange();
  }

  createTitle(menu, content) {
    const element = h(
      'button',
      {
        class: 'jc-menu-title',
        type: 'button',
        role: 'menuitem',
        'aria-haspopup': 'menu',
        'aria-label': menu.label,
        onmousedown: (event) => {
          keepFocus(event);
          if (event.button === 0) this.toggle(title);
        },
        onmouseenter: () => this.opened && this.opened !== title && this.open(title),
        onkeydown: (event) => {
          if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          this.open(title);
        },
      },
      content,
    );
    const title = { menu, element };
    return title;
  }

  resize(width) {
    if (Math.abs(width - this.width) < 1) return;
    this.width = width;
    this.arrange();
  }

  measure() {
    for (const { element } of [...this.titles, this.more]) element.hidden = false;
    this.sizes = this.titles.map(({ element }) => element.offsetWidth);
    this.moreSize = this.more.element.offsetWidth;
  }

  arrange() {
    if (this.width === 0) return;
    if (this.sizes.length === 0) this.measure();
    const total = this.sizes.reduce((sum, size) => sum + size, 0);
    let count = this.titles.length;
    if (this.mode === 'compact') {
      count = 0;
    } else if (total > this.width) {
      let used = this.moreSize;
      count = this.sizes.findIndex((size) => (used += size) > this.width);
    }
    this.shown = count < 2 && count < this.titles.length ? 0 : count;
    this.titles.forEach(({ element }, index) => {
      element.hidden = index >= this.shown;
    });
    this.more.element.hidden = this.shown === this.titles.length;
    this.more.element.firstChild.className = `codicon codicon-${this.shown === 0 ? 'menu' : 'ellipsis'}`;
  }

  overflow() {
    return this.titles.slice(this.shown).map(({ menu }) => ({ label: menu.label, items: menu.items() }));
  }

  get visible() {
    return [...this.titles.slice(0, this.shown), ...(this.more.element.hidden ? [] : [this.more])];
  }

  toggle(title) {
    if (this.opened === title) this.close();
    else this.open(title);
  }

  open(title) {
    this.close();
    this.opened = title;
    title.element.classList.add('open');
    this.workbench.showMenu(title.element, title.menu.items(), { onHide: () => this.handleHide(title) });
  }

  close() {
    if (this.opened) this.workbench.hideMenu();
  }

  handleHide(title) {
    title.element.classList.remove('open');
    if (this.opened === title) this.opened = null;
  }

  handleKey(event) {
    if (!this.opened || event.defaultPrevented) return;
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const { visible } = this;
    this.open(visible[(visible.indexOf(this.opened) + direction + visible.length) % visible.length]);
  }
}
