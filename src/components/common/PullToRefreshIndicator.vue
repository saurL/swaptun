<template>
  <div
    v-if="!props.hideOnRefresh || !props.isRefreshing"
    class="absolute left-0 right-0 flex items-center justify-center transition-all duration-300 pointer-events-none z-50"
    :style="{
      top: 'var(--safe-area-inset-top, 0px)',
      height: `${props.pullDistance}px`,
      opacity: props.pullDistance > 0 ? 1 : 0,
    }"
  >
    <!-- Circular Progress Indicator -->
    <div class="relative w-10 h-10">
      <!-- Background Circle -->
      <svg class="w-10 h-10 transform -rotate-90" viewBox="0 0 40 40">
        <circle
          cx="20"
          cy="20"
          r="16"
          stroke="currentColor"
          stroke-width="3"
          fill="none"
          class="text-secondary"
        />
        <!-- Progress Circle -->
        <circle
          cx="20"
          cy="20"
          r="16"
          stroke="currentColor"
          stroke-width="3"
          fill="none"
          class="text-primary transition-all duration-200"
          :stroke-dasharray="100.53"
          :stroke-dashoffset="100.53 - (Math.min(props.pullDistance / props.threshold, 1) * 100.53)"
          stroke-linecap="round"
        />
      </svg>

      <!-- Arrow Icon in Center -->
      <div class="absolute inset-0 flex items-center justify-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="w-5 h-5 text-primary transition-transform duration-200"
          :class="{
            'rotate-180': props.pullDistance >= props.threshold,
          }"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2.5"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M19 14l-7 7m0 0l-7-7m7 7V3"
          />
        </svg>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  pullDistance: number;
  isRefreshing: boolean;
  threshold?: number;
  hideOnRefresh?: boolean; // Hide indicator immediately when refresh starts
}

const props = withDefaults(defineProps<Props>(), {
  threshold: 80,
  hideOnRefresh: false,
});
</script>
