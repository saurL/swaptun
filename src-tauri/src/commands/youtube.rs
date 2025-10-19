use std::sync::Arc;

use crate::app::App;
use swaptun_backend::GetPlaylistResponse;
use tauri::Emitter;
use tauri::{command, State};
#[command]
pub async fn connect_youtube(app: State<'_, Arc<App>>) -> Result<(), String> {
    match app.connect_youtube().await {
        Ok(_) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[command]
pub async fn get_playlists_youtubemusic(
    app: State<'_, Arc<App>>,
) -> Result<GetPlaylistResponse, String> {
    // Emit loading event before fetching
    let _ = app.app_handle().emit(
        "playlist_loading",
        serde_json::json!({
            "platform": "YoutubeMusic",
            "loading": true
        }),
    );

    let result = match app.get_playlists_youtube().await {
        Ok(response) => Ok(response),
        Err(e) => Err(e.to_string()),
    };

    // Emit loading complete event
    let _ = app.app_handle().emit(
        "playlist_loading",
        serde_json::json!({
            "platform": "YoutubeMusic",
            "loading": false
        }),
    );

    result
}

#[command]
pub async fn disconnect_youtube(app: State<'_, Arc<App>>) -> Result<(), String> {
    match app.disconnect_youtube().await {
        Ok(_) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
