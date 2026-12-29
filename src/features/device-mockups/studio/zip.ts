/** Uncompressed ZIP writer: preserves successful PNGs without another dependency. */
export async function makeZip(files: { name: string; blob: Blob }[], isCancelled: () => boolean = () => false): Promise<Blob> {
  const encoder = new TextEncoder();
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const local: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const file of files) {
    if (isCancelled()) throw new DOMException("Export cancelled.", "AbortError");
    const name = encoder.encode(file.name.replace(/[^a-z0-9._-]/gi, "-"));
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    let crc = 0xffffffff;
    for (let index = 0; index < bytes.length; index += 1) {
      crc = table[(crc ^ bytes[index]) & 255] ^ (crc >>> 8);
      if (index > 0 && index % (1024 * 1024) === 0) { await new Promise<void>((resolve) => setTimeout(resolve, 0)); if (isCancelled()) throw new DOMException("Export cancelled.", "AbortError"); }
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = new Uint8Array(30 + name.length);
    const h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, bytes.length, true); h.setUint32(22, bytes.length, true); h.setUint16(26, name.length, true); header.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    const e = new DataView(entry.buffer);
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint32(16, crc, true); e.setUint32(20, bytes.length, true); e.setUint32(24, bytes.length, true); e.setUint16(28, name.length, true); e.setUint32(42, offset, true); entry.set(name, 46);
    local.push(header, file.blob); central.push(entry);
    offset += header.length + bytes.length; directorySize += entry.length;
  }
  const end = new Uint8Array(22);
  if (isCancelled()) throw new DOMException("Export cancelled.", "AbortError");
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true); view.setUint16(8, files.length, true); view.setUint16(10, files.length, true); view.setUint32(12, directorySize, true); view.setUint32(16, offset, true);
  return new Blob([...local, ...central, end], { type: "application/zip" });
}
