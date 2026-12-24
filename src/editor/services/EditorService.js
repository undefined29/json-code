import { IContextKeyService } from 'monaco-editor/platform/contextkey/common/contextkey.js';
import { IThemeService } from 'monaco-editor/platform/theme/common/themeService.js';
import { StandaloneCodeEditorService } from 'monaco-editor/editor/standalone/browser/standaloneCodeEditorService.js';
import { inject } from './inject.js';

export class EditorService extends StandaloneCodeEditorService {
  constructor(contextKeyService, themeService) {
    super(contextKeyService, themeService);
  }

  getFocusedCodeEditor() {
    const focused = super.getFocusedCodeEditor();
    if (focused) return focused;
    const isPicking = document.activeElement?.closest('.quick-input-widget, .context-view');
    return isPicking ? this.getActiveCodeEditor() : null;
  }
}

inject(EditorService, [IContextKeyService, IThemeService]);
