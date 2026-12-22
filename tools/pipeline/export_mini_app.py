"""Mini-app package for one state.   python export_mini_app.py ready
-> mini-app/momo_<state>.avif.lottie, .webp.lottie (standard dotLottie v2 zip), _preview.webp, _still.png
Pictures may be stored larger or smaller than their layer size; the SVG player scales them, so motion data is unchanged."""

import sys, io, os, re, json, zipfile
import numpy as np, cv2
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from build_rig import build, HERE, HW

OUT = os.path.normpath(f"{HERE}/../../mini-app")
SOFT = re.compile("shadow|glow")  # blurry by nature: half size is enough
FLAT = re.compile("dot|dash|spark|confetti")  # simple props: native size


def scale_of(nm, s):
    return 0.5 if SOFT.search(nm) else 1 if FLAT.match(nm) or nm == "logo" else s


def resample(im, s, sharpen):
    """edge-safe resize: premultiplied alpha, then a gentle luminance sharpen inside the part"""
    a = np.asarray(im).astype(np.float32)
    al = a[..., 3:] / 255
    h, w = a.shape[:2]
    size = (max(1, round(w * s)), max(1, round(h * s)))
    if s != 1:
        p = np.dstack([a[..., :3] * al, a[..., 3]])
        f = cv2.INTER_AREA if s < 1 else cv2.INTER_LANCZOS4
        p = cv2.resize(p, size, interpolation=f)
        A = p[..., 3].clip(0, 255)
        rgb = p[..., :3] / np.maximum(A[..., None] / 255, 1 / 255)
        if s > 1:
            A = np.where(A > 250, 255, np.where(A < 3, 0, A))
    else:
        A, rgb = a[..., 3], a[..., :3]
    if sharpen:
        sg = 1.1 * max(1, s)
        w_ = A / 255
        b = lambda x: cv2.GaussianBlur(x, (0, 0), sg)
        lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
        hp = lum - b(lum * w_) / np.maximum(b(w_), 1e-3)
        hp = np.sign(hp) * np.maximum(np.abs(hp) - 1.2, 0)  # leave smooth skin and compression noise alone
        rgb = rgb + (sharpen * hp.clip(-26, 26) * (w_ > 0.97))[..., None]
    out = np.dstack([rgb, A]).clip(0, 255)
    out[A < 1] = 0
    return Image.fromarray(out.round().astype(np.uint8), "RGBA")


def enc(im, fmt, nm):
    q = dict(face=(74, 88), skin=(68, 84), rest=(62, 78))[
        "face"
        if nm in ("head", "logo") or nm.startswith("lid")
        else "skin"
        if nm in ("armL", "armR", "armR_pole", "torso")
        else "rest"
    ]
    b = io.BytesIO()
    if fmt == "avif":
        im.save(b, "AVIF", quality=q[0], speed=3, subsampling="4:4:4" if nm == "logo" else "4:2:0")
    else:
        im.save(b, "WEBP", quality=q[1], alpha_quality=90, method=6)
    return b.getvalue()


def pack(path, j, blobs, fmt, name):
    j = json.loads(json.dumps(j))
    with zipfile.ZipFile(path, "w") as z:
        add = lambda n, d, c: z.writestr(zipfile.ZipInfo(n, (1980, 1, 1, 0, 0, 0)), d, c, 9 if c else None)
        add(
            "manifest.json",
            json.dumps({"version": "2", "generator": "momo", "animations": [{"id": name}]}, separators=(",", ":")),
            zipfile.ZIP_STORED,
        )
        for k, (a, b) in enumerate(zip(j["assets"], blobs)):
            a.update(u="", p=f"{k}.{fmt}", e=0)
            add(f"i/{k}.{fmt}", b, zipfile.ZIP_STORED)
        add(f"a/{name}.json", json.dumps(j, separators=(",", ":")), zipfile.ZIP_DEFLATED)
    return os.path.getsize(path)


def main(name, s=1, sharpen=0.55, out=OUT):
    os.makedirs(out, exist_ok=True)
    j = build(name, app=True)
    ims = [a.pop("p") for a in j["assets"]]
    nm = {}
    for l in j["layers"]:
        if "refId" in l:
            nm.setdefault(l["refId"], l["nm"])
    names = [nm[a["id"]] for a in j["assets"]]
    big = [
        resample(im, scale_of(n, s), 0 if SOFT.search(n) or n == "logo" or n.startswith("lid") else sharpen)
        for im, n in zip(ims, names)
    ]
    for a in j["assets"]:
        a["p"] = ""
    res = {}
    with ThreadPoolExecutor(6) as ex:
        for f in ("avif", "webp"):
            blobs = list(ex.map(lambda t: enc(t[0], f, t[1]), zip(big, names)))
            res[f] = pack(f"{out}/momo_{name}.{f}.lottie", j, blobs, f, name)
    # instant preview: exactly what frame 0 shows, tiny
    p = np.zeros((*HW, 4), np.float32)
    for fig, dy in build.first[::-1]:
        fig = np.roll(fig, dy, 0)
        fig[:dy] = 0
        q = np.dstack([fig[..., :3] * fig[..., 3:] / 255, fig[..., 3]])
        p = q + p * (1 - q[..., 3:] / 255)
    p = cv2.resize(p, (300, 200), interpolation=cv2.INTER_AREA)
    p[..., :3] /= np.maximum(p[..., 3:] / 255, 1 / 255)
    Image.fromarray(p.clip(0, 255).round().astype(np.uint8), "RGBA").save(
        f"{out}/momo_{name}_preview.webp", "WEBP", quality=60, alpha_quality=70, method=6
    )
    res["preview"] = os.path.getsize(f"{out}/momo_{name}_preview.webp")
    print(
        name,
        len(ims),
        "pictures",
        f"{s}x",
        {k: f"{v / 1024:.1f} KB" for k, v in res.items()},
        "motion raw",
        len(json.dumps(j, separators=(",", ":"))) // 1024,
        "KB; always-visible x",
        [round(v) for v in build.safe],
        flush=True,
    )


if __name__ == "__main__":
    main(sys.argv[1], *(float(x) for x in sys.argv[2:4]), *sys.argv[4:5])
