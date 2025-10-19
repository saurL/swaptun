import { defineStore } from 'pinia';

export interface PlaylistSendSuccess {
  platformLabel: string;
  platformIcon: string;
  platformName: string;
  playlistId: string;
}

export interface AppState {
  isAppReady: boolean;
  isLoadingYouTube: boolean;
  isLoadingDeezer: boolean;
  isLoadingSpotify: boolean;
  isLoadingApple: boolean;
  isSendingPlaylist: boolean;
  playlistSendSuccess: PlaylistSendSuccess | null;
}

export const useAppStore = defineStore('app', {
  state: (): AppState => ({
    isAppReady: false,
    isLoadingYouTube: false,
    isLoadingDeezer: false,
    isLoadingSpotify: false,
    isLoadingApple: false,
    isSendingPlaylist: false,
    playlistSendSuccess: null,
  }),
  actions: {
    setAppReady(isReady: boolean) {
      this.isAppReady = isReady;
    },
    setLoading(service: 'youtube' | 'deezer' | 'spotify' | 'apple', isLoading: boolean) {
      if (service === 'youtube') this.isLoadingYouTube = isLoading;
      if (service === 'deezer') this.isLoadingDeezer = isLoading;
      if (service === 'spotify') this.isLoadingSpotify = isLoading;
      if (service === 'apple') this.isLoadingApple = isLoading;
    },
    setSendingPlaylist(isSending: boolean) {
      this.isSendingPlaylist = isSending;
    },
    setPlaylistSendSuccess(success: PlaylistSendSuccess | null) {
      this.playlistSendSuccess = success;
    },
  },
  getters: {
    // Global loading state: true if ANY platform is loading
    isLoadingPlaylists: (state): boolean => {
      return state.isLoadingSpotify || state.isLoadingApple || state.isLoadingYouTube || state.isLoadingDeezer;
    },
  },
  tauri: {
    saveOnChange: true,
  },
});