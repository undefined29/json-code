export class SiteRules {
  constructor(patterns) {
    this.patterns = patterns.filter((pattern) => typeof pattern === 'string' && pattern.trim()).map((pattern) => pattern.trim().toLowerCase());
  }

  matches(url) {
    let location;
    try {
      location = new URL(url);
    } catch {
      return false;
    }
    const { host, hostname, pathname, protocol } = location;
    if (protocol === 'file:') return this.patterns.includes('file://');
    return this.patterns.some((pattern) => {
      const rule = SiteRules.expression(pattern);
      return rule.test(`${host}${pathname}`) || rule.test(`${hostname}${pathname}`);
    });
  }

  static expression(pattern) {
    const rule = pattern.replace(/^[a-z]+:\/\//, '').replace(/\/$/, '');
    const source = rule.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp(`^${rule.includes('*') ? '' : '(?:.+\\.)?'}${source}(?:/.*)?$`, 'i');
  }

  static nameOf(url) {
    try {
      const { host, protocol } = new URL(url);
      return protocol === 'file:' ? 'file://' : host;
    } catch {
      return '';
    }
  }
}
