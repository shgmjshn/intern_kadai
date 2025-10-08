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


