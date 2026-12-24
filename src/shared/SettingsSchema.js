export const SettingGroup = Object.freeze({
  Common: 'common',
  Json: 'json',
  Hints: 'hints',
  Format: 'format',
  Sites: 'sites',
  Workbench: 'workbench',
  Editor: 'editor',
  Diff: 'diff',
  Update: 'update',
});

const toggle = (key, group, value) => ({ key, group, type: 'boolean', default: value });
const choice = (key, group, options, value) => ({ key, group, type: 'string', enum: options, default: value });
const number = (key, group, value, minimum, maximum) => ({ key, group, type: 'integer', default: value, minimum, maximum });
const text = (key, group, value) => ({ key, group, type: 'string', default: value });
const list = (key, group) => ({ key, group, type: 'array', default: [] });
const object = (key, group) => ({ key, group, type: 'object', default: {} });

export const OWN_SETTINGS = Object.freeze([
  toggle('jsonCode.enabled', SettingGroup.Sites, true),
  list('jsonCode.disabledSites', SettingGroup.Sites),
  toggle('jsonCode.exposeJson', SettingGroup.Sites, true),
  number('jsonCode.maxFileSize', SettingGroup.Sites, 60, 1, 500),

  choice('jsonCode.language', SettingGroup.Json, ['auto', 'ru', 'en'], 'auto'),
  choice('jsonCode.openAs', SettingGroup.Json, ['formatted', 'raw'], 'formatted'),
  toggle('jsonCode.readOnly', SettingGroup.Json, true),
  toggle('jsonCode.quickKeys', SettingGroup.Json, true),
  toggle('jsonCode.rememberView', SettingGroup.Json, true),
  number('jsonCode.foldLevel', SettingGroup.Json, 0, 0, 10),
  choice('jsonCode.pathFormat', SettingGroup.Json, ['js', 'jsonpath', 'python', 'php', 'jq', 'pointer'], 'js'),

  toggle('jsonCode.hints.size', SettingGroup.Hints, false),
  toggle('jsonCode.hints.closingKey', SettingGroup.Hints, false),
  number('jsonCode.hints.closingKeyMinLines', SettingGroup.Hints, 6, 1, 1000),
  toggle('jsonCode.hints.arrayIndex', SettingGroup.Hints, false),
  toggle('jsonCode.highlightBlock', SettingGroup.Hints, true),
  toggle('jsonCode.keysByBracketColor', SettingGroup.Hints, false),
  toggle('jsonCode.indentRainbow', SettingGroup.Hints, false),
  toggle('jsonCode.hover.details', SettingGroup.Hints, true),
  toggle('jsonCode.hover.images', SettingGroup.Hints, true),
  text('jsonCode.hover.timeZone', SettingGroup.Hints, ''),

  toggle('jsonCode.format.decodeEscapes', SettingGroup.Format, true),
  toggle('jsonCode.format.sortKeys', SettingGroup.Format, false),
  choice('jsonCode.format.compactArrays', SettingGroup.Format, ['off', 'numbers', 'primitives'], 'off'),
  number('jsonCode.format.compactArraysLength', SettingGroup.Format, 80, 10, 400),

  text('workbench.colorTheme', SettingGroup.Workbench, 'GitHub Dark'),
  toggle('window.autoDetectColorScheme', SettingGroup.Workbench, false),
  text('workbench.preferredDarkColorTheme', SettingGroup.Workbench, 'GitHub Dark'),
  text('workbench.preferredLightColorTheme', SettingGroup.Workbench, 'GitHub Light'),
  object('workbench.colorCustomizations', SettingGroup.Workbench),
  object('editor.tokenColorCustomizations', SettingGroup.Workbench),
  choice('window.density.layout', SettingGroup.Workbench, ['default', 'compact'], 'default'),
  choice('window.customTitleBarVisibility', SettingGroup.Workbench, ['auto', 'never'], 'auto'),
  choice('window.menuBarVisibility', SettingGroup.Workbench, ['classic', 'compact', 'hidden'], 'classic'),
  toggle('window.commandCenter', SettingGroup.Workbench, true),
  toggle('workbench.layoutControl.enabled', SettingGroup.Workbench, true),
  choice('workbench.activityBar.location', SettingGroup.Workbench, ['default', 'hidden'], 'default'),
  toggle('workbench.activityBar.compact', SettingGroup.Workbench, false),
  choice('workbench.sideBar.location', SettingGroup.Workbench, ['left', 'right'], 'left'),
  toggle('workbench.statusBar.visible', SettingGroup.Workbench, true),
  choice('workbench.editor.showTabs', SettingGroup.Workbench, ['multiple', 'none'], 'multiple'),
  toggle('breadcrumbs.enabled', SettingGroup.Workbench, true),
  number('workbench.tree.indent', SettingGroup.Workbench, 8, 4, 40),
  choice('workbench.tree.renderIndentGuides', SettingGroup.Workbench, ['none', 'onHover', 'always'], 'always'),

  toggle('jsonCode.autoUpdate', SettingGroup.Update, true),
]);

export const EDITOR_DEFAULTS = Object.freeze({
  'editor.tabSize': 2,
  'editor.detectIndentation': false,
  'editor.largeFileOptimizations': false,
  'editor.maxTokenizationLineLength': 200000,
  'editor.foldingMaximumRegions': 65000,
  'editor.guides.bracketPairs': 'active',
  'editor.guides.bracketPairsHorizontal': false,
  'editor.unicodeHighlight.ambiguousCharacters': false,
  'editor.unicodeHighlight.invisibleCharacters': true,
  'editor.stickyScroll.maxLineCount': 6,
  'editor.quickSuggestions': Object.freeze({ other: 'on', comments: 'off', strings: 'on' }),
});

export const COMMON_KEYS = Object.freeze([
  'workbench.colorTheme',
  'editor.fontSize',
  'editor.fontFamily',
  'editor.fontLigatures',
  'editor.tabSize',
  'editor.wordWrap',
  'editor.minimap.enabled',
  'editor.stickyScroll.enabled',
  'editor.guides.bracketPairs',
  'editor.renderWhitespace',
  'editor.cursorSmoothCaretAnimation',
  'editor.smoothScrolling',
  'jsonCode.hints.size',
  'jsonCode.hints.closingKey',
  'jsonCode.hints.arrayIndex',
  'jsonCode.keysByBracketColor',
  'jsonCode.format.compactArrays',
  'jsonCode.foldLevel',
  'jsonCode.language',
]);
