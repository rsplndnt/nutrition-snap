"""資料サムネの合成。ページ画像を角丸カード化して背景の上に置く。"""
import os
import pypdfium2 as pdfium
from PIL import Image, ImageDraw, ImageFilter

U = "/root/.claude/uploads/92e9eb6d-a6af-52ef-990e-9bc2417fac5f"
DECKS = {
    "melbridge":    "b43f83fa-__________________________MelBridge__2511__1.pdf",
    "psychsafety":  "2cc72649-WhitePaper_PsycologicalSafetyinManufacturingMitsubishiElectric.pdf",
    "miscomm":      "d785569c-WhitePaper_MiscommunicationandManagementMitsubishiElectric.pdf",
    "retention":    "87bf09d8-WhitePaper_ForeignWorkerRetentionMitsubishiElectric.pdf",
}
BG = (229, 230, 241)
_cache = {}


def page(deck, n, width):
    """deck の n ページ目 (1始まり) を横 width px で描画"""
    key = (deck, n, width)
    if key not in _cache:
        doc = pdfium.PdfDocument(os.path.join(U, DECKS[deck]))
        p = doc[n - 1]
        wpt, hpt = p.get_size()
        img = p.render(scale=width / wpt).to_pil().convert("RGB")
        h = round(width * hpt / wpt)
        if img.size != (width, h):
            img = img.resize((width, h), Image.LANCZOS)
        _cache[key] = img
        doc.close()
    return _cache[key].copy()


def card(img, radius=10, border=(214, 216, 230), shadow=28, shadow_a=70, dy=10):
    """角丸+1px枠+ドロップシャドウ付きのRGBAカードにする"""
    w, h = img.size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius, fill=255)

    face = img.convert("RGBA")
    face.putalpha(mask)
    if border:
        ImageDraw.Draw(face).rounded_rectangle(
            [0, 0, w - 1, h - 1], radius, outline=border + (255,), width=2)

    pad = shadow * 2
    out = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    if shadow:
        sh = Image.new("RGBA", out.size, (0, 0, 0, 0))
        sh.paste((60, 62, 90, shadow_a), (pad, pad + dy), mask)
        out = Image.alpha_composite(out, sh.filter(ImageFilter.GaussianBlur(shadow / 2)))
    out.alpha_composite(face, (pad, pad))
    return out, pad


def place(canvas, img, cx, cy, angle=0.0):
    """img の中心が canvas 上の (cx, cy) に来るように貼る。angle は反時計回り度"""
    c, pad = card(img) if img.mode != "RGBA" else (img, 0)
    if angle:
        c = c.rotate(angle, resample=Image.BICUBIC, expand=True)
    canvas.alpha_composite(c, (round(cx - c.size[0] / 2), round(cy - c.size[1] / 2)))


def canvas(w, h, bg=BG):
    return Image.new("RGBA", (w, h), bg + (255,))


def save(im, path):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    im.convert("RGB").save(path)
    print(f"  {path}  {im.size[0]}x{im.size[1]}")


def region(deck, n, box, width):
    """ページの一部 (0-1 正規化 l,t,r,b) を切り出して横 width px にする"""
    src = page(deck, n, 2400)
    w, h = src.size
    l, t, r, b = box
    crop = src.crop((round(l * w), round(t * h), round(r * w), round(b * h)))
    cw, ch = crop.size
    return crop.resize((width, round(width * ch / cw)), Image.LANCZOS)
