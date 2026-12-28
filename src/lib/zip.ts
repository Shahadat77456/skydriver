// Minimal ZIP writer (store method, no compression). Dependency-free.
// Produces a valid .zip Blob from a list of {name, data} entries.

export type ZipEntry = { name: string; data: Uint8Array };

const CRC_TABLE: number[] = (() => {
  const t = new Array<number>(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

function writeU16(buf: Uint8Array, off: number, v: number) {
  buf[off] = v & 0xff;
  buf[off + 1] = (v >>> 8) & 0xff;
}

function writeU32(buf: Uint8Array, off: number, v: number) {
  buf[off] = v & 0xff;
  buf[off + 1] = (v >>> 8) & 0xff;
  buf[off + 2] = (v >>> 16) & 0xff;
  buf[off + 3] = (v >>> 24) & 0xff;
}

export function createZip(entries: ZipEntry[]): Blob {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBytes = utf8(e.name);
    const crc = crc32(e.data);
    const size = e.data.length;

    // Local file header (30 bytes).
    const local = new Uint8Array(30 + nameBytes.length);
    writeU32(local, 0, 0x04034b50);
    writeU16(local, 4, 20); // version needed
    writeU16(local, 6, 0); // flags
    writeU16(local, 8, 0); // method = store
    writeU16(local, 10, 0); // mod time
    writeU16(local, 12, 0); // mod date
    writeU32(local, 14, crc);
    writeU32(local, 18, size); // compressed size
    writeU32(local, 22, size); // uncompressed size
    writeU16(local, 26, nameBytes.length);
    writeU16(local, 28, 0); // extra len
    local.set(nameBytes, 30);

    parts.push(local);
    parts.push(e.data);

    // Central directory entry.
    const cd = new Uint8Array(46 + nameBytes.length);
    writeU32(cd, 0, 0x02014b50);
    writeU16(cd, 4, 20); // version made by
    writeU16(cd, 6, 20); // version needed
    writeU16(cd, 8, 0); // flags
    writeU16(cd, 10, 0); // method = store
    writeU16(cd, 12, 0); // mod time
    writeU16(cd, 14, 0); // mod date
    writeU32(cd, 16, crc);
    writeU32(cd, 20, size); // compressed size
    writeU32(cd, 24, size); // uncompressed size
    writeU16(cd, 28, nameBytes.length);
    writeU16(cd, 30, 0); // extra len
    writeU16(cd, 32, 0); // comment len
    writeU16(cd, 34, 0); // disk number
    writeU16(cd, 36, 0); // internal attrs
    writeU32(cd, 38, 0); // external attrs
    writeU32(cd, 42, offset); // local header offset
    cd.set(nameBytes, 46);
    central.push(cd);

    offset += local.length + e.data.length;
  }

  const centralOffset = offset;
  let centralSize = 0;
  for (const c of central) centralSize += c.length;

  // End of central directory record.
  const eocd = new Uint8Array(22);
  writeU32(eocd, 0, 0x06054b50);
  writeU16(eocd, 4, 0); // disk number
  writeU16(eocd, 6, 0); // disk with cd
  writeU16(eocd, 8, entries.length); // entries on this disk
  writeU16(eocd, 10, entries.length); // total entries
  writeU32(eocd, 12, centralSize);
  writeU32(eocd, 16, centralOffset);
  writeU16(eocd, 20, 0); // comment len

  // Assemble final buffer.
  const total =
    parts.reduce((a, b) => a + b.length, 0) +
    central.reduce((a, b) => a + b.length, 0) +
    eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const c of central) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(eocd, pos);

  return new Blob([out], { type: "application/zip" });
}

export function textToBytes(s: string): Uint8Array {
  return utf8(s);
}
