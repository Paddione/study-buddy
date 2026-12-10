/**
 * Minimales ZIP (PKZIP 2.0) ohne Abhängigkeiten: Deflate über `node:zlib`, kein ZIP64, keine
 * Verschlüsselung. Reicht für Lernpakete (einige hundert Dateien, zweistellige MB).
 */
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

export interface ZipEntry {
  name: string;
  data: Buffer;
}

export interface ReadLimits {
  /** Höchstzahl der Einträge. */
  maxEntries: number;
  /** Höchste Summe der entpackten Größen in Byte. */
  maxTotalBytes: number;
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8 = 0x0800;

function dosTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export function writeZip(entries: ZipEntry[], now = new Date()): Buffer {
  const { time, date } = dosTime(now);
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const packed = deflateRawSync(e.data);
    const store = packed.length >= e.data.length;
    const body = store ? e.data : packed;
    const crc = crc32(e.data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(LOCAL, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(UTF8, 6);
    head.writeUInt16LE(store ? 0 : 8, 8);
    head.writeUInt16LE(time, 10);
    head.writeUInt16LE(date, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(body.length, 18);
    head.writeUInt32LE(e.data.length, 22);
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(0, 28);
    locals.push(head, name, body);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(CENTRAL, 0);
    // erstellt unter Unix (3): Entpacker lesen Namen dann als UTF-8 statt CP437
    cen.writeUInt16LE((3 << 8) | 20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(UTF8, 8);
    cen.writeUInt16LE(store ? 0 : 8, 10);
    cen.writeUInt16LE(time, 12);
    cen.writeUInt16LE(date, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(e.data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(0o100644 * 0x10000, 38);
    cen.writeUInt32LE(offset, 42);
    centrals.push(cen, name);
    offset += head.length + name.length + body.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

export class ZipError extends Error {}

/** Liest alle Dateieinträge (Ordnereinträge werden übersprungen) und prüft CRC und Größen. */
export function readZip(buf: Buffer, limits: ReadLimits): ZipEntry[] {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === END) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('Keine ZIP-Datei.');
  const count = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  let p = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff || p + cdSize > eocd) throw new ZipError('ZIP64 oder beschädigtes Inhaltsverzeichnis wird nicht unterstützt.');
  if (count > limits.maxEntries) throw new ZipError(`Zu viele Einträge (${count}).`);
  const out: ZipEntry[] = [];
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== CENTRAL) throw new ZipError('Beschädigtes Inhaltsverzeichnis.');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const loc = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    p += 46 + nlen + xlen + clen;
    if (flags & 1) throw new ZipError(`${name}: verschlüsselte Einträge werden nicht unterstützt.`);
    if (name.endsWith('/')) continue;
    if (method !== 0 && method !== 8) throw new ZipError(`${name}: Kompressionsverfahren ${method} wird nicht unterstützt.`);
    total += usize;
    if (total > limits.maxTotalBytes) throw new ZipError('Entpackt zu groß.');
    if (buf.readUInt32LE(loc) !== LOCAL) throw new ZipError(`${name}: beschädigter Eintrag.`);
    const start = loc + 30 + buf.readUInt16LE(loc + 26) + buf.readUInt16LE(loc + 28);
    const body = buf.subarray(start, start + csize);
    if (body.length !== csize) throw new ZipError(`${name}: abgeschnitten.`);
    const data = method === 0 ? Buffer.from(body) : inflateRawSync(body, { maxOutputLength: Math.max(usize, 1) });
    if (data.length !== usize || crc32(data) !== crc) throw new ZipError(`${name}: Prüfsumme stimmt nicht.`);
    out.push({ name, data });
  }
  return out;
}
