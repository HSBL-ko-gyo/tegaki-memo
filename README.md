# 広告なしの手書きメモ

[ブラウザで開く](https://hsbl-ko-gyo.github.io/tegaki-memo/)

ハシビロ工業の、広告もアカウント登録もいらない手書きメモ。開いてすぐ、指・ペン・マウスで描けます。

- ペンの色・太さ、消しゴム、塗りつぶし、スポイト、取り消し／やり直し
- 写真やスクリーンショットを背景に取り込みます。先に描いた線はそのまま残り、背景の差し替えも取り消し・やり直しができます
- PNG書き出し。画像をサーバーに送信しません
- 画像と書き込みは、このブラウザに下書き1件だけ自動保存します。再読み込み後も線だけ消せます。取り消し履歴は再読み込み時にリセットされます

下書きは他の端末と同期しません。共有端末では、使い終わったらゴミ箱から「消去する」を選んでください。ブラウザの保存容量が足りない時などは通知が出ます。残したいメモはPNGでも保存してください。

## 開発

ビルド・外部ライブラリ不要。ローカルではリポジトリ直下で `python3 -m http.server 8000` を実行し、http://localhost:8000/ を開きます。
GitHub Pagesは `main` の `/(root)` から公開できます。

### ブラウザテスト

上のローカルサーバーを起動し、別のターミナルで実行します。テストにだけNode.js、Chromium、Playwright Coreを使います。`CHROMIUM_PATH` はインストール先に合わせてください。

```sh
npm install --no-save --no-package-lock playwright-core
CHROMIUM_PATH=/usr/bin/chromium node --test tests/import.test.cjs
```

## ライセンス

[MIT License](LICENSE)。制作：[ハシビロ工業](https://sites.google.com/view/hsbl-industrial-hp/home)。
