import { Disposable } from '../../shared/Disposables.js';
import { Emitter } from '../../shared/Emitter.js';
import { h, icon } from '../../shared/dom.js';
import { fileIcon } from '../widgets/Images.js';

export class Pane extends Disposable {
  constructor(workbench, { id, title, description, icon: iconName = 'json', isClosable = true }) {
    super();
    this.workbench = workbench;
    this.id = id;
    this.title = title;
    this.description = description;
    this.iconName = iconName;
    this.isClosable = isClosable;
    this.isCreated = false;
    this.element = h('div', { class: 'jc-pane', hidden: true });
    this.changed = new Emitter();
    this.onDidChange = this.changed.event;
  }

  get settings() {
    return this.workbench.settings;
  }

  get actions() {
    return [];
  }

  get isDirty() {
    return false;
  }

  get badge() {
    return '';
  }

  get codeEditor() {
    return null;
  }

  get document() {
    return null;
  }

  create() {}

  show() {
    this.element.hidden = false;
    if (!this.isCreated) {
      this.isCreated = true;
      this.create();
    }
  }

  hide() {
    this.element.hidden = true;
  }

  focus() {
    this.element.focus();
  }

  async canClose() {
    return true;
  }

  renderIcon() {
    return this.iconName === 'json' ? fileIcon() : icon(this.iconName);
  }
}
