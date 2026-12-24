import { CommandCenter } from './CommandCenter.js';

export class CommandGroup {
  constructor(workbench) {
    this.workbench = workbench;
    this.categories = CommandCenter.categories();
  }

  get commands() {
    return [];
  }

  get pane() {
    return this.workbench.activeDocumentPane;
  }

  get document() {
    return this.pane?.document;
  }

  node(id) {
    if (typeof id === 'number') return id;
    this.workbench.cursor.update();
    return this.workbench.cursor.id;
  }
}
