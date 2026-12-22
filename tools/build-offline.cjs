// npm run build:offline -> dist/ that also works by double-clicking index.html.
// Opened that way, browsers show files instead of saving them. dist/local/ holds the same bytes as scripts, one per selection, so the page can save them itself.
const fs = require("fs"),
  p = require("path"),
  D = p.join(__dirname, "../dist"),
  F = p.join(D, "files")
const L = p.join(D, "local"),
  G = {}
fs.mkdirSync(L, { recursive: true })
for (const f of fs.readdirSync(F, { recursive: true }).map((f) => f.replace(/\\/g, "/"))) {
  const m = f.match(/^(\w+)\/(\w+)\/momo_\1_\2_(transparent|light|dark)/)
  if (m) (G[`momo_${m[1]}_${m[2]}_${m[3]}`] ||= []).push(f)
}
for (const [id, files] of Object.entries(G))
  fs.writeFileSync(
    `${L}/${id}.js`,
    `window.MOMO_LOCAL["${id}"]={` +
      files.map((f) => `"${f.split("/").pop()}":"${fs.readFileSync(`${F}/${f}`).toString("base64")}"`).join(",") +
      "}",
  )
console.log(Object.keys(G).length, "offline bundles")
