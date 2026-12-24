import codiconFont from 'monaco-editor-font/codicon.ttf';
import { HistoryInputBox, InputBox } from 'monaco-editor/base/browser/ui/inputbox/inputBox.js';
import { SyncDescriptor } from 'monaco-editor/platform/instantiation/common/descriptors.js';
import { IContextViewService } from 'monaco-editor/platform/contextview/browser/contextView.js';
import { ContextViewService } from 'monaco-editor/platform/contextview/browser/contextViewService.js';
import { ICodeEditorService } from 'monaco-editor/editor/browser/services/codeEditorService.js';
import { IKeybindingService } from 'monaco-editor/platform/keybinding/common/keybinding.js';
import { ILayoutService } from 'monaco-editor/platform/layout/browser/layoutService.js';
import { INotificationService } from 'monaco-editor/platform/notification/common/notification.js';
import { IQuickInputService } from 'monaco-editor/platform/quickinput/common/quickInput.js';
import { QuickInputService } from 'monaco-editor/platform/quickinput/browser/quickInputService.js';
import { IStorageService } from 'monaco-editor/platform/storage/common/storage.js';
import { IStandaloneThemeService } from 'monaco-editor/editor/standalone/common/standaloneTheme.js';
import { Messenger } from '../shared/Messenger.js';
import { StandaloneServices } from './monaco.js';
import { EditorService } from './services/EditorService.js';
import { KeybindingService } from './services/KeybindingService.js';
import { LayoutService } from './services/LayoutService.js';
import { NotificationService } from './services/NotificationService.js';
import { StorageService } from './services/StorageService.js';
import { WorkerFactory } from './WorkerFactory.js';

export class MonacoHost {
  constructor({ container, messages, store, savedStorage }) {
    this.layout = new LayoutService(container);
    this.storage = new StorageService(store, savedStorage);
    const workers = new WorkerFactory(() => Messenger.send('page.worker'));
    globalThis.MonacoEnvironment = { getWorker: () => workers.create() };
    MonacoHost.loadIcons();
    MonacoHost.hidePlaceholderTooltips();
    StandaloneServices.initialize({
      [ILayoutService]: this.layout,
      [IStorageService]: this.storage,
      [INotificationService]: new NotificationService(messages),
      [ICodeEditorService]: new SyncDescriptor(EditorService),
      [IKeybindingService]: new SyncDescriptor(KeybindingService),
      [IContextViewService]: new SyncDescriptor(ContextViewService),
      [IQuickInputService]: new SyncDescriptor(QuickInputService),
    });
    StandaloneServices.get(IStandaloneThemeService).registerEditorContainer(container);
  }

  static hidePlaceholderTooltips() {
    HistoryInputBox.prototype.setPlaceHolder = InputBox.prototype.setPlaceHolder;
  }

  static loadIcons() {
    const face = new FontFace('codicon', codiconFont, { display: 'block' });
    document.fonts.add(face);
    face.load();
  }
}
