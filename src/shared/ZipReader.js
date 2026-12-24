const END_SIGNATURE = 0x06054b50;
const ENTRY_SIGNATURE = 0x02014b50;
const STORED = 0;
const DEFLATED = 8;

export class ZipReader {
  constructor(buffer) {
    this.source = new Uint8Array(buffer);
    this.view = new DataView(this.source.buffer, this.source.byteOffset, this.source.byteLength);
    this.entries = this.readDirectory();
  }

  static isZip(buffer) {
    const bytes = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
    return bytes[0] === 0x50 && bytes[1] === 0x4b;
  }

  readDirectory() {
    const { view } = this;
    let end = view.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== END_SIGNATURE) end--;
    if (end < 0) throw new Error('not-a-zip');
    const count = view.getUint16(end + 10, true);
    let offset = view.getUint32(end + 16, true);
    const entries = new Map();
    for (let index = 0; index < count && view.getUint32(offset, true) === ENTRY_SIGNATURE; index++) {
      const nameLength = view.getUint16(offset + 28, true);
      const name = new TextDecoder().decode(this.bytesAt(offset + 46, nameLength));
      entries.set(name, {
        method: view.getUint16(offset + 10, true),
        size: view.getUint32(offset + 20, true),
        header: view.getUint32(offset + 42, true),
      });
      offset += 46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
    }
    return entries;
  }

  get names() {
    return [...this.entries.keys()].filter((name) => !name.endsWith('/'));
  }

  has(name) {
    return this.entries.has(name);
  }

  async bytes(name) {
    const entry = this.entries.get(name);
    if (!entry) throw new Error(`missing ${name}`);
    const { view } = this;
    const start = entry.header + 30 + view.getUint16(entry.header + 26, true) + view.getUint16(entry.header + 28, true);
    const data = this.bytesAt(start, entry.size);
    if (entry.method === STORED) return data.slice();
    if (entry.method !== DEFLATED) throw new Error(`unsupported compression ${entry.method}`);
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async text(name) {
    return new TextDecoder().decode(await this.bytes(name));
  }

  bytesAt(start, size) {
    return this.source.subarray(start, start + size);
  }
}
