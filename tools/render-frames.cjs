// node tools/render-frames.cjs <16x9|1x1|9x16> <states...>   build/masters/*.json -> build/frames/<state>_<ratio>/*.png (transparent)
// HARD=1 leaves out soft shadows (for transparent GIFs, whose pixels are solid or empty). F=30,31 renders only those frames.
const C = require("./browser.cjs"),
  fs = require("fs"),
  p_ = require("path"),
  D = p_.join(__dirname, "../build"),
  LIB = p_.join(__dirname, "../node_modules/lottie-web/build/player"),
  SZ = { "16x9": [1920, 1080], "1x1": [1080, 1080], "9x16": [1080, 1920] }
fs.mkdirSync(D + "/masters", { recursive: true })
fs.writeFileSync(
  D + "/masters/r.html",
  '<!DOCTYPE html><meta name=viewport content="width=device-width"><style>html,body{margin:0;background:transparent;overflow:hidden}#b{width:100vw;height:100vh}</style><div id=b></div><script src="/lottie_light.min.js"></script><script>window.R=fetch("/"+location.search.slice(1).split("&")[0]+".json").then(r=>r.json()).then(d=>{if(/&hard/.test(location.search))d.layers=d.layers.filter(l=>!/^(shadow|flag_glow)$/.test(l.nm));return d}).then(d=>new Promise(r=>{window.A=lottie.loadAnimation({container:b,renderer:"svg",autoplay:false,loop:false,animationData:d,rendererSettings:{imagePreserveAspectRatio:"none"}});A.addEventListener("DOMLoaded",async()=>{A.setSubframe(false);await Promise.all(d.assets.map(a=>{const i=new Image();i.src=a.p;return i.decode()}));for(let f=0;f<120;f+=4){A.goToAndStop(f,true);await new Promise(requestAnimationFrame)}r(1)})}));window.at=async f=>{A.goToAndStop(f,true);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}</script>',
)
const [r, ...sts] = process.argv.slice(2),
  only = process.env.F
    ? process.env.F.split(",").map(Number)
    : [...Array(120).keys()].filter((f) => !process.env.HARD || (f >= 30 && f % 2 === 0)),
  O = process.env.OUT || D + "/frames"
;(async () => {
  const b = await C.browser(),
    s = await C.serve([D + "/masters", LIB])
  try {
    for (const st of sts) {
      const t = Date.now(),
        d = `${O}/${st}_${r}${process.env.HARD ? "_hard" : ""}`
      fs.mkdirSync(d, { recursive: true })
      const p = await b.page(...SZ[r], 1, { clear: 1 })
      await p.go(`http://127.0.0.1:${s.port}/r.html?${st}_${r}${process.env.HARD ? "&hard" : ""}`)
      await p.E("R")
      for (const f of only) {
        await p.E(`at(${f})`)
        const q = await p.S("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })
        fs.writeFileSync(`${d}/${String(f).padStart(4, "0")}.png`, Buffer.from(q.data, "base64"))
      }
      console.log(st, r, only.length, "frames", ((Date.now() - t) / 1000).toFixed(0) + "s", "errors", p.errors())
      await p.S("Page.close").catch(() => {})
    }
  } finally {
    await b.close()
    s.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
