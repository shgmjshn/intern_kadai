use axum::{extract::State, http::StatusCode, routing::{get, post}, Json, Router};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use tower_sessions::Session;

use crate::AppState;

#[derive(Deserialize)]
pub struct CreateEntryReq {
    pub entry_date: String, // ISO YYYY-MM-DD
    pub health_status: Option<String>,
    pub mental_status: Option<String>,
    pub reflection: Option<String>,
}

#[derive(Serialize)]
pub struct EntryRes {
    pub id: i32,
    pub entry_date: String,
    pub submit_date: String,
    pub is_read: bool,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/api/entries", post(create).get(list_my))
        .route("/api/entries/:id", get(get_my_entry))
}

async fn create(session: Session, State(state): State<AppState>, Json(req): Json<CreateEntryReq>) -> Result<Json<EntryRes>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let user_id = match (session.get::<i32>("user_id").await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?, auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='student' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };

    // entry_dateを検証（YYYY-MM-DD, 未来日は不可）
    let Ok(entry_date) = chrono::NaiveDate::parse_from_str(&req.entry_date, "%Y-%m-%d") else {
        return Err(StatusCode::BAD_REQUEST);
    };
    let today = chrono::Utc::now().date_naive();
    if entry_date > today { return Err(StatusCode::BAD_REQUEST); }

    // 同一日重複: 未既読(is_read = false)なら上書き、既読なら409
    let exists = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(1) FROM entries WHERE user_id = $1 AND entry_date = $2"
    )
    .bind(user_id)
    .bind(entry_date)
    .fetch_one(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if exists > 0 {
        let updated = sqlx::query(
            "UPDATE entries
             SET health_status = $3, mental_status = $4, reflection = $5, updated_at = NOW()
             WHERE user_id = $1 AND entry_date = $2 AND is_read = FALSE
             RETURNING id, entry_date, submit_date, is_read"
        )
        .bind(user_id)
        .bind(entry_date)
        .bind(&req.health_status)
        .bind(&req.mental_status)
        .bind(&req.reflection)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

        if let Some(row) = updated {
            return Ok(Json(EntryRes {
                id: row.try_get("id").unwrap(),
                entry_date: row.try_get::<chrono::NaiveDate, _>("entry_date").unwrap().to_string(),
                submit_date: row.try_get::<chrono::NaiveDate, _>("submit_date").unwrap().to_string(),
                is_read: row.try_get("is_read").unwrap(),
            }));
        } else {
            return Err(StatusCode::CONFLICT);
        }
    }

    let row = sqlx::query(
        "INSERT INTO entries (user_id, entry_date, health_status, mental_status, reflection) VALUES ($1, $2, $3, $4, $5) RETURNING id, entry_date, submit_date, is_read"
    )
    .bind(user_id)
    .bind(entry_date)
    .bind(&req.health_status)
    .bind(&req.mental_status)
    .bind(&req.reflection)
    .fetch_one(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(EntryRes {
        id: row.try_get("id").unwrap(),
        entry_date: row.try_get::<chrono::NaiveDate, _>("entry_date").unwrap().to_string(),
        submit_date: row.try_get::<chrono::NaiveDate, _>("submit_date").unwrap().to_string(),
        is_read: row.try_get("is_read").unwrap(),
    }))
}

#[derive(Serialize)]
pub struct EntryListItem {
    pub id: i32,
    pub entry_date: String,
    pub submit_date: String,
    pub is_read: bool,
}

async fn list_my(session: Session, State(state): State<AppState>) -> Result<Json<Vec<EntryListItem>>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let user_id: i32 = match (session.get::<i32>("user_id").await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?, auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='student' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };
    let rows = sqlx::query("SELECT id, entry_date, submit_date, is_read FROM entries WHERE user_id = $1 ORDER BY entry_date DESC")
        .bind(user_id)
        .fetch_all(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let list = rows.into_iter().map(|row| EntryListItem {
        id: row.try_get::<i32, _>("id").unwrap(),
        entry_date: row.try_get::<chrono::NaiveDate, _>("entry_date").unwrap().to_string(),
        submit_date: row.try_get::<chrono::NaiveDate, _>("submit_date").unwrap().to_string(),
        is_read: row.try_get("is_read").unwrap(),
    }).collect();
    Ok(Json(list))
}

#[derive(Serialize)]
struct CommentItem {
    comment: String,
    created_at: String,
    teacher_name: Option<String>,
}

#[derive(Serialize)]
struct EntryDetailStudent {
    id: i32,
    entry_date: String,
    submit_date: String,
    is_read: bool,
    health_status: Option<String>,
    mental_status: Option<String>,
    reflection: Option<String>,
    stamp_type: Option<i32>,
    comments: Vec<CommentItem>,
}

async fn get_my_entry(
    session: Session,
    State(state): State<AppState>,
    axum::extract::Path(entry_id): axum::extract::Path<i64>,
) -> Result<Json<EntryDetailStudent>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let user_id: i32 = match (session.get::<i32>("user_id").await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?, auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            let row = sqlx::query("SELECT id FROM users WHERE role='student' ORDER BY id LIMIT 1")
                .fetch_one(&state.db).await.map_err(|_| StatusCode::UNAUTHORIZED)?;
            row.try_get("id").unwrap()
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };

    // 自分のエントリかつ既読済みのみ閲覧可
    let row_opt = sqlx::query(
        r#"
        SELECT id, user_id, entry_date, submit_date::date AS submit_date, is_read, health_status, mental_status, reflection
        FROM entries
        WHERE id = $1 AND user_id = $2 AND is_read = TRUE
        "#
    )
    .bind(entry_id)
    .bind(user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(row) = row_opt else { return Err(StatusCode::NOT_FOUND); };

    let entry_id_i32: i32 = row.try_get::<i32, _>("id").unwrap();

    // コメント一覧（新しい順）: テーブル未作成などのケースは空配列で返す
    let comments: Vec<CommentItem> = match sqlx::query(
        r#"
        SELECT c.comment, c.created_at::text AS created_at, u.username AS teacher_name
        FROM teacher_comments c
        JOIN users u ON u.id = c.teacher_id
        WHERE c.entry_id = $1
        ORDER BY c.created_at DESC
        "#
    )
    .bind(entry_id_i32)
    .fetch_all(&state.db)
    .await {
        Ok(rows) => rows.into_iter().map(|r| CommentItem {
            comment: r.try_get::<String, _>("comment").unwrap_or_default(),
            created_at: r.try_get::<String, _>("created_at").unwrap_or_default(),
            teacher_name: r.try_get::<Option<String>, _>("teacher_name").unwrap_or(None),
        }).collect(),
        Err(_) => Vec::new(),
    };

    let entry_date_str = row
        .try_get::<chrono::NaiveDate, _>("entry_date")
        .map(|d| d.to_string())
        .unwrap_or_else(|_| chrono::Utc::now().date_naive().to_string());
    let submit_date_str = row
        .try_get::<chrono::NaiveDate, _>("submit_date")
        .map(|d| d.to_string())
        .unwrap_or_else(|_| entry_date_str.clone());

    let detail = EntryDetailStudent {
        id: entry_id_i32,
        entry_date: entry_date_str,
        submit_date: submit_date_str,
        is_read: row.try_get::<bool, _>("is_read").unwrap_or(false),
        health_status: row.try_get::<Option<String>, _>("health_status").unwrap_or(None),
        mental_status: row.try_get::<Option<String>, _>("mental_status").unwrap_or(None),
        reflection: row.try_get::<Option<String>, _>("reflection").unwrap_or(None),
        stamp_type: {
            // 最新のスタンプ種別（無ければ None）
            match sqlx::query_scalar::<_, Option<i32>>(
                r#"
                SELECT rr.stamp_type
                FROM read_receipts rr
                WHERE rr.entry_id = $1
                ORDER BY rr.created_at DESC, rr.id DESC
                LIMIT 1
                "#
            )
            .bind(entry_id_i32)
            .fetch_one(&state.db)
            .await {
                Ok(v) => v,
                Err(_) => None,
            }
        },
        comments,
    };

    Ok(Json(detail))
}


