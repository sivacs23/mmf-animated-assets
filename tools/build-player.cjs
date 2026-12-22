// npm run player -> mini-app/momo-player.js: lottie-web light 5.12.2 (MIT) + tools/player.src.js
const fs = require("fs"),
  p = require("path"),
  z = require("zlib"),
  O = p.join(__dirname, "../mini-app")
const lib = fs.readFileSync(p.join(__dirname, "../node_modules/lottie-web/build/player/lottie_light.min.js"), "utf8")
const src = fs
  .readFileSync(p.join(__dirname, "player.src.js"), "utf8")
  .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
  .replace(/^\s+/gm, "")
const out = "/* lottie-web light 5.12.2, MIT, (c) Airbnb / Hernan Torrisi + Momo player */\n" + lib + ";\n" + src
fs.mkdirSync(O, { recursive: true })
fs.writeFileSync(p.join(O, "momo-player.js"), out)
new Function(out)
console.log(
  "momo-player.js",
  (out.length / 1024).toFixed(0),
  "KB raw,",
  (z.brotliCompressSync(out).length / 1024).toFixed(1),
  "KB brotli,",
  (z.gzipSync(out, { level: 9 }).length / 1024).toFixed(1),
  "KB gzip",
)
