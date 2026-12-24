"""python tools/add-objects.py <folder>     adds finished object animations to the page.
<folder> holds one folder per animation with momo_<name>_1x1_<background>.<format> files and app/ with the mini app files.
Names get underscores instead of hyphens, also inside the Lottie files, so they work everywhere (Android resources too).
Then list the animation in src/lib/assets.ts: the build stops when the two do not agree."""

import glob, io, os, re, sys, zipfile
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def renamed(data, old, new):
    return data.replace(old.encode(), new.encode())


def package(data, old, new):
    """a .lottie file is a zip: rename its entries and what they say, keep the pictures as they are"""
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as a, zipfile.ZipFile(out, "w") as b:
        for i in a.infolist():
            body = a.read(i)
            n = zipfile.ZipInfo(i.filename.replace(old, new))
            n.compress_type = zipfile.ZIP_DEFLATED if i.filename.endswith(".json") else zipfile.ZIP_STORED
            b.writestr(n, renamed(body, old, new) if i.filename.endswith(".json") else body, compresslevel=9)
    return out.getvalue()


for folder in sorted(glob.glob(os.path.join(sys.argv[1], "*", ""))):
    still = glob.glob(folder + "momo_*_1x1_transparent.png")
    if not still:
        continue
    old = re.fullmatch(r"momo_(.+)_1x1_transparent\.png", os.path.basename(still[0]))[1]
    new = old.replace("-", "_")
    n = 0
    for src, to in ((folder, f"public/files/{new}/1x1"), (folder + "app/", "mini-app")):
        to = os.path.join(ROOT, to)
        os.makedirs(to, exist_ok=True)
        for f in glob.glob(f"{src}momo_{old}*"):
            with open(f, "rb") as h:
                data = h.read()
            if f.endswith(".json"):
                data = renamed(data, old, new)
            elif f.endswith(".lottie"):
                data = package(data, old, new)
            with open(os.path.join(to, os.path.basename(f).replace(old, new)), "wb") as h:
                h.write(data)
            n += 1
    im = Image.open(still[0]).convert("RGBA")
    im = im.crop(im.getbbox())
    side = round(max(im.size) * 1.12)
    box = Image.new("RGBA", (side, side))
    box.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    box = box.convert("RGBa").resize((160, 160), Image.LANCZOS).convert("RGBA")
    box.save(os.path.join(ROOT, f"public/assets/thumb_{new}.webp"), "WEBP", quality=82, method=6)
    print(new, n, "files")
