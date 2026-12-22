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
