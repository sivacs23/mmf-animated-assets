"""python tools/checks/check_files.py build/frames <state> <ratios...>: every exported file against the source frames (size, frames, colour, transparency, background, phone-friendly encoding)"""

import sys, os, json, base64, io, zipfile, numpy as np, cv2
from PIL import Image

W, st, *RS = sys.argv[1:]
R = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/files"))
SZ = {
    "3x2": ("16x9", 1620, 1080),
    "1x1": ("1x1", 1080, 1080),
    "4x5": ("9x16", 1080, 1350),
    "16x9": ("16x9", 1920, 1080),
    "9x16": ("9x16", 1080, 1920),
}
bad = n = 0
BG = {"light": (255, 255, 255), "dark": (22, 27, 38)}


def src(r, i, k=1, hard=""):
    f, w, h = SZ[r]
    a = Image.open(f"{W}/{st}_{f}{hard}/{i:04d}.png").convert("RGBA")
    x, y = (a.width - w) // 2, (a.height - h) // 2
    a = a.crop((x, y, x + w, y + h))
    return np.array(
        a if k == 1 else a.convert("RGBa").resize((round(w * k), round(h * k)), Image.LANCZOS).convert("RGBA")
    ).astype(float)


def on(a, c):
    return a[..., :3] * a[..., 3:] / 255 + np.array(c) * (1 - a[..., 3:] / 255)


for r in RS:
    _, w, h = SZ[r]
    for bg in ("transparent", "light", "dark"):
        b = f"{R}/{st}/{r}/momo_{st}_{r}_{bg}"
        res = []
        T = bg == "transparent"
        B = BG.get(bg, (120, 130, 150))

        def ok(t, c, note=""):
            global bad, n
            n += 1
            bad += not c
            res.append(t + ("" if c else " BAD " + str(note)))

        e = "webm" if T else "mp4"
        ok("no " + ("mp4" if T else "webm"), not os.path.exists(f"{b}." + ("mp4" if T else "webm")))
        c = cv2.VideoCapture(f"{b}.{e}")
        k = 0
        v = None
        while c.grab():
            if k == 25:
                v = c.retrieve()[1][..., :3][..., ::-1].astype(float)
            k += 1
        s = src(r, 55)
        d = 99
        if v is not None and v.shape[:2] == (h, w):
            d = np.abs(v - s[..., :3])[s[..., 3] > 252].mean() if T else np.abs(v - on(s, B)).mean()
        corner = 0 if T or v is None else np.abs(v[3:30, 3:30] - np.array(B)).max()
        ok(
            e,
            k == 90 and d < 4 and corner <= 4 and abs(c.get(5) - 30) < 0.01,
            (k, None if v is None else v.shape, round(d, 2), corner),
        )
        raw = open(f"{b}.{e}", "rb").read()
        if T:
            ok("webm alpha", b"\x53\xc0\x81\x01" in raw[:4096])
        else:
            i = raw.find(b"avcC")
            ok("mp4 starts fast", 0 < raw.find(b"moov") < raw.find(b"mdat"))
            ok(f"h264 profile {raw[i + 5]} level {raw[i + 7]}", raw[i + 5] in (66, 77, 100) and raw[i + 7] <= 42)
        for e, cnt, kk in (("avif", 90, 2 / 3), ("webp", 90, 0.5), ("gif", 45, 0.5)):
            i = Image.open(f"{b}.{e}")
            t = 0
            for k in range(i.n_frames):
                i.seek(k)
                i.load()
                t += i.info.get("duration", 0)
            i.seek(20)
            v = np.array(i.convert("RGBA")).astype(float)
            g = e == "gif"
            s = src(r, 30 + (40 if g else 20), kk, "_hard" if g and T else "")
            d = np.abs(on(v, B) - on(s, B)).mean()
            al = np.abs(v[..., 3] - s[..., 3]).mean() if T else 255 - v[..., 3].min()
            cn = 0 if T else np.abs(v[2:9, 2:9, :3] - np.array(B)).max()
            ok(
                e,
                i.n_frames == cnt
                and abs(t - 3000) < 40
                and i.size == (round(w * kk), round(h * kk))
                and d < 3.5
                and al < 3
                and cn <= (0 if g else 3)
                and (not T or v[0, 0, 3] == 0)
                and (e == "avif" or i.info.get("loop") == 0),
                (i.n_frames, t, i.size, round(d, 2), round(float(al), 2), cn),
            )
        i = np.array(Image.open(b + ".png")).astype(float)
        s = src(r, 75)
        ok(
            "png",
            i.shape == (h, w, 4 if T else 3) and np.abs(i - (s if T else on(s, B))).max() <= (0 if T else 1.01),
            i.shape,
        )

        def solid(j):
            x = [l for l in j["layers"] if l["ty"] == 1]
            return (
                not x
                if T
                else len(x) == 1
                and x[0]["sc"] == "#%02x%02x%02x" % B
                and j["layers"][-1] is x[0]
                and (x[0]["sw"], x[0]["sh"]) == (w, h)
            )

        for e in (".json", "_design.json"):
            j = json.load(open(b + e))
            im = [Image.open(io.BytesIO(base64.b64decode(a["p"].split(",")[1]))) for a in j["assets"]]
            ok(
                "json" if e == ".json" else "design",
                (j["w"], j["h"]) == (w, h)
                and solid(j)
                and all(x.size == (a["w"], a["h"]) for x, a in zip(im, j["assets"]))
                and {x.format for x in im} == {"WEBP" if e == ".json" else "PNG"}
                and [m["cm"] for m in j["markers"]] == ["intro", "loop"],
                [x.size for x in im][:2],
            )
        z = zipfile.ZipFile(b + ".lottie")
        j = json.loads(z.read(f"a/momo_{st}.json"))
        ok("lottie", z.testzip() is None and j["w"] == w and solid(j))
        x = [f for f in os.listdir(os.path.dirname(b)) if f.startswith(f"momo_{st}_{r}_{bg}")]
        ok("8 files", len(x) == 8, x)
        print(st, r, bg, "|", ", ".join(res), flush=True)
print(st, RS, n, "checks,", bad, "bad")
