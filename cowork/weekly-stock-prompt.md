# CSSアニメーション・ストック 週次リサーチ（Cowork 定時実行用プロンプト）

以下をそのまま Cowork の定時実行タスク（週1回推奨）に貼り付けて使う。

---

CSSアニメーションのストックを増やす週次タスクです。以下の手順で実行してください。

## 手順

1. `/Users/miyamotosatoru/Site/project/.claude/skills/css-animation-stock/SKILL.md` を読む
2. そのスキルの「**リサーチ追加モード**」を工程0〜8のとおり実行する
   - 追加数: **3〜5個**
   - `catalog.json` で件数の少ないカテゴリを優先する
   - 既存ストックとの重複回避（URL照合＋本質照合）を厳守する
   - スキル記載の品質基準（transform/opacity中心・easing・prefers-reduced-motion 対応・コピペ移植禁止・URL捏造厳禁）をすべて満たすこと
3. 作業ディレクトリは `/Users/miyamotosatoru/Site/project/css-preset/` のみ。**他のフォルダには一切書き込まない**

## 完了条件（すべて満たすこと）

- `node scripts/build.mjs` が css-preset/ 直下で **exit 0** で完了している
- 追加した各アニメーションの slug が `index.html` に含まれている（grep で確認）
- `git add -A && git commit` 済み（コミットメッセージ: `stock: add N animations (slug-a, slug-b, ...)`）

## 失敗時の扱い

- ビルドエラーが3回修正しても直らないストックは、そのディレクトリを削除してビルドを通し、報告に必ず明記する
- リサーチで品質基準を満たす候補が3個に満たない場合は、無理に水増しせず追加できた分だけで完了してよい（報告に理由を書く）

## 報告フォーマット

- 追加したアニメーション一覧（name / category / 出典URL）
- 除外した候補と理由
- ストック合計件数・カテゴリ別件数
- コミットハッシュ
