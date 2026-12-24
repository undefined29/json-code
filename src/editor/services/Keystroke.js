import { KeyCodeUtils } from 'monaco-editor/base/common/keyCodes.js';
import { KeyCodeChord, Keybinding } from 'monaco-editor/base/common/keybindings.js';
import { isMacintosh } from 'monaco-editor/base/common/platform.js';

const MODIFIERS = new Map([
  ['ctrl', 'ctrl'],
  ['control', 'ctrl'],
  ['shift', 'shift'],
  ['alt', 'alt'],
  ['option', 'alt'],
  ['meta', 'meta'],
  ['cmd', 'meta'],
  ['command', 'meta'],
  ['win', 'meta'],
]);

export class Keystroke {
  static parse(text) {
    const chords = String(text ?? '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => Keystroke.parseChord(part));
    return chords.length > 0 && chords.every(Boolean) ? new Keybinding(chords) : null;
  }

  static parseChord(text) {
    const pressed = { ctrl: false, shift: false, alt: false, meta: false };
    let rest = text;
    for (;;) {
      const match = /^([a-z]+)[+-](?=.)/.exec(rest);
      const modifier = match && MODIFIERS.get(match[1]);
      if (!modifier) break;
      pressed[modifier] = true;
      rest = rest.slice(match[0].length);
    }
    const code = KeyCodeUtils.fromUserSettings(rest);
    return code ? new KeyCodeChord(pressed.ctrl, pressed.shift, pressed.alt, pressed.meta, code) : null;
  }

  static forPlatform(text) {
    return isMacintosh ? text.replace(/\bctrl\b/g, 'cmd') : text;
  }
}
