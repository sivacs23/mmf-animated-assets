// node tools/checks/check-guide.cjs [state/ratio/bg] [https://address]: follows the install guide word for word.
// Reads the code from the built page, sets up the Web, React and KBZPay projects in build/guide, opens each one and checks that it plays, then keeps looping.
// Android and iOS code needs Android Studio and Xcode, so it is not run here.
const C = require("../browser.cjs"),
  fs = require("fs"),
  p = require("path"),
  R = p.join(__dirname, "../.."),
  DIST = p.join(R, "dist"),
  OUT = p.join(R, "build/guide"),
  sl = (t) => new Promise((r) => setTimeout(r, t)),
  z = require("zlib")
const [sel = "overdue/1x1/dark", at] = process.argv.slice(2),
  [st, ra, bg] = sel.split("/"),
  id = `momo_${st}_${ra}_${bg}`

function unzip(file, to) {
  const b = fs.readFileSync(file)
  for (let i = 0; b.readUInt32LE(i) === 0x04034b50;) {
    const size = b.readUInt32LE(i + 18),
      from = i + 30 + b.readUInt16LE(i + 26),
      data = b.subarray(from, from + size)
    fs.writeFileSync(
      p.join(to, p.basename(b.toString("utf8", i + 30, from))),
      b.readUInt16LE(i + 8) ? z.inflateRawSync(data) : data,
    )
    i = from + size
  }
}
;(async () => {
  const b = await C.browser(),
    s = await C.serve([DIST])
  C.guard(b, 100000)
  let bad = 0
  const ck = (t, ok, x = "") => {
    if (!ok) bad++
    console.log(ok ? "  ok " : "  BAD", t, x)
  }
  try {
    const page = await b.page(1440, 1000, 1)
    await page.S("Page.navigate", { url: `${at || `http://127.0.0.1:${s.port}/index.html`}#${sel}` })
    const until = async (js, ms = 20000) => {
      for (const t = Date.now(); Date.now() - t < ms; await sl(80)) if (await page.E(js).catch(() => false)) return true
      return false
    }
    const press = async (js) => {
      await until(`!!${js}`)
      const q = await page.E(`(()=>{const r=${js}.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()`)
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await page.S("Input.dispatchMouseEvent", {
          type,
          x: q[0],
          y: q[1],
          button: type === "mouseMoved" ? "none" : "left",
          clickCount: 1,
        })
    }
    await press("document.getElementById('open-guide')")
    await until("!!document.querySelector('[data-slot=sheet-content] ol')")
    await sl(600)
    const code = {}
    for (const w of ["Web", "React", "KBZPay", "Android", "iOS"]) {
      await press(
        `[...document.querySelectorAll('[data-slot=sheet-content] [role=tab]')].find(e=>e.textContent.trim()==='${w}')`,
      )
      await sl(200)
      code[w] = await page.E(
        "[...document.querySelectorAll('[data-slot=sheet-content] [role=tabpanel][data-state=active] pre')].map(e=>e.textContent)",
      )
    }
    for (const w of ["Web", "React", "Android", "iOS"])
      ck(`${w} code names the selected file`, code[w].at(-1).includes(id))
    ck("KBZPay code names the selected animation", code.KBZPay[0].includes(`"${st}"`))

    fs.rmSync(OUT, { recursive: true, force: true })
    for (const d of ["web", "kbz/momo", "react/public"]) fs.mkdirSync(`${OUT}/${d}`, { recursive: true })
    const json = `${DIST}/files/${st}/${ra}/${id}.json`,
      html = (body) => `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`
    fs.copyFileSync(json, `${OUT}/web/${id}.json`)
    fs.writeFileSync(`${OUT}/web/index.html`, html(code.Web[0]))
    unzip(p.join(DIST, `files/momo_kbzpay_${st}.zip`), `${OUT}/kbz/momo`)
    fs.writeFileSync(`${OUT}/kbz/index.html`, html(code.KBZPay[0]))
    fs.copyFileSync(json, `${OUT}/react/public/${id}.json`)
    fs.writeFileSync(`${OUT}/react/Momo.jsx`, code.React.at(-1))
    fs.writeFileSync(
      `${OUT}/react/main.jsx`,
      `import { StrictMode } from "react"\nimport { createRoot } from "react-dom/client"\nimport Momo from "./Momo"\ncreateRoot(document.getElementById("root")).render(<StrictMode><Momo /></StrictMode>)`,
    )
    fs.writeFileSync(
      `${OUT}/react/index.html`,
      html('<div id="root"></div><script type="module" src="/main.jsx"></script>'),
    )
    ck("React installs the player it imports", code.React[0] === "npm install lottie-web")
    const { build } = await import("vite")
    const react = (await import("@vitejs/plugin-react")).default
    await build({ root: `${OUT}/react`, configFile: false, logLevel: "error", plugins: [react()] })

    for (const [name, dir] of [
      ["Web", "web"],
      ["KBZPay", "kbz"],
      ["React", "react/dist"],
    ]) {
      const w = await C.serve([`${OUT}/${dir}`]),
        q = await b.page(420, 800, 1)
      await q.S("Page.navigate", { url: `http://127.0.0.1:${w.port}/index.html` })
      const seen = "document.querySelector('svg, canvas')"
      let up = false
      for (const t = Date.now(); Date.now() - t < 15000 && !up; await sl(80))
        up = await q.E(`!!${seen} && ${seen}.getBoundingClientRect().height > 100`).catch(() => false)
      ck(`${name}: appears`, up)
      const shot = async () => (await q.S("Page.captureScreenshot", { format: "png" })).data
      // The intro and one loop last 4 seconds (characters) or 6 (objects). Movement after 7.5 means it loops.
      await sl(7500)
      const a = await shot()
      await sl(700)
      const c = await shot()
      ck(`${name}: still moving after 7.5 seconds`, a !== c)
      const n = await q.E(`document.querySelectorAll('svg, canvas').length`)
      ck(`${name}: one animation, no page errors`, n === 1 && q.errors() == 0, `${n} shown, ${q.errors()} errors`)
      fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(c, "base64"))
      w.close()
    }
  } finally {
    console.log("guide", sel, bad, "bad")
    await b.close()
    s.close()
  }
  process.exit(bad ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
