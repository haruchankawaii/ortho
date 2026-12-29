/**
 * Zero-dependency pure TypeScript PKZIP (Store / Method 0) reader & writer for `.ortho.zip`
 * portable project bundles (`project.ortho.json` + revision snapshots + image trace + custom `.glb`).
 */

const CRC_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
  }
  CRC_TABLE[i] = c >>> 0
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export interface ZipEntryInput {
  name: string
  data: Uint8Array
}

/** Pack named files into a standard uncompressed PKZIP binary (`Uint8Array`). */
export function packOrthoZip(entries: ZipEntryInput[]): Uint8Array {
  const enc = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name)
    const data = entry.data
    const crc = crc32(data)
    const sz = data.length

    // Local File Header (30 bytes + filename + data)
    const lf = new Uint8Array(30 + nameBytes.length + sz)
    const lv = new DataView(lf.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true) // version needed 2.0
    lv.setUint16(6, 0x0800, true) // UTF-8 filename flag
    lv.setUint16(8, 0, true) // store (method 0)
    lv.setUint16(10, 0, true)
    lv.setUint16(12, 0, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, sz, true)
    lv.setUint32(22, sz, true)
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true)
    lf.set(nameBytes, 30)
    lf.set(data, 30 + nameBytes.length)
    locals.push(lf)

    // Central Directory Header (46 bytes + filename)
    const cd = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(cd.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, 0, true)
    cv.setUint16(14, 0, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, sz, true)
    cv.setUint32(24, sz, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint16(30, 0, true)
    cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true)
    cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, offset, true)
    cd.set(nameBytes, 46)
    centrals.push(cd)

    offset += lf.length
  }

  let cdSize = 0
  for (const cd of centrals) cdSize += cd.length

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true)
  ev.setUint16(6, 0, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, cdSize, true)
  ev.setUint32(16, offset, true)
  ev.setUint16(20, 0, true)

  const out = new Uint8Array(offset + cdSize + eocd.length)
  let pos = 0
  for (const lf of locals) { out.set(lf, pos); pos += lf.length }
  for (const cd of centrals) { out.set(cd, pos); pos += cd.length }
  out.set(eocd, pos)
  return out
}

/** Unpack a PKZIP (Store / Method 0) `.ortho.zip` archive into a filename -> bytes map. */
export function unpackOrthoZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>()
  const dec = new TextDecoder("utf-8")
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  // Locate EOCD signature `0x06054b50` near end of archive
  let eocdPos = -1
  const minPos = Math.max(0, bytes.length - 65558)
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i
      break
    }
  }
  if (eocdPos < 0) throw new Error("Berkas bukan arsip ZIP yang valid.")

  const totalEntries = view.getUint16(eocdPos + 10, true)
  let cdPos = view.getUint32(eocdPos + 16, true)

  for (let i = 0; i < totalEntries; i++) {
    if (cdPos + 46 > bytes.length || view.getUint32(cdPos, true) !== 0x02014b50) break
    const method = view.getUint16(cdPos + 10, true)
    const compSize = view.getUint32(cdPos + 20, true)
    const nameLen = view.getUint16(cdPos + 28, true)
    const extraLen = view.getUint16(cdPos + 30, true)
    const commentLen = view.getUint16(cdPos + 32, true)
    const localOff = view.getUint32(cdPos + 42, true)
    const name = dec.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen))
    cdPos += 46 + nameLen + extraLen + commentLen

    if (method !== 0) continue
    if (localOff + 30 > bytes.length || view.getUint32(localOff, true) !== 0x04034b50) continue
    const lfNameLen = view.getUint16(localOff + 26, true)
    const lfExtraLen = view.getUint16(localOff + 28, true)
    const dataStart = localOff + 30 + lfNameLen + lfExtraLen
    if (dataStart + compSize <= bytes.length) {
      out.set(name, bytes.slice(dataStart, dataStart + compSize))
    }
  }
  return out
}
