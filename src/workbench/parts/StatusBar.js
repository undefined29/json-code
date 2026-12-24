import { h, icon, keepFocus } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { Part } from './Part.js';

export class StatusBar extends Part {
  constructor(workbench) {
    super(workbench, h('footer', { class: 'jc-status-bar' }));
    this.items = new Map();
    this.left = h('div', { class: 'jc-status-group' });
    this.right = h('div', { class: 'jc-status-group' });
    this.element.append(this.left, this.right);
    this.message = null;
    this.listen(this.element, 'contextmenu', (event) => workbench.showAppearanceMenu(event));
    this.onSetting('workbench.statusBar.visible', () => {
      this.element.hidden = !this.settings.get('workbench.statusBar.visible');
    });
    this.createItems();
  }

  createItems() {
    const { commands } = this.workbench;
    this.add('problems', this.left, () => commands.run('editor.action.marker.nextInFiles'));
    this.add('path', this.left, () => commands.run('jsonCode.copyPath'), 'jc-status-path');
    this.add('message', this.left);
    this.add('response', this.right, () => commands.run('jsonCode.compareWithFresh'));
    this.add('position', this.right, () => commands.run('editor.action.gotoLine'));
    this.add('indent', this.right, () => commands.run('jsonCode.changeIndent'));
    this.add('size', this.right);
    this.add('language', this.right, () => commands.run('jsonCode.toggleRaw'));
    this.add('mode', this.right, () => commands.run('jsonCode.toggleEdit'));
  }

  add(id, group, onClick, className) {
    const element = h(onClick ? 'button' : 'span', { class: ['jc-status-item', className], type: onClick ? 'button' : null, onmousedown: keepFocus, onclick: onClick, hidden: true });
    this.items.set(id, element);
    if (group === this.right) group.prepend(element);
    else group.append(element);
  }

  set(id, content, title = '') {
    const element = this.items.get(id);
    const parts = [content].flat().filter((part) => part !== null && part !== undefined && part !== '');
    element.hidden = parts.length === 0;
    element.title = title;
    element.replaceChildren(...parts);
  }

  setProblems({ errors, warnings }) {
    this.set('problems', [icon('error'), String(errors), icon('warning'), String(warnings)], t('status.problems', { errors, warnings }));
    this.items.get('problems').classList.toggle('jc-status-error', errors > 0);
  }

  showMessage(text, duration) {
    this.message?.close();
    const message = {
      close: () => {
        clearTimeout(message.timer);
        if (this.message !== message) return;
        this.message = null;
        this.set('message', []);
      },
    };
    message.timer = duration ? setTimeout(() => message.close(), duration) : 0;
    this.message = message;
    this.set('message', text);
    return message;
  }
}
