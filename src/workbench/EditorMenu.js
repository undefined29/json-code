import { EditorContextKeys } from 'monaco-editor/editor/common/editorContextKeys.js';
import { GotoLineAction as PaletteAction } from 'monaco-editor/editor/standalone/browser/quickAccess/standaloneCommandsQuickAccess.js';
import { MenuId, MenuRegistry } from 'monaco-editor/platform/actions/common/actions.js';
import { ContextKeyExpr } from 'monaco-editor/platform/contextkey/common/contextkey.js';
import { Language } from '../editor/language/JsonLanguage.js';

const DOCUMENT = ContextKeyExpr.and(EditorContextKeys.languageId.isEqualTo(Language.Json), EditorContextKeys.inDiffEditor.negate());
const ITEMS = [
  ['1_json', ['jsonCode.copyPath', 'jsonCode.copyKey', 'jsonCode.copyValue']],
  ['2_open', ['jsonCode.openNode', 'jsonCode.openAsTable']],
  ['3_fold', ['jsonCode.foldSiblings']],
];

export class EditorMenu {
  static install(commands) {
    const add = (id, group, order, when) => MenuRegistry.appendMenuItem(MenuId.EditorContext, { command: { id, title: commands.titleOf(id) }, group, order, when });
    for (const [group, ids] of ITEMS) ids.forEach((id, order) => add(id, group, order, DOCUMENT));
    EditorMenu.replacePalette();
    add('workbench.action.showCommands', 'z_commands', 1);
  }

  static replacePalette() {
    const item = MenuRegistry.getMenuItems(MenuId.EditorContext).find(({ command }) => command?.id === PaletteAction.ID);
    if (item) item.when = ContextKeyExpr.false();
  }
}
