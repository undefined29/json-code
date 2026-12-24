const IDENTIFIER = /^[\p{L}_$][\p{L}\p{N}_$]*$/u;
const SIMPLE_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const PathFormat = Object.freeze({
  JavaScript: 'js',
  JsonPath: 'jsonpath',
  Python: 'python',
  Php: 'php',
  Jq: 'jq',
  Pointer: 'pointer',
});

export class JsonPath {
  constructor(segments) {
    this.segments = segments;
  }

  toString(format = PathFormat.JavaScript) {
    switch (format) {
      case PathFormat.JsonPath:
        return `$${this.join(IDENTIFIER, "'")}`;
      case PathFormat.Python:
        return this.segments.map((segment) => `[${this.quote(segment, '"')}]`).join('');
      case PathFormat.Php:
        return this.segments.map((segment) => `[${this.quote(segment, "'")}]`).join('');
      case PathFormat.Jq:
        return this.join(SIMPLE_KEY, '"').replace(/^(?!\.)/, '.');
      case PathFormat.Pointer:
        return this.segments.map((segment) => `/${String(segment).replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');
      default:
        return this.join(IDENTIFIER, '"').replace(/^\./, '');
    }
  }

  join(identifier, quote) {
    return this.segments
      .map((segment) => (typeof segment === 'string' && identifier.test(segment) ? `.${segment}` : `[${this.quote(segment, quote)}]`))
      .join('');
  }

  quote(segment, quote) {
    if (typeof segment === 'number') return String(segment);
    const body = JSON.stringify(segment).slice(1, -1);
    return quote === '"' ? `"${body}"` : `'${body.replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;
  }

  static parse(source) {
    const text = source.trim();
    if (text.startsWith('/')) return JsonPath.parsePointer(text);
    const segments = [];
    const pattern = /\s*(?:\.?\[\s*(?:(-?\d+)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')\s*\]|\.?([^.[\]"']+))/y;
    pattern.lastIndex = text.startsWith('$') ? 1 : 0;
    while (pattern.lastIndex < text.length) {
      const match = pattern.exec(text);
      if (!match) return null;
      if (match[1] !== undefined) segments.push(Number(match[1]));
      else if (match[2] !== undefined) segments.push(JSON.parse(`"${match[2]}"`));
      else if (match[3] !== undefined) segments.push(match[3].replace(/\\(.)/g, '$1'));
      else segments.push(match[4].trim());
    }
    return new JsonPath(segments);
  }

  static parsePointer(text) {
    return new JsonPath(
      text
        .slice(1)
        .split('/')
        .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
        .map((part) => (/^\d+$/.test(part) ? Number(part) : part)),
    );
  }
}
