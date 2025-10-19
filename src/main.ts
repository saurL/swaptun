import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import "./assets/css/global.css";
import { createPinia } from "pinia";
import { createPlugin } from "@tauri-store/pinia";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import "tauri-plugin-safe-area-insets-css-api";
import { useUserStore } from "./store/user";
import { useSharedPlaylistsStore } from "./store/sharedPlaylists";
import { useAppStore } from "./store/app";
import { useImageCacheStore } from "./store/imageCache";
import { impactFeedback } from "@tauri-apps/plugin-haptics";
import type Playlist from "./models/playlist";
import { info } from "@tauri-apps/plugin-log";

const pinia = createPinia();
pinia.use(createPlugin());

let app = createApp(App).use(pinia);
const userStore = useUserStore();
const sharedPlaylistsStore = useSharedPlaylistsStore();
const appStore = useAppStore();


const imageCacheStore = useImageCacheStore();
await userStore.$tauri.start();
await sharedPlaylistsStore.$tauri.start();
await appStore.$tauri.start();
await imageCacheStore.$tauri.start();
imageCacheStore.clearLoadingCache();

app = app.use(router);

// Listen for routing events from notifications
listen<string>("routing", async (event) => {
  const route = event.payload;
  console.log("Received route event with query:", route);
  // Light haptic for routing from notifications
  try {
    await impactFeedback("light");
  } catch (error) {
    console.warn("Haptic feedback not available:", error);
  }
  router.push(route);
});

// Listen for playlist loading state changes from Rust
interface PlaylistLoadingPayload {
  platform: string; // "Spotify" | "AppleMusic" | "YoutubeMusic" | "Deezer"
  loading: boolean;
}

listen<PlaylistLoadingPayload>("playlist_loading", (event) => {
  const { platform, loading } = event.payload;
  console.log(`[PlaylistLoading] ${platform}: ${loading}`);

  // Map platform name to store service name
  const serviceMap: Record<string, 'spotify' | 'apple' | 'youtube' | 'deezer'> = {
    'Spotify': 'spotify',
    'AppleMusic': 'apple',
    'YoutubeMusic': 'youtube',
    'Deezer': 'deezer',
  };

  const service = serviceMap[platform];
  if (service) {
    appStore.setLoading(service, loading);
  } else {
    console.warn(`[PlaylistLoading] Unknown platform: ${platform}`);
  }
});

// Listen for silent playlist sync notifications
interface PlaylistSyncPayload {
  playlist_id: string; // ID en string (FCM requirement)
  origin: string;
}

listen<PlaylistSyncPayload>("playlist_sync", async (event) => {
  try {
    const { playlist_id, origin } = event.payload;
    console.log(`[PlaylistSync] Received sync notification - Playlist ID: ${playlist_id}, Origin: ${origin}`);

    // Fetch playlist details from API
    const playlistDetails = await invoke<Playlist>("get_playlist_details", {
      playlistId: parseInt(playlist_id, 10)
    });

    console.log(`[PlaylistSync] Fetched playlist: ${playlistDetails.playlist.name} with ${playlistDetails.musics.length} tracks`);
    console.log(`[PlaylistSync] Playlist ID: ${playlistDetails.playlist.id}, Origin ID: ${playlistDetails.playlist.origin_id}`);

    // Update the appropriate store based on origin
    const existingPlaylists = (() => {
      switch (origin) {
        case 'Spotify':
          return userStore.spotifyPlaylists || [];
        case 'AppleMusic':
          return userStore.applePlaylists || [];
        case 'YoutubeMusic':
          return userStore.youtubePlaylists || [];
        default:
          console.error(`[PlaylistSync] Unknown origin: ${origin}`);
          return [];
      }
    })();

    console.log(`[PlaylistSync] Existing ${origin} playlists:`, existingPlaylists.map(p => ({ id: p.playlist.id, origin_id: p.playlist.origin_id, name: p.playlist.name })));

    // Try to find by origin_id first (more reliable than id)
    let index = existingPlaylists.findIndex(p => p.playlist.origin_id === playlistDetails.playlist.origin_id);

    // Fallback to id comparison if origin_id doesn't match
    if (index === -1) {
      index = existingPlaylists.findIndex(p => p.playlist.id === playlistDetails.playlist.id);
    }

    let updatedPlaylists: Playlist[];

    if (index !== -1) {
      // Update existing playlist (replace in place)
      updatedPlaylists = [...existingPlaylists];
      updatedPlaylists[index] = playlistDetails;
      console.log(`[PlaylistSync] Updated ${origin} playlist: ${playlistDetails.playlist.name} (index: ${index})`);
    } else {
      // Add new playlist
      updatedPlaylists = [...existingPlaylists, playlistDetails];
      console.log(`[PlaylistSync] Added new ${origin} playlist: ${playlistDetails.playlist.name}`);
    }

    // Update the store
    switch (origin) {
      case 'Spotify':
        userStore.setSpotifyPlaylists(updatedPlaylists);
        break;
      case 'AppleMusic':
        userStore.setApplePlaylists(updatedPlaylists);
        break;
      case 'YoutubeMusic':
        userStore.setYoutubePlaylists(updatedPlaylists);
        break;
    }

    // Download and cache the playlist image if available
    if (playlistDetails.playlist.image_url) {
      await imageCacheStore.getCachedImage(playlistDetails.playlist.image_url);
      console.log(`[PlaylistSync] Cached image for ${playlistDetails.playlist.name}`);
    }
  } catch (error) {
    console.error(`[PlaylistSync] Error handling playlist sync:`, error);
  }
});

await router.isReady();

// Check if app was opened from notification or URL
await invoke("check_opening_notification");
await invoke("check_opening_url");

// Fetch shared playlists and friends at app start if user is authenticated
if (userStore.token) {
  sharedPlaylistsStore.fetchSharedPlaylists(true).catch((error) => {
    console.error("Failed to fetch shared playlists at app start:", error);
  });

  userStore.fetchFriends().catch((error) => {
    console.error("Failed to fetch friends at app start:", error);
  });
}

app.mount("#app");