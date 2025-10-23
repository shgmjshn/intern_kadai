use axum::{http::{header, Method}, Router};
use tower_http::cors:: CorsLayer;
use tower_sessions::SessionManagerLayer;
use tower_sessions::cookie::SameSite;
use tower_sessions_sqlx_store::PostgresStore;
use sqlx::PgPool;
use bcrypt::hash;

mod db;
mod routes;

#[derive(Clone)]
struct AppState {
    db: PgPool,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();

    dotenvy::dotenv().ok();
    let database_url = std::env::var("DATABASE_URL")
        .expect("DATABASE_URL must be set");

    let pool: PgPool = db::create_pool(&database_url).await?;

    let app_state = AppState { db: pool.clone() };

    // デモ用初期データ投入（環境変数 SEED_DEMO=false で無効化）
    if std::env::var("SEED_DEMO").ok().as_deref() != Some("false") {
        if let Err(e) = seed_demo_users(&pool).await {
            tracing::warn!("failed to seed demo users: {}", e);
        }
    }

    // セッション（PostgreSQL ストア）
    let session_store = PostgresStore::new(pool.clone());
    // 必要なテーブル/スキーマを作成（tower_sessions.session など）
    session_store.migrate().await?;
    // 開発用: クロスオリジンでCookieを送るため SameSite=None、HTTPでも扱えるよう Secure=false
    let session_layer = SessionManagerLayer::new(session_store)
        .with_same_site(SameSite::Lax)
        .with_secure(false);

    // ルーティング
    let app = Router::new()
        .merge(routes::health::routes())
        .merge(routes::auth::routes())
        .merge(routes::student_entries::routes())
        .merge(routes::teacher::routes())
        .merge(routes::admin::routes())
        .layer(session_layer)
        .with_state(app_state);

    let addr = std::net::SocketAddr::from(([0, 0, 0, 0], 3000));
    tracing::info!("listening on {}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await?;
    // CORS: フロントの開発サーバからのCookie送信を許可
    let cors = CorsLayer::new()
        .allow_origin([
            "http://localhost:5173".parse().unwrap(),
            "http://127.0.0.1:5173".parse().unwrap(),
        ])
        .allow_credentials(true)
        .allow_headers([header::CONTENT_TYPE])
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS]);
    let app = app.layer(cors);
    axum::serve(listener, app).await?;
    Ok(())
}

async fn seed_demo_users(pool: &PgPool) -> anyhow::Result<()> {
    // 管理者
    ensure_user(pool, "admin1", "newpass", "admin", None, None).await?;

    // 学年1..3 × クラス1..3: 担任1、生徒3
    for g in 1..=3 {
        for c in 1..=3 {
            let t_user = format!("teacher-g{}-c{}", g, c);
            ensure_user(pool, &t_user, "newpass", "teacher", Some(g), Some(c)).await?;
            for n in 1..=3 {
                let s_user = format!("student-g{}-c{}-{}", g, c, n);
                ensure_user(pool, &s_user, "newpass", "student", Some(g), Some(c)).await?;
            }
        }
    }

    tracing::info!("seeded demo users (admin1, teachers x9, students x27)");
    Ok(())
}

async fn ensure_user(pool: &PgPool, username: &str, password: &str, role: &str, grade: Option<i32>, class_number: Option<i32>) -> anyhow::Result<()> {
    let exists: i64 = sqlx::query_scalar("SELECT COUNT(1) FROM users WHERE username = $1")
        .bind(username)
        .fetch_one(pool)
        .await?;
    if exists == 0 {
        let password_hash = hash(password, bcrypt::DEFAULT_COST)?;
        sqlx::query("INSERT INTO users (username, password_hash, role, grade, class_number) VALUES ($1, $2, $3, $4, $5)")
            .bind(username)
            .bind(password_hash)
            .bind(role)
            .bind(grade)
            .bind(class_number)
            .execute(pool)
            .await?;
    }
    Ok(())
}
