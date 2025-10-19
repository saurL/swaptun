<template>
  <!-- Loading Overlay -->
  <LoadingOverlay :show="sending" message="Sending playlist..." />

  <!-- Router View for Modal -->
  <router-view />

  <!-- Empty State -->
  <div
    v-if="sharedPlaylists.length === 0"
    class="flex flex-col items-center justify-center py-20 px-4"
  >
    <div class="text-6xl mb-4">🎵</div>
    <h2 class="text-xl font-semibold text-text-primary mb-2">
      No shared playlists yet
    </h2>
    <p class="text-text-secondary text-center">
      When friends share playlists with you, they'll appear here
    </p>
  </div>

  <!-- Shared Playlists List -->
  <div v-else ref="containerRef" class="relative">
    <!-- Pull to Refresh Indicator -->
    <PullToRefreshIndicator
      :pull-distance="pullDistance"
      :is-refreshing="isRefreshing"
      :threshold="40"
      :hide-on-refresh="true"
    />

    <!-- Search Bar -->
    <div class="mb-4">
      <SearchInput
        v-model="searchQuery"
        placeholder="Search shared playlists..."
      />
    </div>
    <!-- Loading State -->

    <!-- Filtered Playlists -->
    <div class="flex-1 pb-4">
      <div v-if="loading">
        <PlaylistGrid>
          <PlaylistCardSkeleton v-for="i in 9" :key="i" />
        </PlaylistGrid>
      </div>
      <div v-else-if="filteredPlaylists.length === 0" class="text-center py-8">
        <p class="text-text-secondary">No playlists match your search</p>
      </div>
      <div v-else class="max-w-3xl mx-auto space-y-3">
        <SharedPlaylistCard
          v-for="shared in filteredPlaylists"
          :key="shared.id"
          :shared-playlist="shared"
          :expanded-playlist-id="expandedPlaylistId"
          :has-connected-platforms="hasConnectedPlatforms"
          @send="handleSendPlaylist"
          @expand="handleExpandPlaylist"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { storeToRefs } from "pinia";
import { useSharedPlaylistsStore } from "@/store/sharedPlaylists";
import type { SharedPlaylist } from "@/models/playlist";
import { useSendPlaylist } from "@/composables/useSendPlaylist";
import { usePullToRefresh } from "@/composables/usePullToRefresh";
import PlaylistGrid from "@/components/playlists/PlaylistGrid.vue";
import PlaylistCardSkeleton from "@/components/skeletons/PlaylistCardSkeleton.vue";
import LoadingOverlay from "@/components/common/LoadingOverlay.vue";
import SharedPlaylistCard from "@/components/playlists/SharedPlaylistCard.vue";
import PullToRefreshIndicator from "@/components/common/PullToRefreshIndicator.vue";
import SearchInput from "@/components/common/SearchInput.vue";

const router = useRouter();
const sharedPlaylistsStore = useSharedPlaylistsStore();
const { loading } = storeToRefs(sharedPlaylistsStore);

const sendPlaylistComposable = useSendPlaylist();
const {
  sending,
  hasConnectedPlatforms,
  hasSinglePlatform,
  sendToDefaultPlatform,
} = sendPlaylistComposable;

const expandedPlaylistId = ref<number | null>(null);
const searchQuery = ref("");

// Use the sorted playlists from the store (unviewed first, then by date)
const sharedPlaylists = computed(() => sharedPlaylistsStore.sortedPlaylists);

// Filter playlists based on search query
const filteredPlaylists = computed(() => {
  if (!searchQuery.value.trim()) {
    return sharedPlaylists.value;
  }

  const query = searchQuery.value.toLowerCase().trim();
  return sharedPlaylists.value.filter((shared) => {
    const playlistName = shared.playlist.playlist.name.toLowerCase();
    const sharedByUsername = shared.shared_by.username.toLowerCase();
    return playlistName.includes(query) || sharedByUsername.includes(query);
  });
});

// Pull to refresh
const { containerRef, pullDistance, isRefreshing } = usePullToRefresh({
  threshold: 40,
  onRefresh: async () => {
    try {
      await sharedPlaylistsStore.fetchSharedPlaylists(true);
    } catch (error) {
      console.error("Failed to refresh shared playlists:", error);
    }
  },
});

onMounted(async () => {
  // Fetch only if data is stale (respects cache timeout)
  try {
    await sharedPlaylistsStore.fetchSharedPlaylists(false);
  } catch (error) {
    console.error("Failed to fetch shared playlists:", error);
  }
});

// Mark all as viewed when leaving the page
onUnmounted(() => {
  sharedPlaylistsStore.markAllAsViewed();
});

const handleExpandPlaylist = async (playlistId: number | null) => {
  if (playlistId !== null) {
    // Find the shared playlist and mark as viewed
    const shared = sharedPlaylists.value.find((s) => s.id === playlistId);
    if (shared && !shared.viewed) {
      try {
        await sharedPlaylistsStore.markAsViewed(shared.id);
      } catch (error) {
        console.error("Failed to mark playlist as viewed:", error);
      }
    }
  }

  expandedPlaylistId.value = playlistId;
};

const handleSendPlaylist = async (shared: SharedPlaylist) => {
  // Mark as viewed if not already
  if (!shared.viewed) {
    try {
      await sharedPlaylistsStore.markAsViewed(shared.id);
    } catch (error) {
      console.error("Failed to mark playlist as viewed:", error);
    }
  }

  // If only one platform is connected, send directly
  if (hasSinglePlatform.value) {
    const success = await sendToDefaultPlatform(
      Number(shared.playlist.playlist.id)
    );
    if (success) {
      console.log("Playlist sent successfully");
      // TODO: Show success toast
    } else {
      console.error("Failed to send playlist");
      // TODO: Show error toast
    }
  } else {
    // Multiple platforms - show modal to choose
    router.push({
      name: "send-playlist",
      params: { playlistId: shared.playlist.playlist.id },
    });
  }
};
</script>
