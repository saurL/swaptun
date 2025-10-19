<template>
  <div class="relative">
    <Card hoverable padding="md" variant="white">
      <div class="flex items-start justify-between gap-4">
        <!-- Playlist Image Skeleton -->
        <div class="flex-shrink-0">
          <div
            class="w-16 h-16 rounded-lg bg-secondary animate-pulse"
          ></div>
        </div>

        <div class="flex-1 min-w-0 space-y-2">
          <!-- Title Skeleton -->
          <div class="h-6 bg-secondary rounded animate-pulse w-3/4"></div>

          <!-- Shared by Skeleton -->
          <div class="h-4 bg-secondary rounded animate-pulse w-1/2"></div>

          <!-- Date Skeleton -->
          <div class="h-3 bg-secondary rounded animate-pulse w-1/3"></div>

          <!-- Track count Skeleton -->
          <div class="h-3 bg-secondary rounded animate-pulse w-1/4"></div>
        </div>

        <!-- Button Skeleton -->
        <div class="flex-shrink-0">
          <div
            class="w-9 h-9 rounded-full bg-secondary animate-pulse"
          ></div>
        </div>
      </div>
    </Card>
  </div>
</template>

<script setup lang="ts">
import Card from "@/components/common/Card.vue";
</script>
