"""python faststart.py <file.mp4> ...   Moves the index (moov) in front of the picture data, so phones can start playing before the whole file has arrived."""

import sys, struct


def boxes(b, i, e):
    while i < e:
        n, t = struct.unpack(">I4s", b[i : i + 8])
        k = 8
        if n == 1:
            n, k = struct.unpack(">Q", b[i + 8 : i + 16])[0], 16
        if n == 0:
            n = e - i
        yield t, i, i + k, i + n
        i += n


def shift(b, i, e, by):
    for t, _, k, z in boxes(b, i, e):
        if t in (b"trak", b"mdia", b"minf", b"stbl"):
            shift(b, k, z, by)
        elif t in (b"stco", b"co64"):
            f, q = (">I", 4) if t == b"stco" else (">Q", 8)
            for j in range(struct.unpack(">I", b[k + 4 : k + 8])[0]):
                p = k + 8 + j * q
                b[p : p + q] = struct.pack(f, struct.unpack(f, b[p : p + q])[0] + by)


for f in sys.argv[1:]:
    b = open(f, "rb").read()
    top = list(boxes(b, 0, len(b)))
    o = [t for t, *_ in top]
    if o.index(b"moov") < o.index(b"mdat"):
        continue
    m = next(bytearray(b[i:z]) for t, i, k, z in top if t == b"moov")
    shift(m, 8, len(m), len(m))
    out = b""
    for t, i, k, z in top:
        if t == b"mdat" and m:
            out += bytes(m)
            m = None
        if t != b"moov":
            out += b[i:z]
    assert len(out) == len(b)
    open(f, "wb").write(out)
