import { h, icon, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';

const LIFETIME = 7000;

export class Messages {
  constructor() {
    this.element = h('div', { class: 'jc-toasts', 'aria-live': 'polite' });
    this.statusBar = null;
  }

  toast(text, level = 'info', actions = [], { isSticky = actions.length > 0 } = {}) {
    const element = h(
      'div',
      { class: ['jc-toast', `jc-toast-${level}`] },
      h('div', { class: 'jc-toast-row' }, icon(level), h('span', { class: 'jc-toast-text' }, text), iconButton('close', t('tab.close'), () => close())),
      actions.length > 0
        ? h('div', { class: 'jc-toast-actions' }, actions.map((action) => h('button', { class: ['jc-button', action.isSecondary && 'secondary'], type: 'button', onclick: () => { close(); action.run(); } }, action.label)))
        : null,
    );
    let timer = 0;
    const close = () => {
      clearTimeout(timer);
      element.remove();
    };
    const schedule = () => {
      if (!isSticky) timer = setTimeout(close, LIFETIME);
    };
    element.addEventListener('mouseenter', () => clearTimeout(timer));
    element.addEventListener('mouseleave', schedule);
    schedule();
    this.element.append(element);
    return { close };
  }

  status(text, duration) {
    return this.statusBar?.showMessage(String(text), duration) ?? { close: () => {} };
  }

  info(text) {
    return this.status(text, 3500);
  }

  error(text) {
    return this.toast(text, 'error');
  }
}
