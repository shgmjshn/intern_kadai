use axum::{http::{header, Method}, Router};
use tower_http::cors:: CorsLayer;
use tower_sessions::SessionManagerLayer;
use tower_sessions::cookie::SameSite;
use tower_sessions_sqlx_store::PostgresStore;
use sqlx::PgPool;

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
