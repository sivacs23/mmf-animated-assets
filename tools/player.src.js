/* Momo player for in-app web views (ES5, needs lottie-web light, bundled above by tools/build-player.cjs).
   momo.mount(element, { state: 'ready', base: 'momo/' })  ->  { play, pause, replay, destroy }
   Options: align 'center' | 'bottom' (spare height in tall boxes), url(fileName) -> address (instead of base), onready(fn), onerror(fn). */
;(function (root) {
  "use strict"
  var AVIF =
      "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAGGbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAACxpbG9jAAAAAEQAAAIAAQAAAAEAAAG/AAAAJgACAAAAAQAAAa4AAAARAAAAQmlpbmYAAAAAAAIAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAABppbmZlAgAAAAACAABhdjAxQWxwaGEAAAAAGmlyZWYAAAAAAAAADmF1eGwAAgABAAEAAADDaXBycAAAAJ1pcGNvAAAAFGlzcGUAAAAAAAAAAgAAAAIAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAAA5waXhpAAAAAAEIAAAADGF2MUOBABwAAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAeaXBtYQAAAAAAAAACAAEEAQKDBAACBAEFhgcAAAA/bWRhdBIACgQYADYVMgcbAGmhABCgEgAKCBgANogIaDQgMhgcR4eF3dNNNMLAAACQNY48fsoNUFjP25w=",
    WEBP =
      "data:image/webp;base64,UklGRlgAAABXRUJQVlA4WAoAAAAQAAAAAQAAAQAAQUxQSAUAAAAAgICAgABWUDggLAAAAJABAJ0BKgIAAgAEAGgloAJ0ugADmAD+6zb/oTY9qK//Qk/+Js/4mz4AAAAA"
  // x, w: box that must always stay visible (figure + flag / sign). cx, cr, l, r: track centre(s) and track ends. All in scene units
  var SAFE = {
    ready: { x: 196, w: 418, cx: 377, l: 20, r: 748 },
    in_progress: { x: 134, w: 458, cx: 215, cr: 400, l: 20, r: 748 },
    overdue: { x: 205, w: 395, cx: 383, l: 20, r: 748 },
    loan_completed: { x: 178, w: 450, cx: 370, l: 20, r: 748 },
  }
  // size of the scene, frames of the intro and the loop, frame of the still picture. Everything that is not a character is an object: a square scene
  function scene(st) {
    return SAFE[st]
      ? { w: 768, h: 512, intro: 30, end: 120, still: 45 }
      : { w: 720, h: 720, intro: 180, end: 360, still: 180 }
  }
  var cache = {},
    fmt

  /* ---- picture format this web view can really decode ---- */
  function probe(src, cb) {
    var i = new Image()
    i.onload = function () {
      cb(i.width === 2)
    }
    i.onerror = function () {
      cb(false)
    }
    i.src = src
  }
  function format(cb) {
    if (fmt) return cb(fmt === "none" ? null : fmt)
    probe(AVIF, function (a) {
      if (a) return cb((fmt = "avif"))
      probe(WEBP, function (w) {
        fmt = w ? "webp" : "none"
        cb(w ? "webp" : null)
      })
    })
  }

  /* ---- minimal zip reader + inflate, so size never depends on server compression ---- */
  function inflate(d, size) {
    var o = new Uint8Array(size),
      p = 0,
      n = 0,
      bit = 0,
      buf = 0
    var LB = [
        3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227,
        258,
      ],
      LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0],
      DB = [
        1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097,
        6145, 8193, 12289, 16385, 24577,
      ],
      DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13],
      OR = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
    function bits(k) {
      while (bit < k) {
        buf |= d[p++] << bit
        bit += 8
      }
      var v = buf & ((1 << k) - 1)
      buf >>>= k
      bit -= k
      return v
    }
    function tree(len) {
      var c = new Uint16Array(16),
        f = new Uint16Array(16),
        s = new Uint16Array(len.length),
        i
      for (i = 0; i < len.length; i++) c[len[i]]++
      c[0] = 0
      for (i = 1; i < 16; i++) f[i] = f[i - 1] + c[i - 1]
      for (i = 0; i < len.length; i++) if (len[i]) s[f[len[i]]++] = i
      return { c: c, s: s }
    }
    function sym(t) {
      var code = 0,
        first = 0,
        idx = 0,
        l
      for (l = 1; l < 16; l++) {
        code |= bits(1)
        var c = t.c[l]
        if (code - c < first) return t.s[idx + code - first]
        idx += c
        first = (first + c) << 1
        code <<= 1
      }
      throw Error("zip")
    }
    var last, type, i, lt, dt
    do {
      last = bits(1)
      type = bits(2)
      if (type === 0) {
        buf = bit = 0
        var ln = d[p] | (d[p + 1] << 8)
        p += 4
        o.set(d.subarray(p, p + ln), n)
        n += ln
        p += ln
        continue
      }
      var L = [],
        D = []
      if (type === 1) {
        for (i = 0; i < 288; i++) L.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)
        for (i = 0; i < 30; i++) D.push(5)
      } else {
        var nl = bits(5) + 257,
          nd = bits(5) + 1,
          nc = bits(4) + 4,
          cl = []
        for (i = 0; i < 19; i++) cl.push(0)
        for (i = 0; i < nc; i++) cl[OR[i]] = bits(3)
        var ct = tree(cl),
          all = []
        while (all.length < nl + nd) {
          var s = sym(ct),
            r = 1,
            v = s
          if (s === 16) {
            v = all[all.length - 1]
            r = 3 + bits(2)
          } else if (s === 17) {
            v = 0
            r = 3 + bits(3)
          } else if (s === 18) {
            v = 0
            r = 11 + bits(7)
          }
          while (r--) all.push(v)
        }
        L = all.slice(0, nl)
        D = all.slice(nl)
      }
      lt = tree(L)
      dt = tree(D)
      for (;;) {
        var q = sym(lt)
        if (q < 256) o[n++] = q
        else if (q === 256) break
        else {
          q -= 257
          var len = LB[q] + bits(LX[q]),
            ds = sym(dt),
            dist = DB[ds] + bits(DX[ds])
          while (len--) {
            o[n] = o[n - dist]
            n++
          }
        }
      }
    } while (!last)
    return o
  }
  function unzip(ab) {
    var u = new Uint8Array(ab),
      v = new DataView(ab),
      e = u.length - 22,
      out = {}
    while (e > 0 && v.getUint32(e, true) !== 0x06054b50) e--
    if (e <= 0) throw Error("zip")
    var n = v.getUint16(e + 10, true),
      c = v.getUint32(e + 16, true)
    while (n--) {
      var m = v.getUint16(c + 10, true),
        z = v.getUint32(c + 20, true),
        sz = v.getUint32(c + 24, true),
        nl = v.getUint16(c + 28, true),
        h = v.getUint32(c + 42, true),
        name = "",
        i
      for (i = 0; i < nl; i++) name += String.fromCharCode(u[c + 46 + i])
      var s = h + 30 + v.getUint16(h + 26, true) + v.getUint16(h + 28, true),
        b = u.subarray(s, s + z)
      out[name] = m ? inflate(b, sz) : b
      c += 46 + nl + v.getUint16(c + 30, true) + v.getUint16(c + 32, true)
    }
    return out
  }
  function get(url, tries, ok, bad) {
    var x = new XMLHttpRequest(),
      again = function () {
        if (tries > 0)
          setTimeout(function () {
            get(url, tries - 1, ok, bad)
          }, 700)
        else bad()
      }
    x.open("GET", url)
    x.responseType = "arraybuffer"
    x.timeout = 45000
    x.onerror = x.ontimeout = again
    x.onload = function () {
      if (x.response && x.response.byteLength > 100 && (x.status === 200 || x.status === 0)) ok(x.response)
      else again()
    }
    x.send()
  }

  /* one download per state, shared by every mount on the page */
  function load(url, state, cb) {
    var k = url(state),
      c = cache[k]
    if (c) {
      if (c.data || c.fail) cb(c.data)
      else c.wait.push(cb)
      return
    }
    c = cache[k] = { wait: [cb] }
    var end = function (d) {
      c.data = d
      if (!d) delete cache[k]
      c.wait.forEach(function (f) {
        f(d)
      })
    }
    format(function (f) {
      if (!f) return end(null)
      get(
        url("momo_" + state + "." + f + ".lottie"),
        2,
        function (ab) {
          try {
            var z = unzip(ab),
              t,
              s = "",
              i,
              left
            for (i in z) if (/^a\/.*json$/.test(i)) t = z[i]
            for (i = 0; i < t.length; i += 8192) s += String.fromCharCode.apply(null, t.subarray(i, i + 8192))
            var j = JSON.parse(s),
              keep = []
            left = j.assets.length
            j.assets.forEach(function (a) {
              var im = new Image(),
                done = function () {
                  if (!--left) end({ json: JSON.stringify(j), keep: keep })
                }
              a.p = URL.createObjectURL(new Blob([z["i/" + a.p]], { type: "image/" + f }))
              a.e = 1
              keep.push(im)
              im.onload = im.onerror = done
              im.src = a.p
            })
          } catch (e) {
            end(null)
          }
        },
        function () {
          end(null)
        },
      )
    })
  }

  /* visible part of the scene for a box of any shape: the figure always fits, the track shrinks to stay complete */
  function view(st, w, h, align) {
    var W = scene(st).w,
      H = scene(st).h,
      s = SAFE[st] || { x: 0, w: W },
      r = w / h,
      vw = H * r,
      vh = H,
      x,
      k
    if (vw < s.w) {
      vw = s.w
      vh = vw / r
    }
    if (vw >= W) x = (W - vw) / 2
    else x = (s.x * (W - vw)) / (W - s.w)
    k = !s.cx ? 1 : Math.min(1, (s.cx - x - 5) / (s.cx - s.l), (x + vw - 5 - (s.cr || s.cx)) / (s.r - (s.cr || s.cx)))
    return {
      box: [x, align === "bottom" ? H - vh : (H - vh) / 2, vw, vh]
        .map(function (n) {
          return Math.round(n * 100) / 100
        })
        .join(" "),
      k: Math.round(k * 50) / 50,
    }
  }

  function path(o) {
    return (
      o.url ||
      function (f) {
        return (o.base || "") + f
      }
    )
  }
  function mount(el, o) {
    var url = path(o),
      st = o.state,
      sc = scene(st),
      an,
      vw,
      data,
      dead = false,
      held = false,
      seen = true,
      box = document.createElement("div"),
      pre,
      ro,
      io
    var calm = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches,
      slow = (navigator.hardwareConcurrency || 4) <= 4
    box.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;pointer-events:none"
    box.setAttribute("aria-hidden", "true")
    el.appendChild(box)
    function svgImg(src) {
      var N = "http://www.w3.org/2000/svg",
        s = document.createElementNS(N, "svg"),
        i = document.createElementNS(N, "image")
      i.setAttribute("width", sc.w)
      i.setAttribute("height", sc.h)
      i.setAttributeNS("http://www.w3.org/1999/xlink", "href", src)
      s.appendChild(i)
      s.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%"
      box.appendChild(s)
      return s
    }
    function calc() {
      return view(st, box.clientWidth || 3, box.clientHeight || 2, o.align)
    }
    function fit() {
      var n = calc()
      if (pre) pre.setAttribute("viewBox", n.box)
      if (an) {
        if (n.k !== vw.k) return start(an.currentFrame + an.firstFrame)
        an.wrapper.firstChild.setAttribute("viewBox", n.box)
      }
      vw = n
    }
    function run() {
      if (!an) return
      if (!held && seen && !document.hidden && !calm) an.play()
      else an.pause()
    }
    function loop(from) {
      an.playSegments(
        from >= sc.intro
          ? [sc.intro, sc.end]
          : [
              [0, sc.intro],
              [sc.intro, sc.end],
            ],
        true,
      )
      if (from >= sc.intro) an.goToAndPlay(from - sc.intro, true)
      run()
    }
    function start(from) {
      var j = JSON.parse(data.json),
        old = an && { a: an, d: an.wrapper },
        d = document.createElement("div")
      vw = calc()
      j.layers.forEach(function (l) {
        if (/^TRACK/.test(l.nm)) l.ks.s = { a: 0, k: [vw.k * 100, vw.k * 100, 100] }
      })
      d.style.cssText =
        "position:absolute;left:0;top:0;width:100%;height:100%" +
        (from == null ? ";opacity:0;transition:opacity .18s linear" : "")
      box.appendChild(d)
      an = root.lottie.loadAnimation({
        container: d,
        renderer: "svg",
        loop: true,
        autoplay: false,
        animationData: j,
        rendererSettings: {
          preserveAspectRatio: "xMidYMid meet",
          imagePreserveAspectRatio: "none",
          progressiveLoad: false,
        },
      })
      if (slow) an.setSubframe(false)
      an.addEventListener("DOMLoaded", function () {
        if (dead) return
        an.wrapper.firstChild.setAttribute("viewBox", vw.box)
        if (old) {
          old.a.destroy()
          box.removeChild(old.d)
        }
        if (calm) {
          an.goToAndStop(sc.still, true)
        } else an.goToAndStop(from || 0, true)
        if (from != null) return calm || loop(from)
        // keep the instant picture until the animation is fully opaque: a fixed timer makes her go pale on slow phones
        requestAnimationFrame(function () {
          d.style.opacity = 1
          ;(function wait() {
            if (dead) return
            if (parseFloat(root.getComputedStyle(d).opacity) < 1) return requestAnimationFrame(wait)
            requestAnimationFrame(function () {
              if (dead) return
              if (pre) {
                box.removeChild(pre)
                pre = null
              }
              if (!calm) loop(0)
              if (o.onready) o.onready()
            })
          })()
        })
      })
    }
    pre = svgImg(url("momo_" + st + "_preview.webp"))
    fit()
    load(url, st, function (d) {
      if (dead) return
      if (!d) {
        if (pre) box.removeChild(pre)
        pre = svgImg(url("momo_" + st + "_still.png"))
        fit()
        if (o.onerror) o.onerror()
        return
      }
      data = d
      start(null)
    })
    if (root.ResizeObserver) {
      ro = new ResizeObserver(fit)
      ro.observe(box)
    } else root.addEventListener("resize", fit)
    if (root.IntersectionObserver) {
      io = new IntersectionObserver(function (e) {
        seen = e[e.length - 1].isIntersecting
        run()
      })
      io.observe(box)
    }
    document.addEventListener("visibilitychange", run)
    return {
      play: function () {
        held = false
        run()
      },
      pause: function () {
        held = true
        run()
      },
      replay: function () {
        if (an && !calm) {
          held = false
          loop(0)
        }
      },
      destroy: function () {
        dead = true
        if (an) an.destroy()
        if (ro) ro.disconnect()
        else root.removeEventListener("resize", fit)
        if (io) io.disconnect()
        document.removeEventListener("visibilitychange", run)
        if (box.parentNode) box.parentNode.removeChild(box)
      },
    }
  }
  root.momo = {
    mount: mount,
    preload: function (o) {
      load(path(o), o.state, function () {})
    },
  }
})(window)
