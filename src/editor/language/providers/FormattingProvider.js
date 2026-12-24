import { JsonFormatter } from '../../../json/JsonFormatter.js';
import { monaco } from '../../monaco.js';
import { Provider } from './Provider.js';

export class FormattingProvider extends Provider {
  register(selector) {
    return monaco.languages.registerDocumentFormattingEditProvider(selector, this);
  }

  get displayName() {
    return 'JSON Code';
  }

  provideDocumentFormattingEdits(model, options) {
    const formatter = new JsonFormatter({ ...FormattingProvider.options(this.settings), indent: options.insertSpaces ? ' '.repeat(options.tabSize) : '\t', decodeEscapes: false });
    return [{ range: model.getFullModelRange(), text: formatter.format(model.getValue()) }];
  }

  static options(settings) {
    return {
      indent: settings.get('editor.insertSpaces') === false ? '\t' : ' '.repeat(settings.get('editor.tabSize')),
      compactArrays: settings.get('jsonCode.format.compactArrays'),
      compactLength: settings.get('jsonCode.format.compactArraysLength'),
      decodeEscapes: settings.get('jsonCode.format.decodeEscapes'),
    };
  }
}
