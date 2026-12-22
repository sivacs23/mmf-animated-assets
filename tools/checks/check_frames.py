"""python tools/checks/check_frames.py build/frames/*   Finds missing frames and bad captures (a frame that jumps away from its neighbours)."""

import sys, glob, os, numpy as np
from PIL import Image

for d in sys.argv[1:]:
    F = sorted(glob.glob(d + "/*.png"))
    a = []
    Z = set()
    for f in F:
        i = Image.open(f)
        Z.add(i.size)
        a.append(np.asarray(i.convert("RGBA").reduce(12))[..., 3].astype(int))
    hard = d.endswith("_hard")
    s = 0 if hard else 30
    j = [np.abs(a[k] - a[k - 1]).mean() for k in range(s + 1, len(a))]
    wrap = np.abs(a[-1] - a[s]).mean()
    b = (
        max(j) > max(3 * np.median(j), 0.35) + 0.6
        or wrap > max(j) * 1.6 + 0.3
        or len(Z) != 1
        or len(F) != (45 if hard else 120)
    )
    print(
        "BAD" if b else "ok ",
        os.path.basename(d),
        len(F),
        Z,
        "max",
        round(max(j), 2),
        "median",
        round(float(np.median(j)), 2),
        "loop seam",
        round(wrap, 2),
        flush=True,
    )
