export class MatchExcerpt {
  static of(text, { start, end }, from, to, { before = 24, after = 120 } = {}) {
    const first = Math.max(from, start - before);
    const last = Math.min(to, end + after);
    const lead = first > from ? '…' : '';
    const excerpt = `${lead}${text.slice(first, last)}`;
    const shift = first - lead.length;
    return { text: excerpt, start: Math.max(0, start - shift), end: Math.min(excerpt.length, end - shift) };
  }
}
