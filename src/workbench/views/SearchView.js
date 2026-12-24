import { JsonPath } from '../../json/JsonPath.js';
import { JsonSearch } from '../../json/JsonSearch.js';
import { MatchExcerpt } from '../../json/MatchExcerpt.js';
import { debounce, h, highlight } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { nodeIcon } from '../widgets/NodeIcon.js';
import { VirtualList } from '../widgets/VirtualList.js';
import { SideView } from './SideView.js';

export class SearchView extends SideView {
  constructor(workbench) {
    super(workbench, { id: 'search', title: t('view.search'), icon: 'search', command: 'workbench.view.search' });
    this.options = { matchCase: false, wholeWord: false, isRegex: false, inKeys: true, inValues: true };
    this.matches = [];
    this.tree = null;
    this.input = h('input', { class: 'jc-input', type: 'search', placeholder: t('search.placeholder'), oninput: debounce(() => this.search(), 150) });
    this.summary = h('div', { class: 'jc-search-summary' });
    this.list = this.register(new VirtualList({ render: (index) => this.renderRow(index), onSelect: (index) => this.reveal(index, false), onOpen: (index) => this.reveal(index, true) }));
    this.element.append(
      h(
        'div',
        { class: 'jc-view-tools' },
        h('div', { class: 'jc-search-box' }, this.input, this.toggle('matchCase', 'case-sensitive', 'search.matchCase'), this.toggle('wholeWord', 'whole-word', 'search.wholeWord'), this.toggle('isRegex', 'regex', 'search.regex')),
        h('div', { class: 'jc-search-scope' }, this.scope('inKeys', 'search.keys'), this.scope('inValues', 'search.values')),
      ),
      this.summary,
      this.list.element,
    );
    this.register(workbench.onDidChangeTree(() => this.isShown && this.input.value && this.search()));
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') this.list.element.focus();
      if (event.key === 'Enter' && this.matches.length > 0) this.step(event.shiftKey ? -1 : 1);
    });
  }

  toggle(option, iconName, title) {
    const button = h('button', { class: ['jc-toggle', 'codicon', `codicon-${iconName}`], type: 'button', title: t(title), 'aria-pressed': 'false', onclick: () => this.flip(option, button) });
    return button;
  }

  scope(option, label) {
    const input = h('input', { type: 'checkbox', class: 'jc-checkbox', checked: true, onchange: () => { this.options[option] = input.checked; this.search(); } });
    return h('label', {}, input, t(label));
  }

  flip(option, button) {
    this.options[option] = !this.options[option];
    button.setAttribute('aria-pressed', String(this.options[option]));
    this.search();
  }

  onShow() {
    super.onShow();
    this.search();
  }

  search() {
    const pane = this.workbench.shownDocumentPane;
    this.tree = pane?.document.tree ?? null;
    const result = this.tree && this.input.value ? new JsonSearch(this.tree).find({ ...this.options, query: this.input.value }) : { matches: [] };
    this.matches = result.matches;
    this.input.classList.toggle('invalid', Boolean(result.isInvalid));
    this.summary.textContent = this.describe(result);
    this.list.setCount(this.matches.length);
    this.list.element.scrollTop = 0;
    this.list.clearSelection();
  }

  describe({ matches, isLimited, isInvalid }) {
    if (!this.input.value) return '';
    if (isInvalid) return t('search.invalid');
    if (matches.length === 0) return t('search.nothing');
    return t(isLimited ? 'search.limited' : 'search.found', { count: matches.length });
  }

  renderRow(index) {
    const { tree } = this;
    const match = this.matches[index];
    const { id, inKey } = match;
    const parent = tree.parent[id];
    const path = parent >= 0 ? new JsonPath(tree.path(parent)).toString() : '';
    const name = tree.hasKey(id) ? tree.key(id) : `[${tree.index[id]}]`;
    return h(
      'div',
      { title: new JsonPath(tree.path(id)).toString() },
      nodeIcon(tree.type[id]),
      h('span', { class: 'jc-label' }, inKey ? this.excerpt(match, tree.keyStart[id] + 1, tree.keyEnd[id] - 1) : name),
      h('span', { class: ['jc-value', `jc-value-${tree.type[id]}`] }, inKey ? tree.preview(id, 60) : this.excerpt(match, tree.start[id], tree.end[id])),
      path ? h('span', { class: 'jc-search-path' }, path) : null,
    );
  }

  excerpt(match, from, to) {
    const { text, start, end } = MatchExcerpt.of(this.tree.text, match, from, to);
    return highlight(text, [[start, end]]);
  }

  setQuery(query) {
    this.input.value = query;
    this.search();
  }

  step(direction) {
    const count = this.matches.length;
    const next = (this.list.selected + direction + count) % count;
    this.list.select(next < 0 ? count - 1 : next, { open: true });
  }

  reveal(index, focus) {
    const { shownDocumentPane: pane, editorArea } = this.workbench;
    if (!pane) return;
    const { start, end } = this.matches[index];
    if (editorArea.active !== pane) editorArea.activate(pane, { focus: false });
    pane.revealOffsets(start, end, { focus });
  }

  focus() {
    this.input.focus();
    this.input.select();
  }
}
