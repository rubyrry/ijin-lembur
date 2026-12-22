<template>
  <div class="pub-shell">
    <main class="pub-card">
      <header class="pub-header">
        <div class="pub-brand">
          <img
            src="/img/sip.png"
            alt="Logo SIP"
            width="38"
            height="38"
            class="pub-logo"
          />
          <div>
            <p class="pub-kicker">SIP · SISTEM IZIN PEGAWAI</p>
            <h1 class="pub-title">Status Pengajuan Izin</h1>
          </div>
        </div>
        <button
          v-if="!memuat"
          type="button"
          class="pub-refresh-btn"
          title="Muat ulang status terbaru"
          @click="muat"
        >
          Muat Ulang
        </button>
      </header>

      <div v-if="memuat" class="pub-state" aria-busy="true">
        <div class="skeleton" style="width: 100%; height: 74px; margin-bottom: 14px" />
        <div class="skeleton" style="width: 72%; height: 18px; margin-bottom: 10px" />
        <div class="skeleton" style="width: 90%; height: 16px; margin-bottom: 10px" />
        <div class="skeleton" style="width: 60%; height: 16px" />
      </div>

      <div v-else-if="galat" class="pub-error" role="alert">
        <div class="pub-error-badge">{{ kodeGalat === 410 ? "Kedaluwarsa" : "Tidak Valid" }}</div>
        <p class="pub-error-title">{{ galat }}</p>
        <p class="pub-error-desc">
          <template v-if="kodeGalat === 410">
            Tautan QR tracking izin ini telah melewati masa berlaku dan tidak dapat digunakan lagi.
          </template>
          <template v-else>
            Pastikan QR Code dipindai langsung dari aplikasi SIP (Sistem Izin Pegawai).
          </template>
        </p>
      </div>

      <template v-else-if="data">
        <section class="pub-status-banner" :class="kelasStatus" role="status">
          <span class="pub-status-kicker">STATUS PENGAJUAN</span>
          <strong class="pub-status-text">{{ data.status_label }}</strong>
          <p class="pub-status-sub">{{ deskripsiStatus }}</p>
        </section>

        <section class="pub-section">
          <div class="pub-row">
            <span class="pub-k">Nomor Tiket</span>
            <span class="pub-v tabular-nums">{{ data.tiket }}</span>
          </div>
          <div v-if="data.nomor_dokumen.length > 0" class="pub-row">
            <span class="pub-k">No. Dokumen</span>
            <span class="pub-v tabular-nums">{{ data.nomor_dokumen.join(", ") }}</span>
          </div>
          <div class="pub-row">
            <span class="pub-k">Jenis Izin</span>
            <span class="pub-v">{{ data.jenis_izin }}</span>
          </div>
          <div class="pub-row">
            <span class="pub-k">Tanggal</span>
            <span class="pub-v tabular-nums">{{ teksTanggal }}</span>
          </div>
          <div v-if="teksJam" class="pub-row">
            <span class="pub-k">Jam Izin</span>
            <span class="pub-v tabular-nums">{{ teksJam }}</span>
          </div>
          <div v-if="teksWaktuPengajuan" class="pub-row">
            <span class="pub-k">Waktu Pengajuan</span>
            <span class="pub-v tabular-nums">{{ teksWaktuPengajuan }}</span>
          </div>
        </section>

        <section class="pub-section">
          <h2 class="pub-sec-title">
            Karyawan ({{ data.karyawan.length }})
          </h2>
          <ul class="pub-emp-list">
            <li v-for="k in data.karyawan" :key="k.nik" class="pub-emp-item">
              <div class="pub-emp-name">{{ formatNama(k.nama) || k.nama }}</div>
              <div class="pub-emp-meta tabular-nums">NIK: {{ k.nik }}</div>
              <div class="pub-emp-meta">{{ k.pabrik }} · {{ k.departemen }}</div>
            </li>
          </ul>
        </section>

        <footer class="pub-footer">
          <span class="tabular-nums">Dicek: {{ waktuCek }}</span>
          <span v-if="data.berlaku_sampai" class="tabular-nums">
            Berlaku s.d. {{ formatTglIndo(data.berlaku_sampai) }}
          </span>
        </footer>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import api, { pesanError } from "@/api/axios";
import { formatNama, kelompokkanTanggalISO } from "@/utils/periode";

interface KaryawanPublik {
  nik: string;
  nama: string;
  pabrik: string;
  departemen: string;
}

interface DataPublikIzin {
  tiket: string;
  nomor_dokumen: string[];
  status: string;
  status_label: string;
  tipe: string;
  jenis_izin: string;
  tanggal_mulai: string | null;
  tanggal_akhir: string | null;
  tanggal_list: string[];
  jam_mulai: string | null;
  jam_selesai: string | null;
  waktu_pengajuan?: string | null;
  berlaku_sampai: string | null;
  karyawan: KaryawanPublik[];
  dicek_pada: string;
}

const route = useRoute();
const memuat = ref(true);
const galat = ref("");
const kodeGalat = ref<number | null>(null);
const data = ref<DataPublikIzin | null>(null);

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function formatTglIndo(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return "-";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${HARI[d.getDay()]}, ${m[3]}/${m[2]}/${m[1]}`;
}

const teksTanggal = computed(() => {
  if (!data.value) return "-";
  const list = data.value.tanggal_list || [];
  if (list.length > 0) {
    const grup = kelompokkanTanggalISO(list);
    return grup
      .map(([a, b]) => (a === b ? formatTglIndo(a) : `${formatTglIndo(a)} s.d. ${formatTglIndo(b)}`))
      .join(", ");
  }
  const a = data.value.tanggal_mulai;
  const b = data.value.tanggal_akhir;
  if (!a) return "-";
  if (!b || b === a) return formatTglIndo(a);
  return `${formatTglIndo(a)} s.d. ${formatTglIndo(b)}`;
});

const teksJam = computed(() => {
  const a = data.value?.jam_mulai;
  const b = data.value?.jam_selesai;
  if (a && b) return `${a} – ${b}`;
  if (a) return a;
  return "";
});

const teksWaktuPengajuan = computed(() => {
  const raw = String(data.value?.waktu_pengajuan || "").trim();
  if (!raw) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(raw);
  if (m) return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]} WIB`;
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())} WIB`;
});

const kelasStatus = computed(() => {
  const s = data.value?.status || "";
  if (s === "diterima") return "st-ok";
  if (s === "ditolak" || s === "dibatalkan") return "st-no";
  return "st-wait";
});

const deskripsiStatus = computed(() => {
  const s = data.value?.status || "";
  if (s === "diterima") return "Pengajuan izin telah disetujui dan tercatat resmi.";
  if (s === "ditolak") return "Pengajuan izin ditolak. Tidak berlaku untuk izin keluar.";
  if (s === "dibatalkan") return "Pengajuan izin ini telah dibatalkan.";
  if (s === "menunggu_hrd") return "Sudah disetujui atasan/manager, menunggu verifikasi HRD.";
  if (s === "menunggu_manager") return "Sudah disetujui atasan, menunggu persetujuan Manager.";
  return "Masih dalam proses persetujuan atasan.";
});

const waktuCek = computed(() => {
  const d = data.value?.dicek_pada ? new Date(data.value.dicek_pada) : new Date();
  if (isNaN(d.getTime())) return "-";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
});

async function muat() {
  memuat.value = true;
  galat.value = "";
  kodeGalat.value = null;
  try {
    const token = encodeURIComponent(String(route.params.token || ""));
    const res = await api.get(`/public/tracking-izin/${token}`);
    data.value = res.data?.data || null;
  } catch (err: any) {
    data.value = null;
    kodeGalat.value = err?.response?.status || null;
    galat.value = pesanError(err);
  } finally {
    memuat.value = false;
  }
}

onMounted(muat);
</script>

<style scoped>
.pub-shell {
  min-height: 100dvh;
  background: var(--bg-canvas);
  padding: 18px 14px 32px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.pub-card {
  width: 100%;
  max-width: 520px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 16px;
  box-shadow: var(--shadow-md);
  overflow: hidden;
}

.pub-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px;
  border-bottom: 1px solid var(--border-default);
}

.pub-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.pub-logo {
  width: 38px;
  height: 38px;
  display: block;
  flex-shrink: 0;
  border-radius: 9px;
}

.pub-kicker {
  margin: 0;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.pub-title {
  margin: 3px 0 0;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
  color: var(--text-primary);
}

.pub-refresh-btn {
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 10px;
  border-radius: 8px;
  cursor: pointer;
  flex-shrink: 0;
}

.pub-refresh-btn:hover {
  background: var(--bg-hover);
}

.pub-state {
  padding: 18px 16px;
}

.pub-error {
  padding: 28px 18px;
  text-align: center;
}

.pub-error-badge {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: var(--status-danger-bg, #fee2e2);
  color: var(--status-danger-text, #991b1b);
  margin-bottom: 10px;
}

.pub-error-title {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary);
}

.pub-error-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
}

.pub-status-banner {
  margin: 16px;
  padding: 14px 16px;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pub-status-kicker {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  opacity: 0.85;
}

.pub-status-text {
  font-size: 19px;
  font-weight: 800;
  line-height: 1.25;
}

.pub-status-sub {
  margin: 2px 0 0;
  font-size: 12.5px;
  line-height: 1.45;
  opacity: 0.9;
}

.st-ok {
  background: var(--status-success-bg, #dcfce7);
  color: var(--status-success-text, #166534);
}

.st-wait {
  background: var(--status-warning-bg, #fef3c7);
  color: var(--status-warning-text, #92400e);
}

.st-no {
  background: var(--status-danger-bg, #fee2e2);
  color: var(--status-danger-text, #991b1b);
}

.pub-section {
  padding: 0 16px 14px;
}

.pub-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--bg-subtle);
  font-size: 13.5px;
}

.pub-row:last-child {
  border-bottom: none;
}

.pub-k {
  color: var(--text-muted);
  flex-shrink: 0;
}

.pub-v {
  color: var(--text-primary);
  font-weight: 700;
  text-align: right;
  word-break: break-word;
}

.pub-sec-title {
  margin: 4px 0 8px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.pub-emp-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pub-emp-item {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pub-emp-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}

.pub-emp-meta {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.pub-footer {
  padding: 12px 16px;
  border-top: 1px solid var(--border-default);
  background: var(--bg-subtle);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 12px;
  font-size: 11.5px;
  color: var(--text-muted);
}
</style>
