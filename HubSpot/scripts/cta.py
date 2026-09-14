"""資料DL LPへ誘導するCTA用の画像案"""
from compose import page, canvas, place, BG
from PIL import Image, ImageDraw
import styles

CW, CH = 1200, 675
# LPに実際に載っている4点（多言語対応は未掲載なので除外）
LIVE = ["psychsafety", "miscomm", "retention", "melbridge"]


def A():
    """表紙3枚を扇状に。前面ほど大きく"""
    c = canvas(CW, CH)
    for deck, w, x, y, a in (("psychsafety", 620, 330, 300, 6),
                             ("miscomm",     660, 560, 340, 0),
                             ("retention",   700, 810, 385, -6)):
        place(c, page(deck, 1, w), x, y, a)
    return c


def B():
    """サムネ4枚を2×2で。中面の図が資料ごとに違うことを見せる"""
    c = canvas(CW, CH, (255, 255, 255))
    for i, deck in enumerate(LIVE):
        r, col = divmod(i, 2)
        place(c, styles.hero(deck).convert("RGB").resize((520, 293), Image.LANCZOS),
              320 + col * 570, 190 + r * 305)
    return c


def C():
    """表紙を1枚主役に、後ろに束を覗かせる"""
    c = canvas(CW, CH)
    place(c, page("miscomm", 1, 640), 700, 250, 0)
    place(c, page("retention", 1, 640), 640, 320, 0)
    place(c, page("psychsafety", 1, 640), 580, 390, 0)
    return c


def D():
    """中面（図版）を並べて「中身がある」を出す"""
    c = canvas(CW, CH)
    for deck, w, x, y in (("psychsafety", 700, 400, 240),
                          ("retention",   700, 620, 350),
                          ("miscomm",     700, 840, 460)):
        place(c, page(deck, styles.CONF[deck]["main"], w), x, y)
    return c


CAND = dict(A=A, B=B, C=C, D=D)

if __name__ == "__main__":
    imgs = [(k, f()) for k, f in CAND.items()]
    tw = 520
    th = round(tw * CH / CW)
    small = 300
    sh = round(small * CH / CW)
    sheet = Image.new("RGB", (tw + small + 60, (th + 34) * len(imgs) + 10), (250, 250, 252))
    d = ImageDraw.Draw(sheet)
    for i, (k, im) in enumerate(imgs):
        y = 10 + i * (th + 34)
        d.text((20, y + 6), k, fill=(0, 0, 0))
        rgb = im.convert("RGB")
        sheet.paste(rgb.resize((tw, th), Image.LANCZOS), (20, y + 22))
        sheet.paste(rgb.resize((small, sh), Image.LANCZOS), (tw + 40, y + 22))
        im.convert("RGB").save(f"cta-{k}.png")
    sheet.save("cta-compare.png")
    print("cta-compare.png", sheet.size)
