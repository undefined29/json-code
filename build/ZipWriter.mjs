import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const UTF8_FLAG = 0x0800;
const DEFLATED = 8;

export class ZipWriter {
  constructor() {
    this.parts = [];
    this.directory = [];
    this.offset = 0;
  }

  push(buffer) {
    this.parts.push(buffer);
    this.offset += buffer.length;
  }

  static header(signature, layout) {
    const buffer = Buffer.alloc(4 + layout.reduce((total, [size]) => total + size, 0));
    buffer.writeUInt32LE(signature, 0);
    let position = 4;
    for (const [size, value] of layout) {
      buffer.writeUIntLE(value, position, size);
      position += size;
    }
    return buffer;
  }

  static timestamp(date) {
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    return [time, day];
  }

  add(name, content, date = new Date()) {
    const title = Buffer.from(name.replaceAll('\\', '/'));
    const data = zlib.deflateRawSync(content, { level: 9 });
    const [time, day] = ZipWriter.timestamp(date);
    const shared = [[2, 20], [2, UTF8_FLAG], [2, DEFLATED], [2, time], [2, day], [4, zlib.crc32(content)], [4, data.length], [4, content.length], [2, title.length], [2, 0]];
    this.directory.push(Buffer.concat([ZipWriter.header(0x02014b50, [[2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, this.offset]]), title]));
    this.push(ZipWriter.header(0x04034b50, shared));
    this.push(title);
    this.push(data);
  }

  async addDirectory(source, prefix, accepts = () => true) {
    const entries = await fs.readdir(source, { recursive: true, withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name));
    for (const file of files.sort()) {
      const relative = path.relative(source, file).replaceAll('\\', '/');
      if (accepts(relative)) this.add(`${prefix}${relative}`, await fs.readFile(file));
    }
  }

  finish() {
    const start = this.offset;
    const directory = Buffer.concat(this.directory);
    const count = this.directory.length;
    this.push(directory);
    this.push(ZipWriter.header(0x06054b50, [[2, 0], [2, 0], [2, count], [2, count], [4, directory.length], [4, start], [2, 0]]));
    return Buffer.concat(this.parts);
  }
}
