<template>
  <button
    type="button"
    class="fs-trigger"
    :class="{ 'has-active': jumlahAktif > 0 }"
    aria-haspopup="dialog"
    :aria-expanded="terbuka"
    :aria-label="jumlahAktif > 0 ? `Filter (${jumlahAktif} aktif)` : 'Filter'"
    @click="buka"
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
    <span>Filter</span>
    <span v-if="jumlahAktif > 0" class="fs-badge tabular-nums">{{ jumlahAktif }}</span>
  </button>

  <Teleport to="body">
    <Transition name="fs-fade">
      <div
        v-if="terbuka"
        class="fs-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Filter pengajuan"
        @click.self="tutup"
      >
        <div class="fs-sheet">
          <div class="fs-head">
            <span class="fs-title">Filter Pengajuan</span>
            <button type="button" class="fs-close" aria-label="Tutup filter" @click="tutup">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div class="fs-body">
            <div class="fs-group">
              <label class="fs-label">Status</label>
              <AppSelect
                v-model="draftStatus"
                aria-label="Status pengajuan"
                :options="statusOptions"
              />
            </div>

            <div class="fs-group">
              <label class="fs-label">Periode Cepat</label>
              <div class="fs-chips">
                <button
                  v-for="opt in OPSI_CEPAT"
                  :key="opt.value || 'all'"
                  type="button"
                  class="fs-chip"
                  :class="{ aktif: draftKode === opt.value }"
                  @click="pilihPreset(opt.value)"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <div class="fs-group">
              <label class="fs-label">Rentang Tanggal</label>
              <div class="fs-dates">
                <div>
                  <span class="fs-sublabel">Dari</span>
                  <AppDateTimeInput v-model="draftDari" type="date" @change="tandaiCustom" />
                </div>
                <div>
                  <span class="fs-sublabel">Sampai</span>
                  <AppDateTimeInput v-model="draftSampai" type="date" @change="tandaiCustom" />
                </div>
              </div>
              <div v-if="galat" class="fs-err">{{ galat }}</div>
            </div>
          </div>

          <div class="fs-foot">
            <button
              type="button"
              class="fs-btn-reset"
              :disabled="sudahDefault"
              @click="reset"
            >
              Reset
            </button>
            <button type="button" class="fs-btn-apply" @click="terapkan">Terapkan</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import AppSelect, { type SelectOption } from "@/components/AppSelect.vue";
import AppDateTimeInput from "@/components/AppDateTimeInput.vue";
import { rentangPeriode, type KodePeriode } from "@/utils/periode";

export interface FilterState {
  status: string;
  kode: KodePeriode | "custom";
  dari: string;
  sampai: string;
}

const OPSI_CEPAT: { value: KodePeriode; label: string }[] = [
  { value: "", label: "Semua" },
  { value: "bulan_ini", label: "Bulan ini" },
  { value: "bulan_lalu", label: "Bulan lalu" },
  { value: "3_bulan", label: "3 bulan" },
  { value: "tahun_ini", label: "Tahun ini" },
];

const props = withDefaults(
  defineProps<{
    modelValue: FilterState;
    statusOptions: SelectOption[];
    defaultStatus?: string;
  }>(),
  { defaultStatus: "" }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: FilterState): void;
  (e: "change", value: FilterState): void;
}>();

const terbuka = ref(false);
const draftStatus = ref("");
const draftKode = ref<KodePeriode | "custom">("");
const draftDari = ref("");
const draftSampai = ref("");
const galat = ref("");

const jumlahAktif = computed(() => {
  let n = 0;
  if (props.modelValue.status !== props.defaultStatus) n += 1;
  if (props.modelValue.kode !== "" || props.modelValue.dari || props.modelValue.sampai) n += 1;
  return n;
});

const sudahDefault = computed(
  () =>
    jumlahAktif.value === 0 &&
    draftStatus.value === props.defaultStatus &&
    draftKode.value === "" &&
    !draftDari.value &&
    !draftSampai.value
);

function buka() {
  draftStatus.value = props.modelValue.status;
  draftKode.value = props.modelValue.kode;
  draftDari.value = props.modelValue.dari;
  draftSampai.value = props.modelValue.sampai;
  galat.value = "";
  terbuka.value = true;
}

function tutup() {
  terbuka.value = false;
}

function pilihPreset(kode: KodePeriode) {
  galat.value = "";
  draftKode.value = kode;
  const r = rentangPeriode(kode);
  draftDari.value = r.dari || "";
  draftSampai.value = r.sampai || "";
}

function tandaiCustom() {
  galat.value = "";
  draftKode.value = draftDari.value || draftSampai.value ? "custom" : "";
}

function terapkan() {
  galat.value = "";
  if (draftDari.value && draftSampai.value && draftDari.value > draftSampai.value) {
    galat.value = "Tanggal mulai tidak boleh melebihi tanggal selesai.";
    return;
  }
  const nilai: FilterState = {
    status: draftStatus.value,
    kode: draftDari.value || draftSampai.value ? draftKode.value || "custom" : "",
    dari: draftDari.value,
    sampai: draftSampai.value,
  };
  emit("update:modelValue", nilai);
  emit("change", nilai);
  terbuka.value = false;
}

function reset() {
  const nilai: FilterState = {
    status: props.defaultStatus,
    kode: "",
    dari: "",
    sampai: "",
  };
  emit("update:modelValue", nilai);
  emit("change", nilai);
  terbuka.value = false;
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && terbuka.value) tutup();
}

onMounted(() => document.addEventListener("keydown", onKeydown));
onUnmounted(() => document.removeEventListener("keydown", onKeydown));
</script>

<style scoped>
.fs-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 38px;
  padding: 6px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast),
    box-shadow var(--transition-fast),
    transform 120ms var(--ease-spring);
}

.fs-trigger svg {
  transition: transform 180ms var(--ease-spring);
}

@media (hover: hover) and (pointer: fine) {
  .fs-trigger:hover {
    background: var(--bg-hover);
    border-color: var(--border-strong);
    transform: translateY(-1px) scale(1.01);
    box-shadow: 0 6px 14px -6px rgba(15, 44, 82, 0.22);
  }

  .fs-trigger:hover svg {
    transform: translateY(1px);
  }
}

.fs-trigger:active {
  transform: scale(0.96);
  box-shadow: none;
}

.fs-trigger.has-active {
  background: var(--brand-soft);
  border-color: var(--brand-primary);
  color: var(--brand-soft-text);
}

.fs-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background: var(--brand-primary);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.fs-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9980;
  background: rgba(8, 15, 26, 0.56);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0;
}

@media (min-width: 640px) {
  .fs-backdrop {
    align-items: center;
    padding: 20px;
  }
}

.fs-sheet {
  width: 100%;
  max-width: 440px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 18px 18px 0 0;
  box-shadow: var(--shadow-lg);
  overflow: visible;
  padding-bottom: env(safe-area-inset-bottom);
}

@media (min-width: 640px) {
  .fs-sheet {
    border-radius: var(--radius-lg);
    padding-bottom: 0;
  }
}

.fs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border-default);
}

.fs-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}

.fs-close {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  border: none;
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.fs-close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.fs-body {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.fs-label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 6px;
}

.fs-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fs-chip {
  padding: 6px 11px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast);
}

.fs-chip:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.fs-chip.aktif {
  background: var(--brand-primary);
  border-color: var(--brand-primary);
  color: #ffffff;
}

.fs-dates {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.fs-sublabel {
  display: block;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 4px;
}

.fs-err {
  margin-top: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--danger);
}

.fs-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--border-default);
}

.fs-btn-reset {
  min-height: 38px;
  padding: 7px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition:
    background-color var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast),
    box-shadow var(--transition-fast),
    transform 120ms var(--ease-spring);
}

@media (hover: hover) and (pointer: fine) {
  .fs-btn-reset:hover:not(:disabled) {
    background: var(--bg-hover);
    border-color: var(--border-strong);
    color: var(--text-primary);
    transform: translateY(-1px) scale(1.01);
    box-shadow: 0 6px 14px -6px rgba(15, 44, 82, 0.22);
  }
}

.fs-btn-reset:active:not(:disabled) {
  transform: scale(0.97);
  box-shadow: none;
}

.fs-btn-reset:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.fs-btn-apply {
  min-height: 38px;
  padding: 7px 18px;
  border-radius: var(--radius-md);
  border: none;
  background: var(--brand-primary);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  font-family: inherit;
  cursor: pointer;
  transition:
    background-color var(--transition-fast),
    box-shadow var(--transition-fast),
    transform 120ms var(--ease-spring);
}

@media (hover: hover) and (pointer: fine) {
  .fs-btn-apply:hover {
    background: var(--brand-hover);
    transform: translateY(-1px) scale(1.01);
    box-shadow: 0 6px 16px -6px rgba(15, 44, 82, 0.42);
  }
}

.fs-btn-apply:active {
  transform: scale(0.97);
  box-shadow: none;
}

.fs-fade-enter-active,
.fs-fade-leave-active {
  transition: opacity 180ms ease;
}

.fs-fade-enter-active .fs-sheet,
.fs-fade-leave-active .fs-sheet {
  transition: transform 220ms var(--ease-spring);
}

.fs-fade-enter-from,
.fs-fade-leave-to {
  opacity: 0;
}

.fs-fade-enter-from .fs-sheet,
.fs-fade-leave-to .fs-sheet {
  transform: translateY(18px);
}
</style>
