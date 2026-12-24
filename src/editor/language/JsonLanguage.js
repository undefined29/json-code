import { monaco } from '../monaco.js';
import { CompletionProvider } from './providers/CompletionProvider.js';
import { FoldingProvider } from './providers/FoldingProvider.js';
import { FormattingProvider } from './providers/FormattingProvider.js';
import { HintsProvider } from './providers/HintsProvider.js';
import { HoverProvider } from './providers/HoverProvider.js';
import { SelectionProvider } from './providers/SelectionProvider.js';
import { SymbolProvider } from './providers/SymbolProvider.js';
import { JsonTokenizer } from './JsonTokenizer.js';

export const Language = Object.freeze({ Json: 'json', Settings: 'jsonc' });

const PROVIDERS = [FoldingProvider, SymbolProvider, SelectionProvider, FormattingProvider, HintsProvider, HoverProvider, CompletionProvider];

const CONFIGURATION = {
  wordPattern: /("(?:[^\\"]*(?:\\.)?)*"?)|[^\s{}[\],:]+/,
  comments: { lineComment: '//', blockComment: ['/*', '*/'] },
  brackets: [
    ['{', '}'],
    ['[', ']'],
  ],
  autoClosingPairs: [
    { open: '{', close: '}', notIn: ['string'] },
    { open: '[', close: ']', notIn: ['string'] },
    { open: '"', close: '"', notIn: ['string', 'comment'] },
  ],
  indentationRules: {
    increaseIndentPattern: /({+(?=((\\.|[^"\\])*"(\\.|[^"\\])*")*[^"}]*)$)|(\[+(?=((\\.|[^"\\])*"(\\.|[^"\\])*")*[^"\]]*)$)/,
    decreaseIndentPattern: /^\s*[}\]],?\s*$/,
  },
};

export class JsonLanguage {
  constructor({ trees, settings }) {
    this.context = { trees, settings };
  }

  register() {
    monaco.languages.register({ id: Language.Json, extensions: ['.json'], aliases: ['JSON'] });
    monaco.languages.register({ id: Language.Settings, extensions: ['.jsonc'], aliases: ['JSON with Comments'] });
    for (const language of Object.values(Language)) {
      monaco.languages.setTokensProvider(language, new JsonTokenizer());
      monaco.languages.setLanguageConfiguration(language, CONFIGURATION);
    }
    const providers = PROVIDERS.map((Type) => new Type(this.context));
    for (const provider of providers) provider.register(Language.Json);
    for (const provider of providers) {
      if (!(provider instanceof HoverProvider) && !(provider instanceof HintsProvider) && !(provider instanceof CompletionProvider)) provider.register(Language.Settings);
    }
  }
}
