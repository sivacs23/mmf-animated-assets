// node tools/checks/check-downloads.cjs <file|http|https://address> <state/ratio/bg> [phone]: picks the choice by clicking, then clicks every download with real mouse events and compares bytes with dist/files
const C = require("../browser.cjs"),
  fs = require("fs"),
  D = require("path").join(__dirname, "../../build"),
  R = require("path").join(__dirname, "../../dist").replace(/\\/g, "/"),
  sl = (t) => new Promise((r) => setTimeout(r, t)),
  z = require("zlib"),
  [, , k, sel, phone] = process.argv,
  [st, ra, bg] = sel.split("/"),
  id = `momo_${st}_${ra}_${bg}`,
  N = { ready: "Ready", in_progress: "In Progress", overdue: "Overdue", loan_completed: "Loan Completed" },
  G = { transparent: "Transparent", light: "Light", dark: "Dark" }
;(async () => {
  const b = await C.browser(),
    s = await C.serve([R])
  C.guard(b, 85000)
  let bad = 0,
    n = 0
  const ck = (t, ok, x = "") => {
    n++
    if (!ok) bad++
    console.log(ok ? "  ok " : "  BAD", t, x)
  }
  try {
    const dir = `${D}/dl/${k.replace(/\W+/g, "_")}_${id}${phone || ""}`
    fs.rmSync(dir, { recursive: true, force: true })
    fs.mkdirSync(dir, { recursive: true })
    const p = phone ? await b.page(390, 844, 2) : await b.page(1440, 1000, 1)
    await p
      .S("Browser.setDownloadBehavior", {
        behavior: "allow",
        downloadPath: dir.replace(/\//g, "\\"),
        eventsEnabled: true,
      })
      .catch(() => {})
    await p.S("Page.navigate", {
      url:
        k === "file"
          ? encodeURI("file:///" + R + "/index.html")
          : k.startsWith("https:")
            ? k
            : `http://127.0.0.1:${s.port}/index.html`,
    })
    const t0 = Date.now()
    while (Date.now() - t0 < 20000 && !(await p.E("!!document.getElementById('open-downloads')").catch(() => false)))
      await sl(50)
    const early = await p.E("[document.querySelectorAll('[data-sidebar=menu-button]').length, innerWidth]")
    console.log("  page up after", Date.now() - t0, "ms, sidebar items and width", early.join(" "))
    await sl(500)
    const click = async (js, what) => {
      // people wait for a closing menu too: give the element up to 5 s to be uncovered and still
      const find = () =>
        p.E(
          `(()=>{const e=${js};if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return[x,y,!!h&&(e.contains(h)||h.contains(e))]})()`,
        )
      let q, last
      for (const t = Date.now(); Date.now() - t < 5000; await sl(60)) {
        last = q
        q = await find()
        if (q?.[2] && last && q[0] === last[0] && q[1] === last[1]) break
      }
      if (!q || !q[2]) {
        ck("can click " + what, false, JSON.stringify(q))
        return
      }
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await p.S("Input.dispatchMouseEvent", {
          type,
          x: q[0],
          y: q[1],
          button: type === "mouseMoved" ? "none" : "left",
          clickCount: 1,
        })
      await sl(250)
    }
    const btn = (t) => `[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(t)})`,
      tab = (t) =>
        `[...document.querySelectorAll('[role=tab]')].filter(e=>e.textContent.trim()===${JSON.stringify(t)}).pop()`
    if (phone) {
      await click("document.querySelector('[data-sidebar=trigger]')", "menu")
      await sl(500)
    }
    await click(
      `[...document.querySelectorAll('[data-sidebar=menu-button]')].find(e=>e.textContent.startsWith(${JSON.stringify(N[st])}))`,
      "animation",
    )
    await sl(phone ? 600 : 200)
    await click(tab(ra.replace("x", ":")), "ratio")
    await click(tab(G[bg]), "background")
    await click(btn("Download"), "Download")
    await sl(700)
    ck("address", (await p.E("location.hash")) === `#${st}/${ra}/${bg}`)
    const src = (f) => `${R}/files/${st}/${ra}/${f}`,
      all = fs.readdirSync(`${R}/files/${st}/${ra}`).filter((f) => f.startsWith(id)),
      seen = new Set()
    const got = async (f, size) => {
      let t = 0
      while (t < 20000 && !(fs.existsSync(dir + "/" + f) && fs.statSync(dir + "/" + f).size === size)) {
        await sl(100)
        t += 100
      }
      return fs.existsSync(dir + "/" + f) && fs.readFileSync(dir + "/" + f)
    }
    for (const w of ["Developers", "Designers"]) {
      await click(tab(w), w)
      const l = await p.E(
        "[...document.querySelectorAll('[data-slot=sheet-content] a[download]')].map(a=>a.getAttribute('download'))",
      )
      for (const f of l) {
        ck("only this selection " + f, f.startsWith(id))
        const o = fs.readFileSync(src(f))
        if (fs.existsSync(dir + "/" + f)) fs.unlinkSync(dir + "/" + f)
        await click(`document.querySelector('[data-slot=sheet-content] a[download="${f}"]')`, f)
        const g = await got(f, o.length)
        ck("saved " + f, g && g.equals(o), ((o.length / 1024) | 0) + " KB")
        seen.add(f)
      }
    }
    ck(
      "every file offered",
      all.every((f) => seen.has(f)),
      seen.size + " of " + all.length,
    )
    await click(
      `[...document.querySelectorAll('button')].find(e=>e.textContent.trim().startsWith('Download all'))`,
      "Download all",
    )
    const total = all.reduce((a, f) => a + fs.statSync(src(f)).size + 30 + 46 + 2 * f.length, 22),
      Z = await got(id + ".zip", total)
    let c = 0,
      i = 0
    if (Z)
      while (Z.readUInt32LE(i) === 0x04034b50) {
        const q = Z.readUInt32LE(i + 18),
          m = Z.readUInt16LE(i + 26),
          f = Z.toString("utf8", i + 30, i + 30 + m),
          d = Z.subarray(i + 30 + m, i + 30 + m + q)
        if (d.equals(fs.readFileSync(src(f))) && z.crc32(d) === Z.readUInt32LE(i + 14) && f.startsWith(id)) c++
        i += 30 + m + q
      }
    ck("zip holds exactly the selection", c === all.length, c + " files")
    await click(tab("Developers"), "dev")
    await click(tab("KBZPay"), "KBZPay")
    const kit = fs.readFileSync(R + "/files/momo_kbzpay_kit.zip")
    await click("document.querySelector('a[download=\"momo_kbzpay_kit.zip\"]')", "kit")
    const g = await got("momo_kbzpay_kit.zip", kit.length)
    ck("kit", g && g.equals(kit))
    ck("no page errors", p.errors() == 0, p.errors())
    ck("page still open", await p.E("location.hash === '#" + sel + "' && !!document.querySelector('main')"))
  } finally {
    console.log(k, sel, phone || "desktop", n, "checks", bad, "bad")
    await b.close()
    s.close()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
