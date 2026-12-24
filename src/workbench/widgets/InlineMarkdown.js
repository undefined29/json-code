import { h } from '../../shared/dom.js';

const TOKEN = /`#([^`#]+)#`|`([^`]+)`|\[([^\]]+)\]\((https?:[^)\s]+)\)|\*\*([^*]+)\*\*/g;

export class InlineMarkdown {
  constructor({ onSetting } = {}) {
    this.onSetting = onSetting;
  }

  render(text) {
    const parts = [];
    let position = 0;
    for (const match of text.matchAll(TOKEN)) {
      if (match.index > position) parts.push(text.slice(position, match.index));
      parts.push(this.element(match));
      position = match.index + match[0].length;
    }
    parts.push(text.slice(position));
    return parts;
  }

  element([, setting, code, label, link, strong]) {
    if (setting) return h('a', { class: 'jc-link', href: '#', onclick: (event) => this.openSetting(event, setting) }, setting);
    if (code) return h('code', {}, code);
    if (link) return h('a', { class: 'jc-link', href: link, target: '_blank', rel: 'noopener noreferrer' }, label);
    return h('strong', {}, strong);
  }

  openSetting(event, key) {
    event.preventDefault();
    this.onSetting?.(key);
  }
}
