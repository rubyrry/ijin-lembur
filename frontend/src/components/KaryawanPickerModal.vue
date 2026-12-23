<template>
  <button
    type="button"
    class="kp-trigger"
    :class="{ 'has-selected': selectedItems.length > 0 }"
    :disabled="disabled"
    aria-haspopup="dialog"
    :aria-expanded="terbuka"
    @click="buka"
  >
    <span class="kp-trigger-left">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <span>{{ disabled ? "Pilih pabrik terlebih dahulu" : "Cari & pilih karyawan..." }}</span>
    </span>
    <span v-if="selectedItems.length > 0" class="kp-trigger-badge tabular-nums">
      {{ selectedItems.length }} dipilih
    </span>
    <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="kp-trigger-arrow" aria-hidden="true">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  </button>

  <Teleport to="body">
    <Transition name="kp-fade">
      <div
        v-if="terbuka"
        class="kp-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Pilih karyawan"
        @click.self="tutup"
      >
        <div class="kp-sheet">
          <div class="kp-head">
            <div>
              <div class="kp-title">Pilih Karyawan</div>
              <div class="kp-sub">Centang karyawan yang ingin ditambahkan</div>
            </div>
            <button type="button" class="kp-close" aria-label="Tutup" @click="tutup">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div v-if="pabrikLabel || pabrik || departemenLabel || jabatanLabel || bagian" class="kp-context">
            <span v-if="pabrikLabel || pabrik" class="kp-tag"><strong>Pabrik:</strong> {{ pabrikLabel || pabrik }}</span>
            <span v-if="departemenLabel" class="kp-tag"><strong>Dept:</strong> {{ departemenLabel }}</span>
            <span v-if="jabatanLabel" class="kp-tag"><strong>Jabatan:</strong> {{ jabatanLabel }}</span>
            <span v-if="bagian" class="kp-tag"><strong>Bagian:</strong> {{ bagian }}</span>
          </div>

          <div class="kp-controls">
            <div class="kp-search-wrap">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="kp-search-icon" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                :value="kataKunci"
                type="text"
                inputmode="search"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
                class="kp-search-input"
                placeholder="Cari NIK, nama, jabatan, atau bagian..."
                @input="kataKunci = ($event.target as HTMLInputElement).value"
              />
              <button
                v-if="kataKunci"
                type="button"
                class="kp-search-clear"
                aria-label="Bersihkan pencarian"
                @click="kataKunci = ''"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div class="kp-toolbar">
              <div class="kp-toolbar-btns">
                <button
                  type="button"
                  class="kp-btn-all"
                  :disabled="memuat || tersaring.length === 0 || semuaTersaringTerpilih"
                  @click="pilihSemuaTersaring"
                >
                  Pilih semua ({{ tersaring.length }})
                </button>
                <button
                  type="button"
                  class="kp-btn-clear"
                  :disabled="memuat || jumlahTersaringTerpilih === 0"
                  @click="kosongkanTersaring"
                >
                  Kosongkan
                </button>
              </div>
              <span class="kp-count tabular-nums">
                <strong>{{ draftMap.size }}</strong> dipilih
              </span>
            </div>
          </div>

          <div class="kp-list">
            <div v-if="memuat" class="kp-empty">Memuat daftar karyawan...</div>
            <div v-else-if="galat" class="kp-empty kp-empty-err">
              <div>{{ galat }}</div>
              <button type="button" class="kp-btn-all" style="margin-top: 8px" @click="muat">
                Coba lagi
              </button>
            </div>
            <div v-else-if="tersaring.length === 0" class="kp-empty">
              {{ kataKunci.trim() ? "Tidak ada karyawan yang cocok dengan pencarian." : "Tidak ada karyawan pada filter ini." }}
            </div>
            <template v-else>
              <label
                v-for="k in tersaring"
                :key="k.nik"
                class="kp-row"
                :class="{ terpilih: draftMap.has(k.nik) }"
              >
                <input
                  type="checkbox"
                  :checked="draftMap.has(k.nik)"
                  @change="toggle(k)"
                />
                <span class="kp-row-info">
                  <span class="kp-row-nama">{{ formatNama(k.nama) || k.nik }}</span>
                  <span class="kp-row-meta">
                    {{ k.nik }}<template v-if="k.jabatan"> · {{ k.jabatan }}</template><template v-if="k.bagian"> · {{ k.bagian }}</template>
                  </span>
                </span>
              </label>
            </template>
          </div>

          <div class="kp-foot">
            <button type="button" class="kp-btn-cancel" @click="tutup">Batal</button>
            <button type="button" class="kp-btn-save" @click="simpan">
              Simpan ({{ draftMap.size }} karyawan)
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import api, { pesanError } from "@/api/axios";
import { formatNama } from "@/utils/periode";

export interface KaryawanPickerItem {
  nik: string;
  nama: string;
  jabatan?: string;
  bagian?: string;
}

const props = withDefaults(
  defineProps<{
    pabrik?: string;
    pabrikLabel?: string;
    departemen?: string;
    departemenLabel?: string;
    jabatan?: string;
    jabatanLabel?: string;
    bagian?: string;
    cakupan?: "bawahan" | "";
    selectedItems: KaryawanPickerItem[];
    disabled?: boolean;
  }>(),
  {
    pabrik: "",
    pabrikLabel: "",
    departemen: "",
    departemenLabel: "",
    jabatan: "",
    jabatanLabel: "",
    bagian: "",
    cakupan: "",
    disabled: false,
  }
);

const emit = defineEmits<{
  (e: "confirm", items: KaryawanPickerItem[]): void;
}>();

const terbuka = ref(false);
const memuat = ref(false);
const galat = ref("");
const kataKunci = ref("");
const semuaKaryawan = ref<KaryawanPickerItem[]>([]);
const draftMap = ref<Map<string, KaryawanPickerItem>>(new Map());
let kunciMuatTerakhir = "";
let punyaStateHistory = false;

const tersaring = computed(() => {
  const q = kataKunci.value.trim().toLowerCase();
  if (!q) return semuaKaryawan.value;
  return semuaKaryawan.value.filter((k) => {
    const teks = `${k.nik} ${k.nama} ${k.jabatan || ""} ${k.bagian || ""}`.toLowerCase();
    return teks.includes(q);
  });
});

const jumlahTersaringTerpilih = computed(() =>
  tersaring.value.reduce((n, k) => n + (draftMap.value.has(k.nik) ? 1 : 0), 0)
);

const semuaTersaringTerpilih = computed(
  () => tersaring.value.length > 0 && jumlahTersaringTerpilih.value === tersaring.value.length
);

async function muat() {
  if (props.cakupan !== "bawahan" && !props.pabrik) return;
  memuat.value = true;
  galat.value = "";
  try {
    const params: Record<string, string> = { per_page: "100000" };
    if (props.cakupan === "bawahan") {
      params.cakupan = "bawahan";
    } else {
      params.pabrik = props.pabrik;
      if (props.departemen) params.departemen = props.departemen;
    }
    if (props.jabatan) params.jabatan = props.jabatan;
    if (props.bagian) params.bagian = props.bagian;
    const { data } = await api.get("/master/karyawan", { params });
    semuaKaryawan.value = (data.data || []).map((k: any) => ({
      nik: String(k.nik),
      nama: String(k.nama || ""),
      jabatan: String(k.jabatan || ""),
      bagian: String(k.bagian || ""),
    }));
    kunciMuatTerakhir = [props.cakupan, props.pabrik, props.departemen, props.jabatan, props.bagian].join("|");
  } catch (err) {
    galat.value = pesanError(err);
    semuaKaryawan.value = [];
  } finally {
    memuat.value = false;
  }
}

async function buka() {
  if (props.disabled || (props.cakupan !== "bawahan" && !props.pabrik)) return;
  const baru = new Map<string, KaryawanPickerItem>();
  for (const item of props.selectedItems) {
    baru.set(String(item.nik), { ...item, nik: String(item.nik) });
  }
  draftMap.value = baru;
  kataKunci.value = "";
  if (!terbuka.value) {
    terbuka.value = true;
    if (!punyaStateHistory) {
      window.history.pushState(
        { ...(window.history.state || {}), _kpModal: true },
        "",
        window.location.href
      );
      punyaStateHistory = true;
    }
  }

  const kunci = [props.cakupan, props.pabrik, props.departemen, props.jabatan, props.bagian].join("|");
  if (kunci !== kunciMuatTerakhir || semuaKaryawan.value.length === 0) {
    await muat();
  }
}

function tutup() {
  if (!terbuka.value) return;
  terbuka.value = false;
  if (punyaStateHistory) {
    punyaStateHistory = false;
    window.history.back();
  }
}

function toggle(k: KaryawanPickerItem) {
  const baru = new Map(draftMap.value);
  if (baru.has(k.nik)) baru.delete(k.nik);
  else baru.set(k.nik, k);
  draftMap.value = baru;
}

function pilihSemuaTersaring() {
  const baru = new Map(draftMap.value);
  for (const k of tersaring.value) {
    baru.set(k.nik, k);
  }
  draftMap.value = baru;
}

function kosongkanTersaring() {
  const baru = new Map(draftMap.value);
  for (const k of tersaring.value) {
    baru.delete(k.nik);
  }
  draftMap.value = baru;
}

function simpan() {
  emit("confirm", [...draftMap.value.values()]);
  tutup();
}

function onPopState() {
  if (!terbuka.value) return;
  punyaStateHistory = false;
  terbuka.value = false;
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && terbuka.value) tutup();
}

onMounted(() => {
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("popstate", onPopState);
});
onUnmounted(() => {
  document.removeEventListener("keydown", onKeydown);
  window.removeEventListener("popstate", onPopState);
});
</script>

<style scoped>
.kp-trigger {
  width: 100%;
  min-height: 44px;
  padding: 9px 12px;
  border-radius: var(--radius-md);
  border: 1.5px solid var(--border-strong);
  background: var(--bg-surface);
  color: var(--text-placeholder);
  font-size: 13.5px;
  font-weight: 500;
  font-family: inherit;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.kp-trigger:hover:not(:disabled) {
  border-color: var(--brand-primary);
  background: var(--bg-hover);
}

.kp-trigger.has-selected {
  color: var(--text-primary);
  font-weight: 600;
}

.kp-trigger:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  background: var(--bg-subtle);
}

.kp-trigger-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.kp-trigger-left svg {
  flex-shrink: 0;
  color: var(--text-muted);
}

.kp-trigger-badge {
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.kp-trigger-arrow {
  color: var(--text-muted);
  flex-shrink: 0;
}

.kp-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9985;
  background: rgba(8, 15, 26, 0.58);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0;
}

@media (min-width: 640px) {
  .kp-backdrop {
    align-items: center;
    padding: 20px;
  }
}

.kp-sheet {
  width: 100%;
  max-width: 520px;
  height: 86dvh;
  max-height: 680px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 18px 18px 0 0;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-bottom: env(safe-area-inset-bottom);
}

@media (min-width: 640px) {
  .kp-sheet {
    height: min(82vh, 660px);
    border-radius: var(--radius-lg);
    padding-bottom: 0;
  }
}

.kp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px 10px;
  border-bottom: 1px solid var(--border-default);
  flex-shrink: 0;
}

.kp-title {
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.25;
}

.kp-sub {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.kp-close {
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
  flex-shrink: 0;
}

.kp-close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.kp-context {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 9px 16px;
  background: var(--bg-subtle);
  border-bottom: 1px solid var(--border-default);
  flex-shrink: 0;
}

.kp-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  font-size: 11.5px;
  color: var(--text-secondary);
}

.kp-tag strong {
  color: var(--text-primary);
  font-weight: 700;
}

.kp-controls {
  padding: 10px 16px;
  border-bottom: 1px solid var(--border-default);
  display: flex;
  flex-direction: column;
  gap: 9px;
  flex-shrink: 0;
}

.kp-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.kp-search-icon {
  position: absolute;
  left: 11px;
  color: var(--text-muted);
  pointer-events: none;
}

.kp-search-input {
  width: 100%;
  min-height: 38px;
  padding: 7px 34px 7px 34px;
  border-radius: var(--radius-md);
  border: 1.5px solid var(--border-strong);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 13.5px;
  font-family: inherit;
}

.kp-search-input:focus {
  outline: none;
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.2);
}

.kp-search-clear {
  position: absolute;
  right: 8px;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.kp-search-clear:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.kp-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.kp-toolbar-btns {
  display: flex;
  align-items: center;
  gap: 6px;
}

.kp-btn-all,
.kp-btn-clear {
  min-height: 30px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 700;
  font-family: inherit;
  cursor: pointer;
  transition: background-color var(--transition-fast), border-color var(--transition-fast), opacity var(--transition-fast);
}

.kp-btn-all {
  border: 1px solid var(--brand-primary);
  background: var(--brand-primary);
  color: #ffffff;
}

.kp-btn-all:hover:not(:disabled) {
  background: var(--brand-hover);
}

.kp-btn-clear {
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-secondary);
}

.kp-btn-clear:hover:not(:disabled) {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.kp-btn-all:disabled,
.kp-btn-clear:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.kp-count {
  font-size: 12.5px;
  color: var(--text-muted);
}

.kp-count strong {
  color: var(--brand-primary);
}

.kp-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 10px 16px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  background: var(--bg-canvas);
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}

.kp-list::-webkit-scrollbar {
  width: 6px;
}

.kp-list::-webkit-scrollbar-thumb {
  background: var(--border-strong);
  border-radius: 999px;
}

.kp-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  cursor: pointer;
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.kp-row:hover {
  border-color: var(--border-strong);
}

.kp-row.terpilih {
  border-color: var(--brand-primary);
  background: var(--brand-soft);
}

.kp-row input[type="checkbox"] {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  accent-color: var(--brand-primary);
  cursor: pointer;
}

.kp-row-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.kp-row-nama {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.3;
}

.kp-row-meta {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
  word-break: break-word;
}

.kp-empty {
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  padding: 36px 12px;
}

.kp-empty-err {
  color: var(--danger);
}

.kp-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--border-default);
  background: var(--bg-surface);
  flex-shrink: 0;
}

.kp-btn-cancel {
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
}

.kp-btn-cancel:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.kp-btn-save {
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
}

.kp-btn-save:hover {
  background: var(--brand-hover);
}

.kp-fade-enter-active,
.kp-fade-leave-active {
  transition: opacity 180ms ease;
}

.kp-fade-enter-active .kp-sheet,
.kp-fade-leave-active .kp-sheet {
  transition: transform 220ms var(--ease-spring);
}

.kp-fade-enter-from,
.kp-fade-leave-to {
  opacity: 0;
}

.kp-fade-enter-from .kp-sheet,
.kp-fade-leave-to .kp-sheet {
  transform: translateY(18px);
}
</style>
