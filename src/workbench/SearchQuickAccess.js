import { PickerQuickAccessProvider } from 'monaco-editor/platform/quickinput/browser/pickerQuickAccess.js';
import { Extensions } from 'monaco-editor/platform/quickinput/common/quickAccess.js';
import { IQuickInputService } from 'monaco-editor/platform/quickinput/common/quickInput.js';
import { Registry } from 'monaco-editor/platform/registry/common/platform.js';
import { service } from '../editor/Services.js';
import { JsonPath } from '../json/JsonPath.js';
import { JsonSearch } from '../json/JsonSearch.js';
import { MatchExcerpt } from '../json/MatchExcerpt.js';
import { t } from '../shared/I18n.js';
import { typeName } from './widgets/NodeIcon.js';

const LIMIT = 100;

export class SearchQuickAccess extends PickerQuickAccessProvider {
  static workbench = null;

  static install(workbench) {
    SearchQuickAccess.workbench = workbench;
    Registry.as(Extensions.Quickaccess).registerQuickAccessProvider({ ctor: SearchQuickAccess, prefix: '', placeholder: t('search.anything'), helpEntries: [] });
  }

  constructor() {
    super('', { canAcceptInBackground: true, noResultsPick: { label: t('search.nothing') } });
  }

  get workbench() {
    return SearchQuickAccess.workbench;
  }

  _getPicks(filter) {
    return filter ? this.results(filter) : this.modes();
  }

  modes() {
    const { commands } = this.workbench;
    const mode = (id, label, run = () => commands.run(id)) => ({ label: t(label), keybinding: commands.menuItem(id).keybinding, accept: run });
    const prefix = (value) => () => service(IQuickInputService).quickAccess.show(value);
    const hasDocument = Boolean(this.workbench.shownDocumentPane);
    return [
      mode('workbench.action.showCommands', 'search.mode.commands', prefix('>')),
      hasDocument && mode('editor.action.quickOutline', 'search.mode.keys', prefix('@')),
      hasDocument && mode('editor.action.gotoLine', 'search.mode.line', prefix(':')),
      hasDocument && mode('jsonCode.goToPath', 'search.mode.path'),
      mode('workbench.view.search', 'search.mode.panel'),
      mode('workbench.action.selectTheme', 'command.selectTheme'),
    ].filter(Boolean);
  }

  results(query) {
    const pane = this.workbench.shownDocumentPane;
    if (!pane) return [];
    const { tree } = pane.document;
    const { matches, isLimited } = new JsonSearch(tree).find({ query, limit: LIMIT });
    const path = JsonPath.parse(query);
    const target = path && /[.[]/.test(query) ? tree.resolve(path.segments) : -1;
    return [
      target >= 0 && { label: t('search.goTo', { path: query }), iconClass: 'codicon codicon-arrow-right', accept: () => this.open(pane, () => pane.reveal(target, { focus: true })) },
      ...matches.map((match) => this.describe(pane, tree, match)),
      isLimited && { label: t('search.showAll'), iconClass: 'codicon codicon-search', accept: () => this.showAll(query) },
    ].filter(Boolean);
  }

  describe(pane, tree, match) {
    const { id, start, end, inKey } = match;
    const name = tree.hasKey(id) ? tree.key(id) : `[${tree.index[id]}]`;
    const parent = tree.parent[id];
    const excerpt = inKey
      ? MatchExcerpt.of(tree.text, match, tree.keyStart[id] + 1, tree.keyEnd[id] - 1)
      : MatchExcerpt.of(tree.text, match, tree.start[id], tree.end[id]);
    const lead = inKey ? '' : `${name}: `;
    return {
      label: inKey ? `${excerpt.text}: ${tree.preview(id, 80)}` : `${lead}${excerpt.text}`,
      highlights: { label: [{ start: lead.length + excerpt.start, end: lead.length + excerpt.end }] },
      description: parent >= 0 ? new JsonPath(tree.path(parent)).toString() : '',
      iconClass: `codicon codicon-symbol-${typeName(tree.type[id])}`,
      accept: (_, { inBackground }) => this.open(pane, () => pane.revealOffsets(start, end, { focus: !inBackground })),
    };
  }

  open(pane, reveal) {
    const { editorArea } = this.workbench;
    if (editorArea.active !== pane) editorArea.activate(pane, { focus: false });
    reveal();
  }

  showAll(query) {
    const { sideBar } = this.workbench;
    sideBar.showView('search');
    sideBar.views.get('search').setQuery(query);
  }
}
