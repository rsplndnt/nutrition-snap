# HubSpot — MelBridge 資料ダウンロードLP アセット

MelBridge の資料ダウンロードLP（HubSpot構築）で使うカードHTMLと画像一式。
本リポジトリのアプリ（Nutrition Snap）とは独立した、別案件の成果物置き場。

- 対象ページ: https://lp.melbridge.mitsubishielectric.co.jp/resource
- 検討・判断の経緯: Notion「MelBridge 資料DLページ UI改修（HubSpot）」

## 構成

```
HubSpot/
├── cards/hubspot_cards.html   リッチテキストに貼る5ブロック
├── images/                    HubSpotのファイルマネージャーへ上げる画像
├── preview/lp-card-mock.png   カードグリッドを実寸で再現した確認用モック
└── scripts/                   画像の生成スクリプト
```

## 画像

すべて 16:9。`_thumb` が 480×270、`_thumb_2x` が 960×540 で、HTML側は `srcset` の
x記述子でブラウザに選ばせている。実表示幅は課題別カードで約424px、サービス資料
カードで約475px（50%カラム）なので、このサイズで1x/2xとも足りる。

| ファイル | 用途 |
| --- | --- |
| `service_melbridge_overview_thumb*.png` | 3分でわかるMelBridge |
| `whitepaper_psychological_safety_thumb*.png` | 安全・品質 |
| `whitepaper_management_risk_thumb*.png` | 経営リスク |
| `whitepaper_talent_retention_thumb*.png` | 人材定着 |
| `cta_resource_library_thumb*.png` | 記事内CTA（資料一覧へ誘導） |

区切りはすべてアンダースコア。ダウンロード経路でハイフンが除去される事象が
あったため、`@2x` の `@` も含めて記号を避けている。

### サムネイルの構成

中面を1ページまるごと右上に置き、表紙を左下に重ねる。どちらも回転なし。

- 中面の上と右の余白を同じ幅（40px、枠線2pxを含め実測42px）
- 中面の幅 933px、下に110pxの余白
- 表紙は幅510px、左23px・下29px。中面の左下は隠れる

表紙だけを大きく載せる案は採らなかった。ホワイトペーパー4本の表紙が同一
テンプレートで、並べても見分けがつかないため。中面の図版が資料ごとに違うので、
そちらを主役にしている。

## カードHTML

`cards/hubspot_cards.html` にカードごとのブロックをコメントで区切って収めてある。
HubSpotのモジュールはフィールド未使用で、画像・バッジ・見出し・本文がすべて
リッチテキスト内のインラインstyleで直書きされているため、外部CSSからは上書き
できない。値を変えるときはこのHTMLを直接編集する。

| 項目 | 値 |
| --- | --- |
| レイアウト | サービス資料のみ float 横並び（50% / margin-right 5%）、課題別は縦積み |
| 画像 | `width: 100%` / `border-radius: 12px`（固定px指定はしない） |
| バッジ | 角丸6px。サービス資料 `#627ae4` ／ 課題別・準備中 `#23ba92` |
| h3 | サービス資料 26px ／ 課題別 24px（主従の2px差） |
| p | 18px / line-height 1.8 / margin `12px 0 20px` |

## scripts

```bash
pip install pillow pypdfium2
python3 scripts/mocklp.py     # カードグリッドを実寸で再現したモックを書き出す
```

- `compose.py` — ページ描画とカード合成の部品
- `styles.py` — 資料ごとの設定（使用ページ・文言）と配置の定数
- `mocklp.py` — LPのカードグリッドを実寸で再現する確認用
- `cta.py` — 記事内CTA画像の生成

`compose.py` の `U` に各資料のPDFを置いたディレクトリを指定する。PDFはリポジトリに
含めていないため、そのままでは動かない。

## 未収録

「外国人作業員にも伝わる朝礼を作る」の資料に関するカードHTML・画像・設定は、
LPに未掲載のため本ディレクトリに含めていない。公開時に追加する。
