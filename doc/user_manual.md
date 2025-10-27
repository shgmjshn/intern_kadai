# ドキュメント

## 1. アプリケーション利用マニュアル

### 1.1. 概要

このアプリケーションは、学校の連絡帳をデジタル化し、生徒と教員のコミュニケーションを円滑にするための連絡帳管理システムです。
生徒は日々の体調や学習の振り返りを記録し、担任はそれを確認してフィードバック（既読処理）を行うことができます。

### 1.2. 主な機能

- **生徒**
    - 連絡帳の作成・提出
    - 自身の過去の連絡帳の閲覧
- **担任**
    - 担当クラスの生徒が提出した連絡帳の閲覧
    - 連絡帳への既読処理（イイネスタンプ）
    - 担当クラスの生徒の連絡帳提出状況の確認
    - 担当クラスの生徒の過去の連絡帳の閲覧
- **管理者**
    - 生徒、担任アカウントの作成
    - アカウントへの学年・クラスの割り当て

### 1.3. 操作方法

1.  **ログイン**:
    - 提供された `ユーザー名` と `パスワード` でログインします。
    - ロール（生徒、担任、管理者）によって、表示される画面が異なります。

2.  **連絡帳の提出（生徒）**:
    - ログイン後、連絡帳の入力フォームが表示されます。
    - `体調`、`メンタル`、`今日の振り返り` などを入力し、`提出` ボタンを押します。
    - 提出は、登校日の前日分を記録します。（例：火曜日に月曜日の内容を提出）

3.  **連絡帳の確認（担任）**:
    - ログイン後、担当クラスの生徒一覧と本日の提出状況が表示されます。
    - 生徒名をクリックすると、その生徒が提出した連絡帳の内容を閲覧できます。
    - 内容を確認後、`イイネ！` ボタン（既読処理）を押します。

4.  **ユーザー管理（管理者）**:
    - ログイン後、ユーザー管理画面が表示されます。
    - 新しいユーザー（生徒・担任）の作成や、既存ユーザーの学年・クラス情報の更新が可能です。

### 1.4. デモモード（AUTH_DISABLED）について

開発・デモ用に、認証を簡略化して画面確認をしやすくするモードを用意しています。

- 有効化方法: バックエンド起動時に環境変数 `AUTH_DISABLED=true` を設定
- 画面上の変化:
  - ヘッダーに「表示ロール」セレクタが表示されます（生徒/担任/管理者の切替）
  - 担任画面に「閲覧画面プレビュー」ボタンが表示されます
- 注意事項: 動作確認専用です。本番運用では必ず無効（`AUTH_DISABLED=false`）にしてください。

## 2. ER図

データベースのER図は以下の通りです。

```mermaid
erDiagram
    users {
        INTEGER id PK
        TEXT username
        TEXT password_hash
        TEXT role
        INTEGER grade
        INTEGER class_number
    }

    entries {
        INTEGER id PK
        INTEGER user_id FK
        DATE entry_date
        DATE submit_date
        TEXT health_status
        TEXT mental_status
        TEXT reflection
        BOOLEAN is_read
    }

    read_receipts {
        INTEGER id PK
        INTEGER entry_id FK
        INTEGER teacher_id FK
        INTEGER stamp_type
    }

    sessions {
        TEXT id PK
        BYTEA data
        TIMESTAMPTZ expiry
    }

    users ||--o{ entries : "has"
    entries ||--o{ read_receipts : "has"
    users ||--o{ read_receipts : "stamped by"
```

- **users**: 生徒、担任、管理者の情報を格納します。`role` カラムで権限を管理します。
- **entries**: 生徒が提出する連絡帳の各エントリーを格納します。
- **read_receipts**: 担任が連絡帳を既読にした際の情報を格納します（スタンプの種類など）。
- **sessions**: ユーザーのログインセッション情報を管理します。

## 3. デプロイ方法

本アプリケーションは Docker を使用して簡単にデプロイできます。

### 3.1. 前提条件

- Docker
- Docker Compose

### 3.2. デプロイ手順

1.  **リポジトリのクローン**:
    ```bash
    git clone <repository_url>
    cd <repository_dir>
    ```

2.  **環境変数の設定**:
    `backend` ディレクトリに `.env` ファイルを作成し、データベース接続情報を記述します。
    ```
    DATABASE_URL="postgres://postgres:postgres@db:5432/school_diary"
    ```

3.  **Dockerコンテナのビルドと起動**:
    プロジェクトのルートディレクトリで、以下のコマンドを実行します。
    ```bash
    docker compose up --build -d
    ```
    これにより、バックエンド、フロントエンド、データベースのコンテナが起動します。

4.  **アプリケーションへのアクセス**:
    Webブラウザで `http://localhost:5173` を開きます。

    - フロントエンド: `http://localhost:5173`
    - バックエンドAPI: `http://localhost:3000`

### 3.3. データベースの初期化

初回起動時、またはデータベースを初期化したい場合は、以下の手順でSQLを実行します。

1.  **データベースコンテナに入る**:
    ```bash
    docker compose exec -u postgres db bash
    ```

2.  **psqlでデータベースに接続**:
    ```bash
    psql -d school_diary
    ```

3.  **SQLファイルの実行**:
    `backend/sql/` にある `001_init.sql` と `002_seed.sql` を実行してテーブル作成と初期データ投入を行います。
    （手動で実行するか、バックエンドアプリケーションの起動時に自動で実行されるように実装する必要があります。）
    例（実際のファイル配置に合わせてパスを調整してください）:
    ```bash
    # コンテナ内でファイルパスが /app/sql にある場合
    psql -d school_diary -f /app/sql/001_init.sql
    psql -d school_diary -f /app/sql/002_seed.sql

    # ホスト側のファイルを読み込む場合（ホストで実行 or 入室後にマウントパスを利用）
    psql -d school_diary < backend/sql/001_init.sql
    psql -d school_diary < backend/sql/002_seed.sql
    ```

### 3.4. Ubuntu 24.04 LTS へのデプロイ手順（必須要件対応）

以下は、ISOイメージからクリーンインストールした Ubuntu 24.04 LTS 環境に本アプリケーションをデプロイする手順です。Docker Desktop 等の開発用ツールは使用しません。

1.  システム更新と必要パッケージの導入:
    ```bash
    sudo apt update && sudo apt upgrade -y
    sudo apt install -y git docker.io docker-compose-plugin
    sudo systemctl enable --now docker
    sudo usermod -aG docker $USER
    ```
    - 上記実行後、グループ反映のため一度ログアウト/ログイン（もしくは再起動）してください。

2.  リポジトリのクローンと環境変数の設定:
    ```bash
    git clone <repository_url>
    cd <repository_dir>
    echo 'DATABASE_URL="postgres://postgres:postgres@db:5432/school_diary"' > backend/.env
    ```

3.  コンテナのビルドと起動:
    ```bash
    docker compose up --build -d
    docker compose ps
    ```
    - 主要ポート
      - フロントエンド: 5173/tcp
      - バックエンドAPI: 3000/tcp
    - UFWを利用している場合は以下を許可してください。
      ```bash
      sudo ufw allow 5173/tcp
      sudo ufw allow 3000/tcp
      ```

4.  データベース初期化（必要に応じて）:
    - 手順は「3.3. データベースの初期化」を参照してください。

5.  動作確認:
    - ブラウザで `http://<サーバーIPまたはホスト名>:5173` にアクセスします。
    - バックエンドAPIは `http://<サーバーIPまたはホスト名>:3000` で動作します。

6.  動作確認に必要なID・パスワード（必須）:
    - 本ドキュメント「4. テストアカウント一覧」を参照してください（例: `admin1` / `newpass` など）。

### 3.5. 運用時の基本操作（任意）

以下は運用時に利用頻度の高いコマンド例です。

```bash
# コンテナの再起動
docker compose restart

# コンテナの停止/起動
docker compose stop
docker compose start

# ログの確認（例: バックエンドサービス名が backend の場合）
docker compose logs -f backend
```

## 4. テストアカウント一覧

開発およびテストに使用できるアカウントは以下の通りです。

- **共通パスワード**: `newpass`

- 代表例（詳細な一覧は `doc/test_accounts.md` を参照）

| ユーザー名 | ロール  | 学年 | クラス | 備考 |
| :--------- | :------ | :--- | :----- | :--- |
| `admin1` | 管理者 | - | - | 全ユーザーの管理が可能 |
| `teacher-g1-c1` | 担任 | 1 | 1 | 1年1組の担任（他に g1-c2, g1-c3, g2-c1..g3-c3 あり） |
| `student-g1-c1-1` | 生徒 | 1 | 1 | 1年1組の生徒（各クラスに -1, -2, -3 の3名） |

命名規則
- 担任: `teacher-g{学年}-c{クラス}`（学年1〜3、クラス1〜3の計9名）
- 生徒: `student-g{学年}-c{クラス}-{1..3}`（各クラス3名、計27名）

備考
- 上記はデモ用の初期データです。運用では管理画面からユーザーを作成し、安全なパスワードに変更してください。

