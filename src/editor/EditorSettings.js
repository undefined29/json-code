import 'monaco-editor/editor/common/config/editorConfigurationSchema.js';
import { Extensions } from 'monaco-editor/platform/configuration/common/configurationRegistry.js';
import { IConfigurationService } from 'monaco-editor/platform/configuration/common/configuration.js';
import { Registry } from 'monaco-editor/platform/registry/common/platform.js';
import { SettingGroup } from '../shared/SettingsSchema.js';
import { service } from './Services.js';

const IRRELEVANT = [
  /^editor\.(?:inlineSuggest|gotoLocation|experimental|parameterHints|language|codeActionsOnSave|codeActionWidget|lightbulb|peekWidget|stablePeek|inlineEdits|dropIntoEditor|pasteAs|rename|semanticHighlighting|screenReader|editContext|codeLens|definitionLinkOpensInPeek|aiStats|edit|renameOnType|linkedEditing|showUnused|showDeprecated|allowVariable|tabCompletion|snippetSuggestions|foldingImportsByDefault|wordWrapOverride|inlineCompletions|autoClosingComments|comments|quickSuggestionsDelay|defaultFoldingRangeProvider|defaultFormatter|formatOnSave|gotoLocation|inlineCompletionsAccessibilityVerbose|showFoldingControlsX)/,
  /^editor\.suggest\.(?:show(?!Icons|StatusBar|InlineDetails)|localityBonus|shareSuggestSelections|preview|insertMode)/,
  /experimental/i,
  /^diffEditor\.(?:codeLens|diffAlgorithm|renderGutterMenu|renderMarginRevertIcon|hideOriginalLineNumbers)/,
];

export class EditorSettings {
  static definitions() {
    const properties = Registry.as(Extensions.Configuration).getConfigurationProperties();
    return Object.entries(properties)
      .filter(([key]) => /^(?:editor|diffEditor)\./.test(key) && !IRRELEVANT.some((pattern) => pattern.test(key)))
      .map(([key, schema]) => EditorSettings.describe(key, schema));
  }

  static describe(key, schema) {
    const options = schema.enum ?? schema.anyOf?.flatMap((variant) => variant.enum ?? (variant.type === 'boolean' ? [true, false] : []));
    return {
      key,
      group: key.startsWith('diffEditor.') ? SettingGroup.Diff : SettingGroup.Editor,
      type: schema.type ?? schema.anyOf?.map((variant) => variant.type) ?? EditorSettings.typesOf(schema.enum),
      enum: schema.enum ? options : undefined,
      suggestions: schema.enum ? undefined : options,
      enumDescriptions: schema.enumDescriptions ?? schema.markdownEnumDescriptions,
      default: schema.default,
      minimum: schema.minimum,
      maximum: schema.maximum,
      description: schema.description ?? schema.markdownDescription ?? '',
    };
  }

  static typesOf(values = []) {
    return [...new Set(values.map((value) => (value === null ? 'null' : typeof value)))];
  }

  constructor(settings) {
    this.settings = settings;
  }

  section(name) {
    const options = {};
    const prefix = `${name}.`;
    const keys = new Set([...this.settings.definitions.keys(), ...Object.keys(this.settings.user)]);
    for (const key of keys) {
      if (key.startsWith(prefix) && key !== 'editor.tokenColorCustomizations') EditorSettings.assign(options, key.slice(prefix.length).split('.'), this.settings.get(key));
    }
    return options;
  }

  static assign(target, path, value) {
    const name = path.pop();
    let node = target;
    for (const part of path) {
      if (!node[part] || typeof node[part] !== 'object') node[part] = {};
      node = node[part];
    }
    node[name] = value;
  }

  editorOptions() {
    return { ...this.section('editor'), markdownImages: { allowedOrigins: true } };
  }

  diffOptions() {
    return { ...this.editorOptions(), ...this.section('diffEditor') };
  }

  publish() {
    const values = [...this.settings.definitions.keys()].filter((key) => /^(?:editor|diffEditor)\./.test(key)).map((key) => [key, this.settings.get(key)]);
    service(IConfigurationService).updateValues(values);
  }
}
