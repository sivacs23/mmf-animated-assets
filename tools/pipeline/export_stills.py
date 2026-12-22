"""python export_stills.py <frames dir> <hard frames dir> <w> <h> <out base> [png,avif,webp,gif] [transparent,light,dark]
frames: 120 transparent PNGs, centre-cropped to w x h. hard frames: the same without soft shadows, for the transparent GIF (GIF pixels are either solid or empty).
-> <out base>_<background>.png full-size still, .avif loop at 2/3 size, .webp and .gif loops at half size"""

import sys, os, numpy as np
from PIL import Image
from export_colors import COLOR

d, hd, w, h, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
KIND = (sys.argv[6] if len(sys.argv) > 6 else "png,avif,webp,gif").split(",")
BGS = (sys.argv[7] if len(sys.argv) > 7 else "transparent,light,dark").split(",")


def fr(d, i):
    im = Image.open(f"{d}/{i:04d}.png").convert("RGBA")
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


def half(im, k=0.5):
    a = np.array(im.convert("RGBa").resize((round(w * k), round(h * k)), Image.LANCZOS).convert("RGBA"))
    a[a[..., 3] < 2] = 0
    return Image.fromarray(a, "RGBA")


def on(im, bg):
    return (
        im if bg == "transparent" else Image.alpha_composite(Image.new("RGBA", im.size, COLOR[bg]), im).convert("RGB")
    )


B = (
    np.array(
        [
            [0, 32, 8, 40, 2, 34, 10, 42],
            [48, 16, 56, 24, 50, 18, 58, 26],
            [12, 44, 4, 36, 14, 46, 6, 38],
            [60, 28, 52, 20, 62, 30, 54, 22],
            [3, 35, 11, 43, 1, 33, 9, 41],
            [51, 19, 59, 27, 49, 17, 57, 25],
            [15, 47, 7, 39, 13, 45, 5, 37],
            [63, 31, 55, 23, 61, 29, 53, 21],
        ]
    )
    / 64
    - 0.5
)


def pal(px, n):
    px = px[: len(px) // 64 * 64].reshape(-1, 64, 3).astype(np.uint8)
    return np.array(
        Image.fromarray(px).quantize(n, method=Image.Quantize.MEDIANCUT, kmeans=2).getpalette()[: n * 3]
    ).reshape(-1, 3)


def gif(fs, bg):
    """one palette for the whole loop, with places kept for the background and the logo red; a fixed dither pattern keeps still areas perfectly still (steady and small)"""
    A = [np.array(f) for f in fs]
    clear = bg == "transparent"
    back = np.array([int((COLOR.get(bg) or "#ffffff")[k : k + 2], 16) for k in (1, 3, 5)])
    s = np.concatenate([a[a[..., 3] >= 128][:, :3] if clear else a.reshape(-1, 3) for a in A[::7]]).astype(int)
    r, g, b = s.T
    red = s[(r > 170) & (g < 110) & (b < 110)]
    red = pal(red, 14) if len(red) > 640 else np.array([[237, 28, 36], [240, 90, 95], [200, 30, 38]])
    rest = s if clear else s[np.abs(s - back).max(1) > 3]
    Q = np.vstack([back, red, pal(rest, 254 - len(red))]).astype(np.float32)[:255]
    first = 1 if clear else 0
    v = np.arange(64) * 255 / 63
    L = np.stack(np.meshgrid(v, v, v, indexing="ij"), -1).reshape(-1, 3).astype(np.float32)
    wt = np.array([0.55, 0.75, 0.4], np.float32)
    lut = (
        np.concatenate(
            [(((L[k : k + 16384, None] - Q[None, first:]) * wt) ** 2).sum(2).argmin(1) for k in range(0, len(L), 16384)]
        ).astype(np.uint8)
        + first
    )
    H, W_ = A[0].shape[:2]
    t = (np.tile(B, (H // 8 + 1, W_ // 8 + 1))[:H, :W_] * 9)[..., None]
    q = []
    for a in A:
        c = (np.clip(a[..., :3] + t, 0, 255) * 63 / 255 + 0.5).astype(int)
        i = lut[c[..., 0] * 4096 + c[..., 1] * 64 + c[..., 2]]
        if clear:
            i[a[..., 3] < 128] = 255
        else:
            i[np.abs(a.astype(int) - back).max(2) <= 2] = 0
        y = Image.fromarray(i, "P")
        y.putpalette(Q.round().astype(np.uint8).flatten().tolist() + [0] * (768 - 3 * len(Q)))
        q.append(y)
    k = dict(transparency=255, disposal=2) if clear else dict(disposal=1)
    q[0].save(
        f"{out}_{bg}.gif", save_all=True, append_images=q[1:], duration=[70, 70, 60] * 15, loop=0, optimize=False, **k
    )


os.makedirs(os.path.dirname(out), exist_ok=True)
if "png" in KIND:
    for bg in BGS:
        on(fr(d, 75), bg).save(f"{out}_{bg}.png", optimize=True)
T = [33, 33, 34] * 30
if "avif" in KIND:  # frames are made one at a time: the PC this runs on has little memory
    for bg in BGS:
        it = (on(half(fr(d, i), 2 / 3), bg) for i in range(30, 120))
        next(it).save(
            f"{out}_{bg}.avif", save_all=True, append_images=it, duration=T, quality=72, speed=7, max_threads=2
        )
if {"webp", "gif"} & set(KIND):
    f = [half(fr(d, i)) for i in range(30, 120)]
    for bg in BGS:
        if "webp" in KIND:
            on(f[0], bg).save(
                f"{out}_{bg}.webp",
                save_all=True,
                append_images=(on(x, bg) for x in f[1:]),
                duration=T,
                loop=0,
                quality=55,
                alpha_quality=70,
                method=4,
            )
        if "gif" in KIND:
            gif(
                [half(fr(hd, i)) for i in range(30, 120, 2)] if bg == "transparent" else [on(x, bg) for x in f[::2]], bg
            )
print(
    "STILLS",
    out.split("/")[-1],
    *(f"{bg[0]}{e} {os.path.getsize(f'{out}_{bg}.{e}') // 1024}" for bg in BGS for e in KIND),
    flush=True,
)
