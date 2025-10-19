import { defineStore } from 'pinia';
import { invoke } from '@tauri-apps/api/core';
import { info, error as logError } from '@tauri-apps/plugin-log';

interface ImageCacheState {
  // Map of image_url -> base64 data URL
  cachedImages: Record<string, string>;
  // Track loading state for each URL
  loadingImages: Record<string, boolean>;
  // Queue of pending downloads
  downloadQueue: string[];
  // Currently downloading count
  activeDownloads: number;
  // Track retry counts for failed downloads
  retryCount: Record<string, number>;
}

// Maximum concurrent downloads
const MAX_CONCURRENT_DOWNLOADS = 6;
// Maximum retry attempts
const MAX_RETRY_ATTEMPTS = 3;
// Retry delay in milliseconds
const RETRY_DELAY = 50;

export const useImageCacheStore = defineStore('imageCache', {
  state: (): ImageCacheState => ({
    cachedImages: {},
    loadingImages: {},
    downloadQueue: [],
    activeDownloads: 0,
    retryCount: {},
  }),

  actions: {
    /**
     * Get cached image or download it if not available
     * @param imageUrl - URL of the image to fetch
     * @returns Base64 data URL or null if not available
     */
    async getCachedImage(imageUrl: string | null): Promise<string | null> {
      if (!imageUrl) {
        console.log('[ImageCache] No image URL provided');
        return null;
      }

      console.log(`[ImageCache] Requesting image: ${imageUrl.substring(0, 60)}...`);

      // Check if already cached
      if (this.cachedImages[imageUrl]) {
        console.log(`[ImageCache] Image found in cache: ${imageUrl.substring(0, 60)}...`);
        return this.cachedImages[imageUrl];
      }

      // Check if already loading
      if (this.loadingImages[imageUrl] && this.downloadQueue.indexOf(imageUrl) === -1) {
        console.log(`[ImageCache] Image already loading, waiting: ${imageUrl.substring(0, 60)}...`);
        // Wait for loading to complete with a timeout
        return new Promise((resolve) => {
          let elapsed = 0;
          const timeout = 10000; // 10 seconds timeout

          const checkInterval = setInterval(() => {
            elapsed += 100;

            if (!this.loadingImages[imageUrl]) {
              clearInterval(checkInterval);
              console.log(`[ImageCache] Loading complete for: ${imageUrl.substring(0, 60)}...`);
              resolve(this.cachedImages[imageUrl] || null);
            } else if (elapsed >= timeout) {
              clearInterval(checkInterval);
              console.error(`[ImageCache] Timeout waiting for image: ${imageUrl.substring(0, 60)}...`);
              // Reset loading state to allow retry
              this.loadingImages[imageUrl] = false;
              resolve(null);
            }
          }, 100);
        });
      }

      // Check if we can download now or need to queue
      if (this.activeDownloads >= MAX_CONCURRENT_DOWNLOADS) {
        console.log(`[ImageCache] Max concurrent downloads reached, queuing: ${imageUrl.substring(0, 60)}...`);
        this.downloadQueue.push(imageUrl);
        this.loadingImages[imageUrl] = true;

        // Wait for the download to start
        return new Promise((resolve) => {
          const checkInterval = setInterval(() => {
            if (this.cachedImages[imageUrl]) {
              clearInterval(checkInterval);
              resolve(this.cachedImages[imageUrl]);
            } else if (!this.loadingImages[imageUrl]) {
              clearInterval(checkInterval);
              resolve(null);
            }
          }, 100);
        });
      }

      // Download and cache the image
      try {
        this.loadingImages[imageUrl] = true;
        this.activeDownloads++;

        const retryAttempt = this.retryCount[imageUrl] || 0;
        console.log(`[ImageCache] Downloading image (${this.activeDownloads}/${MAX_CONCURRENT_DOWNLOADS})${retryAttempt > 0 ? ` [retry ${retryAttempt}/${MAX_RETRY_ATTEMPTS}]` : ''}: ${imageUrl}`);

        const base64Image = await this.downloadImage(imageUrl);

        if (base64Image) {
          this.cachedImages[imageUrl] = base64Image;
          console.log(`[ImageCache] Image cached successfully: ${imageUrl.substring(0, 60)}...`);
          info(`Image cached successfully: ${imageUrl.substring(0, 50)}...`);

          // Reset retry count on success
          delete this.retryCount[imageUrl];

          // Reset loading state BEFORE returning to unblock waiting promises
          this.loadingImages[imageUrl] = false;
          this.activeDownloads--;

          // Process next item in queue
          this.processQueue();

          return base64Image;
        }

        // Download returned null - schedule retry if attempts remain
        await this.handleFailedDownload(imageUrl);

        return null;
      } catch (err) {
        console.error(`[ImageCache] Error caching image ${imageUrl}:`, err);
        logError(`Failed to cache image ${imageUrl}: ${err}`);

        // Schedule retry if attempts remain
        await this.handleFailedDownload(imageUrl);

        return null;
      }
    },

    /**
     * Handle failed download with retry logic
     */
    async handleFailedDownload(imageUrl: string) {
      const currentRetries = this.retryCount[imageUrl] || 0;

      if (currentRetries < MAX_RETRY_ATTEMPTS) {
        this.retryCount[imageUrl] = currentRetries + 1;
        console.log(`[ImageCache] Download failed, will retry in ${RETRY_DELAY}ms (attempt ${this.retryCount[imageUrl]}/${MAX_RETRY_ATTEMPTS}): ${imageUrl.substring(0, 60)}...`);

        // Don't reset loading state yet - will retry
        this.activeDownloads--;

        // Process next item in queue immediately
        this.processQueue();

        // Schedule retry after delay
        setTimeout(() => {
          console.log(`[ImageCache] Retrying download: ${imageUrl.substring(0, 60)}...`);
          // Re-trigger download
          this.getCachedImage(imageUrl).catch(err => {
            console.error(`[ImageCache] Retry failed:`, err);
          });
        }, RETRY_DELAY);
      } else {
        console.error(`[ImageCache] Max retry attempts reached for: ${imageUrl.substring(0, 60)}...`);

        // Reset states after max retries
        this.loadingImages[imageUrl] = false;
        this.activeDownloads--;
        delete this.retryCount[imageUrl];

        // Process next item in queue
        this.processQueue();
      }
    },

    /**
     * Process the next item in the download queue
     */
    async processQueue() {
      if (this.downloadQueue.length === 0 || this.activeDownloads >= MAX_CONCURRENT_DOWNLOADS) {
        return;
      }

      const nextUrl = this.downloadQueue.shift();
      if (nextUrl && !this.cachedImages[nextUrl]) {
        console.log(`[ImageCache] Processing queued download: ${nextUrl.substring(0, 60)}...`);
        // Trigger download by calling getCachedImage (will not queue again since we removed it from queue)
        this.getCachedImage(nextUrl).catch(err => {
          console.error(`[ImageCache] Error processing queued download:`, err);
        });
      }
    },

    /**
     * Download image from URL and convert to base64 data URL
     */
    async downloadImage(imageUrl: string): Promise<string | null> {
      try {
        console.log(`[ImageCache] Invoking download_image for: ${imageUrl}`);
        info(`Downloading image: ${imageUrl}`);

        // Use Tauri's HTTP plugin to download the image
        const startTime = Date.now();
        const response = await invoke<{ data: number[]; content_type: string }>('download_image', {
          url: imageUrl,
        });
        const elapsed = Date.now() - startTime;

        console.log(`[ImageCache] Received response in ${elapsed}ms - bytes: ${response.data.length}, type: ${response.content_type}`);

        // Check if we actually got data
        if (!response.data || response.data.length === 0) {
          console.error(`[ImageCache] Received empty data for: ${imageUrl}`);
          return null;
        }

        // Convert byte array to base64
        console.log(`[ImageCache] Converting ${response.data.length} bytes to base64...`);
        const base64 = btoa(
          String.fromCharCode.apply(null, response.data as any)
        );

        // Create data URL
        const dataUrl = `data:${response.content_type};base64,${base64}`;
        console.log(`[ImageCache] Created data URL (${base64.length} chars) for: ${imageUrl.substring(0, 60)}...`);
        return dataUrl;
      } catch (err) {
        console.error(`[ImageCache] Error downloading image ${imageUrl}:`, err);
        console.error(`[ImageCache] Error details:`, JSON.stringify(err));
        logError(`Error downloading image: ${err}`);
        return null;
      }
    },

    /**
     * Preload images for a list of playlists
     */
    async preloadPlaylistImages(playlists: Array<{ playlist: { image_url: string | null } }>) {
      const imageUrls = playlists
        .map(p => p.playlist.image_url)
        .filter((url): url is string => url !== null && !this.cachedImages[url]);

      info(`Preloading ${imageUrls.length} playlist images`);

      // Download all images in parallel
      await Promise.all(
        imageUrls.map(url => this.getCachedImage(url))
      );
    },

    /**
     * Clear loading cache states (for debugging)
     */
    clearLoadingCache() {
      this.loadingImages = {};
      this.downloadQueue = [];
      this.activeDownloads = 0;
      this.retryCount = {};
    },

    /**
     * Clear all cached images (for memory management)
     */
    clearCache() {
      this.cachedImages = {};
      this.loadingImages = {};
      this.downloadQueue = [];
      this.activeDownloads = 0;
      this.retryCount = {};
      info('Image cache cleared');
    },

    /**
     * Remove a specific image from cache
     */
    removeCachedImage(imageUrl: string) {
      delete this.cachedImages[imageUrl];
      info(`Removed cached image: ${imageUrl}`);
    },
  },

  getters: {
    /**
     * Get number of cached images
     */
    cacheSize: (state): number => Object.keys(state.cachedImages).length,

    /**
     * Check if an image is cached
     */
    isCached: (state) => (imageUrl: string | null): boolean => {
      if (!imageUrl) return false;
      return !!state.cachedImages[imageUrl];
    },

    /**
     * Get cached image data URL
     */
    getCachedImageSync: (state) => (imageUrl: string | null): string | null => {
      if (!imageUrl) return null;
      return state.cachedImages[imageUrl] || null;
    },

    /**
     * Check if an image is currently loading
     */
    isLoading: (state) => (imageUrl: string | null): boolean => {
      if (!imageUrl) return false;
      return !!state.loadingImages[imageUrl];
    },
  },

  tauri: {
    saveOnChange: true,
  },
});
