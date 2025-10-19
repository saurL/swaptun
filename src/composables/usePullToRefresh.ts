import { ref, onMounted, onUnmounted } from 'vue';

export interface PullToRefreshOptions {
  threshold?: number; // Distance to pull before triggering refresh (in pixels)
  onRefresh: () => Promise<void>;
  resistance?: number; // Pull resistance factor (0-1, lower = more resistance)
}

export function usePullToRefresh(options: PullToRefreshOptions) {
  const {
    threshold = 80,
    onRefresh,
    resistance = 0.5,
  } = options;

  const containerRef = ref<HTMLElement | null>(null);
  const isRefreshing = ref(false);
  const isPulling = ref(false);
  const pullDistance = ref(0);

  let startY = 0;
  let currentY = 0;
  let scrollContainer: HTMLElement | null = null;

  const getScrollTop = () => {
    if (!scrollContainer) return 0;
    return scrollContainer.scrollTop || 0;
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (isRefreshing.value) return;

    const scrollTop = getScrollTop();

    // Only enable pull-to-refresh when at the top of the scroll
    if (scrollTop === 0) {
      startY = e.touches[0].clientY;
      isPulling.value = true;
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (!isPulling.value || isRefreshing.value) return;

    currentY = e.touches[0].clientY;
    const diff = currentY - startY;
    const scrollTop = getScrollTop();

    // Only pull down (positive diff) and when at top
    if (diff > 0 && scrollTop === 0) {
      // Prevent default scroll behavior while pulling
      e.preventDefault();

      // Apply resistance to the pull
      pullDistance.value = Math.min(diff * resistance, threshold * 1.5);
    } else {
      isPulling.value = false;
      pullDistance.value = 0;
    }
  };

  const handleTouchEnd = async () => {
    if (!isPulling.value || isRefreshing.value) return;

    isPulling.value = false;

    // Trigger refresh if pulled beyond threshold
    if (pullDistance.value >= threshold) {
      isRefreshing.value = true;
      pullDistance.value = threshold; // Lock at threshold during refresh

      try {
        await onRefresh();
      } catch (error) {
        console.error('Refresh failed:', error);
      } finally {
        // Animate back to 0
        setTimeout(() => {
          isRefreshing.value = false;
          pullDistance.value = 0;
        }, 300);
      }
    } else {
      // Reset if not pulled enough
      pullDistance.value = 0;
    }
  };

  onMounted(() => {
    const container = containerRef.value;
    if (!container) return;

    // Find the scrollable parent (main element with overflow-y-auto)
    let parent = container.parentElement;
    while (parent) {
      const style = getComputedStyle(parent);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        scrollContainer = parent;
        break;
      }
      parent = parent.parentElement;
      if (parent === document.body) {
        scrollContainer = document.documentElement;
        break;
      }
    }

    const target = scrollContainer || container;

    target.addEventListener('touchstart', handleTouchStart, { passive: true });
    target.addEventListener('touchmove', handleTouchMove, { passive: false });
    target.addEventListener('touchend', handleTouchEnd, { passive: true });
  });

  onUnmounted(() => {
    if (!scrollContainer) return;

    scrollContainer.removeEventListener('touchstart', handleTouchStart);
    scrollContainer.removeEventListener('touchmove', handleTouchMove);
    scrollContainer.removeEventListener('touchend', handleTouchEnd);
  });

  return {
    containerRef,
    isRefreshing,
    isPulling,
    pullDistance,
  };
}
