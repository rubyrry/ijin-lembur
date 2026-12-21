<template>
  <svg
    class="icon"
    :class="[sizeClass, { 'icon-spinner': name === 'spinner' }]"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linecap="square"
    stroke-linejoin="miter"
    aria-hidden="true"
    focusable="false"
  >
    <template v-if="name === 'home'">
      <path d="M3 10.5L12 3.5L21 10.5V20.5H15V14H9V20.5H3V10.5Z" fill="currentColor" fill-opacity="0.1" />
    </template>

    <template v-else-if="name === 'bell'">
      <path d="M18 9A6 6 0 0 0 6 9C6 15.5 3.5 17.5 3.5 17.5H20.5C20.5 17.5 18 15.5 18 9Z" fill="currentColor" fill-opacity="0.1" />
      <path d="M10 20.5C10.5 21.4 11.2 21.8 12 21.8C12.8 21.8 13.5 21.4 14 20.5" />
    </template>

    <template v-else-if="name === 'file'">
      <path d="M5 3H14.5L19 7.5V21H5V3Z" fill="currentColor" fill-opacity="0.1" />
      <path d="M14 3V8H19" />
      <line x1="8.5" y1="12.5" x2="15.5" y2="12.5" />
      <line x1="8.5" y1="16.5" x2="13.5" y2="16.5" />
    </template>

    <template v-else-if="name === 'clock'">
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fill-opacity="0.08" />
      <polyline points="12 7 12 12.25 15.75 14.5" />
    </template>

    <template v-else-if="name === 'user'">
      <circle cx="12" cy="8" r="3.75" fill="currentColor" fill-opacity="0.12" />
      <path d="M4.5 20.5C4.5 16.8 7.6 14.5 12 14.5C16.4 14.5 19.5 16.8 19.5 20.5" />
    </template>

    <template v-else-if="name === 'users'">
      <circle cx="9" cy="8" r="3.25" fill="currentColor" fill-opacity="0.12" />
      <path d="M2.5 20C2.5 16.8 5.2 14.75 9 14.75C12.8 14.75 15.5 16.8 15.5 20" />
      <circle cx="16.5" cy="9" r="2.5" />
      <path d="M16.5 14.75C19.2 14.9 21.5 16.5 21.5 19.5" />
    </template>

    <template v-else-if="name === 'logout'">
      <path d="M10 20.5H4.5V3.5H10" />
      <polyline points="15.5 16.5 20 12 15.5 7.5" />
      <line x1="19.5" y1="12" x2="9.5" y2="12" />
    </template>

    <template v-else-if="name === 'check'">
      <polyline points="4.5 12.5 9.5 17.5 19.5 6.5" />
    </template>

    <template v-else-if="name === 'receipt'">
      <path d="M5 3H19V21L16 19.2L12 21L8 19.2L5 21V3Z" fill="currentColor" fill-opacity="0.1" />
      <line x1="8.5" y1="8.5" x2="15.5" y2="8.5" />
      <line x1="8.5" y1="12.5" x2="15.5" y2="12.5" />
    </template>

    <template v-else-if="name === 'folder'">
      <path d="M3 5.5H9.5L11.5 8H21V19.5H3V5.5Z" fill="currentColor" fill-opacity="0.1" />
    </template>

    <template v-else-if="name === 'plus'">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </template>

    <template v-else-if="name === 'chevron-right'">
      <polyline points="9 6 15 12 9 18" />
    </template>

    <template v-else-if="name === 'chevron-left'">
      <polyline points="15 6 9 12 15 18" />
    </template>

    <template v-else-if="name === 'arrow-right'">
      <line x1="5" y1="12" x2="18.5" y2="12" />
      <polyline points="13 6.5 19 12 13 17.5" />
    </template>

    <template v-else-if="name === 'external-link'">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </template>

    <template v-else-if="name === 'history'">
      <path d="M3.5 12A8.5 8.5 0 1 0 6 5.8" />
      <polyline points="3.5 4.5 3.5 8.5 7.5 8.5" />
      <polyline points="12 7.5 12 12 15 14" />
    </template>

    <template v-else-if="name === 'calendar'">
      <rect x="3.5" y="5" width="17" height="15.5" fill="currentColor" fill-opacity="0.08" />
      <line x1="3.5" y1="10" x2="20.5" y2="10" />
      <line x1="8" y1="3" x2="8" y2="6.5" />
      <line x1="16" y1="3" x2="16" y2="6.5" />
    </template>

    <template v-else-if="name === 'lock'">
      <rect x="4.5" y="11" width="15" height="9.5" fill="currentColor" fill-opacity="0.1" />
      <path d="M8 11V7.5A4 4 0 0 1 16 7.5V11" />
    </template>

    <template v-else-if="name === 'eye'">
      <path d="M2 12C4.5 7.5 8 5.5 12 5.5C16 5.5 19.5 7.5 22 12C19.5 16.5 16 18.5 12 18.5C8 18.5 4.5 16.5 2 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </template>

    <template v-else-if="name === 'eye-off'">
      <path d="M3 3L21 21" />
      <path d="M10.4 5.7A9.5 9.5 0 0 1 12 5.5C16 5.5 19.5 7.5 22 12C21.1 13.7 19.9 15.1 18.5 16.2" />
      <path d="M14.3 18.1A9.8 9.8 0 0 1 12 18.5C8 18.5 4.5 16.5 2 12C3.2 9.8 4.8 8.1 6.7 7" />
    </template>

    <template v-else-if="name === 'alert-circle' || name === 'error'">
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fill-opacity="0.1" />
      <line x1="12" y1="7.5" x2="12" y2="13" />
      <circle cx="12" cy="16.25" r="0.75" fill="currentColor" />
    </template>

    <template v-else-if="name === 'spinner'">
      <circle cx="12" cy="12" r="9" stroke-opacity="0.25" stroke-width="2.4" />
      <path d="M12 3A9 9 0 0 1 21 12" stroke-width="2.4" stroke-linecap="round" />
    </template>

    <template v-else-if="name === 'menu'">
      <line x1="3.5" y1="6.5" x2="20.5" y2="6.5" />
      <line x1="3.5" y1="12" x2="20.5" y2="12" />
      <line x1="3.5" y1="17.5" x2="20.5" y2="17.5" />
    </template>

    <template v-else-if="name === 'x'">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </template>

    <template v-else-if="name === 'check-circle'">
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fill-opacity="0.12" />
      <polyline points="8.25 12.25 10.75 14.75 16 9.25" />
    </template>

    <template v-else-if="name === 'x-circle'">
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fill-opacity="0.12" />
      <line x1="9" y1="9" x2="15" y2="15" />
      <line x1="15" y1="9" x2="9" y2="15" />
    </template>

    <template v-else-if="name === 'ban'">
      <circle cx="12" cy="12" r="9.25" />
      <line x1="5.5" y1="5.5" x2="18.5" y2="18.5" />
    </template>

    <template v-else-if="name === 'info'">
      <circle cx="12" cy="12" r="9.25" fill="currentColor" fill-opacity="0.1" />
      <line x1="12" y1="11" x2="12" y2="16.25" />
      <circle cx="12" cy="7.75" r="0.75" fill="currentColor" />
    </template>

    <template v-else-if="name === 'shield-check'">
      <path d="M12 2.75L19.5 5.75V11.75C19.5 16.5 16.2 19.75 12 21.25C7.8 19.75 4.5 16.5 4.5 11.75V5.75L12 2.75Z" fill="currentColor" fill-opacity="0.12" />
      <polyline points="8.75 12 11 14.25 15.5 9.5" />
    </template>

    <template v-else-if="name === 'refresh'">
      <path d="M20 11A8 8 0 1 0 17.8 17.5" />
      <polyline points="20 5 20 11 14 11" />
    </template>

    <template v-else-if="name === 'inbox'">
      <path d="M3.5 13L5.5 5H18.5L20.5 13V19.5H3.5V13Z" fill="currentColor" fill-opacity="0.08" />
      <path d="M3.5 13H8.5L10 15.5H14L15.5 13H20.5" />
    </template>

    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="7" />
      <line x1="16.2" y1="16.2" x2="20.5" y2="20.5" />
    </template>

    <template v-else-if="name === 'building'">
      <rect x="4" y="3.5" width="16" height="17" fill="currentColor" fill-opacity="0.08" />
      <line x1="8.5" y1="8" x2="10.5" y2="8" />
      <line x1="13.5" y1="8" x2="15.5" y2="8" />
      <line x1="8.5" y1="12" x2="10.5" y2="12" />
      <line x1="13.5" y1="12" x2="15.5" y2="12" />
      <path d="M10 20.5V16H14V20.5" />
    </template>

    <template v-else-if="name === 'camera'">
      <path d="M4 8H7.5L9.2 5.5H14.8L16.5 8H20V19H4V8Z" fill="currentColor" fill-opacity="0.1" />
      <circle cx="12" cy="13.25" r="3.25" />
    </template>

    <template v-else-if="name === 'whatsapp'">
      <path
        fill="currentColor"
        stroke="none"
        d="M20.52 3.48A11.82 11.82 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.07 21.82h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.71.97.99-3.62-.24-.37a9.87 9.87 0 0 1-1.52-5.27c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.91 9.88zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"
      />
    </template>

    <template v-else>
      <circle cx="12" cy="12" r="9" />
    </template>
  </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  name?: string;
  size?: "sm" | "md" | "lg";
}>();

const sizeClass = computed(() => {
  if (props.size === "sm") return "icon-sm";
  if (props.size === "lg") return "icon-lg";
  return "icon-md";
});
</script>

<style scoped>
.icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
}

.icon-sm {
  width: 16px;
  height: 16px;
}

.icon-md {
  width: 20px;
  height: 20px;
}

.icon-lg {
  width: 24px;
  height: 24px;
}

.icon-spinner {
  animation: icon-spin 0.8s linear infinite;
}

@keyframes icon-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .icon-spinner {
    animation: none;
    opacity: 0.75;
  }
}
</style>
