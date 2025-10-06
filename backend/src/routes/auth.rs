use axum::{extract::State, http::StatusCode, routing::{get, post}, Json, Router};
use bcrypt::verify;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use tower_sessions::Session;

#[derive(Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct MeResponse {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub grade: Option<i32>,
    pub class_number: Option<i32>,
}

pub fn routes(pool: PgPool) -> Router<PgPool> {
    Router::new()
        .route("/api/auth/login", post(login))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(me))
        .with_state(pool)
}

async fn login(State(pool): State<PgPool>, session: Session, Json(req): Json<LoginRequest>) -> Result<Json<MeResponse>, StatusCode> {
    let row = sqlx::query("SELECT id, username, password_hash, role, grade, class_number FROM users WHERE username = $1")
        .bind(&req.username)
        .fetch_optional(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(row) = row else { return Err(StatusCode::UNAUTHORIZED); };
    let password_hash: String = row.try_get("password_hash").unwrap();
    let ok = verify(&req.password, &password_hash).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if !ok { return Err(StatusCode::UNAUTHORIZED); }

    let id: i64 = row.try_get("id").unwrap();
    let username: String = row.try_get("username").unwrap();
    let role: String = row.try_get("role").unwrap();
    let grade: Option<i32> = row.try_get("grade").unwrap();
    let class_number: Option<i32> = row.try_get("class_number").unwrap();

    session.insert("user_id", id).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    session.insert("role", role.clone()).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(MeResponse { id, username, role, grade, class_number }))
}

async fn logout(session: Session) -> StatusCode {
    // セッション内容を全消去（同期API）
    session.clear();
    StatusCode::OK
}

async fn me(session: Session, State(pool): State<PgPool>) -> Result<Json<MeResponse>, StatusCode> {
    let Some(id) = session.get::<i64>("user_id").await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)? else {
        return Err(StatusCode::UNAUTHORIZED);
    };
    let row = sqlx::query("SELECT id, username, role, grade, class_number FROM users WHERE id = $1")
        .bind(id)
        .fetch_one(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(MeResponse {
        id: row.try_get("id").unwrap(),
        username: row.try_get("username").unwrap(),
        role: row.try_get("role").unwrap(),
        grade: row.try_get("grade").unwrap(),
        class_number: row.try_get("class_number").unwrap(),
    }))
}


