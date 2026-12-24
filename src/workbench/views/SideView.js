import { Disposable } from '../../shared/Disposables.js';
import { h } from '../../shared/dom.js';

export class SideView extends Disposable {
  constructor(workbench, { id, title, icon, command }) {
    super();
    this.workbench = workbench;
    this.id = id;
    this.title = title;
    this.icon = icon;
    this.command = command;
    this.isShown = false;
    this.element = h('div', { class: ['jc-view', `jc-view-${id}`] });
  }

  get actions() {
    return [];
  }

  onShow() {
    this.isShown = true;
  }

  onHide() {
    this.isShown = false;
  }

  focus() {}
}
