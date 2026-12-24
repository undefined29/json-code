import { Separator, SubmenuAction } from 'monaco-editor/base/common/actions.js';

export class MenuActions {
  static from(items) {
    const actions = [];
    for (const item of items) {
      if (item === null) {
        if (actions.length > 0 && !(actions.at(-1) instanceof Separator)) actions.push(new Separator());
      } else if (item?.items) {
        actions.push(new SubmenuAction(item.label, item.label, MenuActions.from(item.items)));
      } else if (item) {
        actions.push({ id: item.id ?? item.label, label: item.label, tooltip: '', class: undefined, enabled: item.isEnabled ?? true, checked: item.isChecked, keybinding: item.keybinding, run: item.run });
      }
    }
    if (actions.at(-1) instanceof Separator) actions.pop();
    return actions;
  }
}
