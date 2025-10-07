-- 初期ユーザー（admin/teacher/student）
-- パスワードは bcrypt で生成してから置き換えてください。ここでは開発用の例をそのまま記載しています。
-- 例: password = "pass1234" のハッシュ（環境により異なるため実運用はadmin APIで作成推奨）

INSERT INTO users (username, password_hash, role, grade, class_number)
VALUES
  ('admin1', '$2b$12$Kk8sP1y0aT0l0m3p7l2b7u9oV2o7yX5gZ6XQy8A7Q8wQ0u0m0n0mK', 'admin', NULL, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO users (username, password_hash, role, grade, class_number)
VALUES
  ('teacher1', '$2b$12$Kk8sP1y0aT0l0m3p7l2b7u9oV2o7yX5gZ6XQy8A7Q8wQ0u0m0n0mK', 'teacher', 1, 1)
ON CONFLICT DO NOTHING;

INSERT INTO users (username, password_hash, role, grade, class_number)
VALUES
  ('student1', '$2b$12$Kk8sP1y0aT0l0m3p7l2b7u9oV2o7yX5gZ6XQy8A7Q8wQ0u0m0n0mK', 'student', 1, 1)
ON CONFLICT DO NOTHING;


