use std::sync::Arc;

use crate::app::App;
use swaptun_backend::GetPlaylistResponse;
use tauri::Emitter;
use tauri::{command, State};

#[command]
pub async fn get_playlists_deezer(app: State<'_, Arc<App>>) -> Result<GetPlaylistResponse, String> {
    // Emit loading event before fetching
    let _ = app.app_handle().emit(
        "playlist_loading",
        serde_json::json!({
            "platform": "Deezer",
            "loading": true
        }),
    );

    let result = match app.get_playlists_deezer().await {
        Ok(response) => Ok(response),
        Err(e) => Err(e.to_string()),
    };

    // Emit loading complete event
    let _ = app.app_handle().emit(
        "playlist_loading",
        serde_json::json!({
            "platform": "Deezer",
            "loading": false
        }),
    );

    result
}
