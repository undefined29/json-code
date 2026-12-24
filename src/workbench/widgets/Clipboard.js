export class Clipboard {
  static async write(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      Clipboard.writeWithSelection(text);
    }
  }

  static writeWithSelection(text) {
    const { activeElement } = document;
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;top:0;left:-9999px';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    activeElement?.focus?.();
  }

  static async read() {
    try {
      return await navigator.clipboard.readText();
    } catch {
      return Clipboard.readWithPaste();
    }
  }

  static readWithPaste() {
    const { activeElement } = document;
    const area = document.createElement('textarea');
    area.style.cssText = 'position:fixed;top:0;left:-9999px';
    document.body.append(area);
    area.focus();
    document.execCommand('paste');
    const { value } = area;
    area.remove();
    activeElement?.focus?.();
    return value;
  }
}
