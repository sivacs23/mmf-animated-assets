// Runs before every build. Makes the page's file list, previews and the mini app kit from public/files and mini-app/. All of its output is git-ignored.
const fs = require("fs"),
  p = require("path"),
  z = require("zlib"),
  R = p.join(__dirname, ".."),
  A = p.join(R, "mini-app"),
  D = p.join(R, "public"),
  F = p.join(D, "files")
const ST = ["ready", "in_progress", "overdue", "loan_completed"],
  rd = (f) => fs.readFileSync(f)
fs.copyFileSync(p.join(A, "momo-player.js"), p.join(D, "assets/momo-player.js"))
for (const s of ST) {
  const o = {}
  for (const [e, m] of [
    [".avif.lottie", "application/octet-stream"],
    ["_preview.webp", "image/webp"],
    ["_still.png", "image/png"],
  ])
    o[`momo_${s}${e}`] = `data:${m};base64,` + rd(`${A}/momo_${s}${e}`).toString("base64")
  fs.writeFileSync(`${D}/assets/preview_${s}.js`, `(window.MOMO_DATA=window.MOMO_DATA||{}).${s}=${JSON.stringify(o)}`)
  fs.copyFileSync(`${A}/momo_${s}.webp.lottie`, `${D}/assets/momo_${s}.webp.lottie`) // preview fallback for browsers without AVIF
}
function zip(list) {
  const crc = (b) => z.crc32(b),
    L = [],
    C = []
  let off = 0
  for (const [name, b] of list) {
    const n = Buffer.from(name),
      d = z.deflateRawSync(b, { level: 6 }),
      m = d.length < b.length ? 8 : 0,
      x = m ? d : b,
      h = Buffer.alloc(26)
    h.writeUInt16LE(20, 0)
    h.writeUInt16LE(m, 4)
    h.writeUInt16LE(0x21, 8)
    h.writeUInt32LE(crc(b), 10)
    h.writeUInt32LE(x.length, 14)
    h.writeUInt32LE(b.length, 18)
    h.writeUInt16LE(n.length, 22)
    const o = Buffer.alloc(14)
    o.writeUInt32LE(off, 10)
    L.push(Buffer.from("PK\x03\x04"), h, n, x)
    C.push(Buffer.from("PK\x01\x02"), Buffer.from([20, 0]), h, o, n)
    off += 30 + n.length + x.length
  }
  const c = Buffer.concat(C),
    e = Buffer.alloc(22)
  e.write("PK\x05\x06", "latin1")
  e.writeUInt16LE(list.length, 8)
  e.writeUInt16LE(list.length, 10)
  e.writeUInt32LE(c.length, 12)
  e.writeUInt32LE(off, 16)
  return Buffer.concat([...L, c, e])
}
fs.mkdirSync(F, { recursive: true })
fs.writeFileSync(
  `${F}/momo_kbzpay_kit.zip`,
  zip(
    [
      "example.html",
      "momo-player.js",
      ...ST.flatMap((s) => [".avif.lottie", ".webp.lottie", "_preview.webp", "_still.png"].map((e) => `momo_${s}${e}`)),
    ].map((f) => [f, rd(`${A}/${f}`)]),
  ),
)
const M = {},
  walk = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .forEach((e) =>
        e.isDirectory()
          ? walk(p.join(d, e.name))
          : (M[p.relative(F, p.join(d, e.name)).replace(/\\/g, "/")] = fs.statSync(p.join(d, e.name)).size),
      )
walk(F)
fs.writeFileSync(`${D}/assets/files.js`, "window.MOMO_FILES=" + JSON.stringify(M))
console.log(Object.keys(M).length, "files,", (Object.values(M).reduce((a, b) => a + b, 0) / 1048576).toFixed(0), "MB")
