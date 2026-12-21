<template>
  <div ref="wrapEl" class="fs-menu-root">
    <button
      type="button"
      class="fs-trigger"
      :class="triggerClass"
      :aria-expanded="open"
      aria-haspopup="menu"
      aria-label="Ukuran teks mobile"
      title="Ukuran teks"
      @click="open = !open"
    >
      <span class="fs-aa">Aa</span>
    </button>

    <Transition name="fs-pop">
      <div
        v-if="open"
        class="fs-pop"
        :class="{ 'is-top': placement === 'top' }"
        role="menu"
        aria-label="Pilih ukuran teks"
      >
        <div class="fs-pop-title">Ukuran Teks</div>
        <div class="fs-pop-opts">
          <button
            v-for="opt in options"
            :key="opt.value"
            type="button"
            role="menuitemradio"
            :aria-checked="fontSize === opt.value"
            class="fs-opt"
            :class="{ aktif: fontSize === opt.value }"
            @click="pilih(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { useFontSize, type FontSizeMode } from "@/composables/useFontSize";

defineProps<{
  triggerClass?: string;
  placement?: "bottom" | "top";
}>();

const { fontSize, setFontSize, options } = useFontSize();
const open = ref(false);
const wrapEl = ref<HTMLElement | null>(null);

function pilih(v: FontSizeMode) {
  setFontSize(v);
  open.value = false;
}

function onDocClick(e: MouseEvent) {
  if (!open.value) return;
  if (wrapEl.value && !wrapEl.value.contains(e.target as Node)) {
    open.value = false;
  }
}

function onDocKey(e: KeyboardEvent) {
  if (e.key === "Escape" && open.value) open.value = false;
}

onMounted(() => {
  document.addEventListener("mousedown", onDocClick);
  document.addEventListener("keydown", onDocKey);
});

onUnmounted(() => {
  document.removeEventListener("mousedown", onDocClick);
  document.removeEventListener("keydown", onDocKey);
});
</script>

<style scoped>
.fs-menu-root {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.fs-trigger {
  border: none;
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: inherit;
}

.fs-aa {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1;
}

.fs-pop {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 90;
  min-width: 186px;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  box-shadow: 0 12px 28px -6px rgba(15, 23, 42, 0.2), 0 2px 6px rgba(15, 23, 42, 0.06);
}

.fs-pop.is-top {
  top: auto;
  bottom: calc(100% + 10px);
  right: auto;
  left: 50%;
  transform: translateX(-50%);
}

.fs-pop-title {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted);
  text-align: center;
  margin-bottom: 6px;
}

.fs-pop-opts {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-default);
}

.fs-opt {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  font-family: inherit;
  padding: 5px 8px;
  border-radius: 7px;
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast);
}

.fs-opt:hover:not(.aktif) {
  color: var(--text-primary);
  background: rgba(148, 163, 184, 0.14);
}

.fs-opt.aktif {
  background: var(--brand-primary);
  color: #ffffff;
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(20, 76, 138, 0.28);
}

.fs-pop-enter-active,
.fs-pop-leave-active {
  transition: opacity 140ms ease, transform 140ms ease;
}

.fs-pop-enter-from,
.fs-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.fs-pop.is-top.fs-pop-enter-from,
.fs-pop.is-top.fs-pop-leave-to {
  transform: translate(-50%, 4px);
}
</style>
