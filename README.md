<div align="center">

<img src="./assets/icon.png" alt="Nutrition Snap" width="120" />

# Nutrition Snap

**ワンタップで食事を記録、AIで栄養を解析するiPhoneアプリ**

[![Built with Expo](https://img.shields.io/badge/Built%20with-Expo%20SDK%2054-000020.svg?logo=expo)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

</div>

---

## ✨ 特徴

- 📷 **撮るだけで終わる** — シャッター1回で写真+時刻が記録される (確認画面なし)
- 🤖 **AI栄養解析** — Google Gemini が写真からカロリー・PFC を概算
- 📊 **可視化** — カレンダー、週間/月間グラフ、ストリーク
- 🎯 **目標自動算出** — 身体情報からTDEEを計算、目的別PFC
- 💬 **健康相談** — 食材・薬・妊娠・運動などAIに相談
- 🔒 **プライバシー第一** — 全データ端末内、トラッキングなし、広告なし

## 📱 スクリーンショット

| 撮影 | 履歴 | カレンダー | 相談 |
|---|---|---|---|
| (todo) | (todo) | (todo) | (todo) |

## 🛠 技術スタック

- **React Native + Expo SDK 54** (TypeScript)
- **expo-router** ファイルベースルーティング
- **expo-camera / expo-sqlite / expo-secure-store / expo-image-picker / expo-image-manipulator**
- **Google Gemini API** (fetch直接、SDKなし)
  - デフォルト: `gemini-2.5-flash-lite` (最安・無料枠1日1000回)
  - オプション: `gemini-2.5-flash` / `gemini-2.5-pro`

## 🚀 開発セットアップ

### 1. 依存パッケージのインストール

```bash
git clone https://github.com/rsplndnt/nutrition-snap.git
cd nutrition-snap
npm install --legacy-peer-deps
```

> `--legacy-peer-deps` は Expo SDK 54 の react/react-dom バージョン解決の都合で必要です。

### 2. iPhone に Expo Go を入れる

App Store から「[Expo Go](https://apps.apple.com/app/expo-go/id982107779)」をインストール (無料)。

### 3. 開発サーバ起動

```bash
npm start
```

ターミナルにQRコードが表示される。iPhoneのカメラアプリで読み取り → 「Expo Goで開く」。

### 4. APIキー登録 (AI機能を使う場合)

1. [Google AI Studio](https://aistudio.google.com/app/apikey) で **無料**API キー発行
2. アプリの「設定」タブ → APIキー欄に貼り付け → 保存

撮影機能のみは APIキー無しで利用可能です。

## 📂 ディレクトリ構成

```
nutrition-snap/
├── app/                          # expo-router 画面
│   ├── _layout.tsx
│   ├── (tabs)/
│   │   ├── _layout.tsx           # タブナビ + Onboarding
│   │   ├── index.tsx             # 撮影画面 (FAB シャッター)
│   │   ├── history.tsx           # 履歴 (月グループ + 一括解析)
│   │   ├── calendar.tsx          # カレンダー + グラフ
│   │   ├── chat.tsx              # AIチャット (Markdown)
│   │   └── settings.tsx          # 設定 + 使用量
│   └── photo/[id].tsx            # 写真詳細 + AI解析
├── components/                   # 再利用UI部品
├── lib/
│   ├── db.ts                     # SQLite (meals/chat/settings/usage)
│   ├── gemini.ts                 # Gemini API クライアント
│   ├── prompts.ts                # システムプロンプト
│   ├── nutrition.ts              # TDEE計算・ストリーク
│   ├── storage.ts                # 写真ファイル + JPEG変換
│   ├── secure.ts                 # APIキー Keychain保管
│   ├── import.ts                 # ライブラリ取込
│   └── batchAnalyze.ts           # 一括解析ロジック
└── types/index.ts                # 型定義
```

## 💰 コスト目安 (Gemini 2.5 Flash-Lite)

- 入力 $0.10 / 1M tokens、出力 $0.40 / 1M tokens
- **食事1枚解析: 約 $0.0001〜0.0003**
- 1日3食 × 30日 = **月 約 $0.03 (¥5)** (解析する場合)
- 無料枠: **1日1000リクエスト** で十分カバー

## 🏗 App Store 公開

詳細手順: [SUBMIT.md](./SUBMIT.md)

## 🔒 プライバシー

[プライバシーポリシー](https://rsplndnt.github.io/nutrition-snap/privacy.html)

## 📜 ライセンス

MIT

## 🐛 バグ報告 / 機能要望

[Issues](https://github.com/rsplndnt/nutrition-snap/issues) でお気軽に。
