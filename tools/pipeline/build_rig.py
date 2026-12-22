"""Momo Finance mascot - 3D artwork rig -> Lottie JSON (embedded images).
python build_rig.py [state]   ->  build/rig/momo_<state>.json (+ png/ fallback set)
768x512 @30fps. Frames 0-30 = intro (once), 30-120 = seamless loop. Markers: intro, loop.
Needs: pillow numpy opencv-python-headless"""

from concurrent.futures import ThreadPoolExecutor
import sys, io, json, base64, math, os, re
import cv2, numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from seg import *

W, H, FR, IN, LP = 768, 512, 30, 30, 90
OP = IN + LP
SC = 48.0
OUT = os.path.normpath(f"{HERE}/../../build/rig")


# ---------------------------------------------------------------- pixels
def nearest_fill(im, src):
    """colour of the nearest src pixel for every pixel (lightly smoothed)"""
    d, lab = cv2.distanceTransformWithLabels((~src).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    idx = np.zeros(lab.max() + 1, np.int64)
    ys, xs = np.nonzero(src)
    idx[lab[ys, xs]] = ys * HW[1] + xs
    f = im[..., :3].reshape(-1, 3)[idx[lab]].reshape(*HW, 3).astype(np.float32)
    return np.where(src[..., None], im[..., :3], cv2.GaussianBlur(f, (0, 0), 3)), d


FIG = {}  # current figure silhouette


def layer(im, mask, cover=None, grow=0, rim=0, reach=None, rival=None, soft=1.1, spill=False, keep_off=None):
    """cut `mask` out of im with antialiased inner edges and continue it `grow` px underneath the parts in `cover`.
    rim: px next to a covering part that get repainted (they carry that part's light edge in the flat render).
    rival: parts that own hidden pixels closer to them."""
    a = im[..., 3]
    rgb = im[..., :3]
    fig = FIG["m"]
    solid = mask
    core = ero(mask, 3)
    core = core if core.sum() > 300 else mask
    if cover is not None and rim:
        core &= ~dil(cover, rim + 1)
    fill, _ = nearest_fill(im, core & (a > 200))
    paint = ~mask
    if cover is not None and grow:
        d = cv2.distanceTransform((~mask).astype(np.uint8), 2, 5)
        ext = (
            (d <= grow if reach is None else cv2.dilate(mask.astype(np.uint8), np.ones(reach, np.uint8)).astype(bool))
            & cover
            & ~mask
        )
        if rival is not None:
            ext &= d <= cv2.distanceTransform((~rival).astype(np.uint8), 2, 5) + 1
        if keep_off is not None:
            ext &= ~keep_off
        solid = mask | ext
        if rim:
            paint = paint | (mask & dil(cover, rim) & ero(fig, 4))
    w = cv2.GaussianBlur(paint.astype(np.float32), (0, 0), 0.7)[..., None]
    w = np.where(paint[..., None] & ~mask[..., None], 1, w)
    if spill:
        w = (
            w * ~(dil(mask, 3) & ~mask & fig & ~(cover if cover is not None else ~fig))[..., None]
        )  # the thin overlap keeps the picture's own colour
    rgb = rgb * (1 - w) + fill * w
    if fig is None:
        return np.dstack([rgb, np.where(mask, a, 0)]).astype(np.float32)
    cov = np.clip(
        (cv2.GaussianBlur((solid | ~fig).astype(np.float32), (0, 0), soft) - 0.2) / 0.5, 0, 1
    )  # spills ~1px over the cut: no hairline gaps
    alpha = np.where(mask, a, np.where(fig, a if cover is None else np.where(solid, 255, a), 0)) * cov
    return np.dstack([rgb, alpha * dil(solid, 3)]).astype(np.float32)


def top_layer(im, mask, char):
    """part drawn over the figure: swap the thin light rim (left by the original render) for clean skin colour"""
    im = im.copy()
    band = mask & dil(char & ~mask, 3) & ero(im[..., 3] > 120, 3)
    fill, _ = nearest_fill(im, ero(mask, 4))
    w = cv2.GaussianBlur(band.astype(np.float32), (0, 0), 0.8)[..., None]
    im[..., :3] = im[..., :3] * (1 - w) + fill * w
    return layer(im, mask)


def crop(img, pad=1):
    ys, xs = np.nonzero(img[..., 3] > 2)
    if len(ys) == 0:
        return None
    x0, x1, y0, y1 = (
        max(0, xs.min() - pad),
        min(HW[1], xs.max() + 1 + pad),
        max(0, ys.min() - pad),
        min(HW[0], ys.max() + 1 + pad),
    )
    return img[y0:y1, x0:x1], int(x0), int(y0)


def erase_logo(im, c, body):
    x0, y0, x1, y1 = c["logo"]["box"]
    m = np.zeros(HW, np.uint8)
    ch = (im[..., :3].max(-1) - im[..., :3].min(-1) > 20) & body
    n, lab, st, _ = cv2.connectedComponentsWithStats(ch.astype(np.uint8), connectivity=8)
    for q in range(1, n):
        x, y, w, h = st[q, :4]
        if x >= x0 - 4 and y >= y0 - 4 and x + w <= x1 + 4 and y + h <= y1 + 4 and st[q, 4] > 12:
            m[lab == q] = 1
    m &= ~dil(ch & (m == 0), 5)
    m = dil(m.astype(bool), 4) & ero(body, 3)
    bgr = cv2.inpaint(im[..., :3].clip(0, 255).astype(np.uint8), m.astype(np.uint8), 7, cv2.INPAINT_TELEA).astype(
        np.float32
    )
    sm = cv2.GaussianBlur(bgr, (0, 0), 2.5)
    w = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.5)[..., None]
    im = im.copy()
    im[..., :3] = im[..., :3] * (1 - w) + (bgr * 0.25 + sm * 0.75) * w
    return im


def logo_img():
    l = np.array(Image.open(f"{HERE}/source/logo.png").convert("RGBA")).astype(np.float32)[58:218, 84:396]
    a = l[..., 3] / 255
    # keep pure brand colours on the antialiased rim
    red = l[..., 0] > l[..., 2]
    rgb = np.where(red[..., None], [237, 28, 36], [35, 54, 121]).astype(np.float32)
    return np.dstack([rgb, a * 255])


EYES = {  # outer corner, inner corner, lid top y, bottom y  (left eye, right eye)
    "ready": [((716, 298), (763, 305), 287, 316), ((821, 297), (790, 306), 287, 316)],
    "in_progress": [((500, 385), (536, 398), 377, 403), ((586, 394), (559, 404), 386, 410)],
    "overdue": [((760, 266), (807, 273), 254, 286), ((867, 263), (834, 274), 251, 285)],
    "loan_completed": [((696, 278), (747, 277), 259, 292), ((804, 255), (772, 270), 246, 280)],
}


def bez(p0, p1, p2, n=60):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * np.array(p0) + 2 * t * (1 - t) * np.array(p1) + t * t * np.array(p2)


def lids(im, head, name):
    """returns (half, closed) eyelid overlays"""
    res = []
    R, G, B = [im[..., i] for i in range(3)]
    er = np.zeros(HW, np.uint8)
    for o, i, t, b in EYES[name]:
        cx, cy = (o[0] + i[0]) / 2, (t + b) / 2
        ang = math.degrees(math.atan2(i[1] - o[1], i[0] - o[0]))
        ang = (ang + 90) % 180 - 90
        cv2.ellipse(er, ((cx, cy), (abs(i[0] - o[0]) * 1.12, (b - t) * 1.12), ang), 1, -1)
    er = er.astype(bool) & head
    skin = head & ~dil(er, 1) & (R - B > 45) & (R > 175) & (G > 120)
    w = skin.astype(np.float32)
    g = lambda x: cv2.GaussianBlur(x, (0, 0), 7)
    fill = np.dstack([g(im[..., k] * w) for k in range(3)]) / np.maximum(g(w), 1e-4)[..., None]
    for stage in (0.42, 0.74):
        S = 4
        lay = np.zeros((HW[0], HW[1], 4), np.float32)
        lid = np.zeros(HW, np.float32)
        lash = np.zeros(HW, np.float32)
        for o, i, t, b in EYES[name]:
            x0, y0 = int(min(o[0], i[0])) - 14, t - 14
            w_, h_ = int(abs(o[0] - i[0])) + 28, b - t + 28
            y = t + (b - t) * stage
            mid = (
                (o[0] + i[0]) / 2 + (i[0] - o[0]) * 0.03,
                y + (y - (o[1] + i[1]) / 2) + (b - t) * (0.10 if stage > 0.6 else -0.30),
            )
            pts = bez((o[0], o[1]), mid, i)
            big_ = np.zeros((h_ * S, w_ * S), np.uint8)
            L = (pts - [x0, y0]) * S
            tw = np.linspace(0, 1, len(L))
            th = (np.sin(np.pi * np.clip(tw * 0.9 + 0.08, 0, 1)) ** 0.6 * 1.75 + 0.35) * S * (b - t) / 28
            for (px, py), r in zip(L, th):
                cv2.circle(big_, (int(px), int(py)), max(1, int(r)), 255, -1)
            lash[y0 : y0 + h_, x0 : x0 + w_] = np.maximum(
                lash[y0 : y0 + h_, x0 : x0 + w_], cv2.resize(big_, (w_, h_), interpolation=cv2.INTER_AREA)
            )
            up = np.zeros((h_ * S, w_ * S), np.uint8)
            top = np.vstack(
                [
                    L,
                    [
                        [w_ * S if i[0] > o[0] else 0, L[-1][1]],
                        [w_ * S if i[0] > o[0] else 0, 0],
                        [0 if i[0] > o[0] else w_ * S, 0],
                        [0 if i[0] > o[0] else w_ * S, L[0][1]],
                    ],
                ]
            )
            cv2.fillPoly(up, [top.astype(np.int32)], 255)
            lid[y0 : y0 + h_, x0 : x0 + w_] = np.maximum(
                lid[y0 : y0 + h_, x0 : x0 + w_], cv2.resize(up, (w_, h_), interpolation=cv2.INTER_AREA)
            )
        full = np.full(HW, 255, np.float32) if stage > 0.6 else lid
        soft = cv2.GaussianBlur(er.astype(np.float32), (0, 0), 1.0) * full / 255
        yy = np.mgrid[: HW[0], : HW[1]][0]
        shade = np.ones(HW, np.float32)
        for o, i, t, b in EYES[name]:  # rounded lid volume: slightly brighter crown, warmer toward the lashes
            sel = np.zeros(HW, bool)
            sel[t - 6 : b + 6, int(min(o[0], i[0])) - 8 : int(max(o[0], i[0])) + 8] = True
            v = (yy - t) / (b - t)
            shade[sel] = (1.012 - 0.055 * np.clip(v / stage, 0, 1.15) ** 2)[sel]
        la = (lash / 255)[..., None]
        rgb = fill * shade[..., None] * np.array([1, 0.985, 0.975]) * (1 - la) + np.array([44, 28, 26]) * la
        lay[..., :3] = rgb
        lay[..., 3] = np.maximum(soft, lash / 255) * 255 * head
        res.append(lay)
    return res


# ---------------------------------------------------------------- lottie helpers
r2 = lambda v: round(float(v), 3)
S = lambda v: {"a": 0, "k": v}


def keys(ks, ease=(0.4, 0, 0.2, 1)):
    """ks: [(t, value[, 'lin'|'sine'|'hold'])]"""
    out = []
    for n, k in enumerate(ks):
        t, v = k[0], k[1]
        v = [r2(x) for x in v] if isinstance(v, (list, tuple)) else [r2(v)]
        d = {"t": r2(t), "s": v}
        if n < len(ks) - 1:
            e = k[2] if len(k) > 2 else None
            if e == "hold":
                d["h"] = 1
            else:
                a = (0.33, 0.33, 0.67, 0.67) if e == "lin" else (0.37, 0, 0.63, 1) if e == "sine" else ease
                d["o"] = {"x": [a[0]], "y": [a[1]]}
                d["i"] = {"x": [a[2]], "y": [a[3]]}
        out.append(d)
    return {"a": 1, "k": out}


SW = 9  # the figure fades in as one flat picture, then the rig takes over at this frame (no see-through layers on any player)
env = lambda t: 0 if t <= SW else 1 if t >= IN else (1 - math.cos(math.pi * (t - SW) / (IN - SW))) / 2
bump = lambda t: (
    math.sin(math.pi * min(1, max(0, (t - SW) / (IN - SW)))) ** 2
)  # one soft greeting gesture during the intro


def wave(fn, step=5):
    """sample fn(t) over intro+loop (loop part must be periodic over LP)"""
    ts = list(range(0, OP + 1, step))
    return keys([(t, fn(t), "lin") for t in ts])


sn = lambda t, n=1, ph=0.0: math.sin(2 * math.pi * n * (t - IN) / LP - ph)


def eout(t, a, b):
    x = min(1, max(0, (t - a) / (b - a)))
    return 1 - (1 - x) ** 3


def encode(im, fmt):
    b = io.BytesIO()
    if fmt == "webp":
        im.save(b, "WEBP", quality=90, alpha_quality=92, method=6)
    else:
        im.save(b, "PNG", optimize=True)
    return f"data:image/{fmt};base64," + base64.b64encode(b.getvalue()).decode()


class Anim:
    def __init__(s, name):
        s.name, s.assets, s.layers = name, [], []
        s.i = 0

    def asset(s, img):
        im = Image.fromarray(img.clip(0, 255).round().astype(np.uint8), "RGBA")
        n = f"img_{len(s.assets)}"
        s.assets.append({"id": n, "w": im.width, "h": im.height, "u": "", "p": im, "e": 1})
        return n

    def add(s, nm, ks, parent=None, ref=None, ip=0, op=OP):
        s.i += 1
        l = {
            "ddd": 0,
            "ind": s.i,
            "ty": 2 if ref else 3,
            "nm": nm,
            "sr": 1,
            "ks": ks,
            "ao": 0,
            "ip": ip,
            "op": op,
            "st": 0,
            "bm": 0,
        }
        if ref:
            l["refId"] = ref
        if parent:
            l["parent"] = parent
        s.layers.append(l)
        return s.i

    def null(s, nm, piv, parent, r=0, sc=[100, 100], p=None, o=100):
        d = lambda v: v if isinstance(v, dict) else S(v)
        return s.add(
            nm,
            {
                "o": d(o),
                "r": d(r),
                "p": d(p or [*piv, 0]),
                "a": S([*piv, 0]),
                "s": d([*sc, 100] if not isinstance(sc, dict) else sc),
            },
            parent,
        )

    def img(s, nm, img, parent, piv=None, r=0, sc=None, p=None, o=100, sk=None, sa=0, ip=0, op=OP, ref=None, at=None):
        if ref is None:
            c = crop(img)
            if c is None:
                return None
            ref = (s.asset(c[0]), c[1], c[2], c[0].shape[1], c[0].shape[0])
        id_, x0, y0, w, h = ref
        piv = piv or (x0 + w / 2, y0 + h / 2)
        d = lambda v: v if isinstance(v, dict) else S(v)
        ks = {
            "o": d(o),
            "r": d(r),
            "p": d(p or [r2(piv[0]), r2(piv[1]), 0]),
            "a": S([r2(piv[0] - x0), r2(piv[1] - y0), 0]),
            "s": d(sc or [100, 100, 100]),
        }
        if sk is not None:
            ks["sk"] = sk
            ks["sa"] = S(sa)
        return s.add(nm, ks, parent, id_, ip, op)


def strips(A, nm, img, parent, axis, edges, off, step=5):
    """bend an image: slice along `axis` ('x' slices displaced in y = cloth, 'y' slices displaced in x = hair).
    off(k,t) = displacement of edge k; every slice is a shear, so neighbours always meet exactly."""
    n = len(edges) - 1
    F = 5 if axis == "x" else 9
    ax = np.arange(img.shape[1] if axis == "x" else img.shape[0], dtype=np.float32)
    for k in range(n):
        a, b = (
            edges[k],
            edges[k + 1],
        )  # neighbours cross-fade: lower one fades in before the edge, upper one fades out after it
        w = np.clip((b + F - ax) / F, 0, 1) if k < n - 1 else np.ones_like(ax)
        if k:
            w = w * np.clip((ax - (a - F)) / F, 0, 1)
        s = img.copy()
        s[..., 3] *= w[None, :] if axis == "x" else w[:, None]
        s[..., 3][s[..., 3] < 1] = 0
        c = crop(s, 0)
        if c is None:
            continue
        piv = (a, c[2]) if axis == "x" else (c[1], a)
        pos = wave(lambda t: [piv[0], piv[1] + off(k, t), 0] if axis == "x" else [piv[0] + off(k, t), piv[1], 0], step)
        slope = lambda t: math.degrees(math.atan((off(k + 1, t) - off(k, t)) / (b - a)))
        A.img(
            f"{nm}_{k:02d}",
            s,
            parent,
            piv=piv,
            p=pos,
            sk=wave(slope if axis == "x" else lambda t: -slope(t), step),
            sa=90 if axis == "x" else 0,
            ref=(A.asset(c[0]), c[1], c[2], c[0].shape[1], c[0].shape[0]),
        )


# ---------------------------------------------------------------- props
def props(im, taken, thr=235, rg=16):
    a = (im[..., 3] > thr) & ~taken
    n, lab, st, cen = cv2.connectedComponentsWithStats(a.astype(np.uint8))
    ids = [i for i in range(1, n) if st[i, 4] > 110]
    src = np.isin(lab, ids)
    d, L2 = cv2.distanceTransformWithLabels((~src).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    m = np.zeros(L2.max() + 1, np.int32)
    ys, xs = np.nonzero(src)
    m[L2[ys, xs]] = lab[ys, xs]
    near = m[L2]
    out = []
    for i in ids:
        x, y, w, h = st[i, :4]
        rad = rg if y > 480 else 15
        g = (near == i) & (d < rad) & ~taken
        l = im.copy()
        l[..., 3] = np.where(g, im[..., 3], 0) * (0.5 + 0.5 * np.cos(np.pi * np.clip((d - 2) / (rad - 2), 0, 1)))
        px = np.median(im[lab == i], 0)
        out.append(dict(img=l, x=x, y=y, w=w, h=h, c=(float(cen[i][0]), float(cen[i][1])), col=px))
    return out


def pop(t0, dur=12, lo=86):  # settle without overshoot
    return keys([(0, [lo, lo, 100], "hold"), (t0, [lo, lo, 100]), (t0 + dur, [100, 100, 100])])


fade = lambda t0, d=8: keys([(0, 0, "hold"), (t0, 0), (t0 + d, 100)])

CFG = {  # restrained motion, degrees / source px
    "ready": dict(
        sway=0.5, head=1.1, armR=(2.6, 2, 0), armL=(1.3, 2, 0.8), flag=(9, 2), hair=6, blink=(66, 108), rise=5
    ),
    "in_progress": dict(
        sway=0.45, head=1.2, armR=(2.2, 2, 0), armL=(1.0, 1, 0.8), flag=(9, 1), hair=5, blink=(58, 104), rise=4
    ),
    "overdue": dict(sway=0.4, head=0.9, armR=(0.8, 2, 0), armL=(0.9, 2, 1.2), hair=5, blink=(52, 58, 100), rise=0),
    "loan_completed": dict(
        sway=0.8, head=1.4, armR=(2.6, 2, 0.5), armL=(1.8, 2, 2.2), flag=(10, 2), hair=11, blink=(74,), rise=5
    ),
}


def safe_box(layers):
    """scene box (x0, x1) of everything except the progress track, floor shadow and glow, plus room for motion"""
    x0, x1 = 1e9, -1e9
    TR = [l["ind"] for l in layers if l["nm"].startswith("TRACK")]
    for l in layers:
        if l["ty"] != 2 or l.get("parent") in TR or l["nm"] in ("shadow", "flag_glow", "logo"):
            continue
        p = l["ks"]["p"]
        p = [k["s"][0] for k in p["k"] if "s" in k] if p["a"] else [p["k"][0]]
        a = l["ks"]["a"]["k"][0]
        w = safe_box.w[l["refId"]]
        x0, x1 = min(x0, min(p) - a), max(x1, max(p) - a + w)
    return x0 * SC / 100 - 4, x1 * SC / 100 + 4


def clean_props(j):
    """Track pictures were cut out with their neighbours' glow, which shows as blocks on dark backgrounds.
    Dashes become clean pills of their own colour; dots get an even round glow measured from the original."""
    for a in j["assets"]:
        ls = [l for l in j["layers"] if l.get("refId") == a["id"]]
        nm = ls[0]["nm"] if ls else ""
        if not re.match("dot|dash|flag_stand|cloth_01$", nm):
            continue
        im = np.asarray(a["p"].convert("RGBA")).astype(np.float32)
        al = im[..., 3]
        if nm == "cloth_01":  # a sliver of the blue flag's pole left on this strip
            if j["nm"] != "momo_in_progress":
                continue
            k = cv2.dilate(
                cv2.morphologyEx((al > 40).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)),
                np.ones((5, 5), np.uint8),
            )
            im[..., 3] = al * k
            a["p"] = Image.fromarray(im.clip(0, 255).round().astype(np.uint8), "RGBA")
            continue
        if (
            nm == "flag_stand"
        ):  # no halo around the pole and ball (it ended in a square edge); the glow of the base stays
            h, w = al.shape
            yy, xx = np.mgrid[:h, :w]
            al = al * np.maximum(
                np.clip((0.80 - xx / w) / 0.05, 0, 1), np.clip((yy / h - 0.835) / 0.04, 0, 1)
            )  # fade the light before the first dash, which had a hole cut around it
            core = cv2.morphologyEx(
                (al > 205).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
            )
            d, (iy, ix) = distance_transform_edt(core == 0, return_indices=True)
            g = np.clip((yy / h - 0.63) / 0.1, 0, 1)
            g = g * g * (3 - 2 * g)
            edge = np.clip((cv2.GaussianBlur(core.astype(np.float32), (0, 0), 1.6) - 0.25) / 0.5, 0, 1) * 255
            edge[:, -4:] = np.where(core[:, -4:] > 0, 255, edge[:, -4:])
            out = np.dstack(
                [np.where(((d > 0) & (yy < 0.63 * h))[..., None], im[iy, ix, :3], im[..., :3]), edge * (1 - g) + al * g]
            )
            a["p"] = Image.fromarray(out.clip(0, 255).round().astype(np.uint8), "RGBA")
            continue
        core = cv2.morphologyEx((al > 205).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(core)
        core = lab == 1 + np.argmax(st[1:, 4])
        ys, xs = np.nonzero(core)
        if nm[:3] == "das":
            d, (iy, ix) = distance_transform_edt(~core, return_indices=True)
            rgb = im[iy, ix, :3]
            yy, xx = np.mgrid[: im.shape[0], : im.shape[1]]
            r = (ys.max() - ys.min() + 1) / 2
            cy = (ys.max() + ys.min()) / 2
            qx = np.clip(xx, xs.min() + r - 0.5, xs.max() - r + 0.5)
            A_ = np.clip(r + 0.5 - np.hypot(xx - qx, yy - cy), 0, 1) * 255
            out = np.dstack([rgb, A_])
        else:
            pad = 18
            im = cv2.copyMakeBorder(im, pad, pad, pad, pad, cv2.BORDER_CONSTANT)
            h, w = im.shape[:2]
            cx, cy = xs.mean() + pad, ys.mean() + pad
            R = math.sqrt(core.sum() / math.pi)
            yy, xx = np.mgrid[:h, :w]
            d = np.hypot(xx - cx, yy - cy) - R
            bins = np.arange(-1, 27)
            prof, col = [], []
            for b in bins:
                m = (np.abs(d - b) < 0.7) & (im[..., 3] > 2)
                prof.append(np.percentile(im[..., 3][m], 60) if m.sum() > 40 else 0)
                col.append(np.median(im[m][:, :3], 0) if m.sum() > 40 else (col[-1] if col else np.zeros(3)))
            prof = np.minimum.accumulate(np.array(prof)) * np.clip((26 - bins) / 8, 0, 1)
            col = np.array(col)
            f = lambda v: np.interp(d, bins, v)
            ring = np.dstack([f(col[:, 0]), f(col[:, 1]), f(col[:, 2]), f(prof)])
            t = np.clip(d + 1.5, 0, 1)[..., None]
            out = im * (1 - t) + ring * t
            out[d > 26] = 0
            a["w"], a["h"] = w, h
            for l in ls:
                k = l["ks"]["a"]
                assert not k["a"]
                k["k"] = [k["k"][0] + pad, k["k"][1] + pad, *k["k"][2:]]
        a["p"] = Image.fromarray(out.clip(0, 255).round().astype(np.uint8), "RGBA")


def build(name, app=False):
    """app=True: mini-app build (no flat fade-in picture, shared dots/dashes, TRACK null the loader can rescale)"""
    im, L, c = segment(name)
    g = CFG[name]
    A = Anim(name)
    Z = np.zeros(HW, bool)
    get = lambda k: L.get(k, Z)
    body, head, hair = L["body"], L["head"], L["hair"]
    armR, armL, cloth = get("armR"), get("armL"), get("cloth")
    im = erase_logo(im, c, body)
    char = body | head | hair | armR | armL | get("footA") | get("footB")
    FIG["m"] = char
    out_ = ~char
    yy, xx = np.mgrid[: HW[0], : HW[1]]
    behind = "pole" in c  # flag arm sits inside the sleeve (drawn behind the torso)

    ROOT = A.null("ROOT", (0, 0), None, sc=[SC, SC])
    ch = dict(piv=(c["waist"][0], 1000))
    o = 100 if app else keys([(0, 0, "hold"), (SW, 100, "hold"), (OP, 100)])
    flat = []
    if name == "loan_completed":
        CH = A.null(
            "CHAR",
            ch["piv"],
            ROOT,
            r=wave(lambda t: env(t) * 1.1 * sn(t, 1, 0.9)),
            p=wave(
                lambda t: [ch["piv"][0], ch["piv"][1] + 46 * (1 - eout(t, 2, 26)) - env(t) * 13 * sn(t, 2, 0), 0], 3
            ),
        )
    else:
        CH = A.null("CHAR", ch["piv"], ROOT, p=keys([(0, [ch["piv"][0], ch["piv"][1] + 20, 0]), (18, [*ch["piv"], 0])]))
    tremor = (
        (lambda t: 0.16 * math.sin(2 * math.pi * (t - IN) / 7.5) * env(t) * (0.5 + 0.5 * sn(t, 1, 1.5)))
        if name == "overdue"
        else (lambda t: 0)
    )
    CHEST = A.null(
        "CHEST",
        c["waist"],
        CH,
        r=wave(lambda t: env(t) * g["sway"] * sn(t) + tremor(t), 3 if name == "overdue" else 5),
        sc=wave(
            lambda t: [
                100 + 0.25 * env(t) * (0.5 + 0.5 * sn(t, 1, 0.4)),
                100 + 0.95 * env(t) * (0.5 + 0.5 * sn(t, 1, 0.4)),
                100,
            ]
        ),
    )
    HEAD = A.null(
        "HEAD",
        c["neck"],
        CHEST,
        r=wave(
            lambda t: (
                env(t) * g["head"] * sn(t, 1, 0.7)
                + (-1.8) * bump(t)
                + (env(t) * 0.5 * sn(t, 3) if name == "overdue" else 0)
            ),
            3,
        ),
    )
    arm = {}
    for a, sg in (("armR", 1), ("armL", -1)):
        amp, n, ph = g[a]
        arm[a] = A.null(
            a.upper(),
            c[a]["pivot"],
            CHEST,
            r=wave(lambda t: env(t) * amp * sn(t, n, ph) + -sg * g["rise"] * 0.7 * bump(t), 3),
        )

    # ---- parts, top to bottom
    P = props(im, dil(char | cloth, 1), rg=34 if name in ("overdue", "loan_completed") else 6)
    if name == "in_progress":
        P = [p for p in P if not (545 < p["c"][0] < 1160 and p["y"] > 215 and p["c"][1] < 800 and p["w"] > 60)]
    small = [p for p in P if p["c"][1] < 560 and p["w"] < 90 and p["h"] < 90]
    yellow = (
        [p for p in small if p["col"][0] > 236 and p["col"][2] < 60 and p["w"] > 24 and p["h"] > 15]
        if name == "loan_completed"
        else small
    )
    confetti = [p for p in small if not any(p is q for q in yellow)]
    row = [p for p in P if p["c"][1] > 560 and p["c"][1] < 760]

    hands = [("armL", armL)] + ([] if behind else [("armR", armR)])
    if name == "overdue":
        hands.reverse()
    for a, m in hands:
        q = top_layer(im, m, char)
        flat.append(q)
        A.img(a, q, arm[a], piv=c[a]["pivot"], o=o)
    half, closed = lids(im, head, name)
    for lay, wins in ((half, lambda b: [(b, b + 1.5), (b + 4, b + 6)]), (closed, lambda b: [(b + 1.5, b + 4)])):
        ks = [(0, 0, "hold")] + [q for b in g["blink"] for x, y in wins(b) for q in ((x, 100, "hold"), (y, 0, "hold"))]
        A.img("lid_half" if lay is half else "lid_closed", lay, HEAD, o=keys(ks))
    q = layer(
        im,
        head,
        armL | (Z if behind else armR),
        16,
        spill=True,
        keep_off=dil(out_, 11) & dil(armL | armR, 2) if name == "loan_completed" else None,
    )
    flat.append(q)
    A.img("head", q, HEAD, o=o)
    flat.append("logo")

    lg = logo_img()
    lc = c["logo"]
    k = lc["w"] / (lg.shape[1] * 295 / 312) * 100
    A.img("logo", None, CHEST, piv=(0, 0), ref=(A.asset(lg), 0, 0, lg.shape[1], lg.shape[0]))
    A.layers[-1]["ks"].update(
        {
            "a": S([lg.shape[1] / 2, lg.shape[0] / 2, 0]),
            "p": S([*lc["c"], 0]),
            "s": S([r2(k), r2(k * 1.04), 100]),
            "r": S(lc["r"]),
            "o": S(100) if app else o,
        }
    )

    over = head | armL | (Z if behind else armR)
    stub = Z.copy()
    for a in (["armL"] if behind and name == "loan_completed" else []) + (
        [] if behind else ["armR"] if name == "in_progress" else []
    ):
        q = c[a]["pivot"]
        stub |= get(a) & ((xx - q[0]) ** 2 + (yy - q[1]) ** 2 < 20**2)
    if name == "in_progress":
        over = head | armL
    whole = layer(im, body | stub, over & ~stub, 40, rim=2, rival=hair | out_)
    wy = c["waist"][1]
    to = whole.copy()
    to[wy + 3 :] = 0
    le = whole.copy()
    le[: wy - 10] = 0
    flat.append(whole)
    A.img("torso", to, CHEST, piv=c["waist"], o=o)
    A.img("legs", le, CH, o=o)
    if behind:
        FIG["m"] = char | cloth
        q = layer(im, armR, body, 14, rim=1, rival=out_)
        FIG["m"] = char
        flat.append(q)
        A.img("armR_pole", q, arm["armR"], piv=c["armR"]["pivot"], o=o)
        FIG["m"] = char | cloth
        cl = layer(im, cloth, armR & ero(char, 3), 12, rim=2)
        FIG["m"] = char
        flat.append(cl)
        xs = np.nonzero(cloth.any(0))[0]
        x0, x1 = int(xs.min()) - 12, int(xs.max()) + 2
        s0 = int(c["pole"][0] + c["pole"][2] * (c["pole"][1] - 50) + c["pole"][3]) + 2
        N = 15
        ed = [x0] + [round(s0 + (x1 - s0) * q / N) for q in range(N + 1)]
        amp, n = g["flag"]
        # displacement grows toward the free edge
        A_ = lambda k, t: (
            0 if k <= 1 else amp * env(t) * ((ed[k] - s0) / (x1 - s0)) ** 0.8 * sn(t, n, 4.2 * (ed[k] - s0) / (x1 - s0))
        )
        j = len(A.layers)
        strips(A, "cloth", cl, arm["armR"], "x", ed, A_)
        for l in A.layers[j:]:
            l["ks"]["o"] = S(100) if app else o
    for f, ph in (("footA", 0), ("footB", 1.1)):
        if f in c:
            q = c[f]["pivot"]
            ft = layer(
                im,
                get(f),
                body | get("footA") if f == "footB" else body,
                16,
                rim=1,
                rival=out_,
                keep_off=dil(out_, 9) if app else None,
            )
            flat.append(ft)
            A.img(f, ft, CH, piv=q, r=wave(lambda t: env(t) * 4.5 * sn(t, 2, ph) + 6 * bump(t)), o=o)
    hm = hair | (head & (yy >= c["ys"] - 8) & ~(poly(c["jaw"])))
    hi = layer(
        im,
        hm,
        char & ~hm & (yy > c["ys"] - 8),
        30,
        rim=4,
        reach=(13, 61),
        rival=out_,
        keep_off=dil(out_, 11) & dil(armL | armR, 2) if name == "loan_completed" else None,
    )
    ys = np.nonzero(hi[..., 3].max(1) > 2)[0]
    y0, y1 = int(ys.min()), int(ys.max()) + 2
    N = 11
    ed = (
        [y0] + [round(c["ys"] + (y1 - c["ys"]) * q / N) for q in range(N + 1)]
        if y0 < c["ys"] - 1
        else [round(y0 + (y1 - y0) * q / N) for q in range(N + 1)]
    )
    u = lambda k: max(0, (ed[k] - c["ys"]) / (y1 - c["ys"])) ** 1.6
    j = len(A.layers)
    strips(
        A,
        "hair",
        hi,
        HEAD,
        "y",
        ed,
        lambda k, t: g["hair"] * u(k) * (env(t) * sn(t, 1, 1.5 + 0.9 * u(k)) + 0.5 * bump(t)),
    )
    for l in A.layers[j:]:
        l["ks"]["o"] = S(100) if app else o

    flat.append(hi)
    acc = np.zeros((*HW, 4), np.float32)  # composite of the rest pose, bottom to top
    M = cv2.getRotationMatrix2D((lg.shape[1] / 2, lg.shape[0] / 2), -lc["r"], k / 100)
    M[:, 2] += [lc["c"][0] - lg.shape[1] / 2, lc["c"][1] - lg.shape[0] / 2]
    lp = lg.copy()
    lp[..., :3] *= lp[..., 3:] / 255
    lp = cv2.warpAffine(cv2.GaussianBlur(lp, (0, 0), 1.2), M, (HW[1], HW[0]), flags=cv2.INTER_AREA)
    for q in flat[::-1]:
        pre = lp if isinstance(q, str) else np.dstack([q[..., :3] * q[..., 3:] / 255, q[..., 3]])
        acc = pre + acc * (1 - pre[..., 3:] / 255)
    acc[..., :3] /= np.maximum(acc[..., 3:] / 255, 1e-3)
    A.first = [
        (acc, 46 if name == "loan_completed" else 20)
    ]  # what frame 0 shows, with its downward offset (for the instant preview)
    if not app:
        A.img("figure_fade_in", acc, CH, o=keys([(0, 0), (SW - 1, 100)]), op=SW)
    # ---- props
    if confetti:
        for k, p in enumerate(confetti):  # each piece drifts down with a slow tumble, looping seamlessly
            cx, cy = p["c"]
            ph = (k * 0.37) % 1
            ln = 150
            u = lambda t: ((t - IN) / LP + ph) % 1
            f = lambda t: [cx + 9 * math.sin(2 * math.pi * (u(t) + ph)), cy - 62 + ln * u(t), 0]
            wrap = IN + (1 - ph) * LP
            ts = sorted(set([0, 10, 20, IN] + [IN + q * 6 for q in range(1, 16)] + [round(wrap, 2)]))
            kp, kr, ko = [], [], []
            for t in ts:
                if abs(t - round(wrap, 2)) < 0.02 and IN < t < OP:
                    kp += [(t - 0.02, f(wrap - 1e-6), "hold"), (t, f(wrap + 1e-6), "lin")]
                    kr += [(t - 0.02, 34, "hold"), (t, -34, "lin")]
                    ko += [(t - 0.02, 0, "hold"), (t, 0, "lin")]
                else:
                    kp.append((t, f(t), "lin"))
                    kr.append((t, -34 + 68 * u(t), "lin"))
                    ko.append((t, 100 * min(1, u(t) / 0.16, (1 - u(t)) / 0.2) * eout(t, 4, 20), "lin"))
            A.img(f"confetti_{k}", p["img"], ROOT, p=keys(kp), r=keys(kr), o=keys(ko))

    if name == "overdue":
        sign = next(p for p in P if p["w"] > 150 and p["c"][1] < 400)
        q = (sign["c"][0], sign["y"] + sign["h"])
        A.img(
            "warning",
            sign["img"],
            ROOT,
            piv=q,
            o=fade(10),
            r=keys(
                [(0, 0, "hold"), (15, 0)]
                + [(15 + 2.5 * i, 1.8 * s_, "sine") for i, s_ in enumerate((0, 1, -1, 0.6, -0.4, 0), 0)]
                + [(72, 0)]
                + [(72 + 2.5 * i, 1.8 * s_, "sine") for i, s_ in enumerate((0, 1, -1, 0.6, -0.4, 0))][1:]
            ),
            sc=wave(lambda t: [(92 + 8 * eout(t, 10, 26)) * (1 + 0.018 * env(t) * sn(t, 2))] * 2 + [100], 3),
        )
    if name == "in_progress":
        z = ((xx > 548) & (yy > 215) & (yy < 850) & (xx < 1175)) & ~char
        for p in yellow:
            z &= ~(p["img"][..., 3] > 0)
        for p in row:
            z &= ~dil(p["img"][..., 3] > 200, 2)
        dc = cv2.distanceTransform((~big(z & (im[..., 3] > 225))).astype(np.uint8), cv2.DIST_L2, 5)
        im = im.copy()
        im[..., 3] = np.where(z, im[..., 3] * np.clip((50 - dc) / 42, 0, 1), im[..., 3])  # keep the glow, drop the haze
        cz = z & (xx >= 716) & (yy < 628)
        st = z & ~cz
        base = im.copy()
        ds = cv2.distanceTransform((~big(st & (im[..., 3] > 225))).astype(np.uint8), 2, 5)
        base[..., 3] = (
            np.where(st, im[..., 3], 0)
            * (0.5 + 0.5 * np.cos(np.pi * np.clip((ds - 3) / 47, 0, 1)))
            * np.clip((850 - yy) / 22, 0, 1)
        )
        base[..., 3] *= np.clip((xx - 548) / 60, 0, 1)
        base[..., 3] *= np.where(xx >= 724, np.clip((yy - 628) / 60, 0, 1), 1)
        reg = z & (xx >= 712) & (yy < 628)
        core = big(reg & (im[..., 3] > 225))
        cl = im.copy()
        cl[..., 3] = np.where(core, 255, 0)
        cl[..., 3] = cv2.GaussianBlur(cl[..., 3], (0, 0), 0.8)
        gl = im.copy()
        fc, _ = nearest_fill(im, reg & ~dil(core, 2) & (im[..., 3] > 60))
        gl[..., :3] = np.where(dil(core, 2)[..., None], fc, im[..., :3])
        cv2.distanceTransform(core.astype(np.uint8), cv2.DIST_L2, 5)
        gl[..., :3] = (74, 136, 255)
        gl[..., 3] = 135 * cv2.GaussianBlur(dil(core, 3).astype(np.float32), (0, 0), 12)
        A.first += [(base, 14), (cl, 14)]
        A.img(
            "flag_stand",
            base,
            ROOT,
            piv=(705, 780),
            o=100 if app else fade(2, SW - 3),
            p=keys([(0, [705, 794, 0], "hold"), (4, [705, 794, 0]), (20, [705, 780, 0])]),
        )
        x1 = int(np.nonzero((cl[..., 3] > 2).any(0))[0].max()) + 1
        N = 18
        ed = [712] + [round(724 + (x1 - 724) * q / N) for q in range(N + 1)]
        amp, n = g["flag"]
        FL = A.null(
            "FLAG", (712, 440), ROOT, p=keys([(0, [712, 454, 0], "hold"), (4, [712, 454, 0]), (20, [712, 440, 0])])
        )
        j = len(A.layers)
        strips(
            A,
            "cloth",
            cl,
            FL,
            "x",
            ed,
            lambda k, t: (
                0
                if k <= 1
                else (amp * env(t) * ((ed[k] - 724) / (x1 - 724)) ** 0.9 * sn(t, n, 3.6 * (ed[k] - 724) / (x1 - 724)))
            ),
        )
        for l in A.layers[j:]:
            l["ks"]["o"] = S(100) if app else keys([(0, 0, "hold"), (SW, 100, "hold"), (OP, 100)])
        if not app:
            A.img(
                "flag_fade_in", cl, FL, o=fade(2, SW - 3), op=SW
            )  # flat picture while fading, slices take over once opaque
        A.img("flag_glow", gl, FL, o=fade(6, 14))
    fx, fy = c["neck"][0], c["neck"][1]
    for k, p in enumerate(yellow):  # spark strokes: short, staggered pulse along their own direction
        cx, cy = p["c"]
        tgt = (fx, fy) if name != "in_progress" or cx < 700 else (1000, 400)
        if name == "overdue" and cx > 900:
            tgt = (1025, 300)
        d = math.hypot(cx - tgt[0], cy - tgt[1])
        ux, uy = (cx - tgt[0]) / d, (cy - tgt[1]) / d
        ph = (k % 3) * 0.5
        A.img(
            f"spark_{k}",
            p["img"],
            ROOT,
            o=fade(14 + (k % 3) * 2),
            p=wave(
                lambda t: [
                    cx + ux * (4.5 * env(t) * sn(t, 2, ph) - 10 * (1 - eout(t, 14, 28))),
                    cy + uy * (4.5 * env(t) * sn(t, 2, ph) - 10 * (1 - eout(t, 14, 28))),
                    0,
                ]
            ),
            sc=wave(lambda t: [100 + 3 * env(t) * sn(t, 2, ph)] * 2 + [100]),
        )
    row.sort(key=lambda p: p["c"][0])
    TR = ROOT
    seen = []
    if app:
        ty = float(np.mean([p["c"][1] for p in row if p["w"] > 90]))
        TR = A.null("TRACK", (448 if name == "in_progress" else c["waist"][0], ty), ROOT)
        TR2 = A.null("TRACK_R", (833, ty), ROOT) if name == "in_progress" else TR

    def share(p):  # identical dots / dashes use one picture
        if not app:
            return None
        for q, r in seen:
            if (
                abs(p["w"] - q["w"]) <= max(6, 0.12 * q["w"])
                and abs(p["h"] - q["h"]) <= 8
                and np.abs(p["col"] - q["col"])[:3].max() < 14
            ):
                return (r[0], r[1] + p["c"][0] - q["c"][0], r[2] + p["c"][1] - q["c"][1], r[3], r[4])
        g_ = crop(p["img"])
        r = (A.asset(g_[0]), g_[1], g_[2], g_[0].shape[1], g_[0].shape[0])
        seen.append((p, r))
        return r

    for k, p in enumerate(row):
        dot = p["w"] > 90
        t0 = 2 + k * 1.1
        ph = p["c"][0] / 1600 * 2.6
        if dot:
            A.img(
                f"dot_{k}",
                p["img"],
                TR if p["c"][0] < 640 or not app else TR2,
                ref=share(p),
                o=fade(t0),
                sc=wave(lambda t: [(88 + 12 * eout(t, t0, t0 + 13)) * (1 + 0.014 * env(t) * sn(t, 1, ph))] * 2 + [100]),
            )
        else:
            A.img(f"dash_{k}", p["img"], TR if p["c"][0] < 640 or not app else TR2, ref=share(p), o=fade(t0))
    # floor shadow (continued under the shoes)
    sh = (
        (im[..., 3] > 0)
        & (yy > c.get("hem", 940) - 10)
        & ~char
        & (xx > 470 if name != "in_progress" else (xx > 340) & (xx < 720) & (yy > 850))
        & (xx < 1080)
    )
    if name == "in_progress":
        sh &= ~((yy < 865) & (xx > 560))
    FIG["m"] = im[..., 3] > 0
    s = layer(im, sh, dil(char, 1), 60, soft=1.2)
    if name != "loan_completed":
        dil(char, 1) & (s[..., 3] > 0)
        al, _ = nearest_fill(np.dstack([im[..., 3]] * 3), ero(sh & ~dil(char, 2), 1))
        s[..., 3] = np.where(dil(char, 2), np.minimum(al[..., 0], s[..., 3]), s[..., 3])
        s[..., 3][yy < c["hem"] + 30] *= 0
        s[..., 3] = cv2.GaussianBlur(s[..., 3], (0, 0), 2)
        A.img("shadow", s, ROOT, o=fade(2, 14))
    else:
        A.img(
            "shadow",
            s,
            ROOT,
            o=wave(lambda t: 100 * eout(t, 2, 20) * (1 - 0.18 * env(t) * (0.5 + 0.5 * sn(t, 2)))),
            sc=wave(
                lambda t: [100 - 7 * env(t) * (0.5 + 0.5 * sn(t, 2)), 100 - 4 * env(t) * (0.5 + 0.5 * sn(t, 2)), 100]
            ),
        )
    safe_box.w = {a["id"]: a["w"] for a in A.assets}
    build.first = A.first
    build.safe = safe_box(A.layers)
    j = {
        "v": "5.7.4",
        "fr": FR,
        "ip": 0,
        "op": OP,
        "w": W,
        "h": H,
        "nm": f"momo_{name}",
        "ddd": 0,
        "assets": A.assets,
        "layers": A.layers,
        "markers": [{"tm": 0, "cm": "intro", "dr": IN}, {"tm": IN, "cm": "loop", "dr": LP}],
    }
    if app:
        clean_props(j)
    return j


if __name__ == "__main__":
    n = sys.argv[1]
    fmts = sys.argv[2:] or ["webp", "png"]
    j = build(n)
    ims = [a["p"] for a in j["assets"]]
    with ThreadPoolExecutor(3) as ex:
        for f in fmts:
            d = OUT if f == "webp" else f"{OUT}/png"
            os.makedirs(d, exist_ok=True)
            for a, p in zip(j["assets"], ex.map(lambda im: encode(im, f), ims)):
                a["p"] = p
            with open(f"{d}/momo_{n}.json", "w") as fh:
                fh.write(json.dumps(j, separators=(",", ":")))
            print(n, f, os.path.getsize(f"{d}/momo_{n}.json") // 1024, "KB", len(j["layers"]), "layers")
