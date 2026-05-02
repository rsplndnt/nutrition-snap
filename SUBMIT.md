# App Store 提出手順

このドキュメントはNutrition Snapを App Store に公開するまでの手順を記載しています。

## 全体フロー

```
1. Apple Developer登録 ($99/年)        ← あなた
2. EAS / Expoアカウント作成 (無料)      ← あなた
3. App Store Connect でアプリ作成      ← あなた
4. EAS Build で .ipa 生成              ← Bashコマンド
5. EAS Submit で App Store Connectへ   ← Bashコマンド
6. メタデータ・スクショ・審査情報入力   ← あなた
7. 審査提出 → 承認 (1〜7日)            ← Apple
8. リリース 🎉
```

---

## ステップ1: Apple Developer Program 登録

1. https://developer.apple.com/programs/ にアクセス
2. 「Enroll」→ Apple ID でサインイン (個人として登録)
3. 個人情報・電話番号・住所・支払い方法を入力
4. **¥15,800/年** を支払い (ドル換算で年により変動)
5. 1〜2日で審査完了 → 「Welcome to the Apple Developer Program」メール

完了したら **Team ID** をメモ:
- developer.apple.com → Account → Membership → Team ID (10桁の英数字)

---

## ステップ2: Expo / EAS アカウント

```bash
# EAS CLI インストール (グローバル)
npm install -g eas-cli

# Expoアカウントでログイン (無料)
eas login
# メールアドレスとパスワードを入力 (アカウント無ければ作成)

# プロジェクトをEASに紐付け
cd /Users/murakamimasahiro/nutrition-snap
eas init
# → Project ID が発行される (例: 7e9a3b1c-xxx)
# → app.json の extra.eas.projectId に自動で書き込まれる
```

---

## ステップ3: App Store Connect でアプリ枠を作成

1. https://appstoreconnect.apple.com/ にサインイン
2. 「My Apps」→「+」→「New App」
3. 入力:
   - **Platform**: iOS
   - **Name**: Nutrition Snap (重複してたら別名)
   - **Primary Language**: 日本語
   - **Bundle ID**: `com.rsplndnt.nutritionsnap` (Developer Portalで事前登録) — **詳細は下記**
   - **SKU**: `nutrition-snap-001` (社内管理用、何でもOK)
4. 「Create」→ 仮枠ができる

### Bundle ID の事前登録
1. https://developer.apple.com/account/resources/identifiers/list
2. 「+」→「App IDs」→「App」→ Continue
3. **Description**: Nutrition Snap
4. **Bundle ID**: `com.rsplndnt.nutritionsnap` (Explicit)
5. Capabilities は何もチェック不要 (将来HealthKit等追加するときにON)
6. Continue → Register

### App Store Connect ID の取得
- App作成後、URLに `id=1234567890` の数字 → これが **ASC App ID**

---

## ステップ4: eas.json の TODO を埋める

`/Users/murakamimasahiro/nutrition-snap/eas.json` を編集:

```json
"submit": {
  "production": {
    "ios": {
      "appleId": "your-apple-id@example.com",          // ← 自分のApple ID
      "ascAppId": "1234567890",                         // ← App Store Connect ID
      "appleTeamId": "ABCDE12345"                       // ← Team ID
    }
  }
}
```

---

## ステップ5: ビルド

```bash
cd /Users/murakamimasahiro/nutrition-snap

# プロダクションビルド (約20〜40分、EASのクラウドで実行)
eas build --platform ios --profile production

# 初回は以下を聞かれる:
# - Apple ID (登録メール)
# - App-specific password (https://account.apple.com/account/manage で発行)
# - Distribution Certificate と Provisioning Profile を作成するか? → Yes (自動でOK)
```

完了するとブラウザで「Build successful」ページが開き、`.ipa` のダウンロードリンクが出ます。

### EAS無料枠
- 月15ビルドまで無料
- 超えたら $29/月 (Production プラン)

---

## ステップ6: TestFlight (オプション、推奨)

App Store審査の前に、自分や友人のiPhoneでテストできる仕組み。

```bash
# .ipaを App Store Connect の TestFlight にアップロード
eas submit --platform ios --profile production --latest
```

または App Store Connect → TestFlight → 「+」 → 手動アップロード。

アップロード後、TestFlight アプリで自分のiPhoneにインストール可能。

---

## ステップ7: メタデータ入力

App Store Connect → My Apps → Nutrition Snap → 「1.0 提出準備中」を開く。

`STORE_METADATA.md` の内容をコピペ:
- 名前・サブタイトル
- プロモーションテキスト
- 説明文
- キーワード
- サポートURL / プライバシーポリシーURL
- カテゴリ
- 著作権

「App プライバシー」タブで「データ収集なし」を選択。

「価格と配信状況」で「無料」「日本」を選択。

「Build」セクションで TestFlight にアップロード済みの .ipa を選択。

---

## ステップ8: スクリーンショット準備

iPhone 15 Pro Max (6.7") のスクリーンショットが**必須**。

### iOSシミュレータで撮る方法
```bash
# Macのシミュレータ起動
open -a Simulator
# Device > iOS 17+ > iPhone 15 Pro Max を選択

# プロジェクトをシミュレータで起動 (TestFlightビルド済 or development build)
cd /Users/murakamimasahiro/nutrition-snap
eas build --platform ios --profile development
# 完了後、シミュレータにドラッグ＆ドロップでインストール

# シミュレータで以下を撮影 (Cmd+Sでデスクトップに保存):
# 1. 撮影画面
# 2. 履歴画面
# 3. 写真詳細 + AI解析
# 4. カレンダー + グラフ
# 5. チャット
```

5枚 → App Store Connect の「Screenshots」セクションにアップロード。

---

## ステップ9: 審査提出

「Submit for Review」ボタンを押す。

Apple審査は通常 **1〜3日** (混雑時は7日)。

### よくあるリジェクト理由 + 対策
- **APIキー必須でテスト不可** → 審査者向けメモにデモAPIキー記載 (有効期限長め)
- **アイコンの解像度不足** → 1024x1024が必須
- **プライバシーポリシーURLが404** → GitHub Pages公開を確認
- **Health関連の医療表現** → 「アドバイス」「治療」NG、「参考情報」「概算」OK
- **クラッシュ** → ビルド前にローカルで動作確認

リジェクトされたら、修正→「Resubmit」できます。再審査も1〜3日。

---

## ステップ10: リリース

承認されたらメール通知。App Store Connect で「Release this version」を押すと公開。

または「Schedule release date」で日時指定。

---

## 公開後の運用

### バージョン更新の流れ
```bash
# 1. app.json の version をbump (例: 1.0.0 → 1.0.1)
# 2. eas.json で autoIncrement: true なのでbuildNumberは自動

eas build --platform ios --profile production
eas submit --platform ios --latest

# App Store Connect で新バージョンの「What's New」を入力
# → Submit for Review
```

### 緊急のメッセージのみ更新 (Promotional Text)
プロモーションテキストは審査不要でいつでも更新可。

### ユーザーレビューへの返信
App Store Connect → Ratings and Reviews から返信可能。早めの対応推奨。

---

## トラブルシュート

### `eas build` が「Apple Distribution Certificate not found」
→ `eas credentials` で再生成、もしくはApple Developer Portalで手動作成。

### ビルドサイズが大きすぎる (200MB超)
→ アセット見直し。現状はシンプルなのでまず問題ない。

### App Store Connect の「Pricing and Availability」で日本が選べない
→ 「Tax Forms」と「Banking」が未完了の可能性。Agreements, Tax, and Banking タブで設定。

---

## チェックリスト

提出前に最終確認:

- [ ] `app.json` の version / buildNumber が適切
- [ ] アイコン (icon.png) が 1024x1024 で存在
- [ ] スプラッシュ (splash-icon.png) 存在
- [ ] バンドルID `com.rsplndnt.nutritionsnap` が Apple Developer に登録済
- [ ] プライバシーポリシーURLが公開され、アクセス可能
- [ ] 審査者向けメモにデモAPIキー記載 (期限注意)
- [ ] 5枚以上のスクリーンショット
- [ ] 連絡先情報入力済
- [ ] AI解析が動くことを実機で確認
- [ ] iOS最新版でクラッシュしないことを確認
