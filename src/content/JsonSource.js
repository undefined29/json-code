const JSON_TYPE = /^(?:application|text)\/(?:[\w.-]+\+)?(?:json5?|jsonc|ld\+json|x-ndjson|ndjson|jsonl|json-lines|json-seq|geo\+json|manifest\+json)$/i;
const SCRIPT_TYPE = /^(?:application|text)\/(?:x-)?(?:javascript|ecmascript)$/i;
const LINES_TYPE = /ndjson|jsonl|json-lines|json-seq/i;
const JSON_NAME = /\.(?:json|jsonc|json5|geojson|topojson|webmanifest|har|ndjson|jsonl|ipynb|map|code-workspace)$/i;
const LINES_NAME = /\.(?:ndjson|jsonl)$/i;
const COMMENTS_NAME = /(?:\.(?:jsonc|json5|code-workspace)|(?:^|\/)(?:tsconfig|jsconfig)[^/]*\.json|\/\.vscode\/[^/]+\.json|\.(?:eslintrc|babelrc|swcrc)(?:\.json)?)$/i;
const PROTECTION = /^\s*(?:\)\]\}'?,?|while\s*\(\s*1\s*\)\s*;|for\s*\(\s*;\s*;\s*\)\s*;|\{\}\s*&&)\s*/;
const CALLBACK_START = /^[\s;]*(?:\/\*[^]{0,200}?\*\/\s*)?(?:typeof [\w$.]+ === 'function' && )?[\w$.[\]"']{1,120}\s*\(\s*(?=[[{])/;
const CALLBACK_END = /\)\s*;?\s*$/;

export class JsonSource {
  constructor({ contentType, url, text }) {
    this.contentType = contentType.split(';')[0].trim();
    this.url = url;
    this.path = JsonSource.pathOf(url);
    this.original = text;
  }

  static pathOf(url) {
    try {
      return decodeURIComponent(new URL(url).pathname);
    } catch {
      return url;
    }
  }

  static looksPromising(contentType, url) {
    const type = contentType.split(';')[0].trim();
    return JSON_TYPE.test(type) || (type === 'text/plain' && JSON_NAME.test(JsonSource.pathOf(url)));
  }

  get hasJsonType() {
    return JSON_TYPE.test(this.contentType);
  }

  get isLines() {
    return LINES_TYPE.test(this.contentType) || LINES_NAME.test(this.path);
  }

  get allowsComments() {
    return COMMENTS_NAME.test(this.path);
  }

  extract() {
    const text = this.original;
    if (this.hasJsonType) return this.fromTrustedType(text);
    if (SCRIPT_TYPE.test(this.contentType)) return this.fromCallback(text);
    if (this.contentType === 'text/plain' && JSON_NAME.test(this.path)) return JsonSource.startsLikeJson(text) ? text : null;
    return JsonSource.isValid(text) ? text : null;
  }

  fromTrustedType(text) {
    const unprotected = text.replace(PROTECTION, (match) => (match.trim() ? '' : match));
    if (JsonSource.startsLikeJson(unprotected)) return unprotected;
    return JsonSource.unwrapString(unprotected) ?? this.fromCallback(unprotected);
  }

  fromCallback(text) {
    const start = CALLBACK_START.exec(text.slice(0, 400));
    if (!start || !CALLBACK_END.test(text.slice(-40))) return null;
    const body = text.slice(start[0].length, text.lastIndexOf(')'));
    return JsonSource.isValid(body) ? body : null;
  }

  static startsLikeJson(text) {
    return /^[\s\ufeff]*(?:[[{]|\/[/*])/.test(text.slice(0, 4000));
  }

  static isValid(text) {
    if (!/^[\s\ufeff]*[[{]/.test(text.slice(0, 1000))) return false;
    try {
      const value = JSON.parse(text.replace(/^\ufeff/, ''));
      return Boolean(value) && Object.keys(value).length > 0;
    } catch {
      return false;
    }
  }

  static unwrapString(text) {
    if (!/^\s*"/.test(text.slice(0, 100))) return null;
    let value = text;
    for (let round = 0; round < 4; round++) {
      try {
        value = JSON.parse(value);
      } catch {
        return null;
      }
      if (typeof value !== 'string') return null;
      if (JsonSource.isValid(value)) return value;
    }
    return null;
  }

  get name() {
    const last = this.path.split('/').filter(Boolean).pop();
    if (last) return last;
    try {
      return new URL(this.url).host || 'response.json';
    } catch {
      return 'response.json';
    }
  }
}
