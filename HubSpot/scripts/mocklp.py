"""LPのカードグリッドを実寸で再現して、サムネの効き方を確かめる"""
from PIL import Image, ImageDraw, ImageFont
import styles

F = "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf"
PAGE_BG, CARD_BG = (245, 246, 250), (255, 255, 255)
CARD_W, TH_W, TH_H, PAD, GAP, MARGIN = 464, 424, 250, 20, 32, 40
DECKS = ["psychsafety", "miscomm", "retention"]


def font(sz):
    return ImageFont.truetype(F, sz)


def wrap(d, text, fnt, max_w):
    lines = []
    for para in text.split("\n"):
        cur = ""
        for ch in para:
            if d.textlength(cur + ch, font=fnt) > max_w and cur:
                lines.append(cur)
                cur = ch
            else:
                cur += ch
        lines.append(cur)
    return lines


def cover_fit(im, w, h):
    """object-fit: cover 相当"""
    sw, sh = im.size
    s = max(w / sw, h / sh)
    im = im.resize((round(sw * s), round(sh * s)), Image.LANCZOS)
    x = (im.size[0] - w) // 2
    y = (im.size[1] - h) // 2
    return im.crop((x, y, x + w, y + h))


def card(deck, thumb):
    c = styles.CONF[deck]
    f_title, f_desc, f_tag = font(19), font(13), font(12)
    dd = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    tl = wrap(dd, c["title"], f_title, TH_W)
    dl = wrap(dd, c["desc"], f_desc, TH_W)
    h = PAD + TH_H + 16 + 24 + 12 + len(tl) * 27 + 10 + len(dl) * 21 + 18 + 40 + PAD
    im = Image.new("RGB", (CARD_W, h), CARD_BG)
    d = ImageDraw.Draw(im)
    im.paste(cover_fit(thumb, TH_W, TH_H), (PAD, PAD))
    y = PAD + TH_H + 16
    tw = dd.textlength(c["tag"], font=f_tag)
    d.rounded_rectangle([PAD, y, PAD + tw + 20, y + 24], 5, outline=(90, 175, 160), width=1)
    d.text((PAD + 10, y + 5), c["tag"], font=f_tag, fill=(60, 150, 135))
    y += 24 + 12
    for ln in tl:
        d.text((PAD, y), ln, font=f_title, fill=(28, 30, 40), stroke_width=1,
               stroke_fill=(28, 30, 40))
        y += 27
    y += 10
    for ln in dl:
        d.text((PAD, y), ln, font=f_desc, fill=(105, 110, 125))
        y += 21
    y += 18
    d.rounded_rectangle([CARD_W - PAD - 130, y, CARD_W - PAD, y + 40], 7, fill=(79, 90, 233))
    d.text((CARD_W - PAD - 96, y + 12), "ダウンロード", font=font(13), fill=(255, 255, 255))
    return im


def grid(style):
    cards = [card(dk, styles.STYLES[style](dk).convert("RGB")) for dk in DECKS]
    rows = [cards[0:2], cards[2:4]]
    hs = [max(c.size[1] for c in r) for r in rows]
    W = MARGIN * 2 + CARD_W * 2 + GAP
    H = MARGIN * 2 + sum(hs) + GAP + 46
    page = Image.new("RGB", (W, H), PAGE_BG)
    d = ImageDraw.Draw(page)
    d.text((MARGIN, 18), f"[{style}]  課題別お役立ち資料", font=font(17), fill=(60, 62, 80))
    y = MARGIN + 46
    for r, rh in zip(rows, hs):
        for i, c in enumerate(r):
            page.paste(c, (MARGIN + i * (CARD_W + GAP), y))
        y += rh + GAP
    return page


if __name__ == "__main__":
    for s in styles.STYLES:
        g = grid(s)
        g.save(f"mock-{s}.png")
        print(f"mock-{s}.png {g.size}")
