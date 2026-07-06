# css-preset — CSSアニメーション・ストック＆ギャラリー

デザインチームが実装時に参照する「洗練されたCSSアニメーションの引き出し」。
リサーチで随時ストックを追加し、依存ゼロのギャラリーページ（`index.html`）で一覧・コピーできる。

## 使い方

```bash
# ギャラリーページを生成（npm install 不要・Node 組み込みのみ）
node scripts/build.mjs

# 生成されたページを開く
open index.html
```

- ストックの追加は Claude Code のスキル `/css-animation-stock` で行う（リサーチ追加／手動追加）。
- Cowork の定時実行用プロンプトは `cowork/weekly-stock-prompt.md`（週1回・3〜5個追加）。

## ディレクトリ構成

```
css-preset/
├── index.html        # 生成物: ギャラリーページ（file:// で完全動作）
├── catalog.json      # 生成物: 全ストックの索引（重複チェック用）
├── stock/            # 1アニメーション = 1ディレクトリ
│   └── <slug>/
│       ├── meta.json   # メタデータ（スキーマは SKILL.md 参照）
│       ├── demo.html   # デモ用HTMLフラグメント（body内のみ。デモ用の<style>可）
│       ├── style.css   # アニメーションCSS本体（案件へコピーする対象）
│       └── script.js   # 任意。IntersectionObserver 等の最小JS
├── scripts/
│   └── build.mjs     # ギャラリー生成スクリプト（依存ゼロ）
└── cowork/
    └── weekly-stock-prompt.md  # Cowork 定時実行に貼るプロンプト
```

## ルール

- `index.html` / `catalog.json` は生成物。**手で編集しない**（`node scripts/build.mjs` で再生成）
- `stock/` の slug は `<category>-<特徴>` の kebab-case（例: `hover-magnetic-button`）
- カテゴリは7種固定: `hover` / `text` / `scroll-reveal` / `loading` / `background-decoration` / `transition` / `micro-interaction`
- すべてのアニメーションは `prefers-reduced-motion: reduce` に対応すること
- スキル本体: `/Users/miyamotosatoru/Site/project/.claude/skills/css-animation-stock/SKILL.md`
