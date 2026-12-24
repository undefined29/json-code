const HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export class ColorValue {
  constructor(red, green, blue, alpha = 255) {
    this.red = red;
    this.green = green;
    this.blue = blue;
    this.alpha = alpha;
  }

  static isValid(text) {
    return typeof text === 'string' && HEX.test(text.trim());
  }

  static parse(text) {
    if (!ColorValue.isValid(text)) return null;
    let digits = text.trim().slice(1);
    if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join('');
    const channel = (index) => parseInt(digits.slice(index * 2, index * 2 + 2), 16);
    return new ColorValue(channel(0), channel(1), channel(2), digits.length === 8 ? channel(3) : 255);
  }

  static normalize(text) {
    return ColorValue.parse(text)?.toString() ?? null;
  }

  withAlpha(alpha) {
    return new ColorValue(this.red, this.green, this.blue, Math.round(Math.min(1, Math.max(0, alpha)) * 255));
  }

  over(background) {
    const weight = this.alpha / 255;
    const mix = (front, back) => Math.round(front * weight + back * (1 - weight));
    return new ColorValue(mix(this.red, background.red), mix(this.green, background.green), mix(this.blue, background.blue));
  }

  get luminance() {
    const linear = [this.red, this.green, this.blue].map((value) => {
      const share = value / 255;
      return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  }

  get isDark() {
    return this.luminance < 0.2;
  }

  get rgb() {
    return `#${[this.red, this.green, this.blue].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  }

  toString() {
    return this.alpha === 255 ? this.rgb : `${this.rgb}${this.alpha.toString(16).padStart(2, '0')}`;
  }
}
