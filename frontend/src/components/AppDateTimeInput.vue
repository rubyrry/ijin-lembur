<template>
  <div
    v-if="type === 'time' && onlyHalfHour"
    ref="halfWrapEl"
    class="dt-half-root"
    :class="{ 'is-open': halfOpen, 'is-disabled': disabled }"
  >
    <button
      ref="halfTriggerEl"
      type="button"
      class="dt-half-trigger"
      :class="{ 'is-empty': !modelValue }"
      :disabled="disabled"
      :aria-expanded="halfOpen"
      aria-haspopup="dialog"
      @click="toggleHalf"
    >
      <span class="dt-half-val tabular-nums">{{ teksTampil }}</span>
      <svg
        class="dt-half-icon"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    </button>

    <Teleport to="body">
      <Transition name="dt-pop">
        <div
          v-if="halfOpen"
          ref="halfPopEl"
          class="dt-half-pop"
          :style="halfPopStyle"
          role="dialog"
          aria-label="Pilih jam lembur"
          tabindex="-1"
        >
          <div class="dt-half-pop-head">
            <span class="dt-half-pop-title">Pilih Waktu</span>
            <span class="dt-half-preview tabular-nums">{{ jamDraft }}:{{ menitDraft }}</span>
          </div>
          <div v-if="!modeKetik" class="dt-wheel-cols">
            <div class="dt-wheel-col">
              <span class="dt-wheel-lbl">Jam</span>
              <div class="dt-wheel-box">
                <div class="dt-wheel-band" aria-hidden="true" />
                <div
                  ref="jamWheelEl"
                  class="dt-wheel-list"
                  role="listbox"
                  aria-label="Pilih jam"
                  @scroll.passive="onJamScroll"
                >
                  <button
                    v-for="h in DAFTAR_JAM"
                    :key="h"
                    type="button"
                    role="option"
                    :aria-selected="jamDraft === h"
                    class="dt-wheel-item tabular-nums"
                    :class="{ aktif: jamDraft === h }"
                    @click="klikJam(h)"
                  >
                    {{ h }}
                  </button>
                </div>
              </div>
            </div>
            <span class="dt-wheel-colon" aria-hidden="true">:</span>
            <div class="dt-wheel-col">
              <span class="dt-wheel-lbl">Menit</span>
              <div class="dt-wheel-box">
                <div class="dt-wheel-band" aria-hidden="true" />
                <div
                  ref="menitWheelEl"
                  class="dt-wheel-list"
                  role="listbox"
                  aria-label="Pilih menit"
                  @scroll.passive="onMenitScroll"
                >
                  <button
                    v-for="m in DAFTAR_MENIT"
                    :key="m"
                    type="button"
                    role="option"
                    :aria-selected="menitDraft === m"
                    class="dt-wheel-item tabular-nums"
                    :class="{ aktif: menitDraft === m }"
                    @click="klikMenit(m)"
                  >
                    {{ m }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-else class="dt-type-cols">
            <div class="dt-wheel-col">
              <span class="dt-wheel-lbl">Jam (00–23)</span>
              <input
                ref="jamInputEl"
                v-model="jamKetik"
                type="text"
                inputmode="numeric"
                maxlength="2"
                class="dt-type-input tabular-nums"
                placeholder="17"
                aria-label="Ketik jam 00 sampai 23"
                @input="onJamKetik"
                @blur="normalisasiJamKetik"
                @keydown.enter.prevent="selesaiHalf"
              />
            </div>
            <span class="dt-wheel-colon" aria-hidden="true">:</span>
            <div class="dt-wheel-col">
              <span class="dt-wheel-lbl">Menit</span>
              <div class="dt-type-min" role="group" aria-label="Pilih menit">
                <button
                  v-for="m in DAFTAR_MENIT"
                  :key="m"
                  type="button"
                  class="dt-type-min-btn tabular-nums"
                  :class="{ aktif: menitDraft === m }"
                  @click="klikMenit(m)"
                >
                  {{ m }}
                </button>
              </div>
            </div>
          </div>

          <div class="dt-half-pop-foot">
            <div class="dt-half-foot-left">
              <button
                type="button"
                class="dt-half-mode-btn"
                :title="modeKetik ? 'Pilih dengan scroll' : 'Ketik jam'"
                :aria-label="modeKetik ? 'Pilih dengan scroll' : 'Ketik jam'"
                @click="toggleModeKetik"
              >
                <svg v-if="!modeKetik" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10" />
                </svg>
                <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
              </button>
              <button
                v-if="modelValue && !required"
                type="button"
                class="dt-half-clear"
                @click="hapusHalf"
              >
                Kosongkan
              </button>
            </div>
            <button type="button" class="dt-half-done" @click="selesaiHalf">Selesai</button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>

  <div
    v-else
    class="dt-wrap"
    :class="{ 'is-empty': !modelValue, 'is-disabled': disabled }"
    @click="bukaPicker"
  >
    <!-- Layer visual khusus mobile/touch agar placeholder dd/mm/yyyy & --:-- + ikon rapi tanpa panah native -->
    <span class="dt-mobile-face" aria-hidden="true">
      <span class="dt-mobile-text tabular-nums">{{ teksTampil }}</span>
      <svg
        v-if="type === 'date'"
        class="dt-mobile-icon"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      <svg
        v-else
        class="dt-mobile-icon"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    </span>

    <input
      ref="inputEl"
      :type="type"
      :value="modelValue"
      :required="required"
      :disabled="disabled"
      class="dt-native"
      @input="onInput"
      @change="onChange"
    />
  </div>
  <div v-if="teksHari" class="dt-day-caption">{{ teksHari }}</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { BULAN_PENUH, HARI_INDO } from "@/utils/periode";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    type: "date" | "time";
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    showDay?: boolean;
    onlyHalfHour?: boolean;
  }>(),
  { required: false, disabled: false, placeholder: "", showDay: false, onlyHalfHour: false }
);

const DAFTAR_JAM = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const DAFTAR_MENIT = ["00", "30"] as const;
const WHEEL_ITEM_H = 44;
const halfWrapEl = ref<HTMLElement | null>(null);
const halfTriggerEl = ref<HTMLButtonElement | null>(null);
const halfPopEl = ref<HTMLElement | null>(null);
const jamWheelEl = ref<HTMLElement | null>(null);
const menitWheelEl = ref<HTMLElement | null>(null);
const jamInputEl = ref<HTMLInputElement | null>(null);
const halfOpen = ref(false);
const modeKetik = ref(false);
const halfPopStyle = ref<Record<string, string>>({});
const jamDraft = ref("00");
const jamKetik = ref("00");
const menitDraft = ref<"00" | "30">("00");
let syncingWheel = false;

const bagianJam = computed(() => {
  const m = /^(\d{2}):(\d{2})/.exec(String(props.modelValue || "").trim());
  return m ? m[1] : "";
});

const bagianMenit = computed<"00" | "30">(() => {
  const m = /^(\d{2}):(\d{2})/.exec(String(props.modelValue || "").trim());
  if (!m) return "00";
  return m[2] === "30" ? "30" : "00";
});

function emitHalf(h: string, m: "00" | "30") {
  const hasil = `${h}:${m}`;
  if (hasil === props.modelValue) return;
  emit("update:modelValue", hasil);
  emit("change", hasil);
}

function scrollWheelTo(el: HTMLElement | null, idx: number, smooth: boolean) {
  if (!el) return;
  el.scrollTo({ top: Math.max(0, idx) * WHEEL_ITEM_H, behavior: smooth ? "smooth" : "auto" });
}

function onJamScroll() {
  if (syncingWheel || !jamWheelEl.value) return;
  const idx = Math.max(0, Math.min(DAFTAR_JAM.length - 1, Math.round(jamWheelEl.value.scrollTop / WHEEL_ITEM_H)));
  const h = DAFTAR_JAM[idx];
  if (h !== jamDraft.value) {
    jamDraft.value = h;
    emitHalf(h, menitDraft.value);
  }
}

function onMenitScroll() {
  if (syncingWheel || !menitWheelEl.value) return;
  const idx = Math.max(0, Math.min(DAFTAR_MENIT.length - 1, Math.round(menitWheelEl.value.scrollTop / WHEEL_ITEM_H)));
  const m = DAFTAR_MENIT[idx];
  if (m !== menitDraft.value) {
    menitDraft.value = m;
    emitHalf(jamDraft.value, m);
  }
}

function klikJam(h: string) {
  jamDraft.value = h;
  scrollWheelTo(jamWheelEl.value, DAFTAR_JAM.indexOf(h), true);
  emitHalf(h, menitDraft.value);
}

function klikMenit(m: "00" | "30") {
  menitDraft.value = m;
  scrollWheelTo(menitWheelEl.value, DAFTAR_MENIT.indexOf(m), true);
  emitHalf(jamDraft.value, m);
}

function onJamKetik() {
  const digits = jamKetik.value.replace(/\D/g, "").slice(0, 2);
  jamKetik.value = digits;
  if (!digits) return;
  const n = Math.min(23, Math.max(0, Number(digits)));
  const padded = String(n).padStart(2, "0");
  if (digits.length === 2 && n !== Number(digits)) jamKetik.value = padded;
  jamDraft.value = padded;
  emitHalf(padded, menitDraft.value);
}

function normalisasiJamKetik() {
  const digits = jamKetik.value.replace(/\D/g, "").slice(0, 2);
  const n = digits ? Math.min(23, Math.max(0, Number(digits))) : Number(jamDraft.value || 0);
  const padded = String(n).padStart(2, "0");
  jamKetik.value = padded;
  jamDraft.value = padded;
  emitHalf(padded, menitDraft.value);
}

async function toggleModeKetik() {
  modeKetik.value = !modeKetik.value;
  if (modeKetik.value) {
    jamKetik.value = jamDraft.value;
    await nextTick();
    jamInputEl.value?.focus();
    jamInputEl.value?.select();
  } else {
    normalisasiJamKetik();
    await nextTick();
    syncingWheel = true;
    scrollWheelTo(jamWheelEl.value, DAFTAR_JAM.indexOf(jamDraft.value), false);
    scrollWheelTo(menitWheelEl.value, DAFTAR_MENIT.indexOf(menitDraft.value), false);
    requestAnimationFrame(() => { syncingWheel = false; });
  }
}

function selesaiHalf() {
  if (modeKetik.value) normalisasiJamKetik();
  emitHalf(jamDraft.value, menitDraft.value);
  halfOpen.value = false;
}

function posisikanHalfPop() {
  if (typeof window === "undefined") return;
  if (window.innerWidth <= 520) {
    const vv = window.visualViewport;
    if (vv) {
      const kbOffset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
      halfPopStyle.value = { bottom: `${kbOffset + 16}px` };
    } else {
      halfPopStyle.value = {};
    }
    return;
  }
  const trigger = halfTriggerEl.value;
  if (!trigger) return;
  const rect = trigger.getBoundingClientRect();
  const popW = halfPopEl.value?.offsetWidth || 256;
  const popH = halfPopEl.value?.offsetHeight || 244;
  const pad = 12;
  const ruangBawah = window.innerHeight - rect.bottom - pad;
  const ruangAtas = rect.top - pad;

  let top: number;
  if (ruangBawah >= popH || ruangBawah >= ruangAtas) {
    top = Math.min(rect.bottom + 6, window.innerHeight - popH - pad);
  } else {
    top = Math.max(pad, rect.top - popH - 6);
  }
  const left = Math.max(pad, Math.min(rect.left, window.innerWidth - popW - pad));
  halfPopStyle.value = { top: `${Math.round(top)}px`, left: `${Math.round(left)}px` };
}

async function toggleHalf() {
  if (props.disabled) return;
  halfOpen.value = !halfOpen.value;
  if (halfOpen.value) {
    modeKetik.value = false;
    jamDraft.value = bagianJam.value || "17";
    jamKetik.value = jamDraft.value;
    menitDraft.value = bagianMenit.value;
    posisikanHalfPop();
    await nextTick();
    posisikanHalfPop();
    syncingWheel = true;
    scrollWheelTo(jamWheelEl.value, DAFTAR_JAM.indexOf(jamDraft.value), false);
    scrollWheelTo(menitWheelEl.value, DAFTAR_MENIT.indexOf(menitDraft.value), false);
    requestAnimationFrame(() => { syncingWheel = false; });
    halfPopEl.value?.focus({ preventScroll: true });
  }
}

function hapusHalf() {
  emit("update:modelValue", "");
  emit("change", "");
  halfOpen.value = false;
}

function onDocClick(e: MouseEvent) {
  if (!halfOpen.value) return;
  const target = e.target as Node;
  if (
    halfWrapEl.value &&
    !halfWrapEl.value.contains(target) &&
    (!halfPopEl.value || !halfPopEl.value.contains(target))
  ) {
    halfOpen.value = false;
  }
}

function onDocKey(e: KeyboardEvent) {
  if (e.key === "Escape" && halfOpen.value) {
    halfOpen.value = false;
    halfTriggerEl.value?.focus();
  }
}

function onViewportChange() {
  if (halfOpen.value) posisikanHalfPop();
}

onMounted(() => {
  document.addEventListener("mousedown", onDocClick);
  document.addEventListener("keydown", onDocKey);
  window.addEventListener("resize", onViewportChange);
  window.addEventListener("scroll", onViewportChange, true);
  window.visualViewport?.addEventListener("resize", onViewportChange);
  window.visualViewport?.addEventListener("scroll", onViewportChange);
});

let prevOverscrollY: string | null = null;
watch(halfOpen, (open) => {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  if (open) {
    if (prevOverscrollY === null) prevOverscrollY = html.style.overscrollBehaviorY;
    html.style.overscrollBehaviorY = "none";
  } else if (prevOverscrollY !== null) {
    html.style.overscrollBehaviorY = prevOverscrollY;
    prevOverscrollY = null;
  }
});

onUnmounted(() => {
  if (prevOverscrollY !== null && typeof document !== "undefined") {
    document.documentElement.style.overscrollBehaviorY = prevOverscrollY;
    prevOverscrollY = null;
  }
  document.removeEventListener("mousedown", onDocClick);
  document.removeEventListener("keydown", onDocKey);
  window.removeEventListener("resize", onViewportChange);
  window.removeEventListener("scroll", onViewportChange, true);
  window.visualViewport?.removeEventListener("resize", onViewportChange);
  window.visualViewport?.removeEventListener("scroll", onViewportChange);
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "change", value: string): void;
}>();

const inputEl = ref<HTMLInputElement | null>(null);

const teksTampil = computed(() => {
  const v = String(props.modelValue || "").trim();
  if (!v) {
    return props.placeholder || (props.type === "date" ? "dd/mm/yyyy" : "--:--");
  }
  if (props.type === "date") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  return v.slice(0, 5);
});

const teksHari = computed(() => {
  if (!props.showDay || props.type !== "date") return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(props.modelValue || "").trim());
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const hari = HARI_INDO[d.getDay()];
  const bulan = BULAN_PENUH[Number(m[2]) - 1];
  return hari && bulan ? `${hari}, ${Number(m[3])} ${bulan} ${m[1]}` : "";
});

function bukaPicker() {
  if (props.disabled) return;
  const el = inputEl.value as (HTMLInputElement & { showPicker?: () => void }) | null;
  if (!el) return;
  // Di mode layar sempit / desktop emulator, klik di mana saja langsung buka picker.
  if (window.matchMedia("(max-width: 768px), (hover: none), (pointer: coarse)").matches) {
    try {
      el.showPicker?.();
    } catch {
      /* Safari iOS membuka picker langsung dari tap native */
    }
  }
}

function onInput(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  emit("update:modelValue", val);
}

function onChange(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  emit("update:modelValue", val);
  emit("change", val);
}
</script>

<style scoped>
.dt-wrap {
  position: relative;
  width: 100%;
  min-width: 0;
}

.dt-half-root {
  position: relative;
  width: 100%;
  min-width: 0;
}

.dt-half-trigger {
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: 1.5px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.dt-half-trigger.is-empty {
  color: var(--text-placeholder);
}

.dt-half-root.is-open .dt-half-trigger,
.dt-half-trigger:focus-visible {
  outline: none;
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.24);
}

.dt-half-trigger:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.dt-half-icon {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.dt-half-pop {
  position: fixed;
  z-index: 1200;
  width: 256px;
  max-width: calc(100vw - 24px);
  padding: 10px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  box-shadow: 0 14px 32px rgba(15, 23, 42, 0.2);
  outline: none;
  overscroll-behavior: contain;
}

.dt-half-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-default);
}

.dt-half-pop-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
}

.dt-half-preview {
  font-size: 13px;
  font-weight: 800;
  color: var(--brand-primary);
  background: var(--brand-soft);
  padding: 2px 10px;
  border-radius: 999px;
}

.dt-wheel-cols {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
  padding: 4px 2px;
}

.dt-wheel-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
}

.dt-wheel-lbl {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.dt-wheel-box {
  position: relative;
  width: 100%;
  height: 132px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--bg-subtle);
}

.dt-wheel-band {
  position: absolute;
  left: 6px;
  right: 6px;
  top: 44px;
  height: 44px;
  border-top: 1.5px solid var(--brand-primary);
  border-bottom: 1.5px solid var(--brand-primary);
  background: var(--bg-surface);
  border-radius: 8px;
  pointer-events: none;
  z-index: 0;
}

.dt-wheel-list {
  position: relative;
  z-index: 1;
  height: 132px;
  overflow-y: auto;
  scroll-snap-type: y mandatory;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: none;
  touch-action: pan-y;
  padding: 44px 0;
  scrollbar-width: none;
}

.dt-wheel-list::-webkit-scrollbar {
  display: none;
}

.dt-wheel-item {
  width: 100%;
  height: 44px;
  scroll-snap-align: center;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-family: inherit;
  font-size: 17px;
  font-weight: 600;
  opacity: 0.42;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: opacity 140ms ease, transform 140ms ease, color 140ms ease;
}

.dt-wheel-item.aktif {
  color: var(--text-primary);
  font-size: 22px;
  font-weight: 800;
  opacity: 1;
}

.dt-wheel-colon {
  font-size: 22px;
  font-weight: 800;
  color: var(--text-primary);
  margin-top: 18px;
}

.dt-type-cols {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
  padding: 12px 2px;
}

.dt-type-input {
  width: 100%;
  height: 60px;
  border-radius: 12px;
  border: 1.5px solid var(--brand-primary);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-family: inherit;
  font-size: 26px;
  font-weight: 800;
  text-align: center;
  outline: none;
}

.dt-type-input:focus {
  background: var(--bg-surface);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.2);
}

.dt-type-min {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  width: 100%;
}

.dt-type-min-btn {
  height: 60px;
  border-radius: 12px;
  border: 1.5px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-family: inherit;
  font-size: 17px;
  font-weight: 600;
  opacity: 0.42;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, opacity 140ms ease, box-shadow 140ms ease;
}

.dt-type-min-btn.aktif {
  background: var(--brand-primary);
  border-color: var(--brand-primary);
  color: #ffffff;
  font-size: 19px;
  font-weight: 800;
  opacity: 1;
  box-shadow: 0 3px 10px -3px rgba(22, 78, 135, 0.45);
}

.dt-half-foot-left {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dt-half-mode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.dt-half-mode-btn:hover {
  border-color: var(--brand-primary);
  color: var(--brand-primary);
  background: var(--brand-soft);
}

.dt-half-pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border-default);
}

.dt-half-clear {
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  padding: 4px 6px;
}

.dt-half-done {
  border: none;
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: 12px;
  font-weight: 700;
  font-family: inherit;
  padding: 5px 12px;
  border-radius: 7px;
  cursor: pointer;
}

.dt-pop-enter-active,
.dt-pop-leave-active {
  transition: opacity 140ms ease, transform 140ms ease;
}

.dt-pop-enter-from,
.dt-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (max-width: 520px) {
  .dt-half-pop {
    position: fixed;
    top: auto;
    bottom: 16px;
    left: 16px;
    right: 16px;
    width: auto;
    max-width: none;
    padding: 14px;
    border-radius: 14px;
    z-index: 90;
  }

  .dt-half-hr {
    height: 38px;
    font-size: 14px;
  }

  .dt-half-min-btn {
    padding: 6px 14px;
    font-size: 13px;
  }
}

.dt-mobile-face {
  display: none;
}

.dt-day-caption {
  margin-top: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-soft-text);
}

.dt-wrap input.dt-native {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 10px 12px;
  border: 1.5px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14px;
  font-family: inherit;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.dt-wrap input.dt-native:focus,
.dt-wrap input.dt-native:focus-visible {
  outline: none;
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.24);
}

:global(:root[data-theme="dark"]) .dt-wrap input.dt-native:focus,
:global(:root[data-theme="dark"]) .dt-wrap input.dt-native:focus-visible {
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.34);
}

/* Mobile / touch / viewport kecil: tampilkan dd/mm/yyyy & --:-- + ikon rapi tanpa panah native OS */
@media (hover: none), (pointer: coarse), (max-width: 768px) {
  .dt-wrap {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 12px;
    border: 1.5px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-surface);
    transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
  }

  .dt-wrap:focus-within {
    border-color: var(--brand-primary);
    box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.24);
  }

  :global(:root[data-theme="dark"]) .dt-wrap:focus-within {
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.34);
  }

  .dt-wrap.is-disabled {
    opacity: 0.6;
  }

  .dt-mobile-face {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    pointer-events: none;
  }

  .dt-mobile-text {
    font-size: 14px;
    color: var(--text-primary);
  }

  .dt-wrap.is-empty .dt-mobile-text {
    color: var(--text-placeholder);
  }

  .dt-mobile-icon {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .dt-wrap input.dt-native {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    min-height: 0;
    padding: 0;
    border: none;
    background: transparent;
    opacity: 0;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }

  .dt-wrap input.dt-native:focus,
  .dt-wrap input.dt-native:focus-visible {
    border: none;
    box-shadow: none;
  }
}
</style>
