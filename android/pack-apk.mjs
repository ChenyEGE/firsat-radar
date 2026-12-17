/**
 * İmzasız APK paketleyici (bağımlılıksız).
 *   node android/pack-apk.mjs <base.apk> <classes.dex> <out-unsigned.apk>
 *
 * - aapt2'nin base.apk içindeki girişlerini ham (yeniden sıkıştırmadan) kopyalar,
 *   dosya adlarındaki ters bölüleri ileri bölüye çevirir (Windows aapt2 hatası).
 * - classes.dex'i ekler (deflate).
 * - resources.arsc ve AndroidManifest.xml STORED (sıkıştırılmamış) kalır.
 *   Android 11+ (targetSdk 30+) resources.arsc'ın sıkıştırılmamış ve 4 bayt hizalı
 *   olmasını zorunlu tutar; aksi halde kurulum INSTALL_FAILED_INVALID_APK ile reddedilir.
 */
import fs from 'node:fs'
import zlib from 'node:zlib'

const [, , basePath, dexPath, outPath] = process.argv
if (!basePath || !dexPath || !outPath) {
  console.error('kullanım: node pack-apk.mjs <base.apk> <classes.dex> <out.apk>')
  process.exit(1)
}

// ---------- CRC32 ----------
const crcTable = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// ---------- basit zip okuyucu ----------
function readZip(buf) {
  // EOCD imzasını sondan ara
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('EOCD bulunamadı')
  const count = buf.readUInt16LE(eocd + 10)
  const cdOffset = buf.readUInt32LE(eocd + 16)
  const entries = []
  let p = cdOffset
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Central directory bozuk')
    const flags = buf.readUInt16LE(p + 8)
    const method = buf.readUInt16LE(p + 10)
    const time = buf.readUInt16LE(p + 12)
    const date = buf.readUInt16LE(p + 14)
    const crc = buf.readUInt32LE(p + 16)
    const compSize = buf.readUInt32LE(p + 20)
    const uncompSize = buf.readUInt32LE(p + 24)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const intAttr = buf.readUInt16LE(p + 36)
    const extAttr = buf.readUInt32LE(p + 38)
    const localOffset = buf.readUInt32LE(p + 42)
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8')
    // yerel başlıktan veri başlangıcı
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`local header yok: ${name}`)
    const lNameLen = buf.readUInt16LE(localOffset + 26)
    const lExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + lNameLen + lExtraLen
    const data = buf.subarray(dataStart, dataStart + compSize)
    entries.push({ name, method, time, date, crc, compSize, uncompSize, flags, intAttr, extAttr, data })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

// ---------- zip yazıcı ----------
function writeZip(entries) {
  const chunks = []
  const central = []
  let offset = 0
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8')
    const flags = (e.flags | 0x0800) & ~0x0008 // UTF-8 ad + data descriptor bayrağını kaldır
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed
    local.writeUInt16LE(flags, 6)
    local.writeUInt16LE(e.method, 8)
    local.writeUInt16LE(e.time, 10)
    local.writeUInt16LE(e.date, 12)
    local.writeUInt32LE(e.crc >>> 0, 14)
    local.writeUInt32LE(e.data.length, 18)
    local.writeUInt32LE(e.uncompSize, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    chunks.push(local, nameBuf, e.data)

    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(0x031e, 4) // made by: unix, 3.0
    c.writeUInt16LE(20, 6)
    c.writeUInt16LE(flags, 8)
    c.writeUInt16LE(e.method, 10)
    c.writeUInt16LE(e.time, 12)
    c.writeUInt16LE(e.date, 14)
    c.writeUInt32LE(e.crc >>> 0, 16)
    c.writeUInt32LE(e.data.length, 20)
    c.writeUInt32LE(e.uncompSize, 24)
    c.writeUInt16LE(nameBuf.length, 28)
    c.writeUInt16LE(0, 30)
    c.writeUInt16LE(0, 32)
    c.writeUInt16LE(0, 34)
    c.writeUInt16LE(e.intAttr ?? 0, 36)
    c.writeUInt32LE(e.extAttr ?? 0, 38)
    c.writeUInt32LE(offset, 42)
    central.push(c, nameBuf)

    offset += local.length + nameBuf.length + e.data.length
  }
  const cdBuf = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...chunks, cdBuf, eocd])
}

// ---------- ana iş ----------
const base = fs.readFileSync(basePath)
const src = readZip(base)
const out = []

for (const e of src) {
  const name = e.name.replace(/\\/g, '/')
  if (name.startsWith('META-INF/')) continue
  // aapt2'nin STORED bıraktığı girişler ve kritik dosyalar STORED kalır
  const forceStore = name === 'resources.arsc' || name === 'AndroidManifest.xml'
  let { method, data, uncompSize, crc } = e
  if (forceStore && method !== 0) {
    // (teorik durum) deflate ise aç ve stored yaz
    const raw = zlib.inflateRawSync(data)
    method = 0
    data = raw
    uncompSize = raw.length
    crc = crc32(raw)
  }
  out.push({ name, method, time: e.time, date: e.date, crc, uncompSize, flags: e.flags, extAttr: e.extAttr, data })
}

// classes.dex ekle (deflate)
const dex = fs.readFileSync(dexPath)
const dexCompressed = zlib.deflateRawSync(dex, { level: 9 })
out.push({
  name: 'classes.dex',
  method: 8,
  time: out[0]?.time ?? 0,
  date: out[0]?.date ?? 0,
  crc: crc32(dex),
  uncompSize: dex.length,
  flags: 0x0800,
  extAttr: 0,
  data: dexCompressed,
})

// STORED girişler önce yazılmazsa zipalign yine hizalar; sıra önemli değil
const result = writeZip(out)
fs.writeFileSync(outPath, result)

const arsc = out.find((e) => e.name === 'resources.arsc')
console.log(
  `[pack] ${outPath} — ${out.length} giriş, ${(result.length / 1024).toFixed(0)} KB, resources.arsc=${arsc?.method === 0 ? 'STORED' : 'DEFLATE!'}`,
)
if (!arsc || arsc.method !== 0) {
  console.error('[pack] HATA: resources.arsc STORED değil')
  process.exit(1)
}
