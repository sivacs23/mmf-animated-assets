"""Standalone Lottie files, one per state and ratio.   python export_lottie.py <state> [master_dir]
-> public/files/<state>/<ratio>/momo_<state>_<ratio>_<transparent|light|dark>
     .json          one file, WebP pictures inside, for Lottie players
     .lottie        the same as a dotLottie v2 package
     _design.json   PNG pictures inside, for design tools
master_dir also gets lossless files that the video formats are rendered from."""

import sys, os, io, json, base64, zipfile
from concurrent.futures import ThreadPoolExecutor
from build_rig import build, HERE
from export_mini_app import resample, enc, SOFT

SIZE = {"3x2": (1620, 1080), "1x1": (1080, 1080), "4x5": (1080, 1350), "16x9": (1920, 1080), "9x16": (1080, 1920)}
from export_colors import COLOR

# same numbers as SAFE in tools/player.src.js: box that must stay visible, track centre(s), track ends
SAFE = {
    "ready": (196, 418, 377, 377, 20, 748),
    "in_progress": (134, 458, 215, 400, 20, 748),
    "overdue": (205, 395, 383, 383, 20, 748),
    "loan_completed": (178, 450, 370, 370, 20, 748),
}


def view(st, w, h):
    """port of view() in tools/player.src.js"""
    sx, sw, cx, cr, l, r = SAFE[st]
    vw, vh = 512 * w / h, 512
    if vw < sw:
        vw = sw
        vh = vw * h / w
    x = (768 - vw) / 2 if vw >= 768 else sx * (768 - vw) / (768 - sw)
    return x, (512 - vh) / 2, vw, min(1, (cx - x - 5) / (cx - l), (x + vw - 5 - cr) / (r - cr))


def bake(j, st, ratio):
    j = json.loads(json.dumps(j))
    w, h = SIZE[ratio]
    x, y, vw, k = view(st, w, h)
    u = w / vw
    j.update(w=w, h=h, nm=f"momo_{st}_{ratio}")
    for l in j["layers"]:
        if l["nm"] == "ROOT":
            l["ks"]["p"] = {"a": 0, "k": [round(-x * u, 3), round(-y * u, 3), 0]}
            l["ks"]["s"] = {"a": 0, "k": [round(48 * u, 4)] * 2 + [100]}
        if l["nm"].startswith("TRACK"):
            l["ks"]["s"] = {"a": 0, "k": [round(k * 100, 2)] * 2 + [100]}
    return j


def ground(j, bg):
    j = json.loads(json.dumps(j))
    j["nm"] += "_" + bg
    if bg in COLOR:
        j["layers"].append(
            {
                "ddd": 0,
                "ind": max(l["ind"] for l in j["layers"]) + 1,
                "ty": 1,
                "nm": "background",
                "sr": 1,
                "ks": {
                    "o": {"a": 0, "k": 100},
                    "r": {"a": 0, "k": 0},
                    "p": {"a": 0, "k": [j["w"] / 2, j["h"] / 2, 0]},
                    "a": {"a": 0, "k": [j["w"] / 2, j["h"] / 2, 0]},
                    "s": {"a": 0, "k": [100, 100, 100]},
                },
                "ao": 0,
                "sw": j["w"],
                "sh": j["h"],
                "sc": COLOR[bg],
                "ip": 0,
                "op": 120,
                "st": 0,
                "bm": 0,
            }
        )
    return j


def inline(j, blobs, mime):
    for a, b in zip(j["assets"], blobs):
        a.update(u="", e=1, p=f"data:image/{mime};base64," + base64.b64encode(b).decode())
    return json.dumps(j, separators=(",", ":"))


def main(st, master=None):
    out = os.path.normpath(f"{HERE}/../../public/files/{st}")
    j = build(st, app=True)
    ims = [a.pop("p") for a in j["assets"]]
    nm = {}
    for l in j["layers"]:
        if "refId" in l:
            nm.setdefault(l["refId"], l["nm"])
    names = [nm[a["id"]] for a in j["assets"]]
    big = [
        resample(im, 1, 0 if SOFT.search(n) or n == "logo" or n.startswith("lid") else 0.55)
        for im, n in zip(ims, names)
    ]

    def png(im):
        b = io.BytesIO()
        im.save(b, "PNG", optimize=True)
        return b.getvalue()

    def exact(im):
        b = io.BytesIO()
        im.save(b, "WEBP", lossless=True, method=2)
        return b.getvalue()

    with ThreadPoolExecutor(3) as ex:
        webp = list(ex.map(lambda t: enc(t[0], "webp", t[1]), zip(big, names)))
        pngs = list(ex.map(png, big))
        lossless = list(ex.map(exact, big)) if master else None
    for r in SIZE:
        base = bake(j, st, r)
        os.makedirs(f"{out}/{r}", exist_ok=True)
        if master and r in ("16x9", "1x1", "9x16"):
            with open(f"{master}/{st}_{r}.json", "w") as h:
                h.write(inline(json.loads(json.dumps(base)), lossless, "webp"))
        for bg in ("transparent", "light", "dark"):
            b = ground(base, bg)
            f = f"{out}/{r}/momo_{st}_{r}_{bg}"
            with open(f + ".json", "w", newline="\n") as h:
                h.write(inline(json.loads(json.dumps(b)), webp, "webp"))
            with open(f + "_design.json", "w", newline="\n") as h:
                h.write(inline(json.loads(json.dumps(b)), pngs, "png"))
            with zipfile.ZipFile(f + ".lottie", "w") as z:
                add = lambda n, d, c: z.writestr(zipfile.ZipInfo(n, (1980, 1, 1, 0, 0, 0)), d, c, 9 if c else None)
                n = f"momo_{st}"
                add(
                    "manifest.json",
                    json.dumps({"version": "2", "generator": "momo", "animations": [{"id": n}]}, separators=(",", ":")),
                    0,
                )
                for i, (a, d) in enumerate(zip(b["assets"], webp)):
                    a.update(u="", e=0, p=f"{i}.webp")
                    add(f"i/{i}.webp", d, 0)
                add(f"a/{n}.json", json.dumps(b, separators=(",", ":")), zipfile.ZIP_DEFLATED)
    print(st, *(f"{e} {os.path.getsize(f + e) // 1024} KB" for e in (".json", ".lottie", "_design.json")), flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
