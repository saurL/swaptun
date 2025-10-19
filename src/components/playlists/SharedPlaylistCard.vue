<template>
  <div class="relative" @click.self="toggleMusics">
    <Card
      hoverable
      padding="md"
      variant="white"
      :class="{ 'ring-2 ring-primary': isExpanded }"
      @click="toggleMusics"
    >
      <!-- New Badge -->
      <div
        v-if="!sharedPlaylist.viewed"
        class="absolute top-2 right-2 bg-primary text-white text-xs font-semibold px-2 py-1 rounded-full z-10"
      >
        NEW
      </div>

      <div class="flex items-start justify-between gap-4">
        <!-- Playlist Image -->
        <div class="flex-shrink-0">
          <div
            class="w-16 h-16 rounded-lg overflow-hidden bg-background-secondary flex items-center justify-center"
          >
            <img
              v-if="playlistImage"
              :src="playlistImage"
              :alt="sharedPlaylist.playlist.playlist.name"
              class="w-full h-full object-cover"
            />
            <svg
              v-else
              xmlns="http://www.w3.org/2000/svg"
              class="h-8 w-8 text-text-secondary"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
              />
            </svg>
          </div>
        </div>

        <div class="flex-1 min-w-0">
          <h3 class="text-lg font-semibold text-text-primary truncate mb-2">
            {{ sharedPlaylist.playlist.playlist.name }}
          </h3>
          <p class="text-sm text-text-secondary mb-1">
            Shared by
            <span class="font-medium text-primary">{{
              sharedPlaylist.shared_by.username
            }}</span>
          </p>
          <p class="text-xs text-text-secondary mb-1">
            {{ formattedDate }}
          </p>
          <p class="text-xs text-text-secondary">
            {{ musics.length > 0 ? `${musics.length} tracks` : "No tracks" }}
          </p>
        </div>

        <button
          @click.stop="$emit('send', sharedPlaylist)"
          :disabled="!hasConnectedPlatforms"
          class="flex-shrink-0 p-2 rounded-full bg-gradient-to-r from-primary-light to-primary-lighter text-white hover:shadow-lg transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          :title="
            hasConnectedPlatforms
              ? 'Send to platform'
              : 'Connect a platform first'
          "
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
            />
          </svg>
        </button>
      </div>

      <!-- Musics list -->
      <Transition
        enter-active-class="transition-all duration-300 ease-out"
        enter-from-class="max-h-0 opacity-0"
        enter-to-class="max-h-[600px] opacity-100"
        leave-active-class="transition-all duration-300 ease-in"
        leave-from-class="max-h-[600px] opacity-100"
        leave-to-class="max-h-0 opacity-0"
      >
        <div
          v-if="isExpanded && musics.length > 0"
          class="mt-4 pt-4 border-t border-secondary"
        >
          <div class="space-y-2 max-h-96 overflow-y-auto">
            <div
              v-for="(music, index) in musics"
              :key="index"
              class="p-3 bg-background-secondary rounded-lg hover:bg-secondary transition-colors"
            >
              <p class="text-sm font-medium text-text-primary">
                {{ music.title }}
              </p>
              <p class="text-xs text-text-secondary">
                {{ music.artist }} • {{ music.album }}
              </p>
              <p v-if="music.genre" class="text-xs text-text-secondary mt-1">
                {{ music.genre }}
              </p>
            </div>
          </div>
        </div>
      </Transition>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from "vue";
import Card from "@/components/common/Card.vue";
import type { SharedPlaylist } from "@/models/playlist";
import { useImageCacheStore } from "@/store/imageCache";
import { formatRelativeTime, utcToLocal } from "@/utils/helpers";

interface Props {
  sharedPlaylist: SharedPlaylist;
  expandedPlaylistId: number | null;
  hasConnectedPlatforms: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  send: [sharedPlaylist: SharedPlaylist];
  expand: [playlistId: number | null];
}>();

const imageCacheStore = useImageCacheStore();

const isExpanded = ref(false);

// Read musics directly from playlist (already loaded from backend)
const musics = computed(() => props.sharedPlaylist.playlist.musics || []);

// Format the shared date
const formattedDate = computed(() => {
  const localDate = utcToLocal(props.sharedPlaylist.shared_at.toString());
  return formatRelativeTime(localDate);
});

// Make playlistImage reactive to cache changes using the getter
const playlistImage = computed(() => {
  const imageUrl = props.sharedPlaylist.playlist.playlist.image_url;
  return imageCacheStore.getCachedImageSync(imageUrl);
});

// Trigger image download on mount
onMounted(() => {
  const imageUrl = props.sharedPlaylist.playlist.playlist.image_url;
  if (imageUrl && !imageCacheStore.isCached(imageUrl)) {
    console.log(
      `[SharedPlaylistCard] Requesting image for ${props.sharedPlaylist.playlist.playlist.name}: ${imageUrl}`
    );
    imageCacheStore.getCachedImage(imageUrl).then((result) => {
      if (result) {
        console.log(
          `[SharedPlaylistCard] Image loaded successfully for ${props.sharedPlaylist.playlist.playlist.name}`
        );
      } else {
        console.warn(
          `[SharedPlaylistCard] Failed to load image for ${props.sharedPlaylist.playlist.playlist.name}`
        );
      }
    });
  }
});

// Watch for changes in image_url
watch(
  () => props.sharedPlaylist.playlist.playlist.image_url,
  (newUrl, oldUrl) => {
    if (newUrl !== oldUrl && newUrl && !imageCacheStore.isCached(newUrl)) {
      console.log(
        `[SharedPlaylistCard] Image URL changed for ${props.sharedPlaylist.playlist.playlist.name}: ${oldUrl} -> ${newUrl}`
      );
      imageCacheStore.getCachedImage(newUrl);
    }
  }
);

// Watch for external changes to expanded state
watch(
  () => props.expandedPlaylistId,
  (newVal) => {
    isExpanded.value = newVal === props.sharedPlaylist.id;
  }
);

const toggleMusics = () => {
  const newExpandedState = !isExpanded.value;

  if (newExpandedState) {
    // Expanding: notify parent
    emit("expand", props.sharedPlaylist.id);
  } else {
    // Collapsing: notify parent
    emit("expand", null);
  }
};
</script>
