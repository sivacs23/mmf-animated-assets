// Runs before every build. Makes the page's file list, previews and the mini app kits from public/files and mini-app/. All of its output is git-ignored.
const fs = require("fs"),
  p = require("path"),
  z = require("zlib"),
  R = p.join(__dirname, ".."),
  A = p.join(R, "mini-app"),
  D = p.join(R, "public"),
  F = p.join(D, "files")
const ST = fs
    .readdirSync(A)
    .map((f) => f.match(/^momo_(\w+)\.avif\.lottie$/)?.[1])
    .filter(Boolean),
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
for (const f of fs.readdirSync(F)) if (f.endsWith(".zip")) fs.unlinkSync(`${F}/${f}`)
// One small kit per animation: the player, a working example and the four files the player chooses from
const example = rd(`${A}/example.html`).toString()
for (const s of ST)
  fs.writeFileSync(
    `${F}/momo_kbzpay_${s}.zip`,
    zip([
      [
        "example.html",
        Buffer.from(example.replaceAll("momo_ready", `momo_${s}`).replace('state: "ready"', `state: "${s}"`)),
      ],
      ["momo-player.js", rd(`${A}/momo-player.js`)],
      ...[".avif.lottie", ".webp.lottie", "_preview.webp", "_still.png"].map((e) => [
        `momo_${s}${e}`,
        rd(`${A}/momo_${s}${e}`),
      ]),
    ]),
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
// The menu and the files must agree
const listed = [
  ...fs.readFileSync(p.join(R, "src/lib/assets.ts"), "utf8").matchAll(/^  (\w+): \{\s*\.\.\.(CHARACTER|OBJECT)/gm),
].map((m) => m[1])
const odd = [...listed.filter((s) => !ST.includes(s)), ...ST.filter((s) => !listed.includes(s))]
if (odd.length) throw Error("In src/lib/assets.ts or in mini-app/, but not in both: " + odd.join(", "))
console.log(
  ST.length,
  "animations,",
  Object.keys(M).length,
  "files,",
  (Object.values(M).reduce((a, b) => a + b, 0) / 1048576).toFixed(0),
  "MB",
)
