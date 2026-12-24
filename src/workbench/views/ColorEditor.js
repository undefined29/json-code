import { ColorValue } from '../../theme/ColorValue.js';
import { TokenName } from '../../theme/JsonScopes.js';
import { IStandaloneThemeService } from 'monaco-editor/editor/standalone/common/standaloneTheme.js';
import { service } from '../../editor/Services.js';
import { Disposable } from '../../shared/Disposables.js';
import { debounce, h, iconButton } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';

const TOKENS = [
  ['key', TokenName.key(0)],
  ['string', TokenName.string],
  ['number', TokenName.number],
  ['true', TokenName.true],
  ['false', TokenName.false],
  ['null', TokenName.null],
  ['escape', TokenName.escape],
  ['punctuation', TokenName.colon],
  ['comment', TokenName.comment],
];

const GROUPS = [
  ['brackets', ['editorBracketHighlight.foreground1', 'editorBracketHighlight.foreground2', 'editorBracketHighlight.foreground3', 'editorBracketHighlight.foreground4', 'editorBracketHighlight.foreground5', 'editorBracketHighlight.foreground6']],
  [
    'editor',
    [
      'editor.background',
      'editor.foreground',
      'editorLineNumber.foreground',
      'editorLineNumber.activeForeground',
      'editor.lineHighlightBackground',
      'editor.selectionBackground',
      'editorCursor.foreground',
      'editorIndentGuide.background1',
      'editorIndentGuide.activeBackground1',
      'editor.findMatchBackground',
      'editor.findMatchHighlightBackground',
      'editorInlayHint.foreground',
      'editorInlayHint.background',
      'jsonCode.blockBackground',
    ],
  ],
  [
    'interface',
    [
      'titleBar.activeBackground',
      'titleBar.activeForeground',
      'surface.border',
      'activityBar.background',
      'activityBar.foreground',
      'sideBar.background',
      'sideBar.foreground',
      'editorGroupHeader.tabsBackground',
      'tab.activeForeground',
      'tab.inactiveForeground',
      'breadcrumb.foreground',
      'statusBar.background',
      'statusBar.foreground',
      'list.hoverBackground',
      'list.activeSelectionBackground',
      'list.activeSelectionForeground',
      'input.background',
      'input.foreground',
      'button.background',
      'button.foreground',
      'focusBorder',
      'menu.background',
      'menu.foreground',
      'editorWidget.background',
    ],
  ],
];

export class ColorEditor extends Disposable {
  constructor(workbench) {
    super();
    this.workbench = workbench;
    this.element = h('div', { class: 'jc-scroll jc-color-editor' });
    this.shownId = null;
    this.rows = [];
    this.save = debounce((theme) => workbench.themes.update(theme), 60);
  }

  get theme() {
    return this.workbench.themes.current;
  }

  get isEditable() {
    return this.workbench.themes.isCustom();
  }

  refresh() {
    const signature = `${this.theme.id}:${this.theme.label}:${this.isEditable}`;
    if (this.shownId === signature) {
      for (const row of this.rows) row.sync();
      return;
    }
    this.shownId = signature;
    this.rows = [];
    this.element.replaceChildren(...this.render().flat(Infinity));
  }

  render() {
    if (!this.isEditable) {
      return [
        h('p', { class: 'jc-note' }, t('colors.builtin', { name: this.theme.label })),
        h('button', { class: 'jc-button', type: 'button', onclick: () => this.workbench.commands.run('jsonCode.createTheme') }, t('colors.makeCopy')),
      ];
    }
    const name = h('input', { class: 'jc-input', value: this.theme.label, spellcheck: false, 'aria-label': t('colors.name'), onchange: () => this.rename(name) });
    return [
      h('div', { class: 'jc-color-head' }, name, iconButton('desktop-download', t('command.exportTheme'), () => this.workbench.commands.run('jsonCode.exportTheme'))),
      h('h3', { class: 'jc-section-title' }, t('colors.group.json')),
      TOKENS.map(([token, name_]) => this.tokenRow(token, name_)),
      GROUPS.map(([group, ids]) => [h('h3', { class: 'jc-section-title' }, t(`colors.group.${group}`)), ids.map((id) => this.colorRow(id))]),
    ];
  }

  async rename(input) {
    const label = input.value.trim();
    if (!label || label === this.theme.label) {
      input.value = this.theme.label;
      return;
    }
    await this.workbench.themes.rename(this.theme, label);
  }

  tokenRow(token, monacoToken) {
    const styles = ['bold', 'italic'].map((style) => {
      const button = h('button', { class: ['jc-toggle', 'codicon', `codicon-${style}`], type: 'button', title: t(`colors.${style}`), onclick: () => this.toggleStyle(token, monacoToken, style) });
      return { style, button };
    });
    return this.row({
      label: t(`colors.token.${token}`),
      read: () => `#${this.ruleOf(monacoToken).foreground}`,
      write: (color) => this.updateToken(token, { foreground: color }),
      isOwn: () => Boolean(this.theme.tokens?.[token]),
      reset: () => this.resetToken(token),
      extra: styles.map(({ button }) => button),
      onSync: () => {
        const active = this.ruleOf(monacoToken).fontStyle.split(' ');
        for (const { style, button } of styles) button.setAttribute('aria-pressed', String(active.includes(style)));
      },
    });
  }

  colorRow(id) {
    return this.row({
      label: t(`colors.id.${id}`),
      title: id,
      read: () => ColorEditor.resolve(id),
      write: (color) => this.updateColor(id, color),
      isOwn: () => Boolean(this.theme.edited?.includes(id)),
      reset: () => this.resetColor(id),
    });
  }

  row({ label, title, read, write, isOwn, reset, extra = [], onSync }) {
    const swatch = h('input', { type: 'color', class: 'jc-color', oninput: () => write(ColorEditor.keepAlpha(swatch.value, read())) });
    const text = h('input', { class: 'jc-input jc-color-text', spellcheck: false, maxLength: 9, placeholder: t('colors.none'), onchange: () => apply() });
    const undo = iconButton('discard', t('settings.reset'), reset);
    const apply = () => {
      const color = ColorValue.normalize(text.value.startsWith('#') ? text.value : `#${text.value}`);
      if (color) write(color);
      else row.sync();
    };
    const row = {
      sync: () => {
        const color = ColorValue.parse(read());
        const isEmpty = !color || color.alpha === 0;
        swatch.value = color?.rgb ?? '#000000';
        swatch.classList.toggle('empty', isEmpty);
        if (document.activeElement !== text) text.value = isEmpty ? '' : String(color);
        undo.style.visibility = isOwn() ? 'visible' : 'hidden';
        onSync?.();
      },
    };
    this.rows.push(row);
    row.sync();
    return h('div', { class: 'jc-color-row', title: title ?? '' }, swatch, h('span', { class: 'jc-color-label' }, label), extra, text, undo);
  }

  static keepAlpha(rgb, previous) {
    const alpha = ColorValue.parse(previous)?.alpha ?? 255;
    return alpha === 255 || alpha === 0 ? rgb : ColorValue.parse(rgb).withAlpha(alpha / 255).toString();
  }

  static resolve(id) {
    const color = service(IStandaloneThemeService).getColorTheme().getColor(id, true);
    if (!color) return null;
    const { r, g, b, a } = color.rgba;
    return new ColorValue(r, g, b, Math.round(a * 255)).toString();
  }

  ruleOf(token) {
    return this.workbench.themes.compiled.rules.findLast((rule) => rule.token === token) ?? { foreground: '000000', fontStyle: '' };
  }

  apply(theme) {
    this.workbench.themes.apply(theme);
    this.save(theme);
  }

  updateToken(token, change) {
    const { tokens = {} } = this.theme;
    this.apply({ ...this.theme, tokens: { ...tokens, [token]: { ...tokens[token], ...change } } });
  }

  toggleStyle(token, monacoToken, style) {
    const active = new Set(this.ruleOf(monacoToken).fontStyle.split(' ').filter(Boolean));
    if (active.has(style)) active.delete(style);
    else active.add(style);
    this.updateToken(token, { fontStyle: [...active].join(' ') });
  }

  resetToken(token) {
    const { [token]: _, ...tokens } = this.theme.tokens ?? {};
    this.apply({ ...this.theme, tokens });
  }

  updateColor(id, color) {
    const { colors, edited = [], original = {} } = this.theme;
    const isFirst = !edited.includes(id);
    this.apply({
      ...this.theme,
      colors: { ...colors, [id]: color },
      edited: isFirst ? [...edited, id] : edited,
      original: isFirst ? { ...original, [id]: colors[id] ?? null } : original,
    });
  }

  resetColor(id) {
    const { colors, edited = [], original = {} } = this.theme;
    const { [id]: previous, ...rest } = original;
    const { [id]: _, ...others } = colors;
    this.apply({ ...this.theme, colors: previous ? { ...others, [id]: previous } : others, edited: edited.filter((item) => item !== id), original: rest });
  }
}
