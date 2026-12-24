import { Event } from 'monaco-editor/base/common/event.js';
import Severity from 'monaco-editor/base/common/severity.js';

const LEVELS = new Map([
  [Severity.Error, 'error'],
  [Severity.Warning, 'warning'],
]);

export class NotificationService {
  constructor(messages) {
    this.messages = messages;
    this.onDidAddNotification = Event.None;
    this.onDidRemoveNotification = Event.None;
    this.onDidChangeFilter = Event.None;
  }

  info(message) {
    return this.notify({ severity: Severity.Info, message });
  }

  warn(message) {
    return this.notify({ severity: Severity.Warning, message });
  }

  error(message) {
    return this.notify({ severity: Severity.Error, message });
  }

  notify({ severity, message }) {
    const text = [message].flat().map((item) => item?.message ?? String(item)).join('\n');
    return NotificationService.handle(this.messages.toast(text, LEVELS.get(severity) ?? 'info'));
  }

  prompt(severity, message, choices) {
    const actions = choices.map((choice) => ({ label: choice.label, run: () => choice.run() }));
    return NotificationService.handle(this.messages.toast(message, LEVELS.get(severity) ?? 'info', actions));
  }

  status(message, options) {
    return this.messages.status(message, options?.hideAfter);
  }

  static handle(toast) {
    return {
      progress: { infinite: () => {}, total: () => {}, worked: () => {}, done: () => {} },
      onDidClose: Event.None,
      onDidChangeVisibility: Event.None,
      close: () => toast.close(),
      updateSeverity: () => {},
      updateMessage: () => {},
      updateActions: () => {},
    };
  }

  getFilter() {
    return 0;
  }

  getFilters() {
    return [];
  }

  setFilter() {}

  removeFilter() {}
}
