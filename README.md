# 広告なしの手書きメモ

[ブラウザで開く](https://hsbl-ko-gyo.github.io/tegaki-memo/)

ハシビロ工業の、広告もアカウント登録もいらない手書きメモ。開いてすぐ、指・ペン・マウスで描けます。

- ペンの色・太さ、消しゴム、塗りつぶし、スポイト、取り消し／やり直し
- 写真やスクリーンショットの取り込みと書き込み
- PNG書き出し。画像をサーバーに送信しません
- 通常の描画の下書きは使っているブラウザに保存します。取り込んだ画像は一時的なもので、ページ再読み込み後は残りません

## 開発

ビルド・外部ライブラリ不要。ローカルではリポジトリ直下で `python3 -m http.server 8000` を実行し、http://localhost:8000/ を開きます。
GitHub Pagesは `main` の `/(root)` から公開できます。

## ライセンス

[MIT License](LICENSE)。制作：[ハシビロ工業](https://sites.google.com/view/hsbl-industrial-hp/home)。
