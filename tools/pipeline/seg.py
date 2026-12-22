"""Cut the Momo reference renders into rig parts (label map per state). Coordinates are source pixels (1600x1066)."""

import cv2, numpy as np, os

HERE = os.path.dirname(os.path.abspath(__file__))
HW = (1066, 1600)


def load(name):
    from PIL import Image

    im = np.array(Image.open(f"{HERE}/source/{name}.webp").convert("RGBA")).astype(np.float32)
    # heal pinholes left by the background removal
    a0 = im[..., 3]
    cl = cv2.morphologyEx(a0, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    pit = (cl - a0 > 30) & (cl > 200)
    bad = cv2.dilate(pit.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & (cl > 200)
    rgb = cv2.inpaint(im[..., :3].astype(np.uint8), bad.astype(np.uint8), 3, cv2.INPAINT_TELEA).astype(np.float32)
    im[..., :3] = np.where(bad[..., None], rgb, im[..., :3])
    im[..., 3] = np.where(bad, cl, a0)
    a = im[..., 3]
    im[..., 3] = np.where(a < 9, 0, np.where(a < 24, (a - 9) * 24 / 15, a))  # drop background haze
    return im


def poly(pts):
    m = np.zeros(HW, np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 1)
    return m.astype(bool)


def dil(m, r):
    return cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(2, (2 * r + 1, 2 * r + 1))).astype(bool)


def ero(m, r):
    return cv2.erode(m.astype(np.uint8), cv2.getStructuringElement(2, (2 * r + 1, 2 * r + 1))).astype(bool)


def big(m, k=1, fill=True):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=4)
    keep = np.argsort(-st[1:, 4])[:k] + 1
    m = np.isin(lab, keep)
    if fill:
        n, lab, st, _ = cv2.connectedComponentsWithStats((~m).astype(np.uint8), connectivity=4)
        for i in range(1, n):
            if st[i, 4] < 400:
                m |= lab == i
    return m


def drop_small(m, n0):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=4)
    return np.isin(lab, [i for i in range(1, n) if st[i, 4] >= n0])


# pole centre line x = px + k*(py-y), half width h ; cloth lies right of it
STATES = {
    "ready": dict(
        hem=914,
        char=[
            (540, 140),
            (870, 140),
            (900, 230),
            (915, 232),
            (945, 0),
            (1010, 0),
            (1015, 60),
            (960, 240),
            (970, 300),
            (930, 360),
            (890, 380),
            (895, 600),
            (910, 1010),
            (560, 1010),
            (560, 480),
            (600, 300),
        ],
        pole=(919, 340, 0.218, 14),
        cloth=[(940, 30), (1270, 30), (1270, 330), (1050, 330), (972, 252), (940, 252)],
        armR=dict(
            poly=[
                (844, 364),
                (852, 388),
                (873, 409),
                (935, 360),
                (975, 300),
                (970, 235),
                (1010, 60),
                (1010, 0),
                (950, 0),
                (925, 230),
                (900, 240),
                (900, 290),
            ],
            any=True,
            pivot=(856, 392),
        ),
        armL=dict(
            poly=[
                (668, 425),
                (690, 408),
                (715, 412),
                (735, 432),
                (735, 460),
                (713, 482),
                (706, 505),
                (692, 535),
                (680, 557),
                (655, 572),
                (630, 555),
                (630, 510),
                (648, 490),
                (682, 470),
                (670, 440),
            ],
            pivot=(655, 535),
        ),
        ys=352,
        jaw=[
            (690, 346),
            (700, 360),
            (716, 374),
            (735, 383),
            (750, 388),
            (768, 391),
            (783, 389),
            (797, 378),
            (810, 362),
            (819, 346),
            (822, 330),
            (690, 330),
        ],
        neck=(752, 400),
        belt=[(716, 560), (850, 556), (852, 604), (712, 604)],
        waist=(785, 569),
        hairbox=(560, 160, 890, 604),
        hips=[(712, 575), (855, 570), (870, 1010), (590, 1010)],
        torso=[
            (724, 372),
            (724, 398),
            (714, 401),
            (700, 412),
            (688, 420),
            (676, 434),
            (660, 455),
            (648, 480),
            (638, 498),
            (637, 514),
            (660, 540),
            (692, 537),
            (706, 525),
            (712, 515),
            (722, 535),
            (728, 548),
            (722, 560),
            (724, 568),
            (718, 574),
            (714, 592),
            (690, 640),
            (600, 1010),
            (910, 1010),
            (862, 640),
            (847, 592),
            (838, 568),
            (842, 555),
            (838, 540),
            (842, 520),
            (850, 500),
            (852, 480),
            (842, 455),
            (855, 435),
            (875, 418),
            (878, 409),
            (850, 386),
            (843, 366),
            (820, 392),
            (800, 407),
            (788, 401),
            (772, 395),
            (771, 372),
        ],
        logo=dict(box=(752, 452, 846, 502), c=(795, 479), w=86, r=-6),
    ),
    "in_progress": dict(
        soft=False,
        hem=862,
        char=[
            (350, 260),
            (630, 260),
            (628, 400),
            (668, 400),
            (668, 540),
            (610, 560),
            (580, 640),
            (577, 700),
            (563, 750),
            (549, 810),
            (545, 858),
            (600, 875),
            (605, 940),
            (370, 940),
            (405, 862),
            (427, 760),
            (441, 715),
            (447, 690),
            (449, 650),
            (355, 600),
        ],
        armR=dict(
            poly=[
                (599, 505),
                (612, 500),
                (618, 497),
                (610, 470),
                (608, 440),
                (624, 436),
                (626, 408),
                (652, 408),
                (664, 460),
                (662, 520),
                (640, 548),
                (610, 546),
                (600, 541),
            ],
            pivot=(608, 522),
        ),
        armL=dict(
            poly=[
                (448, 490),
                (470, 474),
                (495, 485),
                (502, 500),
                (499, 522),
                (484, 537),
                (480, 562),
                (470, 592),
                (450, 614),
                (425, 608),
                (414, 580),
                (425, 558),
                (452, 538),
                (458, 522),
            ],
            pivot=(440, 585),
        ),
        ys=430,
        jaw=[
            (478, 424),
            (490, 440),
            (503, 453),
            (520, 463),
            (538, 469),
            (552, 465),
            (568, 452),
            (578, 438),
            (584, 424),
            (584, 410),
            (478, 410),
        ],
        neck=(520, 476),
        belt=[(470, 606), (572, 604), (574, 640), (466, 640)],
        waist=(523, 613),
        hairbox=(365, 275, 622, 636),
        hips=[(466, 618), (572, 612), (590, 925), (385, 925)],
        torso=[
            (489, 440),
            (489, 469),
            (482, 470),
            (470, 484),
            (452, 496),
            (438, 520),
            (426, 545),
            (421, 560),
            (424, 572),
            (450, 585),
            (471, 580),
            (475, 572),
            (481, 590),
            (478, 605),
            (480, 612),
            (476, 622),
            (462, 650),
            (390, 860),
            (380, 940),
            (600, 940),
            (580, 680),
            (575, 640),
            (568, 614),
            (570, 600),
            (575, 585),
            (585, 565),
            (586, 551),
            (612, 550),
            (622, 545),
            (622, 496),
            (600, 493),
            (575, 485),
            (553, 489),
            (540, 477),
            (531, 468),
        ],
        logo=dict(box=(508, 524, 582, 562), c=(541, 545), w=72, r=-2.5),
    ),
    "overdue": dict(
        soft=False,
        hem=893,
        char=[
            (590, 100),
            (905, 100),
            (920, 240),
            (915, 380),
            (940, 440),
            (940, 1000),
            (600, 1000),
            (590, 480),
            (640, 300),
        ],
        armR=dict(
            poly=[
                (828, 340),
                (829, 329),
                (838, 322),
                (847, 317),
                (857, 314),
                (867, 317),
                (875, 327),
                (879, 337),
                (875, 350),
                (867, 366),
                (867, 380),
                (885, 402),
                (906, 428),
                (917, 455),
                (916, 482),
                (901, 496),
                (884, 494),
                (868, 481),
                (858, 460),
                (847, 428),
                (837, 398),
                (831, 376),
                (831, 358),
                (829, 348),
            ],
            pivot=(893, 468),
        ),
        armL=dict(
            poly=[
                (708, 395),
                (735, 380),
                (768, 398),
                (769, 422),
                (753, 442),
                (746, 472),
                (727, 512),
                (700, 537),
                (673, 527),
                (662, 495),
                (675, 468),
                (705, 448),
                (716, 430),
            ],
            pivot=(693, 505),
        ),
        ys=318,
        jaw=[
            (738, 310),
            (748, 328),
            (764, 340),
            (784, 350),
            (804, 356),
            (822, 358),
            (838, 353),
            (850, 340),
            (858, 322),
            (864, 300),
            (738, 300),
        ],
        neck=(790, 366),
        belt=[(732, 534), (862, 530), (866, 572), (728, 572)],
        waist=(798, 541),
        hairbox=(590, 115, 940, 570),
        hips=[(728, 548), (864, 542), (925, 995), (610, 995)],
        torso=[
            (762, 345),
            (763, 364),
            (752, 363),
            (740, 379),
            (715, 387),
            (698, 405),
            (685, 430),
            (668, 455),
            (667, 470),
            (690, 500),
            (733, 488),
            (738, 505),
            (740, 520),
            (738, 530),
            (734, 542),
            (728, 562),
            (700, 620),
            (610, 1000),
            (940, 1000),
            (885, 640),
            (866, 562),
            (857, 537),
            (858, 525),
            (856, 510),
            (858, 490),
            (868, 470),
            (900, 470),
            (911, 434),
            (905, 424),
            (882, 394),
            (868, 378),
            (835, 383),
            (825, 366),
            (811, 356),
        ],
        logo=dict(box=(768, 424, 860, 470), c=(812, 449), w=86, r=-4),
    ),
    "loan_completed": dict(
        char=[
            (515, 160),
            (592, 160),
            (596, 215),
            (636, 140),
            (700, 125),
            (800, 130),
            (850, 300),
            (890, 260),
            (960, 0),
            (1020, 30),
            (1015, 75),
            (965, 250),
            (970, 330),
            (930, 440),
            (905, 520),
            (920, 860),
            (740, 860),
            (740, 925),
            (620, 925),
            (530, 825),
            (540, 700),
            (655, 660),
            (660, 575),
            (515, 560),
        ],
        pole=(909, 380, 0.243, 15.5),
        cloth=[(950, 40), (1300, 40), (1300, 330), (1050, 330), (975, 262), (940, 262)],
        armR=dict(
            poly=[
                (872, 379),
                (858, 382),
                (848, 398),
                (851, 418),
                (863, 432),
                (880, 430),
                (935, 400),
                (975, 320),
                (965, 255),
                (1020, 70),
                (1015, 20),
                (955, 20),
                (925, 250),
                (895, 260),
                (892, 320),
            ],
            any=True,
            pivot=(858, 406),
        ),
        armL=dict(
            poly=[
                (515, 165),
                (590, 165),
                (592, 215),
                (580, 235),
                (636, 306),
                (672, 344),
                (664, 364),
                (652, 392),
                (643, 398),
                (630, 386),
                (585, 322),
                (548, 256),
                (512, 215),
            ],
            pivot=(654, 370),
        ),
        footA=dict(
            poly=[(530, 670), (660, 670), (672, 722), (666, 750), (672, 768), (600, 830), (530, 830)], pivot=(672, 746)
        ),
        footB=dict(
            poly=[
                (675, 780),
                (694, 781),
                (716, 790),
                (736, 800),
                (735, 818),
                (746, 838),
                (735, 850),
                (690, 920),
                (625, 920),
                (625, 850),
            ],
            pivot=(735, 820),
        ),
        ys=340,
        jaw=[
            (686, 330),
            (700, 345),
            (718, 354),
            (740, 360),
            (762, 364),
            (778, 364),
            (790, 358),
            (800, 345),
            (808, 328),
            (808, 310),
            (686, 310),
        ],
        neck=(745, 376),
        belt=[(706, 536), (832, 536), (834, 576), (700, 576)],
        waist=(770, 544),
        hairbox=(515, 130, 872, 572),
        hips=[(702, 556), (832, 545), (915, 700), (915, 860), (660, 860), (655, 600)],
        torso=[
            (724, 345),
            (725, 372),
            (716, 377),
            (700, 370),
            (672, 342),
            (662, 364),
            (650, 392),
            (631, 395),
            (645, 411),
            (680, 441),
            (700, 470),
            (715, 495),
            (720, 510),
            (714, 525),
            (712, 533),
            (706, 547),
            (690, 565),
            (655, 600),
            (655, 680),
            (735, 860),
            (920, 860),
            (920, 700),
            (850, 600),
            (834, 556),
            (831, 535),
            (828, 520),
            (832, 500),
            (842, 475),
            (845, 450),
            (852, 444),
            (876, 436),
            (880, 427),
            (864, 410),
            (864, 378),
            (850, 378),
            (795, 384),
            (774, 376),
            (772, 360),
        ],
        logo=dict(box=(752, 426, 845, 474), c=(797, 452), w=86, r=-5.5),
    ),
}


def segment(name):
    c = STATES[name]
    im = load(name)
    R, G, B, A = [im[..., i] for i in range(4)]
    vis = A > 0
    L = {}
    skin = (R - B > 38) & (R > 120)
    if "pole" in c:
        px, py, k, h = c["pole"]
        yy, xx = np.mgrid[: HW[0], : HW[1]]
        edge = px + k * (py - yy) + h
        L["cloth"] = poly(c["cloth"]) & vis & (xx > edge) & ~((xx - (px + k * (py - 60))) ** 2 + (yy - 45) ** 2 < 24**2)
    if "cloth" in L:
        L["cloth"] = big(L["cloth"])
    used = L.get("cloth", np.zeros(HW, bool)).copy()
    for a in ["armR", "armL", "footA", "footB"]:
        if a not in c:
            continue
        p = poly(c[a]["poly"])
        if c[a].get("any") or a.startswith("foot"):
            m = p & vis & ~used
        else:
            m = dil(big(p & (skin | False) & vis), 1) & p & vis
        if c[a].get("any"):  # drop detached flag/background
            m = big(m)
        L[a] = m
        used |= m
    yy = np.mgrid[: HW[0], : HW[1]][0]
    shade = (yy > c.get("hem", 9999)) & (B - R > 26)  # floor shadow, not shoe
    if (
        name == "in_progress"
    ):  # track dash / blue glow touching the trousers (compact blobs only, the thin rim light stays)
        blob = (yy > c["waist"][1] + 30) & (yy < c["hem"] - 22) & (B > 172) & (0.3 * R + 0.59 * G + 0.11 * B > 118)
        shade |= cv2.morphologyEx(blob.astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)).astype(bool)
    core = big(big(poly(c["char"]) & (A > 185) & ~shade, 1), 1)
    core = (
        big(cv2.morphologyEx(core.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(bool), 1)
        if "hem" in c
        else core
    )
    sil = (
        dil(core, 4 if c.get("soft", True) else 2) & vis & ~shade
    )  # character silhouette incl. antialias rim, without glow/shadow haze
    for a in ["armR", "armL", "footA", "footB"]:
        if a in L:
            L[a] &= sil
    if "pole" not in c or True:
        used = np.zeros(HW, bool)
    for m in L.values():
        used |= m
    char = sil & ~used & poly(c["char"])
    lum = 0.3 * R + 0.59 * G + 0.11 * B
    hairlike = (
        (np.abs(R - B) < 34)
        & (B - R < 21)
        & (lum < 176)
        & ((np.maximum(np.maximum(R, G), B) - np.minimum(np.minimum(R, G), B)) < 42)
    )
    up = np.zeros(HW, bool)
    up[: c["ys"]] = True
    jaw = poly(c["jaw"]) & ~up
    head = char & (up | jaw)
    t = poly(c["torso"])
    sure = ero(t, 5)
    band = dil(t, 5) & ~sure
    low = np.zeros(HW, bool)
    low[c["waist"][1] + 50 :] = True
    shirt = (
        dil(t, 9) & hairlike & (lum > 118) & (yy > c["ys"] + 110) & (yy < c["waist"][1])
    )  # shaded white cloth next to dark hair
    body = char & ~head & (sure | (band & ~hairlike) | low | shirt | ero(poly(c["belt"]), 1))
    body = drop_small(cv2.medianBlur(body.astype(np.uint8), 5).astype(bool) & char & ~head, 300)
    hair = char & ~head & ~body
    lobe = hair & skin & dil(jaw | (head & (yy > c["ys"] - 12)), 7) & ~t  # earlobe / jaw rim
    head = head | lobe
    hair &= ~lobe
    hd = big(head)
    hair |= head & ~hd
    head = hd
    L.update(head=head, hair=drop_small(hair, 60), body=body)

    def seams():  # loan completed: split arm/sleeve and foot/hem by colour, not by the traced line
        z = (L["armR"] | L["body"]) & dil(L["armR"], 14) & dil(L["body"], 14) & (np.mgrid[: HW[0], : HW[1]][1] < 905)
        sk = z & skin & (lum > 105)
        L["armR"] = (L["armR"] & ~z) | sk
        L["body"] = (L["body"] & ~z) | (z & ~sk)
        for f in ("footA", "footB"):  # trouser hems: navy belongs to the leg, skin and shoe to the foot
            z = (L[f] | L["body"]) & dil(L[f], 9) & dil(L["body"], 9)
            nv = z & (lum < 100) & (B > R + 4)
            L[f] = (L[f] & ~z) | (z & ~nv)
            L["body"] = (L["body"] & ~z) | nv

    if name == "loan_completed":
        seams()
    if not c.get("soft", True):  # tidy the haloed outline of this render into a soft antialiased edge
        e = np.clip((cv2.GaussianBlur(dil(core, 1).astype(np.float32), (0, 0), 1.3) - 0.12) / 0.7, 0, 1) * 255
        im[..., 3] = np.where(sil & ~ero(core, 3), np.minimum(im[..., 3], e), im[..., 3])
    # smooth partition, then give every outline pixel to the part just inside it (no stray rims)
    ks = [k for k in L if k != "cloth"]
    whole = np.zeros(HW, bool)
    for k in ks:
        whole |= L[k]
    whole |= sil & poly(c["char"]) & ~L.get("cloth", whole & False)  # nothing inside the figure stays unassigned
    score = np.stack([cv2.GaussianBlur(L[k].astype(np.float32), (0, 0), 1.7) for k in ks])
    lab = score.argmax(0)
    inner = ero(core, 4) & whole
    idx = cv2.distanceTransformWithLabels((~inner).astype(np.uint8), 2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]
    look = np.zeros(idx.max() + 1, np.int32)
    ys, xs = np.nonzero(inner)
    look[idx[ys, xs]] = lab[ys, xs]
    lab = np.where(whole & ~inner, look[idx], lab)
    for n, k in enumerate(ks):
        L[k] = whole & (lab == n)
    if name == "loan_completed":
        seams()
    return im, L, c


COL = dict(
    cloth=(255, 255, 0),
    armR=(255, 60, 60),
    armL=(255, 140, 0),
    footA=(0, 255, 255),
    footB=(0, 160, 255),
    head=(60, 220, 60),
    hair=(180, 60, 255),
    body=(60, 90, 255),
)
if __name__ == "__main__":
    import sys

    out = sys.argv[1]
    for n in STATES:
        im, L, c = segment(n)
        a = im[..., 3:] / 255
        v = im[..., :3] * a + 200 * (1 - a)
        for k, m in L.items():
            v[m] = v[m] * 0.45 + np.array(COL[k]) * 0.55
        cv2.imwrite(f"{out}/seg_{n}.png", v[..., ::-1])
        print(n, {k: int(m.sum()) for k, m in L.items()})
