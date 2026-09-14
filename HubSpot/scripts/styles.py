"""資料サムネの生成。

中面を1ページまるごと主役に置き、表紙を左下に重ねる。
中面は上と右の余白を同じ幅で取り、下端は画像の下辺に合わせる。
"""
from compose import page, canvas, place

CW, CH = 1200, 675
MARGIN = 40                 # 中面の上・右の余白 (同じ幅)
MAIN_W = 933                # 中面の幅
COVER_W = 510               # 左下に重ねる表紙の幅
COVER_L, COVER_B = 23, 29   # 表紙の左・下の余白

CONF = {
    "melbridge": dict(
        slug="service_melbridge_overview",
        cover=1, main=3,
        tag="サービス資料", title="3分でわかるMelBridge",
        desc="MelBridge製品「翻訳サイネージ」「しゃべり描き翻訳」の概要、主要機能、"
             "料金プラン、導入までの流れを1冊にまとめた、はじめての方向けのサービス資料です。"),
    "psychsafety": dict(
        slug="whitepaper_psychological_safety",
        cover=1, main=5,
        tag="安全・品質", title="安全・品質を支える\n現場コミュニケーションの土台",
        desc="「困っていても言ってこない」の原因は言語だけではありません。"
             "多国籍な製造現場で心理的安全性を高める方法を、三菱電機の実践から解説します。"),
    "miscomm": dict(
        slug="whitepaper_management_risk",
        cover=1, main=8,
        tag="経営リスク", title="なぜ現場の問題が経営リスクになるのか\n〜製造部長が知るべき伝達不全の構造〜",
        desc="「伝わらない」が品質不良・安全リスク・離職へ波及する構造を整理し、"
             "管理層が取るべき対応の方向性を示します。"),
    "retention": dict(
        slug="whitepaper_talent_retention",
        cover=1, main=9,
        tag="人材定着", title="外国人材が\n定着する工場・しない工場",
        desc="待遇改善だけでは止まらない早期離職。定着を妨げる要因と"
             "「わかる職場」のつくり方を、ケーススタディとともに紹介します。"),
}


def hero(deck, cw=CW, ch=CH, margin=MARGIN, main_w=MAIN_W,
         cover_w=COVER_W, cover_l=COVER_L, cover_b=COVER_B):
    """中面を右上に、表紙をまっすぐ左下に重ねる。どちらも回転なし。
    cw/ch を変えれば LP のカード比率に合わせて焼き直せる。"""
    c = canvas(cw, ch)
    mh = round(main_w * 9 / 16)
    place(c, page(deck, CONF[deck]["main"], main_w), cw - margin - main_w / 2, margin + mh / 2)
    kh = round(cover_w * 9 / 16)
    place(c, page(deck, CONF[deck]["cover"], cover_w),
          cover_l + cover_w / 2, ch - cover_b - kh / 2)
    return c


STYLES = {"hero": hero}
