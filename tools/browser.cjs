// headless Edge harness: serves dir, device emulation, throttling, screenshots
const http = require("http"),
  fs = require("fs"),
  p = require("path"),
  z = require("zlib"),
  { spawn } = require("child_process"),
  os = require("os")
const BROWSER =
  process.env.BROWSER ||
  [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((f) => fs.existsSync(f))
exports.serve = (dirs, log = []) =>
  new Promise((r) => {
    const s = http
      .createServer((q, a) => {
        const u = decodeURIComponent(q.url.split("?")[0])
        for (const d of dirs) {
          const f = p.join(d, u)
          if (fs.existsSync(f) && fs.statSync(f).isFile()) {
            let b = fs.readFileSync(f)
            const t =
              {
                ".html": "text/html",
                ".js": "text/javascript",
                ".css": "text/css",
                ".json": "application/json",
                ".gif": "image/gif",
                ".mp4": "video/mp4",
                ".webm": "video/webm",
                ".zip": "application/zip",
                ".png": "image/png",
                ".webp": "image/webp",
              }[p.extname(f)] || "application/octet-stream"
            const h = { "content-type": t, "cache-control": "no-store" }
            if (/html|javascript/.test(t)) {
              b = z.brotliCompressSync(b)
              h["content-encoding"] = "br"
            }
            log.push([u, b.length])
            a.writeHead(200, h)
            return a.end(b)
          }
        }
        log.push([u, 404])
        a.writeHead(404)
        a.end()
      })
      .listen(0, "127.0.0.1", () => r({ port: s.address().port, close: () => s.close(), log }))
  })
exports.browser = async () => {
  const dir = fs.mkdtempSync(p.join(os.tmpdir(), "momo-edge-"))
  const c = spawn(
    BROWSER,
    [
      "--headless=new",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--disable-background-timer-throttling",
      "--remote-debugging-port=0",
      "--no-first-run",
      "--user-data-dir=" + dir,
      "about:blank",
    ],
    { stdio: "ignore" },
  )
  let ws
  for (let k = 0; k < 150 && !ws; k++) {
    await new Promise((r) => setTimeout(r, 100))
    try {
      const t = fs.readFileSync(p.join(dir, "DevToolsActivePort"), "utf8").split("\n")
      if (t[1]) ws = "ws://127.0.0.1:" + t[0].trim() + t[1].trim()
    } catch {}
  }
  if (!ws) {
    c.kill()
    throw Error("no browser")
  }
  const W = new WebSocket(ws)
  await new Promise((r) => (W.onopen = r))
  let id = 0
  const wait = {},
    ev = []
  W.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id) {
      const w = wait[d.id]
      delete wait[d.id]
      if (d.error) w[1](Error(d.error.message))
      else w[0](d.result)
    } else ev.push(d)
  }
  const send = (method, params = {}, sessionId) =>
    new Promise((r, j) => {
      wait[++id] = [r, j]
      W.send(JSON.stringify({ id, method, params, sessionId }))
    })
  return {
    ev,
    page: async (w, h, dpr, o = {}) => {
      const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true })
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true })
      const S = (m, q) => send(m, q, sessionId)
      await S("Page.enable")
      await S("Runtime.enable")
      await S("Network.enable")
      await S("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: true })
      if (o.cpu) await S("Emulation.setCPUThrottlingRate", { rate: o.cpu })
      if (o.kbps)
        await S("Network.emulateNetworkConditions", {
          offline: false,
          latency: o.rtt || 150,
          downloadThroughput: o.kbps * 125,
          uploadThroughput: o.kbps * 125,
        })
      if (o.clear) await S("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } })
      const E = async (x) => {
        const r = await S("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })
        if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
        return r.result.value
      }
      return {
        S,
        E,
        sessionId,
        go: async (u) => {
          await S("Page.navigate", { url: u })
          for (let k = 0; k < 400; k++) {
            if (await E("!!window.R").catch(() => 0)) return
            await new Promise((r) => setTimeout(r, 50))
          }
          throw Error("page not ready")
        },
        shot: async (f, clip) => {
          const r = await S("Page.captureScreenshot", {
            format: "png",
            ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
          })
          fs.writeFileSync(f, Buffer.from(r.data, "base64"))
        },
        errors: () =>
          ev.filter(
            (e) =>
              e.sessionId === sessionId &&
              (e.method === "Runtime.exceptionThrown" ||
                (e.method === "Runtime.consoleAPICalled" && e.params.type === "error")),
          ).length,
      }
    },
    close: async () => {
      try {
        await send("Browser.close")
      } catch {}
      setTimeout(() => {
        try {
          fs.rmSync(dir, { recursive: true, force: true })
        } catch {}
      }, 1500)
    },
  }
}
exports.guard = (b, ms = 50000) =>
  setTimeout(async () => {
    console.log("TIMEOUT")
    await b.close()
    setTimeout(() => process.exit(2), 800)
  }, ms).unref()
