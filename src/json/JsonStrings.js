const HIDDEN = /[\u0000-\u001f"\\\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/;
const ESCAPE = /\\(?:u([dD][89abAB][0-9a-fA-F]{2})\\u([dD][c-fC-F][0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|([^u]))/g;

const VALID_ESCAPE = /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/g;
const FORBIDDEN = /[\u0000-\u001f\\"]/;

export class JsonStrings {
  static isValid(raw) {
    if (raw.length < 2 || raw.charCodeAt(0) !== 34 || raw.charCodeAt(raw.length - 1) !== 34) return false;
    const body = raw.slice(1, -1);
    return !FORBIDDEN.test(body.includes('\\') ? body.replace(VALID_ESCAPE, '') : body);
  }

  static decode(raw) {
    if (raw.length < 2) return raw;
    if (raw.charCodeAt(0) === 34) {
      try {
        return JSON.parse(raw);
      } catch {
        return raw.slice(1, raw.endsWith('"') ? -1 : undefined);
      }
    }
    if (raw.charCodeAt(0) === 39) return JsonStrings.decodeSingleQuoted(raw);
    return raw;
  }

  static decodeSingleQuoted(raw) {
    const body = raw.slice(1, raw.endsWith("'") ? -1 : undefined);
    const quoted = `"${body.replace(/\\'/g, "'").replace(/(^|[^\\])"/g, '$1\\"')}"`;
    try {
      return JSON.parse(quoted);
    } catch {
      return body;
    }
  }

  static prettifyEscapes(raw) {
    if (raw.indexOf('\\') === -1) return raw;
    return raw.replace(ESCAPE, (match, high, low, unit, simple) => {
      if (simple !== undefined) return simple === '/' ? '/' : match;
      if (high) return String.fromCharCode(parseInt(high, 16), parseInt(low, 16));
      const code = parseInt(unit, 16);
      if (code >= 0xd800 && code <= 0xdfff) return match;
      const char = String.fromCharCode(code);
      return HIDDEN.test(char) ? match : char;
    });
  }
}
