<template>
  <div
    ref="rootEl"
    class="app-select"
    :class="{ 'is-open': terbuka, 'is-compact': compact, 'is-disabled': disabled }"
  >
    <button
      ref="triggerEl"
      type="button"
      class="as-trigger"
      role="combobox"
      :aria-expanded="terbuka"
      aria-haspopup="listbox"
      :aria-controls="listboxId"
      :aria-label="ariaLabel"
      :disabled="disabled"
      @click="toggle"
      @keydown="onKeydown"
    >
      <span class="as-value" :class="{ 'is-placeholder': !opsiTerpilih }">
        {{ opsiTerpilih ? opsiTerpilih.label : placeholder || "Pilih..." }}
      </span>
      <svg v-if="!disabled" class="as-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M5.5 7.75L10 12.25L14.5 7.75"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <Transition name="dropdown-pop">
      <div
        v-if="terbuka"
        :id="listboxId"
        ref="menuEl"
        class="as-menu"
        :class="{ 'is-up': bukaKeAtas }"
        role="listbox"
      >
        <button
          v-for="(opt, idx) in options"
          :key="String(opt.value)"
          type="button"
          class="as-option"
          role="option"
          :disabled="opt.disabled"
          :aria-selected="sama(opt.value, modelValue)"
          :class="{
            'is-selected': sama(opt.value, modelValue),
            'is-focused': idx === fokusIdx,
          }"
          @mouseenter="fokusIdx = idx"
          @click="pilih(opt)"
        >
          <span class="as-opt-copy">
            <span class="as-opt-label">{{ opt.label }}</span>
            <span v-if="opt.sub" class="as-opt-sub">{{ opt.sub }}</span>
          </span>
          <svg
            v-if="sama(opt.value, modelValue)"
            class="as-check"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4.5 10.5L8.2 14.2L15.5 6.8"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <div v-if="options.length === 0" class="as-empty">Tidak ada pilihan</div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";

export interface SelectOption {
  value: string | number;
  label: string;
  sub?: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number;
    options: SelectOption[];
    placeholder?: string;
    disabled?: boolean;
    compact?: boolean;
    ariaLabel?: string;
  }>(),
  {
    placeholder: "Pilih...",
    disabled: false,
    compact: false,
    ariaLabel: undefined,
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: any): void;
  (e: "change", value: any): void;
}>();

const listboxId = `as-${Math.random().toString(36).slice(2, 9)}`;
const rootEl = ref<HTMLElement | null>(null);
const triggerEl = ref<HTMLButtonElement | null>(null);
const menuEl = ref<HTMLElement | null>(null);

const terbuka = ref(false);
const bukaKeAtas = ref(false);
const fokusIdx = ref(-1);

function sama(a: string | number, b: string | number) {
  return String(a) === String(b);
}

const opsiTerpilih = computed(() =>
  props.options.find((o) => sama(o.value, props.modelValue) && !o.disabled) || null
);

function hitungArah() {
  const rect = triggerEl.value?.getBoundingClientRect();
  if (!rect) return;
  const ruangBawah = window.innerHeight - rect.bottom;
  bukaKeAtas.value = ruangBawah < 240 && rect.top > ruangBawah;
}

async function buka() {
  if (props.disabled) return;
  hitungArah();
  terbuka.value = true;
  const idx = props.options.findIndex((o) => sama(o.value, props.modelValue) && !o.disabled);
  fokusIdx.value = idx >= 0 ? idx : props.options.findIndex((o) => !o.disabled);
  await nextTick();
  const aktif = menuEl.value?.querySelector(".is-selected") as HTMLElement | null;
  aktif?.scrollIntoView({ block: "nearest" });
}

function tutup() {
  terbuka.value = false;
  fokusIdx.value = -1;
}

function toggle() {
  if (terbuka.value) tutup();
  else void buka();
}

function pilih(opt: SelectOption) {
  if (opt.disabled) return;
  const berubah = !sama(opt.value, props.modelValue);
  emit("update:modelValue", opt.value);
  if (berubah) emit("change", opt.value);
  tutup();
  triggerEl.value?.focus();
}

function geserFokus(arah: 1 | -1) {
  const n = props.options.length;
  if (!n) return;
  let i = fokusIdx.value;
  for (let step = 0; step < n; step++) {
    i = (i + arah + n) % n;
    if (!props.options[i]?.disabled) {
      fokusIdx.value = i;
      break;
    }
  }
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (!terbuka.value) void buka();
    else geserFokus(1);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    if (!terbuka.value) void buka();
    else geserFokus(-1);
  } else if (e.key === "Enter" || e.key === " ") {
    if (terbuka.value && fokusIdx.value >= 0) {
      e.preventDefault();
      const opt = props.options[fokusIdx.value];
      if (opt) pilih(opt);
    } else if (e.key === " ") {
      e.preventDefault();
      void buka();
    }
  } else if (e.key === "Escape" && terbuka.value) {
    e.preventDefault();
    tutup();
  } else if (e.key === "Tab" && terbuka.value) {
    tutup();
  }
}

function onClickLuar(e: MouseEvent) {
  if (!terbuka.value) return;
  if (rootEl.value && !rootEl.value.contains(e.target as Node)) {
    tutup();
  }
}

onMounted(() => document.addEventListener("mousedown", onClickLuar));
onUnmounted(() => document.removeEventListener("mousedown", onClickLuar));
</script>

<style scoped>
.app-select {
  position: relative;
  width: 100%;
}

.app-select.is-compact {
  width: auto;
  min-width: 172px;
}

.as-trigger {
  width: 100%;
  min-height: 44px;
  padding: 9px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1.5px solid var(--border-default);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast),
    background-color var(--transition-fast);
}

.app-select.is-compact .as-trigger {
  min-height: 40px;
  padding: 7px 11px;
  font-size: 13.5px;
  font-weight: 600;
}

.as-trigger:hover:not(:disabled) {
  border-color: var(--border-strong);
  background: var(--bg-hover);
}

.app-select.is-open .as-trigger,
.as-trigger:focus-visible {
  outline: none;
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.14);
  background: var(--bg-surface);
}

.as-trigger:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  background: var(--bg-subtle);
}

.as-value {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.as-value.is-placeholder {
  color: var(--text-placeholder);
  font-weight: 400;
}

.as-chevron {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--text-muted);
  transition: transform 200ms var(--ease-spring), color var(--transition-fast);
}

.app-select.is-open .as-chevron {
  transform: rotate(180deg);
  color: var(--brand-primary);
}

.as-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  min-width: 100%;
  max-height: 260px;
  overflow-y: auto;
  z-index: 60;
  padding: 5px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 11px;
  box-shadow: 0 12px 28px rgba(14, 37, 61, 0.14), 0 2px 6px rgba(14, 37, 61, 0.06);
  transform-origin: top center;
}

.as-menu.is-up {
  top: auto;
  bottom: calc(100% + 6px);
  transform-origin: bottom center;
}

.as-option {
  width: 100%;
  min-height: 38px;
  padding: 8px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.as-option:hover:not(:disabled),
.as-option.is-focused:not(:disabled) {
  background: var(--bg-hover);
}

.as-option.is-selected {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-weight: 700;
}

.as-option:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.as-opt-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.as-opt-label {
  line-height: 1.3;
}

.as-opt-sub {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-muted);
  margin-top: 1px;
}

.as-check {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--brand-primary);
}

.as-empty {
  padding: 12px;
  font-size: 13px;
  color: var(--text-muted);
  text-align: center;
}

.dropdown-pop-enter-active,
.dropdown-pop-leave-active {
  transition: opacity 150ms ease, transform 180ms var(--ease-spring);
}

.dropdown-pop-enter-from,
.dropdown-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

.as-menu.is-up.dropdown-pop-enter-from,
.as-menu.is-up.dropdown-pop-leave-to {
  transform: translateY(4px) scale(0.98);
}
</style>
