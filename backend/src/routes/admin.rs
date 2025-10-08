use axum::{extract::State, http::StatusCode, routing::{get, post, put}, Json, Router};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use tower_sessions::Session;

use crate::AppState;

fn require_admin(role: Option<String>) -> bool {
    matches!(role.as_deref(), Some("admin"))
}

#[derive(Serialize)]
struct UserItem { id: i32, username: String, role: String, grade: Option<i32>, class_number: Option<i32> }

#[derive(Deserialize)]
struct CreateUser { username: String, password: String, role: String, grade: Option<i32>, class_number: Option<i32> }

#[derive(Deserialize)]
struct UpdateUser { role: Option<String>, grade: Option<i32>, class_number: Option<i32> }

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/api/admin/users", get(list_users).post(create_user))
        .route("/api/admin/users/:id", put(update_user))
}

async fn list_users(session: Session, State(state): State<AppState>) -> Result<Json<Vec<UserItem>>, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_admin(role) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }
    let rows = sqlx::query("SELECT id, username, role, grade, class_number FROM users ORDER BY id")
        .fetch_all(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(|r| UserItem {
        id: r.try_get::<i32, _>("id").unwrap(),
        username: r.try_get("username").unwrap(),
        role: r.try_get("role").unwrap(),
        grade: r.try_get("grade").unwrap_or(None),
        class_number: r.try_get("class_number").unwrap_or(None),
    }).collect()))
}

async fn create_user(session: Session, State(state): State<AppState>, Json(body): Json<CreateUser>) -> Result<StatusCode, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_admin(role) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }
    let hash = bcrypt::hash(&body.password, bcrypt::DEFAULT_COST).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sqlx::query("INSERT INTO users (username, password_hash, role, grade, class_number) VALUES ($1, $2, $3, $4, $5)")
        .bind(&body.username)
        .bind(&hash)
        .bind(&body.role)
        .bind(&body.grade)
        .bind(&body.class_number)
        .execute(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::CREATED)
}

async fn update_user(session: Session, State(state): State<AppState>, axum::extract::Path(id): axum::extract::Path<i32>, Json(body): Json<UpdateUser>) -> Result<StatusCode, StatusCode> {
    let auth_disabled = std::env::var("AUTH_DISABLED").ok().as_deref() == Some("true");
    let role = session.get::<String>("role").await.ok().flatten();
    if !require_admin(role) && !auth_disabled { return Err(StatusCode::FORBIDDEN); }
    sqlx::query("UPDATE users SET role = COALESCE($2, role), grade = COALESCE($3, grade), class_number = COALESCE($4, class_number) WHERE id = $1")
        .bind(id)
        .bind(&body.role)
        .bind(&body.grade)
        .bind(&body.class_number)
        .execute(&state.db).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}


