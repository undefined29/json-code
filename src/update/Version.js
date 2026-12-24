export class Version {
  static isValid(text) {
    return typeof text === 'string' && /^\d{1,5}(?:\.\d{1,5}){0,3}$/.test(text);
  }

  static compare(left, right) {
    const [first, second] = [left, right].map((text) => text.split('.').map(Number));
    for (let index = 0; index < 4; index++) {
      const difference = (first[index] ?? 0) - (second[index] ?? 0);
      if (difference !== 0) return Math.sign(difference);
    }
    return 0;
  }

  static isNewer(candidate, current) {
    return Version.compare(candidate, current) > 0;
  }
}
