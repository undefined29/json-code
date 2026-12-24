import { h } from '../../shared/dom.js';

export class FilePicker {
  static pick(accept, { multiple = false } = {}) {
    return new Promise((resolve) => {
      const input = h('input', { type: 'file', accept, multiple, style: { display: 'none' } });
      input.addEventListener('change', () => resolve([...input.files]));
      input.addEventListener('cancel', () => resolve([]));
      document.body.append(input);
      input.click();
      setTimeout(() => input.remove(), 60000);
    });
  }

  static save(text, name, type = 'application/json') {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = h('a', { href: url, download: name, style: { display: 'none' } });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
