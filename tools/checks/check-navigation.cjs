// node tools/checks/check-navigation.cjs [desktop|phone] [https://address]: walks every route between the page, the downloads and the install guide with real clicks.
const C = require("../browser.cjs"),
  fs = require("fs"),
  p = require("path"),
  OUT = p.join(__dirname, "../../build/navigation"),
  sl = (t) => new Promise((r) => setTimeout(r, t))
const [kind = "desktop", at] = process.argv.slice(2),
  phone = kind === "phone"
;(async () => {
  const b = await C.browser(),
    s = await C.serve([p.join(__dirname, "../../dist")])
  C.guard(b, 85000)
  fs.mkdirSync(OUT, { recursive: true })
  let bad = 0
  const ck = (t, ok, x = "") => {
    if (!ok) bad++
    console.log(ok ? "  ok " : "  BAD", t, ok ? "" : x)
  }
  try {
    const q = phone ? await b.page(360, 740, 2) : await b.page(1280, 800, 1)
    await q.S("Page.navigate", { url: `${at || `http://127.0.0.1:${s.port}/index.html`}#overdue/1x1/dark` })
    const until = async (js, ms = 8000) => {
      for (const t = Date.now(); Date.now() - t < ms; await sl(50)) if (await q.E(js).catch(() => false)) return true
      return false
    }
    const P = "document.querySelector('[data-slot=sheet-content]')"
    const named = (n) =>
      `[...(${P}||document).querySelectorAll('button,[role=tab]')].find(e=>(e.getAttribute('aria-label')||e.textContent).trim()==='${n}')`
    // Waits until the panel has stopped sliding and the target is uncovered, then clicks it
    const click = async (js, what) => {
      let a, z
      for (const t = Date.now(); Date.now() - t < 8000; await sl(60)) {
        z = a
        a = await q
          .E(
            `(()=>{const e=${js};if(!e||document.getAnimations().some(m=>m.playState==='running'))return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return[x,y,!!h&&e.contains(h)]})()`,
          )
          .catch(() => null)
        if (a?.[2] && z && a[0] === z[0] && a[1] === z[1]) break
      }
      if (!a?.[2]) return ck("can click " + what, false, JSON.stringify(a))
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await q.S("Input.dispatchMouseEvent", {
          type,
          x: a[0],
          y: a[1],
          button: type === "mouseMoved" ? "none" : "left",
          clickCount: 1,
        })
    }
    const key = async (k, c, text) => {
      for (const type of ["keyDown", "keyUp"])
        await q.S("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: c, text })
    }
    const on = (t) => until(`${P}?.querySelector('[data-slot=sheet-title]')?.textContent==='${t}'`)
    const closed = () => until(`!${P}`)
    const focus = (js) => until(`document.activeElement===${js}`, 2000)
    const page = (id) => `document.getElementById('${id}')`
    const BACK = named("Back to downloads"),
      GUIDE = named("Install guide")
    const shot = async (n) =>
      fs.writeFileSync(
        `${OUT}/${kind}_${n}.png`,
        Buffer.from((await q.S("Page.captureScreenshot", { format: "png" })).data, "base64"),
      )

    ck("page loads", await until(`!!${page("open-downloads")}`, 20000))
    await click(page("open-downloads"), "Download")
    ck("Download opens the formats", await on("Download"))
    ck("no back arrow there", !(await q.E(`!!${BACK}`)))
    await click(GUIDE, "Install guide")
    ck("Install guide opens", await on("Install guide"))
    ck("focus moves to the back arrow", await focus(BACK))
    await click(named("iOS"), "iOS")
    ck("iOS steps show", await until(`${named("iOS")}.dataset.state==='active'`))
    await sl(300)
    await shot("guide")
    await click(BACK, "back arrow")
    ck("back shows the formats again", await on("Download"))
    ck("all formats are there", (await q.E(`${P}.querySelectorAll('a[download]').length`)) >= 5)
    ck("focus moves to Install guide", await focus(GUIDE))
    await sl(300)
    await shot("downloads")
    await click(GUIDE, "Install guide again")
    ck(
      "guide opens again on the same platform",
      (await on("Install guide")) && (await q.E(`${named("iOS")}.dataset.state==='active'`)),
    )
    if (phone) await click(named("Light"), "Light")
    else
      await click(
        `[...document.querySelectorAll('[role=tab]')].filter(e=>e.textContent.trim()==='Light').pop()`,
        "Light",
      )
    ck(
      "changing the background stays in the guide",
      (await until("location.hash==='#overdue/1x1/light'")) && (await on("Install guide")),
    )
    await click(BACK, "back arrow")
    ck(
      "back keeps the new background",
      (await on("Download")) && (await until(`!!${P}.querySelector('a[download$="_light.json"]')`)),
    )

    await click(GUIDE, "Install guide")
    await on("Install guide")
    await click(named("Close"), "Close")
    ck("Close closes from the guide", await closed())
    ck("focus returns to Download", await focus(page("open-downloads")))
    await click(page("open-downloads"), "Download")
    ck("Download opens the formats, not the guide", (await on("Download")) && !(await q.E(`!!${BACK}`)))
    await click(GUIDE, "Install guide")
    await on("Install guide")
    await key("Escape", 27)
    ck("Escape closes", await closed())

    if (!phone) {
      await click(page("open-guide"), "Install guide on the page")
      ck("page button opens the guide", await on("Install guide"))
      ck("no back arrow: nothing to go back to", !(await q.E(`!!${BACK}`)))
      await key("Escape", 27)
      ck("closes, focus returns to Install guide", (await closed()) && (await focus(page("open-guide"))))
    }
    // Keyboard only
    await q.E(`${page("open-downloads")}.focus()`)
    await key("Enter", 13, "\r")
    await on("Download")
    await sl(400)
    await q.E(`${GUIDE}.focus()`)
    await key("Enter", 13, "\r")
    ck("keyboard: guide", (await on("Install guide")) && (await focus(BACK)))
    await key("Enter", 13, "\r")
    ck("keyboard: back", (await on("Download")) && (await focus(GUIDE)))
    // Quick repeated steps
    for (let i = 0; i < 12; i++) await q.E(`(${BACK}||${GUIDE}).click()`)
    ck(
      "12 quick steps end on the formats",
      (await on("Download")) && (await q.E(`document.querySelectorAll('[data-slot=sheet-content]').length`)) === 1,
    )
    ck("nothing sticks out sideways", !(await q.E("document.documentElement.scrollWidth>innerWidth")))
    ck("no page errors", q.errors() == 0)
  } finally {
    console.log("navigation", kind, bad, "bad")
    await b.close()
    s.close()
  }
  process.exit(bad ? 1 : 0)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
