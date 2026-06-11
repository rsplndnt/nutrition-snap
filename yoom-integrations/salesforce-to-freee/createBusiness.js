// Yoom「コードを実行する（Node.js）」ノード用
// Salesforce商談 → freee販売API（案件/business登録）
//
// 入力(input)のフィールド名（Yoom側で設定）:
//   商談ID                : Salesforceの商談ID
//   商談名                : 例 "STP-2026-054: 甲府伊奈鋼業株式会社"
//   取引先ID_トリガー      : Salesforceの取引先ID
//   金額                  : 文字列で渡ってくる金額
//   FREEE_ACCESS_TOKEN    : Yoomのシークレット変数から渡すアクセストークン
//
// 出力(output):
//   { success, business_id, message }

const main = async (input) => {
  // --- 入力の取り出し（フィールド名は日本語なのでブラケット記法で）---
  const dealId      = input["商談ID"];
  const dealName    = input["商談名"] || "";
  const accountId   = input["取引先ID_トリガー"];
  const rawAmount   = input["金額"];
  const accessToken = input["FREEE_ACCESS_TOKEN"];

  try {
    // --- バリデーション ---
    if (!accessToken) {
      throw new Error("FREEE_ACCESS_TOKEN が渡されていません");
    }
    if (!dealName) {
      throw new Error("商談名が空です");
    }

    // --- 商談名からコロン以降の会社名を取引先名として抽出 ---
    // 例: "STP-2026-054: 甲府伊奈鋼業株式会社" → "甲府伊奈鋼業株式会社"
    // 全角コロン（：）にも対応し、コロンが無い場合は商談名全体を使う
    let partnerName = dealName;
    const colonMatch = dealName.match(/[:：]\s*(.+)$/);
    if (colonMatch) {
      partnerName = colonMatch[1].trim();
    }

    // --- 金額を数値型に変換（変換失敗時は 0）---
    const amount = parseFloat(rawAmount);
    const safeAmount = Number.isNaN(amount) ? 0 : amount;

    // --- freee販売APIへ送るリクエストボディ ---
    // ※ 実フィールド名は freee販売APIリファレンスに合わせて調整してください
    //    https://developer.freee.co.jp/reference/sm/reference
    const requestBody = {
      business: {
        name: partnerName,        // 案件名（＝会社名）
        amount: safeAmount,       // 金額（数値）
      },
    };

    // --- API呼び出し ---
    const response = await fetch("https://api.freee.co.jp/sm/v1/businesses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    // レスポンスをテキストで受けてからJSONパース（エラー本文も拾えるように）
    const responseText = await response.text();
    let responseData = {};
    try {
      responseData = responseText ? JSON.parse(responseText) : {};
    } catch (_) {
      responseData = { raw: responseText };
    }

    if (!response.ok) {
      throw new Error(
        `freee API エラー (HTTP ${response.status}): ${responseText}`
      );
    }

    // --- 登録された business_id を取り出す ---
    // レスポンス構造に応じて取り出し先を調整してください
    const businessId =
      responseData?.business?.id ??
      responseData?.id ??
      null;

    return {
      success: true,
      business_id: businessId != null ? String(businessId) : "",
      message: `案件を登録しました: ${partnerName} (商談ID: ${dealId})`,
    };
  } catch (error) {
    return {
      success: false,
      business_id: "",
      message: `登録に失敗しました: ${error.message}`,
    };
  }
};
