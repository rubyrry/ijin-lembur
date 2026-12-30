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
        <div class="toast-body">
          <span class="toast-msg">{{ item.message }}</span>
          <div v-if="item.actions?.length" class="toast-actions">
            <template v-for="(aksi, idx) in item.actions" :key="idx">
              <router-link
                v-if="aksi.to"
                :to="aksi.to"
                class="toast-link"
                @click="remove(item.id)"
              >
                <span>{{ aksi.label }}</span>
                <Icon name="external-link" size="sm" class="toast-link-arrow" />
              </router-link>
              <a
                v-else-if="aksi.href"
                :href="aksi.href"
                target="_blank"
                rel="noopener"
                class="toast-link"
                @click="remove(item.id)"
              >
                <span>{{ aksi.label }}</span>
                <Icon name="external-link" size="sm" class="toast-link-arrow" />
              </a>
            </template>
          </div>
        </div>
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
  top: calc(12px + env(safe-area-inset-top));
  right: 16px;
  left: 16px;
  z-index: 200;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

@media (min-width: 769px) {
  .toast-region {
    top: 74px;
    right: 24px;
    left: auto;
    align-items: flex-end;
  }

  .toast-item {
    max-width: 420px;
  }
}

.toast-item {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: 11px;
  width: 100%;
  max-width: 396px;
  padding: 11px 10px 11px 13px;
  border-radius: var(--radius-lg);
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-left-width: 4px;
  box-shadow:
    0 14px 32px -8px rgba(15, 23, 42, 0.18),
    0 4px 10px -2px rgba(15, 23, 42, 0.08);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.toast-badge {
  width: 28px;
  height: 28px;
  margin-top: 1px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.toast-success {
  background: #f0fdf4;
  border-color: #86efac;
  border-left-color: #16a34a;
  color: #14532d;
}

.toast-success .toast-badge {
  background: #dcfce7;
  color: #15803d;
}

.toast-error {
  background: #fef2f2;
  border-color: #fca5a5;
  border-left-color: #dc2626;
  color: #7f1d1d;
}

.toast-error .toast-badge {
  background: #fee2e2;
  color: #b91c1c;
}

.toast-warning {
  background: #fffbeb;
  border-color: #fcd34d;
  border-left-color: #d97706;
  color: #78350f;
}

.toast-warning .toast-badge {
  background: #fef3c7;
  color: #b45309;
}

.toast-info {
  background: #eff6ff;
  border-color: #93c5fd;
  border-left-color: #2563eb;
  color: #1e3a8a;
}

.toast-info .toast-badge {
  background: #dbeafe;
  color: #1d4ed8;
}

.toast-body {
  flex: 1;
  min-width: 0;
  padding: 2px 0;
}

.toast-msg {
  display: block;
  line-height: 1.45;
}

.toast-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  margin-top: 6px;
  font-size: 12.5px;
}

.toast-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--brand);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.toast-link-arrow {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  transition: transform var(--transition-fast);
}

.toast-link:hover .toast-link-arrow {
  transform: translate(1.5px, -1.5px);
}

.toast-close {
  width: 30px;
  height: 30px;
  margin-top: -1px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.toast-close:hover {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.toast-slide-enter-active {
  transition: opacity 220ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.toast-slide-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.toast-slide-enter-from {
  opacity: 0;
  transform: translateY(-14px) scale(0.96);
}

.toast-slide-leave-to {
  opacity: 0;
  transform: translateX(18px) scale(0.97);
}

@media (max-width: 600px) {
  .toast-region {
    align-items: center;
  }
}
</style>

<style>
:root[data-theme="dark"] .toast-item {
  box-shadow:
    0 16px 36px -8px rgba(0, 0, 0, 0.65),
    0 4px 12px -2px rgba(0, 0, 0, 0.4);
}
:root[data-theme="dark"] .toast-item.toast-success {
  background: #102a1d;
  border-color: rgba(34, 197, 94, 0.45);
  border-left-color: #22c55e;
  color: #dcfce7;
}
:root[data-theme="dark"] .toast-item.toast-success .toast-badge {
  background: rgba(34, 197, 94, 0.22);
  color: #86efac;
}
:root[data-theme="dark"] .toast-item.toast-error {
  background: #2f1419;
  border-color: rgba(248, 113, 113, 0.45);
  border-left-color: #f87171;
  color: #fee2e2;
}
:root[data-theme="dark"] .toast-item.toast-error .toast-badge {
  background: rgba(239, 68, 68, 0.22);
  color: #fca5a5;
}
:root[data-theme="dark"] .toast-item.toast-warning {
  background: #2e220d;
  border-color: rgba(245, 158, 11, 0.5);
  border-left-color: #f59e0b;
  color: #fef3c7;
}
:root[data-theme="dark"] .toast-item.toast-warning .toast-badge {
  background: rgba(245, 158, 11, 0.22);
  color: #fcd34d;
}
:root[data-theme="dark"] .toast-item.toast-info {
  background: #132540;
  border-color: rgba(96, 165, 250, 0.5);
  border-left-color: #60a5fa;
  color: #dbeafe;
}
:root[data-theme="dark"] .toast-item.toast-info .toast-badge {
  background: rgba(59, 130, 246, 0.24);
  color: #93c5fd;
}
</style>
