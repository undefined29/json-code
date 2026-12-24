import { Emitter } from '../../shared/Emitter.js';
import { h, icon, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { Breadcrumbs } from './Breadcrumbs.js';
import { Part } from './Part.js';

export class EditorArea extends Part {
  constructor(workbench) {
    super(workbench, h('section', { class: 'jc-editor-area' }));
    this.panes = [];
    this.active = null;
    this.history = [];
    this.activated = new Emitter();
    this.onDidActivate = this.activated.event;
    this.tabs = h('div', { class: 'jc-tabs', role: 'tablist' });
    this.toolbar = h('div', { class: 'jc-tab-actions' });
    this.header = h('header', { class: 'jc-tab-bar' }, this.tabs, this.toolbar);
    this.breadcrumbs = this.register(new Breadcrumbs(workbench));
    this.body = h('div', { class: 'jc-panes' });
    this.element.append(this.header, this.breadcrumbs.element, this.body);
    this.listen(this.header, 'contextmenu', (event) => this.showTabMenu(event));
    this.listen(this.tabs, 'wheel', (event) => {
      this.tabs.scrollLeft += event.deltaY || event.deltaX;
    }, { passive: true });
    this.onSetting('workbench.editor.showTabs', () => {
      this.header.classList.toggle('no-tabs', this.settings.get('workbench.editor.showTabs') === 'none');
    });
  }

  find(id) {
    return this.panes.find((pane) => pane.id === id);
  }

  open(pane, { focus = true } = {}) {
    const existing = this.find(pane.id);
    if (existing && existing !== pane) pane.dispose();
    const target = existing ?? pane;
    if (!existing) {
      this.panes.splice(this.active ? this.panes.indexOf(this.active) + 1 : this.panes.length, 0, target);
      this.body.append(target.element);
      target.onDidChange(() => this.refresh());
    }
    this.activate(target, { focus });
    return target;
  }

  activate(pane, { focus = true } = {}) {
    if (this.active !== pane) {
      this.active?.hide();
      this.active = pane;
      this.history = [...this.history.filter((item) => item !== pane), pane];
      pane.show();
      this.refresh();
      this.activated.fire(pane);
    }
    if (focus) pane.focus();
  }

  async close(pane = this.active) {
    if (!pane || !pane.isClosable || !(await pane.canClose())) return;
    this.panes = this.panes.filter((item) => item !== pane);
    this.history = this.history.filter((item) => item !== pane);
    const wasActive = this.active === pane;
    if (wasActive) this.active = null;
    this.workbench.history.forget(pane);
    pane.hide();
    pane.element.remove();
    pane.dispose();
    const next = this.history.at(-1) ?? this.panes[0];
    if (wasActive && next) this.activate(next);
    else if (wasActive) this.workbench.host.showEmpty(this.workbench);
    this.refresh();
  }

  async closeOthers(pane) {
    for (const other of this.panes.filter((item) => item !== pane)) await this.close(other);
  }

  showTabMenu(event) {
    const pane = this.find(event.target.closest?.('.jc-tab')?.dataset.id);
    if (!pane) {
      this.workbench.showAppearanceMenu(event);
      return;
    }
    event.preventDefault();
    const { host } = this.workbench;
    const hasOthers = this.panes.some((item) => item !== pane && item.isClosable);
    this.workbench.showMenu({ x: event.clientX, y: event.clientY }, [
      { label: t('command.closeTab'), isEnabled: pane.isClosable, run: () => this.close(pane) },
      { label: t('menu.closeOthers'), isEnabled: hasOthers, run: () => this.closeOthers(pane) },
      null,
      pane.document?.url && { label: t('menu.copyAddress'), run: () => this.workbench.commands.run('jsonCode.copyAddress', pane.document.url) },
      pane.document?.url && !host.isPage && { label: t('menu.openAddress'), run: () => window.open(pane.document.url, '_blank', 'noopener') },
    ]);
  }

  step(direction) {
    const index = this.panes.indexOf(this.active);
    const next = this.panes[(index + direction + this.panes.length) % this.panes.length];
    if (next) this.activate(next);
  }

  refresh() {
    this.tabs.replaceChildren(...this.panes.map((pane) => this.renderTab(pane)));
    this.tabs.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.refreshActions();
  }

  refreshActions() {
    const actions = this.active?.actions ?? [];
    this.toolbar.replaceChildren(
      ...actions.filter(Boolean).map(({ icon: name, title, run, isActive }) => iconButton(name, title, run, isActive && 'checked')),
    );
  }

  renderTab(pane) {
    const isActive = pane === this.active;
    const close = pane.isClosable
      ? iconButton(pane.isDirty ? 'circle-filled' : 'close', t('tab.close'), (event) => {
          event.stopPropagation();
          this.close(pane);
        }, 'jc-tab-close')
      : pane.isDirty && h('span', { class: 'jc-tab-dot' }, icon('circle-filled'));
    return h(
      'div',
      {
        class: ['jc-tab', isActive && 'active', pane.isDirty && 'dirty', !pane.isClosable && 'fixed'],
        role: 'tab',
        'aria-selected': String(isActive),
        title: pane.description ?? pane.title,
        dataset: { id: pane.id },
        onmousedown: (event) => {
          event.preventDefault();
          if (event.button === 0) this.activate(pane);
        },
        onauxclick: (event) => event.button === 1 && this.close(pane),
      },
      pane.renderIcon(),
      h('span', { class: 'jc-tab-title' }, pane.title),
      pane.badge ? h('span', { class: 'jc-tab-badge' }, pane.badge) : null,
      close,
    );
  }

  focus() {
    this.active?.focus();
  }
}
