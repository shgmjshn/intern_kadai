use axum::{extract::State, http::StatusCode, routing::{get, post}, Json, Router};
use bcrypt::verify;
use serde::{Deserialize, Serialize};
use sqlx::{Row};
use tower_sessions::Session;

#[derive(Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct MeResponse {
    pub id: i32,
    pub username: String,
    pub role: String,
    pub grade: Option<i32>,
    pub class_number: Option<i32>,
}

use crate::AppState;



pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/api/auth/login", post(login))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(me))
        .route("/api/auth/config", get(config))
        .route("/api/auth/signup", post(signup))
        .route("/api/auth/signup_teacher", post(signup_teacher))
        .route("/api/auth/signup_admin", post(signup_admin))
}

async fn login(State(state): State<AppState>, session: Session, Json(req): Json<LoginRequest>) -> Result<Json<MeResponse>, StatusCode> {
    let row = sqlx::query("SELECT id, username, password_hash, role, grade, class_number FROM users WHERE username = $1")
        .bind(&req.username)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(row) = row else { return Err(StatusCode::UNAUTHORIZED); };
    let password_hash: String = row.try_get("password_hash").unwrap();
    // bcryptのパース失敗も認証失敗として扱う（500にしない）
    let ok = match verify(&req.password, &password_hash) {
        Ok(b) => b,
        Err(_) => false,
    };
    if !ok { return Err(StatusCode::UNAUTHORIZED); }

    let id: i32 = row.try_get("id").unwrap();
    let username: String = row.try_get("username").unwrap();
    let role: String = row.try_get("role").unwrap();
    let grade: Option<i32> = row.try_get("grade").unwrap();
    let class_number: Option<i32> = row.try_get("class_number").unwrap();

    let _ = session.insert("user_id", id).await;
    let _ = session.insert("role", role.clone()).await;

    Ok(Json(MeResponse { id, username, role, grade, class_number }))
}

async fn logout(session: Session) -> StatusCode {
    // セッション内容を全消去（同期API）
    session.clear().await;
    StatusCode::OK
}

async fn me(session: Session, State(state): State<AppState>) -> Result<Json<MeResponse>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let id_opt = session.get::<i32>("user_id").await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let id = match (id_opt, auth_disabled) {
        (Some(id), _) => id,
        (None, true) => {
            // デモ用: 既存ユーザーの先頭を返す（なければ簡易に作成）
            if let Some(row) = sqlx::query("SELECT id FROM users ORDER BY id LIMIT 1")
                .fetch_optional(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)? {
                row.try_get::<i32, _>("id").unwrap()
            } else {
                let hash = bcrypt::hash("pass1234", bcrypt::DEFAULT_COST).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
                let row = sqlx::query("INSERT INTO users (username, password_hash, role, grade, class_number) VALUES ('demo_student', $1, 'student', 1, 1) RETURNING id")
                    .bind(hash)
                    .fetch_one(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
                row.try_get::<i32, _>("id").unwrap()
            }
        }
        (None, false) => return Err(StatusCode::UNAUTHORIZED),
    };
    let row = sqlx::query("SELECT id, username, role, grade, class_number FROM users WHERE id = $1")
        .bind(id)
        .fetch_one(&state.db)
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

#[derive(Serialize)]
struct ConfigResponse { auth_disabled: bool }

async fn config() -> Result<Json<ConfigResponse>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    Ok(Json(ConfigResponse { auth_disabled }))
}

#[derive(Deserialize)]
struct SignupReq { username: String, password: String, grade: Option<i32>, class_number: Option<i32> }

async fn signup(State(state): State<AppState>, Json(req): Json<SignupReq>) -> Result<StatusCode, StatusCode> {
    // 同名ユーザーがいれば409
    let exists = sqlx::query_scalar::<_, i64>("SELECT COUNT(1) FROM users WHERE username = $1")
        .bind(&req.username)
        .fetch_one(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if exists > 0 { return Err(StatusCode::CONFLICT); }

    let hash = bcrypt::hash(&req.password, bcrypt::DEFAULT_COST).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sqlx::query("INSERT INTO users (username, password_hash, role, grade, class_number) VALUES ($1, $2, 'student', $3, $4)")
        .bind(&req.username)
        .bind(&hash)
        .bind(&req.grade)
        .bind(&req.class_number)
        .execute(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::CREATED)
}

#[derive(Deserialize)]
struct SignupTeacherReq { username: String, password: String, grade: i32, class_number: i32 }

async fn signup_teacher(State(state): State<AppState>, Json(req): Json<SignupTeacherReq>) -> Result<StatusCode, StatusCode> {
    let exists = sqlx::query_scalar::<_, i64>("SELECT COUNT(1) FROM users WHERE username = $1")
        .bind(&req.username)
        .fetch_one(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if exists > 0 { return Err(StatusCode::CONFLICT); }

    let hash = bcrypt::hash(&req.password, bcrypt::DEFAULT_COST).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sqlx::query("INSERT INTO users (username, password_hash, role, grade, class_number) VALUES ($1, $2, 'teacher', $3, $4)")
        .bind(&req.username)
        .bind(&hash)
        .bind(&req.grade)
        .bind(&req.class_number)
        .execute(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::CREATED)
}

#[derive(Deserialize)]
struct SignupAdminReq { username: String, password: String }

async fn signup_admin(State(state): State<AppState>, Json(req): Json<SignupAdminReq>) -> Result<StatusCode, StatusCode> {
    let exists = sqlx::query_scalar::<_, i64>("SELECT COUNT(1) FROM users WHERE username = $1")
        .bind(&req.username)
        .fetch_one(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if exists > 0 { return Err(StatusCode::CONFLICT); }

    let hash = bcrypt::hash(&req.password, bcrypt::DEFAULT_COST).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sqlx::query("INSERT INTO users (username, password_hash, role, grade, class_number) VALUES ($1, $2, 'admin', NULL, NULL)")
        .bind(&req.username)
        .bind(&hash)
        .execute(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::CREATED)
}


