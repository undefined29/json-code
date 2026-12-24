import { h, icon, iconButton, keepFocus } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { logo } from '../widgets/Images.js';
import { MenuBar } from './MenuBar.js';
import { Part } from './Part.js';

const HEIGHT = 35;
const COMMAND_CENTER_OFFSET = 6;
const SETTINGS = ['window.customTitleBarVisibility', 'window.menuBarVisibility', 'window.commandCenter', 'workbench.layoutControl.enabled', 'workbench.sideBar.location'];

export class TitleBar extends Part {
  constructor(workbench) {
    super(workbench, h('header', { class: 'jc-title-bar' }));
    const { commands } = workbench;
    this.menuBar = this.register(new MenuBar(workbench));
    this.back = iconButton('arrow-left', t('command.goBack'), () => commands.run('workbench.action.navigateBack'));
    this.forward = iconButton('arrow-right', t('command.goForward'), () => commands.run('workbench.action.navigateForward'));
    this.search = h('button', { class: 'jc-command-center', type: 'button', title: t('search.anything'), onmousedown: keepFocus, onclick: () => workbench.showSearch() }, h('span', {}, t('view.search')));
    this.center = h('div', { class: 'jc-title-center' }, this.back, this.forward, this.search);
    this.sideToggle = iconButton('layout-sidebar-left', t('command.toggleSideBar'), () => workbench.sideBar.toggle());
    this.layout = iconButton('layout', t('menu.customizeLayout'), () => workbench.showMenu(this.layout, workbench.menus.appearance()));
    this.right = h('div', { class: 'jc-title-right' }, this.sideToggle, this.layout);
    this.element.append(h('div', { class: 'jc-title-left' }, h('div', { class: 'jc-title-logo' }, logo()), this.menuBar.element), this.center, this.right);
    this.listen(this.element, 'contextmenu', (event) => workbench.showAppearanceMenu(event));
    this.onSetting(SETTINGS, () => this.refreshLayout());
    this.register(workbench.history.onDidChange(() => this.refreshHistory()));
    this.refreshHistory();
  }

  get isVisible() {
    if (this.settings.get('window.customTitleBarVisibility') === 'never') return false;
    return this.settings.get('window.menuBarVisibility') !== 'hidden' || this.hasCommandCenter || this.settings.get('workbench.layoutControl.enabled');
  }

  get hasCommandCenter() {
    return this.settings.get('window.commandCenter');
  }

  get offset() {
    if (!this.isVisible || this.workbench.isZen) return { top: 0, quickPickTop: COMMAND_CENTER_OFFSET };
    return { top: HEIGHT, quickPickTop: this.hasCommandCenter ? COMMAND_CENTER_OFFSET : HEIGHT };
  }

  refreshLayout() {
    const { sideBar } = this.workbench;
    this.element.hidden = !this.isVisible;
    this.center.hidden = !this.hasCommandCenter;
    this.right.hidden = !this.settings.get('workbench.layoutControl.enabled');
    const side = this.settings.get('workbench.sideBar.location');
    this.sideToggle.replaceChildren(icon(`layout-sidebar-${side}${sideBar?.isVisible === false ? '-off' : ''}`));
  }

  refreshHistory() {
    this.back.disabled = !this.workbench.history.canGo(-1);
    this.forward.disabled = !this.workbench.history.canGo(1);
  }
}
