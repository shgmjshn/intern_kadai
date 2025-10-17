-- Teacher comments table
CREATE TABLE IF NOT EXISTS teacher_comments (
    id SERIAL PRIMARY KEY,
    entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    comment TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teacher_comments_entry_id ON teacher_comments(entry_id);
CREATE INDEX IF NOT EXISTS idx_teacher_comments_teacher_id ON teacher_comments(teacher_id);

