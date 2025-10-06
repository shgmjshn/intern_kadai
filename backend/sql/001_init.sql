-- users: 生徒/担任/管理者を1テーブルで管理
CREATE TABLE IF NOT EXISTS users (
    id              SERIAL PRIMARY KEY,
    username        TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('student','teacher','admin')),
    grade           INTEGER,
    class_number    INTEGER,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- entries: 連絡帳エントリー
CREATE TABLE IF NOT EXISTS entries (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entry_date      DATE NOT NULL,
    submit_date     DATE NOT NULL DEFAULT CURRENT_DATE,
    health_status   TEXT,
    mental_status   TEXT,
    reflection      TEXT,
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries(user_id, entry_date);

-- read_receipts: 既読処理（スタンプ）
CREATE TABLE IF NOT EXISTS read_receipts (
    id              SERIAL PRIMARY KEY,
    entry_id        INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    teacher_id      INTEGER NOT NULL REFERENCES users(id),
    stamp_type      INTEGER NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_receipts_entry ON read_receipts(entry_id);

-- sessions: tower-sessions-sqlx-store 用セッションテーブル
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    data BYTEA NOT NULL,
    expiry TIMESTAMPTZ NOT NULL
);


