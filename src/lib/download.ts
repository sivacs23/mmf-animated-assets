import { baseName, type Asset, type Choice } from "@/lib/assets"

/** Opened by double-click: browsers show files instead of saving them and block fetch, so the bytes come from a script in local/. */
export const OFFLINE = location.protocol === "file:"

function loadScript(src: string) {
  return new Promise<void>((ok, fail) => {
    const s = document.createElement("script")
    s.src = src
    s.onload = () => {
      s.remove()
      ok()
    }
    s.onerror = () => {
      s.remove()
      fail(new Error(src))
    }
    document.head.appendChild(s)
  })
}

async function bytes(c: Choice, a: Asset): Promise<Uint8Array> {
  if (!OFFLINE) {
    const r = await fetch(`files/${a.path}`)
    if (!r.ok) throw new Error(`${r.status} ${a.path}`)
    return new Uint8Array(await r.arrayBuffer())
  }
  const id = baseName(c)
  if (!window.MOMO_LOCAL?.[id]) {
    window.MOMO_LOCAL = {} // keep one selection in memory
    await loadScript(`local/${id}.js`)
  }
  const s = atob(window.MOMO_LOCAL![id][a.file])
  const u = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return u
}

function save(parts: BlobPart[], name: string, type = "application/octet-stream") {
  const url = URL.createObjectURL(new Blob(parts, { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function saveOne(c: Choice, a: Asset) {
  save([(await bytes(c, a)) as BlobPart], a.file)
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n >>> 0
})
function crc32(b: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** Zip of the current selection only. Files are stored as they are: they are already compressed. */
export async function saveAll(c: Choice, list: Asset[]) {
  const body: BlobPart[] = [],
    index: BlobPart[] = []
  let at = 0,
    indexSize = 0
  for (const a of list) {
    const data = await bytes(c, a),
      name = new TextEncoder().encode(a.file)
    const head = new DataView(new ArrayBuffer(26))
    head.setUint16(0, 20, true)
    head.setUint16(8, 0x21, true) // 1 Jan 1980
    head.setUint32(10, crc32(data), true)
    head.setUint32(14, data.length, true)
    head.setUint32(18, data.length, true)
    head.setUint16(22, name.length, true)
    const tail = new DataView(new ArrayBuffer(14))
    tail.setUint32(10, at, true)
    body.push(new Uint8Array([80, 75, 3, 4]), head.buffer as ArrayBuffer, name as BlobPart, data as BlobPart)
    index.push(
      new Uint8Array([80, 75, 1, 2, 20, 0]),
      head.buffer as ArrayBuffer,
      tail.buffer as ArrayBuffer,
      name as BlobPart,
    )
    at += 30 + name.length + data.length
    indexSize += 46 + name.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, list.length, true)
  end.setUint16(10, list.length, true)
  end.setUint32(12, indexSize, true)
  end.setUint32(16, at, true)
  save([...body, ...index, end.buffer as ArrayBuffer], `${baseName(c)}.zip`, "application/zip")
}
