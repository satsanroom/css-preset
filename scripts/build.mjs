#!/usr/bin/env node
// CSSアニメーション・ストックのギャラリー生成スクリプト（依存ゼロ）
// stock/*/ を走査 → バリデーション → catalog.json / index.html を出力する
// 使い方: node scripts/build.mjs

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STOCK_DIR = path.join(ROOT, 'stock');

// カテゴリは固定7種。変更する場合はここが唯一の定義箇所
const CATEGORIES = {
  'hover': 'ホバー',
  'text': 'テキスト',
  'scroll-reveal': 'スクロール出現',
  'loading': 'ローディング',
  'background-decoration': '背景・あしらい',
  'transition': 'トランジション',
  'micro-interaction': 'マイクロインタラクション',
};

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------- 読み込み＆検証

const errors = [];
const err = (id, msg) => errors.push(`  ✖ ${id}: ${msg}`);

if (!existsSync(STOCK_DIR)) {
  console.error('✖ stock/ ディレクトリがありません');
  process.exit(1);
}

const dirs = readdirSync(STOCK_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const items = [];
const seenUrls = new Map();

for (const dir of dirs) {
  const base = path.join(STOCK_DIR, dir);
  const metaPath = path.join(base, 'meta.json');

  if (!existsSync(metaPath)) { err(dir, 'meta.json がありません'); continue; }

  let meta;
  try {
    meta = JSON.parse(readFileSync(metaPath, 'utf8'));
  } catch (e) {
    err(dir, `meta.json をパースできません: ${e.message}`);
    continue;
  }

  // --- meta.json の必須フィールド
  if (meta.id !== dir) err(dir, `id "${meta.id}" がディレクトリ名と一致しません`);
  if (!SLUG_RE.test(dir)) err(dir, 'ディレクトリ名は kebab-case（例: hover-magnetic-button）にしてください');
  if (!meta.name || typeof meta.name !== 'string') err(dir, 'name（日本語名）は必須です');
  if (!CATEGORIES[meta.category]) err(dir, `category "${meta.category}" は不正です。許可: ${Object.keys(CATEGORIES).join(' / ')}`);
  if (!Array.isArray(meta.tags) || meta.tags.length === 0 || !meta.tags.every((t) => typeof t === 'string')) err(dir, 'tags は1つ以上の文字列配列が必須です');
  if (!meta.description || typeof meta.description !== 'string') err(dir, 'description は必須です');
  if (!DATE_RE.test(meta.addedAt || '')) err(dir, 'addedAt は YYYY-MM-DD 形式で必須です');
  if (typeof meta.js !== 'boolean') err(dir, 'js は true/false で必須です');
  if (meta.reducedMotion !== true) err(dir, 'reducedMotion は true 必須です（prefers-reduced-motion 対応が品質基準）');

  // --- source（出典）。research は実在URL必須、original は url: null
  const src = meta.source;
  if (!src || typeof src !== 'object') {
    err(dir, 'source { type, url, title } は必須です');
  } else if (src.type === 'research') {
    if (!/^https?:\/\//.test(src.url || '')) err(dir, 'source.type: "research" は http(s) の source.url が必須です');
  } else if (src.type === 'original') {
    if (src.url) err(dir, 'source.type: "original" の場合 source.url は null にしてください');
  } else {
    err(dir, `source.type "${src && src.type}" は不正です（"research" | "original"）`);
  }
  if (src && src.url) {
    if (seenUrls.has(src.url)) err(dir, `source.url が ${seenUrls.get(src.url)} と重複しています`);
    seenUrls.set(src.url, dir);
  }

  // --- 実ファイル
  const cssPath = path.join(base, 'style.css');
  const htmlPath = path.join(base, 'demo.html');
  const jsPath = path.join(base, 'script.js');

  const css = existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : null;
  const html = existsSync(htmlPath) ? readFileSync(htmlPath, 'utf8') : null;
  const js = existsSync(jsPath) ? readFileSync(jsPath, 'utf8') : null;

  if (!css || !css.trim()) err(dir, 'style.css がない、または空です');
  if (!html || !html.trim()) err(dir, 'demo.html がない、または空です');
  if (meta.js && (!js || !js.trim())) err(dir, 'js: true なのに script.js がありません');
  if (!meta.js && js) err(dir, 'js: false なのに script.js が存在します');
  if (css && !/prefers-reduced-motion/.test(css)) err(dir, 'style.css に @media (prefers-reduced-motion: reduce) の対応がありません');
  if (html && /<script/i.test(html)) err(dir, 'demo.html に <script> を書かないでください（JSは script.js へ）');
  if (js && /<\/script/i.test(js)) err(dir, 'script.js に "</script" という文字列は使えません（デモ埋め込みが壊れます）');

  if (errors.length) continue;

  items.push({
    id: dir,
    name: meta.name,
    nameEn: meta.nameEn || '',
    category: meta.category,
    tags: meta.tags,
    description: meta.description,
    usage: meta.usage || '',
    browserNotes: meta.browserNotes || '',
    source: { type: src.type, url: src.url || null, title: src.title || null },
    addedAt: meta.addedAt,
    js: meta.js,
    demoDoc: buildDemoDoc(meta, css, html, js),
    code: { html: html.trim(), css: css.trim(), js: js ? js.trim() : '' },
  });
}

if (errors.length) {
  console.error('✖ ビルド失敗。以下を修正してください:');
  console.error(errors.join('\n'));
  process.exit(1);
}

// 新しい順 → 同日は id 順
items.sort((a, b) => (b.addedAt.localeCompare(a.addedAt)) || a.id.localeCompare(b.id));

// ---------------------------------------------------------------- デモ用ミニ文書

// 各デモは iframe srcdoc に流し込む自己完結HTML。@keyframes・クラス名がページ側と衝突しない
function buildDemoDoc(meta, css, html, js) {
  const bg = meta.demoBg || '#f6f7f9';
  const color = meta.demoColor || '#1b1c20';
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; }
  html, body { height: 100%; }
  body {
    display: grid;
    place-items: center;
    padding: 24px;
    overflow: hidden;
    font-family: "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif;
    background: ${bg};
    color: ${color};
  }
</style>
<style>
${css}
</style>
</head>
<body>
${html}
${js ? `<script>\n${js}\n</script>` : ''}
</body>
</html>`;
}

// ---------------------------------------------------------------- catalog.json

const byCategory = {};
for (const key of Object.keys(CATEGORIES)) byCategory[key] = 0;
for (const it of items) byCategory[it.category]++;
const lastAdded = items.length ? items.map((i) => i.addedAt).sort().at(-1) : null;

const catalog = {
  total: items.length,
  lastAdded,
  byCategory,
  items: items.map((it) => ({
    id: it.id,
    name: it.name,
    nameEn: it.nameEn,
    category: it.category,
    tags: it.tags,
    description: it.description,
    sourceUrl: it.source.url,
    addedAt: it.addedAt,
    js: it.js,
  })),
};

writeFileSync(path.join(ROOT, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');

// ---------------------------------------------------------------- index.html

// "<" を < にエスケープして <script> 内に安全に埋め込む
const stockJson = JSON.stringify(items).replace(/</g, '\\u003c');

const tabsHtml = ['<button type="button" class="tab is-active" data-category="all">すべて <span class="tab-count">' + items.length + '</span></button>']
  .concat(Object.entries(CATEGORIES).map(([key, label]) =>
    `<button type="button" class="tab" data-category="${key}">${label} <span class="tab-count">${byCategory[key]}</span></button>`))
  .join('\n      ');

const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CSS Animation Stock — ${items.length}件</title>
<style>
  :root {
    --bg: #f2f3f5;
    --card: #ffffff;
    --ink: #1b1c20;
    --sub: #696e78;
    --line: #e3e5e9;
    --accent: #4f46e5;
    --accent-weak: #eef0fe;
    --radius: 14px;
  }
  *, *::before, *::after { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif;
    background: var(--bg);
    color: var(--ink);
    line-height: 1.6;
  }
  .wrap { max-width: 1280px; margin: 0 auto; padding: 32px 24px 80px; }

  /* ---- ヘッダー ---- */
  .head h1 { margin: 0; font-size: 26px; letter-spacing: 0.02em; }
  .head .stats { margin: 6px 0 0; color: var(--sub); font-size: 13px; }
  .head .stats strong { color: var(--accent); font-weight: 700; }

  /* ---- フィルタ ---- */
  .filters { position: sticky; top: 0; z-index: 5; background: var(--bg); padding: 16px 0 12px; }
  .search {
    width: 100%; max-width: 420px;
    padding: 10px 14px;
    border: 1px solid var(--line); border-radius: 10px;
    font-size: 14px; background: var(--card); color: var(--ink);
  }
  .search:focus { outline: 2px solid var(--accent); outline-offset: -1px; border-color: transparent; }
  .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .tab {
    padding: 7px 13px;
    border: 1px solid var(--line); border-radius: 999px;
    background: var(--card); color: var(--sub);
    font-size: 13px; cursor: pointer;
  }
  .tab:hover { border-color: var(--accent); color: var(--accent); }
  .tab.is-active { background: var(--accent); border-color: var(--accent); color: #fff; }
  .tab-count { opacity: 0.7; font-size: 11px; }

  /* ---- カードグリッド ---- */
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 20px; margin-top: 16px; }
  .card {
    background: var(--card);
    border: 1px solid var(--line); border-radius: var(--radius);
    overflow: hidden;
    display: flex; flex-direction: column;
  }
  .card.is-hidden { display: none; }

  .demo { position: relative; height: 260px; background: #f6f7f9; border-bottom: 1px solid var(--line); }
  .demo-frame { width: 100%; height: 100%; border: 0; display: block; }
  .replay {
    position: absolute; top: 10px; right: 10px;
    width: 34px; height: 34px;
    border: 1px solid var(--line); border-radius: 50%;
    background: rgba(255, 255, 255, 0.92); color: var(--sub);
    font-size: 16px; cursor: pointer;
  }
  .replay:hover { color: var(--accent); border-color: var(--accent); }

  .body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
  .badges { display: flex; gap: 6px; align-items: center; }
  .badge {
    font-size: 11px; font-weight: 700;
    padding: 3px 9px; border-radius: 999px;
    background: var(--accent-weak); color: var(--accent);
  }
  .badge.js { background: #fdf1e2; color: #b3701c; }
  .title { margin: 0; font-size: 16px; font-weight: 700; }
  .title small { margin-left: 8px; color: var(--sub); font-weight: 400; font-size: 12px; }
  .desc { margin: 0; font-size: 13px; color: var(--ink); }
  .usage { margin: 0; font-size: 12px; color: var(--sub); }
  .usage::before { content: "使いどころ: "; font-weight: 700; }
  .notes { margin: 0; font-size: 12px; color: #b3701c; }
  .notes::before { content: "⚠ "; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip {
    font-size: 11px; padding: 2px 9px;
    border: 1px solid var(--line); border-radius: 999px;
    background: none; color: var(--sub); cursor: pointer;
  }
  .chip:hover { color: var(--accent); border-color: var(--accent); }
  .meta-row { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--sub); margin-top: auto; }
  .meta-row a { color: var(--accent); text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta-row a:hover { text-decoration: underline; }

  /* ---- コード表示 ---- */
  .code details { border-top: 1px solid var(--line); }
  .code summary {
    padding: 10px 18px; cursor: pointer;
    font-size: 12px; font-weight: 700; color: var(--sub);
    list-style: none;
  }
  .code summary::before { content: "▸ "; }
  .code details[open] summary::before { content: "▾ "; }
  .code-inner { padding: 0 18px 16px; display: grid; gap: 10px; }
  .code-block { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
  .code-head {
    display: flex; justify-content: space-between; align-items: center;
    padding: 5px 10px; background: #f6f7f9; border-bottom: 1px solid var(--line);
  }
  .code-label { font-size: 11px; font-weight: 700; color: var(--sub); }
  .copy-btn {
    font-size: 11px; padding: 3px 10px;
    border: 1px solid var(--line); border-radius: 6px;
    background: var(--card); color: var(--sub); cursor: pointer;
  }
  .copy-btn:hover { color: var(--accent); border-color: var(--accent); }
  .copy-btn.is-copied { color: #15803d; border-color: #15803d; }
  .copy-btn.is-failed { color: #b91c1c; border-color: #b91c1c; }
  .code-pre {
    margin: 0; padding: 12px;
    max-height: 260px; overflow: auto;
    background: #23252d; color: #e7e9ee;
    font-family: "SF Mono", Menlo, Consolas, monospace;
    font-size: 12px; line-height: 1.55;
  }
  .copy-all { justify-self: start; }

  .empty { margin: 48px 0; text-align: center; color: var(--sub); }
  .empty.is-hidden { display: none; }
</style>
</head>
<body>
  <div class="wrap">
    <header class="head">
      <h1>CSS Animation Stock</h1>
      <p class="stats">全 <strong>${items.length}</strong> 件${lastAdded ? ` ・ 最終追加 ${lastAdded}` : ''} ・ デザインチーム用アニメーションストック（<code>node scripts/build.mjs</code> で再生成）</p>
    </header>

    <div class="filters">
      <input type="search" id="search" class="search" placeholder="検索（名前・タグ・説明）" aria-label="検索">
      <div class="tabs" id="tabs">
      ${tabsHtml}
      </div>
    </div>

    <main class="grid" id="grid"></main>
    <p class="empty is-hidden" id="empty">条件に一致するアニメーションがありません</p>
  </div>

<script>
const STOCK = ${stockJson};

(function () {
  'use strict';
  var state = { category: 'all', query: '' };
  var grid = document.getElementById('grid');
  var empty = document.getElementById('empty');
  var searchInput = document.getElementById('search');
  var cards = [];

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  // ---- クリップボード（fallback つき）----
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, btn) {
    function done(ok) {
      btn.textContent = ok ? 'コピーしました' : 'コピー失敗';
      btn.classList.add(ok ? 'is-copied' : 'is-failed');
      setTimeout(function () {
        btn.textContent = btn.dataset.label;
        btn.classList.remove('is-copied', 'is-failed');
      }, 1400);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
    } else {
      done(fallbackCopy(text));
    }
  }

  function copyButton(label, getText) {
    var btn = el('button', 'copy-btn', label);
    btn.type = 'button';
    btn.dataset.label = label;
    btn.addEventListener('click', function () { copyText(getText(), btn); });
    return btn;
  }

  function codeBlock(label, text) {
    var wrap = el('div', 'code-block');
    var head = el('div', 'code-head');
    head.appendChild(el('span', 'code-label', label));
    head.appendChild(copyButton('コピー', function () { return text; }));
    wrap.appendChild(head);
    var pre = el('pre', 'code-pre');
    pre.appendChild(el('code', null, text));
    wrap.appendChild(pre);
    return wrap;
  }

  // ---- デモ iframe（遅延マウント・リプレイは差し替えで確実に初期状態から）----
  function mountIframe(container) {
    var old = container.querySelector('iframe');
    if (old) container.removeChild(old);
    var frame = document.createElement('iframe');
    frame.className = 'demo-frame';
    frame.title = 'デモ';
    frame.srcdoc = container.__doc;
    container.insertBefore(frame, container.firstChild);
  }

  var demoObserver = ('IntersectionObserver' in window)
    ? new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          if (!entry.target.__mounted) {
            entry.target.__mounted = true;
            mountIframe(entry.target);
          }
          demoObserver.unobserve(entry.target);
        });
      }, { rootMargin: '200px 0px' })
    : null;

  // ---- カード生成 ----
  function combinedSnippet(item) {
    var out = item.code.html + '\\n\\n<style>\\n' + item.code.css + '\\n</style>';
    if (item.code.js) out += '\\n\\n<script>\\n' + item.code.js + '\\n<' + '/script>';
    return out;
  }

  function buildCard(item) {
    var card = el('article', 'card');
    card.dataset.category = item.category;
    card.dataset.search = (item.id + ' ' + item.name + ' ' + item.nameEn + ' ' + item.tags.join(' ') + ' ' + item.description).toLowerCase();

    var demo = el('div', 'demo');
    demo.__doc = item.demoDoc;
    var replay = el('button', 'replay', '↻');
    replay.type = 'button';
    replay.title = 'リプレイ';
    replay.addEventListener('click', function () {
      demo.__mounted = true;
      mountIframe(demo);
    });
    demo.appendChild(replay);
    card.appendChild(demo);
    if (demoObserver) demoObserver.observe(demo);
    else { demo.__mounted = true; mountIframe(demo); }

    var body = el('div', 'body');

    var badges = el('div', 'badges');
    badges.appendChild(el('span', 'badge', item.categoryLabel));
    if (item.js) badges.appendChild(el('span', 'badge js', 'JSあり'));
    body.appendChild(badges);

    var title = el('h2', 'title', item.name);
    if (item.nameEn) title.appendChild(el('small', null, item.nameEn));
    body.appendChild(title);

    body.appendChild(el('p', 'desc', item.description));
    if (item.usage) body.appendChild(el('p', 'usage', item.usage));
    if (item.browserNotes) body.appendChild(el('p', 'notes', item.browserNotes));

    var chips = el('div', 'chips');
    item.tags.forEach(function (tag) {
      var chip = el('button', 'chip', tag);
      chip.type = 'button';
      chip.addEventListener('click', function () {
        searchInput.value = tag;
        state.query = tag;
        applyFilter();
      });
      chips.appendChild(chip);
    });
    body.appendChild(chips);

    var metaRow = el('div', 'meta-row');
    if (item.source.url) {
      var link = el('a', null, item.source.title || item.source.url);
      link.href = item.source.url;
      link.target = '_blank';
      link.rel = 'noopener';
      metaRow.appendChild(link);
    } else {
      metaRow.appendChild(el('span', null, 'オリジナル実装'));
    }
    metaRow.appendChild(el('span', null, item.addedAt));
    body.appendChild(metaRow);
    card.appendChild(body);

    var codeWrap = el('div', 'code');
    var details = el('details');
    details.appendChild(el('summary', null, 'コードを見る'));
    var inner = el('div', 'code-inner');
    inner.appendChild(codeBlock('HTML', item.code.html));
    inner.appendChild(codeBlock('CSS', item.code.css));
    if (item.code.js) inner.appendChild(codeBlock('JS', item.code.js));
    inner.appendChild(copyButton('まとめてコピー', function () { return combinedSnippet(item); })).classList.add('copy-all');
    details.appendChild(inner);
    codeWrap.appendChild(details);
    card.appendChild(codeWrap);

    return card;
  }

  // ---- フィルタ ----
  function applyFilter() {
    var q = state.query.trim().toLowerCase();
    var shown = 0;
    cards.forEach(function (card) {
      var okCategory = state.category === 'all' || card.dataset.category === state.category;
      var okQuery = !q || card.dataset.search.indexOf(q) !== -1;
      var show = okCategory && okQuery;
      card.classList.toggle('is-hidden', !show);
      if (show) shown++;
    });
    empty.classList.toggle('is-hidden', shown !== 0);
  }

  document.getElementById('tabs').addEventListener('click', function (e) {
    var tab = e.target.closest('.tab');
    if (!tab) return;
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('is-active'); });
    tab.classList.add('is-active');
    state.category = tab.dataset.category;
    applyFilter();
  });

  searchInput.addEventListener('input', function () {
    state.query = searchInput.value;
    applyFilter();
  });

  // ---- 初期描画 ----
  var labels = ${JSON.stringify(CATEGORIES)};
  STOCK.forEach(function (item) {
    item.categoryLabel = labels[item.category] || item.category;
    var card = buildCard(item);
    cards.push(card);
    grid.appendChild(card);
  });
})();
</script>
</body>
</html>
`;

writeFileSync(path.join(ROOT, 'index.html'), html);

console.log(`✔ build 完了: ${items.length} 件 → index.html / catalog.json`);
for (const [key, label] of Object.entries(CATEGORIES)) {
  console.log(`   ${label}: ${byCategory[key]}`);
}
