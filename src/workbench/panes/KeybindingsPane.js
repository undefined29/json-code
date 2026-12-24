import { IKeybindingService } from 'monaco-editor/platform/keybinding/common/keybinding.js';
import { StandardKeyboardEvent } from 'monaco-editor/base/browser/keyboardEvent.js';
import { service } from '../../editor/Services.js';
import { debounce, h, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { VirtualList } from '../widgets/VirtualList.js';
import { Pane } from './Pane.js';

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'AltGraph']);

export class KeybindingsPane extends Pane {
  constructor(workbench) {
    super(workbench, { id: 'keybindings', title: t('keys.title'), icon: 'keyboard' });
    this.rows = [];
  }

  get actions() {
    return [{ ...this.workbench.commands.action('workbench.action.openGlobalKeybindingsFile'), icon: 'go-to-file' }];
  }

  create() {
    this.input = h('input', { class: 'jc-input jc-settings-search', type: 'search', placeholder: t('keys.search'), oninput: debounce(() => this.filter(), 80) });
    this.list = this.register(new VirtualList({ rowHeight: 26, className: 'jc-keys', render: (index) => this.renderRow(index), onOpen: (index) => this.record(this.rows[index]) }));
    const head = h('div', { class: 'jc-keys-head' }, h('span', { class: 'jc-key-actions' }), h('span', { class: 'jc-key-command' }, t('keys.command')), h('span', { class: 'jc-key-binding' }, t('keys.binding')), h('span', { class: 'jc-key-source' }, t('keys.source')));
    this.element.append(h('div', { class: 'jc-settings' }, h('div', { class: 'jc-settings-header' }, this.input), head, this.list.element));
    this.register(this.workbench.keybindings.onDidChange(() => this.reload()));
    this.reload();
  }

  reload() {
    this.all = this.workbench.commands.listWithKeys();
    this.filter();
  }

  filter() {
    const words = this.input.value.toLowerCase().split(/\s+/).filter(Boolean);
    this.rows = this.all.filter((row) => words.every((word) => row.haystack.includes(word)));
    this.list.setCount(this.rows.length);
  }

  renderRow(index) {
    const row = this.rows[index];
    const isChanged = this.workbench.keybindings.isChanged(row.id);
    return h(
      'div',
      {},
      h('span', { class: 'jc-key-actions' }, iconButton(row.keys.length > 0 ? 'edit' : 'add', t('keys.change'), (event) => { event.stopPropagation(); this.record(row); })),
      h('span', { class: 'jc-key-command', title: row.id }, row.title),
      h('span', { class: 'jc-key-binding' }, row.keys.map((key) => h('kbd', {}, key.label))),
      h('span', { class: 'jc-key-source' }, t(isChanged ? 'keys.user' : 'keys.default'), isChanged ? iconButton('discard', t('settings.reset'), (event) => { event.stopPropagation(); this.workbench.keybindings.reset(row.id); }) : null),
    );
  }

  record(row) {
    const chords = [];
    const preview = h('kbd', { class: 'jc-record-keys' }, '…');
    const warning = h('div', { class: 'jc-record-warning' });
    const dialog = h('div', { class: 'jc-record', tabIndex: -1 }, h('p', {}, t('keys.record')), h('strong', {}, row.title), preview, warning);
    const overlay = h('div', { class: 'jc-overlay', onmousedown: (event) => event.target === overlay && overlay.remove() }, dialog);
    dialog.addEventListener('keydown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') return overlay.remove();
      if (event.key === 'Enter' && chords.length > 0) return this.finish(overlay, row, chords.join(' '));
      if (MODIFIER_KEYS.has(event.key)) return undefined;
      if (chords.length === 2) chords.length = 0;
      const resolved = service(IKeybindingService).resolveKeyboardEvent(new StandardKeyboardEvent(event));
      const label = resolved.getUserSettingsLabel();
      if (!label) return undefined;
      chords.push(label);
      preview.textContent = chords.join('  ');
      const conflicts = this.all.filter((other) => other.id !== row.id && other.keys.some((key) => key.text === chords.join(' ')));
      warning.textContent = conflicts.length > 0 ? t('keys.conflict', { commands: conflicts.map((other) => other.title).slice(0, 3).join(', ') }) : '';
      return undefined;
    });
    this.workbench.root.append(overlay);
    dialog.focus();
  }

  finish(overlay, row, key) {
    overlay.remove();
    this.workbench.keybindings.assign(row.id, key, row.defaults, row.when);
    this.list.element.focus();
  }

  focus() {
    this.input?.focus();
  }
}
