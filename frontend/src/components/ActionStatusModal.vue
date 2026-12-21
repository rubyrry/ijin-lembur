<template>
  <Teleport to="body">
    <Transition name="asm-fade">
      <div
        v-if="state.open"
        class="asm-backdrop"
        role="status"
        aria-live="polite"
        @click.self="tutup"
      >
        <div class="asm-card" :class="`asm-${state.variant}`">
          <div class="asm-icon-wrap" aria-hidden="true">
            <svg
              v-if="state.variant === 'danger'"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <svg
              v-else
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>

          <h3 class="asm-title">{{ state.judul }}</h3>
          <p v-if="state.tiket" class="asm-tiket tabular-nums">{{ state.tiket }}</p>
          <p v-if="state.pesan" class="asm-desc">{{ state.pesan }}</p>

          <template v-if="state.waUrl">
            <p class="asm-timer">
              Mengarahkan ke WhatsApp dalam <strong class="tabular-nums">{{ state.sisaDetik }}</strong> detik...
            </p>
            <div class="asm-actions">
              <button type="button" class="asm-btn asm-btn-wa" @click="bukaWaSekarang">
                Buka WhatsApp Sekarang
              </button>
              <button type="button" class="asm-btn asm-btn-ghost" @click="tutup">
                Nanti Saja
              </button>
            </div>
          </template>
          <template v-else>
            <p v-if="state.sisaDetik > 0" class="asm-timer">
              Menutup otomatis dalam <strong class="tabular-nums">{{ state.sisaDetik }}</strong> detik...
            </p>
            <div class="asm-actions">
              <button type="button" class="asm-btn asm-btn-ok" @click="tutup">OK</button>
            </div>
          </template>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { useActionModal } from "@/composables/useActionModal";

const { state, tutup, bukaWaSekarang } = useActionModal();
</script>

<style scoped>
.asm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 320;
  background: rgba(15, 23, 42, 0.36);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.asm-card {
  width: 100%;
  max-width: 340px;
  padding: 20px 18px 16px;
  border-radius: 16px;
  background: var(--bg-surface);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
  box-shadow: 0 20px 44px -12px rgba(15, 23, 42, 0.32);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.asm-icon-wrap {
  width: 48px;
  height: 48px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
}

.asm-success .asm-icon-wrap {
  background: #dcfce7;
  color: #15803d;
}

.asm-danger .asm-icon-wrap {
  background: #fee2e2;
  color: #b91c1c;
}

.asm-info .asm-icon-wrap {
  background: var(--brand-soft);
  color: var(--brand-primary);
}

.asm-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 800;
  line-height: 1.3;
}

.asm-tiket {
  margin: 0;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 700;
}

.asm-desc {
  margin: 2px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-secondary);
}

.asm-timer {
  margin: 6px 0 2px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.asm-timer strong {
  color: var(--brand-primary);
}

.asm-actions {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.asm-btn {
  width: 100%;
  height: 38px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  border: 1px solid transparent;
  transition: opacity 0.15s ease, transform 0.12s ease;
}

.asm-btn:active {
  transform: scale(0.98);
}

.asm-btn-wa {
  background: #16a34a;
  color: #ffffff;
}

.asm-btn-wa:hover {
  opacity: 0.92;
}

.asm-btn-ok {
  background: var(--brand-primary);
  color: #ffffff;
}

.asm-btn-ghost {
  background: transparent;
  border-color: var(--border-default);
  color: var(--text-secondary);
}

.asm-btn-ghost:hover {
  background: var(--bg-subtle);
}

.asm-fade-enter-active,
.asm-fade-leave-active {
  transition: opacity 180ms ease;
}

.asm-fade-enter-from,
.asm-fade-leave-to {
  opacity: 0;
}

.asm-fade-enter-active .asm-card,
.asm-fade-leave-active .asm-card {
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.asm-fade-enter-from .asm-card,
.asm-fade-leave-to .asm-card {
  transform: scale(0.94);
}
</style>
