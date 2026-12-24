import { I18n, t } from '../../shared/I18n.js';

export class ResponseInfo {
  constructor(entry) {
    this.status = entry?.responseStatus ?? 0;
    this.duration = entry ? Math.max(0, Math.round(entry.responseEnd - entry.startTime)) : 0;
    this.waiting = entry ? Math.max(0, Math.round(entry.responseStart - entry.requestStart)) : 0;
    this.size = entry?.decodedBodySize ?? 0;
    this.compressed = entry?.encodedBodySize ?? 0;
    this.protocol = entry?.nextHopProtocol ?? '';
  }

  static current() {
    return new ResponseInfo(performance.getEntriesByType('navigation')[0]);
  }

  static formatSize(bytes) {
    const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'];
    const power = Math.min(units.length - 1, bytes > 0 ? Math.floor(Math.log(bytes) / Math.log(1024)) : 0);
    return new Intl.NumberFormat(I18n.locale, { style: 'unit', unit: units[power], unitDisplay: 'narrow', maximumFractionDigits: power > 0 ? 1 : 0 }).format(bytes / 1024 ** power);
  }

  get summary() {
    const parts = [this.status > 0 && String(this.status), this.duration > 0 && t('response.duration', { count: this.duration })];
    return parts.filter(Boolean).join(' · ');
  }

  get details() {
    return [
      this.status > 0 && t('response.status', { status: String(this.status) }),
      this.waiting > 0 && t('response.waiting', { count: this.waiting }),
      this.size > 0 && t('response.size', { size: ResponseInfo.formatSize(this.size) }),
      this.compressed > 0 && this.compressed < this.size && t('response.compressed', { size: ResponseInfo.formatSize(this.compressed) }),
      this.protocol && t('response.protocol', { name: this.protocol }),
      t('response.refresh'),
    ]
      .filter(Boolean)
      .join('\n');
  }
}
