use axum::{extract::State, http::StatusCode, routing::get, routing::post, Json, Router};
use axum::extract::Query;
use serde::Serialize;
use sqlx::Row;
use tower_sessions::Session;

use crate::AppState;

fn require_teacher(role: Option<String>) -> bool {
    matches!(role.as_deref(), Some("teacher") | Some("admin"))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/api/teacher/submission-status", get(today_status))
        .route("/api/teacher/submission-status/:date", get(status_by_date))
        .route("/api/teacher/entries", get(list_entries))
        .route("/api/teacher/entries/:id", get(get_entry))
        .route("/api/teacher/entries/:id/read", post(mark_read))
        .route("/api/teacher/entries/:id/comment", post(add_comment))
        .route("/api/teacher/stats/weekly", get(weekly_stats))
}

#[derive(Serialize)]
struct SubmissionStudent {
    id: i32,
    username: String,
    submitted: bool,
    is_read: bool,
}

#[derive(Serialize)]
struct SubmissionStatus {
    date: String,
    total_students: i64,
    submitted: i64,
    not_submitted: i64,
    students: Vec<SubmissionStudent>,
}

#[derive(serde::Deserialize)]
struct EntriesQuery { start: Option<String>, end: Option<String>, order: Option<String>, date: Option<String> }

async fn today_status(session: Session, State(state): State<AppState>) -> Result<Json<SubmissionStatus>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_teacher(role.clone()) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }

    // 同じクラスの生徒一覧（users.role = 'student'）
    // 簡易実装: 担任自身の grade/class_number を参照。見つからない/未設定でも200で空データ
    let me_id_opt = match (session.get::<i32>("user_id").await.ok().flatten(), auth_disabled) {
        (Some(id), _) => Some(id),
        (None, true) => {
            let row_opt = sqlx::query("SELECT id FROM users WHERE role='teacher' ORDER BY id LIMIT 1")
                .fetch_optional(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            row_opt.map(|r| r.try_get::<i32, _>("id").unwrap_or(0))
        }
        (None, false) => None,
    };
    let Some(me_id) = me_id_opt else {
        return Ok(Json(SubmissionStatus { date: chrono::Utc::now().date_naive().to_string(), total_students: 0, submitted: 0, not_submitted: 0, students: vec![] }));
    };

    let me_opt = sqlx::query("SELECT grade, class_number FROM users WHERE id = $1")
        .bind(me_id)
        .fetch_optional(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(me) = me_opt else {
        return Ok(Json(SubmissionStatus { date: chrono::Utc::now().date_naive().to_string(), total_students: 0, submitted: 0, not_submitted: 0, students: vec![] }));
    };
    let grade: Option<i32> = me.try_get("grade").unwrap_or(None);
    let class_number: Option<i32> = me.try_get("class_number").unwrap_or(None);
    let (grade, class_number) = match (grade, class_number) {
        (Some(g), Some(c)) => (g, c),
        _ => return Ok(Json(SubmissionStatus { date: chrono::Utc::now().date_naive().to_string(), total_students: 0, submitted: 0, not_submitted: 0, students: vec![] })),
    };

    let students = match sqlx::query(
        "SELECT id, username FROM users WHERE role = 'student' AND grade = $1 AND class_number = $2"
    )
    .bind(grade)
    .bind(class_number)
    .fetch_all(&state.db)
    .await {
        Ok(v) => v,
        Err(_) => Vec::new(),
    };

    let today = chrono::Utc::now().date_naive().to_string();

    let mut list = Vec::new();
    let mut submitted = 0_i64;
    for s in students.iter() {
        let sid: i32 = s.try_get::<i32, _>("id").unwrap_or(0);
        let uname: String = s.try_get::<String, _>("username").unwrap_or_default();
        let row = match sqlx::query(
            "SELECT is_read FROM entries WHERE user_id = $1 AND entry_date = $2 LIMIT 1"
        )
        .bind(sid)
        .bind(&today)
        .fetch_optional(&state.db)
        .await {
            Ok(r) => r,
            Err(_) => None,
        };
        let (has, is_read) = match row {
            Some(r) => {
                let read = r.try_get::<bool, _>("is_read").unwrap_or(false);
                submitted += 1;
                (true, read)
            }
            None => (false, false),
        };
        list.push(SubmissionStudent { id: sid, username: uname, submitted: has, is_read });
    }

    let status = SubmissionStatus {
        date: today,
        total_students: students.len() as i64,
        submitted,
        not_submitted: students.len() as i64 - submitted,
        students: list,
    };
    Ok(Json(status))
}
async fn status_by_date(
    session: Session,
    State(state): State<AppState>,
    axum::extract::Path(date): axum::extract::Path<String>,
) -> Result<Json<SubmissionStatus>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_teacher(role.clone()) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }

    // 日付パース
    let Ok(target_date) = chrono::NaiveDate::parse_from_str(&date, "%Y-%m-%d") else {
        return Err(StatusCode::BAD_REQUEST);
    };

    let me_id_opt = match (session.get::<i32>("user_id").await.ok().flatten(), auth_disabled) {
        (Some(id), _) => Some(id),
        (None, true) => {
            let row_opt = sqlx::query("SELECT id FROM users WHERE role='teacher' ORDER BY id LIMIT 1")
                .fetch_optional(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            row_opt.map(|r| r.try_get::<i32, _>("id").unwrap_or(0))
        }
        (None, false) => None,
    };
    let Some(me_id) = me_id_opt else {
        return Ok(Json(SubmissionStatus { date: target_date.to_string(), total_students: 0, submitted: 0, not_submitted: 0, students: vec![] }));
    };

    let me_opt = sqlx::query("SELECT grade, class_number FROM users WHERE id = $1")
        .bind(me_id)
        .fetch_optional(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(me) = me_opt else {
        return Ok(Json(SubmissionStatus { date: target_date.to_string(), total_students: 0, submitted: 0, not_submitted: 0, students: vec![] }));
    };
    let grade: Option<i32> = me.try_get("grade").unwrap_or(None);
    let class_number: Option<i32> = me.try_get("class_number").unwrap_or(None);
    let (grade, class_number) = match (grade, class_number) {
        (Some(g), Some(c)) => (g, c),
        _ => return Ok(Json(SubmissionStatus { date: target_date.to_string(), total_students: 0, submitted: 0, not_submitted: 0, students: vec![] })),
    };

    let students = match sqlx::query(
        "SELECT id, username FROM users WHERE role = 'student' AND grade = $1 AND class_number = $2"
    )
    .bind(grade)
    .bind(class_number)
    .fetch_all(&state.db)
    .await {
        Ok(v) => v,
        Err(_) => Vec::new(),
    };

    let mut list = Vec::new();
    let mut submitted = 0_i64;
    for s in students.iter() {
        let sid: i32 = s.try_get::<i32, _>("id").unwrap_or(0);
        let uname: String = s.try_get::<String, _>("username").unwrap_or_default();
        let row = match sqlx::query(
            "SELECT is_read FROM entries WHERE user_id = $1 AND entry_date = $2 LIMIT 1"
        )
        .bind(sid)
        .bind(&target_date)
        .fetch_optional(&state.db)
        .await {
            Ok(r) => r,
            Err(_) => None,
        };
        let (has, is_read) = match row {
            Some(r) => {
                let read = r.try_get::<bool, _>("is_read").unwrap_or(false);
                submitted += 1;
                (true, read)
            }
            None => (false, false),
        };
        list.push(SubmissionStudent { id: sid, username: uname, submitted: has, is_read });
    }

    let status = SubmissionStatus {
        date: target_date.to_string(),
        total_students: students.len() as i64,
        submitted,
        not_submitted: students.len() as i64 - submitted,
        students: list,
    };
    Ok(Json(status))
}

#[derive(Serialize)]
struct EntryItem { id: i32, user_id: i32, entry_date: String, is_read: bool }

async fn list_entries(
    session: Session,
    State(state): State<AppState>,
    Query(q): Query<EntriesQuery>,
) -> Result<Json<Vec<EntryItem>>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_teacher(role.clone()) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }

    let me_id = match (session.get::<i32>("user_id").await.ok().flatten(), auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='teacher' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };
    let me = sqlx::query("SELECT grade, class_number FROM users WHERE id = $1")
        .bind(me_id)
        .fetch_one(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let grade: i32 = me.try_get("grade").unwrap_or_default();
    let class_number: i32 = me.try_get("class_number").unwrap_or_default();

    // 単一日付指定がある場合はそれを優先
    if let Some(date_str) = q.date.as_deref() {
        if let Ok(target) = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d") {
            let rows = sqlx::query(
                "SELECT e.id, e.user_id, e.entry_date, e.is_read FROM entries e JOIN users u ON u.id = e.user_id WHERE u.grade = $1 AND u.class_number = $2 AND e.entry_date = $3 ORDER BY e.entry_date DESC"
            )
            .bind(grade)
            .bind(class_number)
            .bind(target)
            .fetch_all(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

            return Ok(Json(rows.into_iter().map(|r| EntryItem {
                id: r.try_get::<i32, _>("id").unwrap(),
                user_id: r.try_get::<i32, _>("user_id").unwrap(),
                entry_date: r.try_get::<chrono::NaiveDate, _>("entry_date").unwrap().to_string(),
                is_read: r.try_get("is_read").unwrap(),
            }).collect()));
        }
    }

    // 並び順
    let order_sql = match q.order.as_deref() {
        Some("asc") | Some("ASC") => "ASC",
        _ => "DESC",
    };

    // 日付パース（存在すれば）
    let start_date = match q.start.as_deref() {
        Some(s) => chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d").ok(),
        None => None,
    };
    let end_date = match q.end.as_deref() {
        Some(s) => chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d").ok(),
        None => None,
    };

    // 条件に応じてクエリを分岐
    let rows = if start_date.is_none() && end_date.is_none() {
        let sql = format!("SELECT e.id, e.user_id, e.entry_date, e.is_read FROM entries e JOIN users u ON u.id = e.user_id WHERE u.grade = $1 AND u.class_number = $2 ORDER BY e.entry_date {}", order_sql);
        sqlx::query(&sql)
            .bind(grade)
            .bind(class_number)
            .fetch_all(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    } else if start_date.is_some() && end_date.is_some() {
        let sql = format!("SELECT e.id, e.user_id, e.entry_date, e.is_read FROM entries e JOIN users u ON u.id = e.user_id WHERE u.grade = $1 AND u.class_number = $2 AND e.entry_date BETWEEN $3 AND $4 ORDER BY e.entry_date {}", order_sql);
        sqlx::query(&sql)
            .bind(grade)
            .bind(class_number)
            .bind(start_date.unwrap())
            .bind(end_date.unwrap())
            .fetch_all(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    } else if start_date.is_some() {
        let sql = format!("SELECT e.id, e.user_id, e.entry_date, e.is_read FROM entries e JOIN users u ON u.id = e.user_id WHERE u.grade = $1 AND u.class_number = $2 AND e.entry_date >= $3 ORDER BY e.entry_date {}", order_sql);
        sqlx::query(&sql)
            .bind(grade)
            .bind(class_number)
            .bind(start_date.unwrap())
            .fetch_all(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    } else {
        let sql = format!("SELECT e.id, e.user_id, e.entry_date, e.is_read FROM entries e JOIN users u ON u.id = e.user_id WHERE u.grade = $1 AND u.class_number = $2 AND e.entry_date <= $3 ORDER BY e.entry_date {}", order_sql);
        sqlx::query(&sql)
            .bind(grade)
            .bind(class_number)
            .bind(end_date.unwrap())
            .fetch_all(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    };

    Ok(Json(rows.into_iter().map(|r| EntryItem {
        id: r.try_get::<i32, _>("id").unwrap(),
        user_id: r.try_get::<i32, _>("user_id").unwrap(),
        entry_date: r.try_get::<chrono::NaiveDate, _>("entry_date").unwrap().to_string(),
        is_read: r.try_get("is_read").unwrap(),
    }).collect()))
}

#[derive(Serialize)]
struct EntryDetail {
    id: i32,
    user_id: i32,
    entry_date: String,
    submit_date: Option<String>,
    health_status: Option<String>,
    mental_status: Option<String>,
    reflection: Option<String>,
    stamp_type: Option<i32>,
}

async fn get_entry(
    session: Session,
    State(state): State<AppState>,
    axum::extract::Path(entry_id): axum::extract::Path<i64>,
) -> Result<Json<EntryDetail>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_teacher(role.clone()) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }

    let me_id: i32 = match (session.get::<i32>("user_id").await.ok().flatten(), auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='teacher' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };

    let me = sqlx::query("SELECT grade, class_number FROM users WHERE id = $1")
        .bind(me_id)
        .fetch_one(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let grade: i32 = me.try_get("grade").unwrap_or_default();
    let class_number: i32 = me.try_get("class_number").unwrap_or_default();

    // 自クラスの生徒に紐づくエントリのみ取得（無ければ404）
    let row_opt = sqlx::query(
        r#"
        SELECT e.id, e.user_id, e.entry_date, e.submit_date::text AS submit_date,
               e.health_status, e.mental_status, e.reflection,
               (
                 SELECT rr.stamp_type
                 FROM read_receipts rr
                 WHERE rr.entry_id = e.id
                 ORDER BY rr.created_at DESC, rr.id DESC
                 LIMIT 1
               ) AS stamp_type
        FROM entries e
        JOIN users u ON u.id = e.user_id
        WHERE e.id = $1 AND u.grade = $2 AND u.class_number = $3
        "#
    )
    .bind(entry_id)
    .bind(grade)
    .bind(class_number)
    .fetch_optional(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(r) = row_opt else { return Err(StatusCode::NOT_FOUND); };

    let detail = EntryDetail {
        id: r.try_get::<i32, _>("id").unwrap(),
        user_id: r.try_get::<i32, _>("user_id").unwrap(),
        entry_date: r.try_get::<chrono::NaiveDate, _>("entry_date").unwrap().to_string(),
        submit_date: r.try_get::<Option<String>, _>("submit_date").unwrap_or(None),
        health_status: r.try_get::<Option<String>, _>("health_status").unwrap_or(None),
        mental_status: r.try_get::<Option<String>, _>("mental_status").unwrap_or(None),
        reflection: r.try_get::<Option<String>, _>("reflection").unwrap_or(None),
        stamp_type: r.try_get::<Option<i32>, _>("stamp_type").unwrap_or(None),
    };

    Ok(Json(detail))
}

#[derive(serde::Deserialize)]
struct ReadReq { stamp_type: i32 }

async fn mark_read(session: Session, State(state): State<AppState>, axum::extract::Path(id): axum::extract::Path<i64>, Json(body): Json<ReadReq>) -> Result<StatusCode, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_teacher(role.clone()) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }

    let teacher_id = match (session.get::<i32>("user_id").await.ok().flatten(), auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='teacher' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };
    let mut tx = state.db.begin().await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sqlx::query("UPDATE entries SET is_read = TRUE WHERE id = $1")
        .bind(id)
        .execute(&mut *tx).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sqlx::query("INSERT INTO read_receipts (entry_id, teacher_id, stamp_type) VALUES ($1, $2, $3)")
        .bind(id)
        .bind(teacher_id)
        .bind(body.stamp_type)
        .execute(&mut *tx).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    tx.commit().await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

#[derive(serde::Serialize)]
struct DayStat { date: String, submitted: i64 }

async fn weekly_stats(session: Session, State(state): State<AppState>) -> Result<Json<Vec<DayStat>>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_teacher(role.clone()) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }

    let me_id: i32 = match (session.get::<i32>("user_id").await.ok().flatten(), auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='teacher' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };
    let me = sqlx::query("SELECT grade, class_number FROM users WHERE id = $1")
        .bind(me_id)
        .fetch_one(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let grade: i32 = me.try_get("grade").unwrap_or_default();
    let class_number: i32 = me.try_get("class_number").unwrap_or_default();

    // 直近7日（今日含む）の提出数
    let rows = sqlx::query(
        r#"
        WITH days AS (
          SELECT generate_series(current_date - interval '6 day', current_date, interval '1 day')::date AS d
        )
        SELECT d AS day,
               (
                 SELECT count(*) FROM entries e
                 JOIN users u ON u.id = e.user_id
                 WHERE u.grade = $1 AND u.class_number = $2 AND e.entry_date = d
               ) AS submitted
        FROM days
        ORDER BY d
        "#
    )
    .bind(grade)
    .bind(class_number)
    .fetch_all(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let data = rows.into_iter().map(|r| DayStat {
        date: r.try_get::<chrono::NaiveDate, _>("day").unwrap().to_string(),
        submitted: r.try_get("submitted").unwrap(),
    }).collect();

    Ok(Json(data))
}

#[derive(serde::Deserialize)]
struct CommentReq { comment: String }

async fn add_comment(
    session: Session,
    State(state): State<AppState>,
    axum::extract::Path(entry_id): axum::extract::Path<i64>,
    Json(req): Json<CommentReq>,
) -> Result<StatusCode, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_teacher(role.clone()) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }

    let teacher_id = match (session.get::<i32>("user_id").await.ok().flatten(), auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='teacher' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };

    if req.comment.trim().is_empty() { return Err(StatusCode::BAD_REQUEST); }

    // エントリ存在確認（簡易）
    let exists = sqlx::query_scalar::<_, i64>("SELECT COUNT(1) FROM entries WHERE id = $1")
        .bind(entry_id)
        .fetch_one(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if exists == 0 { return Err(StatusCode::NOT_FOUND); }

    // teacher_comments テーブルが無い環境でも動くように簡易作成
    // 既に存在する場合は NOOP
    let _ = sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS teacher_comments (
            id SERIAL PRIMARY KEY,
            entry_id INT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
            teacher_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            comment TEXT NOT NULL,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
        "#
    ).execute(&state.db).await;
    let _ = sqlx::query(
        "CREATE INDEX IF NOT EXISTS idx_teacher_comments_entry_id ON teacher_comments(entry_id)"
    ).execute(&state.db).await;

    sqlx::query("INSERT INTO teacher_comments (entry_id, teacher_id, comment) VALUES ($1, $2, $3)")
        .bind(entry_id)
        .bind(teacher_id)
        .bind(&req.comment)
        .execute(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::CREATED)
}


