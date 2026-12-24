import { ru } from '../locales/ru.js';
import { en } from '../locales/en.js';

const LOCALES = { ru, en };
const RUSSIAN_SPEAKING = /^(ru|uk|be|kk)\b/i;

export class I18n {
  static messages = en;
  static locale = 'en';

  static use(setting) {
    I18n.locale = I18n.resolve(setting);
    I18n.messages = LOCALES[I18n.locale];
    I18n.plural = new Intl.PluralRules(I18n.locale);
    I18n.number = new Intl.NumberFormat(I18n.locale);
  }

  static resolve(setting, languages = I18n.browserLanguages()) {
    if (LOCALES[setting]) return setting;
    return languages.some((language) => RUSSIAN_SPEAKING.test(language)) ? 'ru' : 'en';
  }

  static browserLanguages() {
    return [globalThis.chrome?.i18n?.getUILanguage?.(), ...navigator.languages].filter(Boolean);
  }

  static text(key, values = {}) {
    const message = I18n.messages[key] ?? en[key] ?? key;
    if (typeof message === 'object') return I18n.fill(message[I18n.plural.select(values.count)] ?? message.other, values);
    return I18n.fill(message, values);
  }

  static fill(message, values) {
    return message.replace(/\{(\w+)\}/g, (match, name) => {
      const value = values[name];
      if (value === undefined) return match;
      return typeof value === 'number' ? I18n.number.format(value) : String(value);
    });
  }
}

I18n.use('en');

export const t = (key, values) => I18n.text(key, values);
