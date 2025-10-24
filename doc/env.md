## 環境変数ガイド

本アプリケーションで利用する主要な環境変数の説明です。

### AUTH_DISABLED

- 種別: boolean（`true` / `false`）
- 既定値: `false`
- 目的: デモ/開発での画面確認を容易にするため、認証周りを簡略化し、フロントに検証用 UI を表示します。
- 効果:
  - フロントエンドに「表示ロール」セレクタが表示される
  - 担任画面に「閲覧画面プレビュー」ボタンが表示される
- 注意: 本番では必ず `false`（未設定を含む）で運用してください。

設定例:
```bash
AUTH_DISABLED=true RUST_LOG=info cargo run
```

### SEED_DEMO

- 種別: boolean（`true` / `false`）
- 既定値: `true`（未設定時は投入されます）
- 目的: 起動時にデモ用の初期ユーザー（管理者/担任/生徒）を投入します。
- 効果:
  - 既存の `student1` / `demo_student` を削除し、`users` テーブルのIDシーケンスを整えた上でデモユーザーを作成
  - テストアカウントの命名規則: `teacher-g{学年}-c{クラス}`, `student-g{学年}-c{クラス}-{1..3}`

設定例:
```bash
SEED_DEMO=true AUTH_DISABLED=false RUST_LOG=info cargo run
```

Docker Compose での指定例（抜粋）:
```yaml
services:
  backend:
    environment:
      - AUTH_DISABLED=false
      - SEED_DEMO=true
```


