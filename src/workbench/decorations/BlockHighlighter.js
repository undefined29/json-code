import { Disposable } from '../../shared/Disposables.js';

export class BlockHighlighter extends Disposable {
  constructor(editor, workbench) {
    super();
    this.editor = editor;
    this.workbench = workbench;
    this.decorations = editor.createDecorationsCollection();
    this.register(workbench.cursor.onDidChange(() => this.update()));
    this.register(workbench.settings.onDidChange((change) => change.affects('jsonCode.highlightBlock') && this.update()));
  }

  update() {
    const { cursor, settings, trees } = this.workbench;
    if (cursor.pane?.codeEditor !== this.editor) return;
    if (!settings.get('jsonCode.highlightBlock') || cursor.id < 0) return this.decorations.clear();
    const { tree } = cursor;
    const block = tree.isContainer(cursor.id) ? cursor.id : tree.parent[cursor.id];
    if (block < 0 || tree.parent[block] < 0) return this.decorations.clear();
    const lines = trees.lines(this.editor.getModel());
    const startLineNumber = lines.lineAt(tree.start[block]);
    const endLineNumber = lines.lineAt(tree.end[block] - 1);
    if (startLineNumber === endLineNumber) return this.decorations.clear();
    this.decorations.set([
      {
        range: { startLineNumber, startColumn: 1, endLineNumber, endColumn: 1 },
        options: { isWholeLine: true, className: 'jc-block', linesDecorationsClassName: 'jc-block-margin', zIndex: -10 },
      },
    ]);
  }
}
