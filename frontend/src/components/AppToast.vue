<template>
  <div class="toast-region" aria-live="polite" aria-atomic="false">
    <TransitionGroup name="toast-slide">
      <div
        v-for="item in toasts"
        :key="item.id"
        class="toast-item"
        :class="`toast-${item.type}`"
        :role="item.type === 'error' ? 'alert' : 'status'"
      >
        <span class="toast-badge" aria-hidden="true">
          <Icon :name="iconFor(item.type)" size="sm" />
        </span>
        <span class="toast-msg">{{ item.message }}</span>
        <button
          type="button"
          class="toast-close"
          aria-label="Tutup notifikasi"
          @click="remove(item.id)"
        >
          <Icon name="x" size="sm" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import { useToast, type ToastType } from "@/composables/useToast";
import Icon from "@/components/Icons.vue";

const { toasts, remove } = useToast();

function iconFor(type: ToastType): string {
  if (type === "success") return "check-circle";
  if (type === "error") return "x-circle";
  if (type === "warning") return "alert-circle";
  return "info";
}
</script>

<style scoped>
.toast-region {
  position: fixed;
  top: calc(16px + env(safe-area-inset-top));
  right: 16px;
  left: 16px;
  z-index: 120;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  pointer-events: none;
}

.toast-item {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 396px;
  padding: 6px 6px 6px 12px;
  border-radius: var(--radius-lg);
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  box-shadow: var(--shadow-md);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.toast-badge {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.toast-success {
  border-color: var(--status-ok-border);
}

.toast-success .toast-badge {
  background: var(--status-ok-bg);
  color: var(--status-ok-text);
}

.toast-error {
  border-color: var(--danger-border);
}

.toast-error .toast-badge {
  background: var(--status-err-bg);
  color: var(--status-err-text);
}

.toast-warning {
  border-color: var(--status-wait-border);
}

.toast-warning .toast-badge {
  background: var(--status-wait-bg);
  color: var(--status-wait-text);
}

.toast-info {
  border-color: var(--status-hrd-border);
}

.toast-info .toast-badge {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
}

.toast-msg {
  flex: 1;
  min-width: 0;
  line-height: 1.4;
  padding: 6px 0;
}

.toast-close {
  width: 44px;
  height: 44px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.toast-close:hover {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.toast-slide-enter-active,
.toast-slide-leave-active {
  transition: opacity var(--transition-base), transform var(--transition-base);
}

.toast-slide-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

.toast-slide-leave-to {
  opacity: 0;
  transform: translateX(16px);
}

@media (max-width: 600px) {
  .toast-region {
    align-items: center;
  }
}
</style>
