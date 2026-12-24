import { I18n } from '../../shared/I18n.js';

const EARLIEST = Date.UTC(2000, 0, 1);
const LATEST = Date.UTC(2100, 0, 1);
const ISO = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:[.,]\d{1,9})?)?\s*(?:Z|[+-]\d{2}:?\d{2})?)?$/i;
const UNITS = [
  ['year', 31536000],
  ['month', 2592000],
  ['week', 604800],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

export class TimeReader {
  constructor(timeZone) {
    this.timeZone = TimeReader.isKnownZone(timeZone) ? timeZone : undefined;
  }

  static isKnownZone(timeZone) {
    if (!timeZone) return false;
    try {
      return Boolean(new Intl.DateTimeFormat('en', { timeZone }));
    } catch {
      return false;
    }
  }

  read(value, isNumber) {
    const moment = isNumber ? this.fromNumber(value) : this.fromText(value);
    if (moment === null) return null;
    return `${this.format(moment.time, moment.dateOnly)} (${this.relative(moment.time)})`;
  }

  fromNumber(value) {
    if (!Number.isFinite(value) || value <= 0) return null;
    for (const scale of [1000, 1, 0.001]) {
      const time = value * scale;
      if (time >= EARLIEST && time <= LATEST) return { time, dateOnly: false };
    }
    return null;
  }

  fromText(value) {
    if (/^\d{10}(?:\d{3})?$/.test(value)) return this.fromNumber(Number(value));
    if (!ISO.test(value)) return null;
    const time = Date.parse(value.replace(' ', 'T').replace(',', '.'));
    return Number.isNaN(time) ? null : { time, dateOnly: value.length === 10 };
  }

  format(time, dateOnly) {
    const options = dateOnly
      ? { dateStyle: 'full', timeZone: 'UTC' }
      : { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', timeZone: this.timeZone, timeZoneName: 'short' };
    return new Intl.DateTimeFormat(I18n.locale, options).format(time);
  }

  relative(time) {
    const seconds = Math.round((time - Date.now()) / 1000);
    const [unit, size] = UNITS.find(([, length]) => Math.abs(seconds) >= length) ?? UNITS.at(-1);
    return new Intl.RelativeTimeFormat(I18n.locale, { numeric: 'auto' }).format(Math.round(seconds / size), unit);
  }
}
