<template>
  <div class="home-page">
    <!-- Header halaman -->
    <section class="home-head">
      <div class="head-copy">
        <p class="head-date">{{ tanggalHariIni }}</p>
        <h1 class="head-title">{{ sapaan }}, {{ namaPengguna }}</h1>
      </div>
    </section>

    <!-- Pengingat ganti password awal (tahun lahir) -->
    <div v-if="auth.profil?.masih_password_awal" class="notif notif-peringatan home-alert" role="alert">
      <div class="home-alert-body">
        <Icon name="alert-circle" size="sm" class="home-alert-icon" />
        <p class="home-alert-text">
          <strong>Keamanan Akun:</strong> Anda masih menggunakan password awal (tahun lahir).
          Segera ubah password Anda demi keamanan akun.
        </p>
      </div>
      <router-link to="/profil#ganti-password" class="home-alert-link">
        <span>Ubah Password</span>
        <Icon name="external-link" size="sm" style="width: 13px; height: 13px" />
      </router-link>
    </div>

    <!-- Peringatan atasan langsung belum diatur / tidak aktif -->
    <div v-if="auth.profil?.peringatan_atasan" class="notif notif-peringatan home-alert" role="alert">
      <div class="home-alert-body">
        <Icon name="alert-circle" size="sm" class="home-alert-icon" />
        <p class="home-alert-text">
          <strong>Atasan langsung belum lengkap:</strong> {{ auth.profil.peringatan_atasan }}
          Anda tetap bisa mengajukan izin/lembur, namun pengajuan tidak dapat diteruskan otomatis sebelum diatur HRD.
        </p>
      </div>
      <router-link to="/profil" class="home-alert-link">
        <span>Lihat Profil</span>
        <Icon name="external-link" size="sm" style="width: 13px; height: 13px" />
      </router-link>
    </div>

    <!-- Error banner (jika gagal memuat data utama) -->
    <div v-if="galatUtama" class="ds-error-box" role="alert">
      <div class="ds-error-body">
        <Icon name="alert-circle" size="sm" />
        <span>{{ galatUtama }}</span>
      </div>
      <button type="button" class="ds-btn-retry" @click="muatSemua(true)">Coba lagi</button>
    </div>

    <!-- Focal point khusus Atasan / Manager ketika ada antrean approval -->
    <section
      v-if="punyaApproval && !memuatRingkasan && totalApproval > 0"
      class="approval-focus"
      :class="{ 'is-clickable': !!tujuanApprovalTunggal }"
      aria-label="Antrean persetujuan menunggu tindakan"
      @click="bukaApprovalDariKartu($event)"
    >
      <div class="af-main">
        <div class="af-badge-icon" aria-hidden="true">
          <Icon name="shield-check" size="lg" />
        </div>
        <div class="af-copy">
          <h2 class="af-title">
            <span class="tabular-nums">{{ totalApproval }}</span> pengajuan menunggu persetujuan Anda
          </h2>
          <p class="af-desc">
            <template v-if="punyaAtasan && punyaManager">
              Sebagai Atasan: <strong class="tabular-nums">{{ jumlahAtasan }}</strong> pengajuan.
              Sebagai Manager: <strong class="tabular-nums">{{ jumlahManager }}</strong> pengajuan.
            </template>
            <template v-else-if="punyaManager">
              Pengajuan dari unit Anda yang sudah disetujui atasan siap ditinjau.
            </template>
            <template v-else>
              Pengajuan dari bawahan langsung Anda siap ditinjau.
            </template>
          </p>
        </div>
      </div>

      <div class="af-actions">
        <router-link
          v-if="punyaAtasan && (jumlahAtasan > 0 || !punyaManager)"
          :to="{ name: 'approval', params: { peran: 'atasan' } }"
          class="ds-btn af-btn-primary"
        >
          <span>Tinjau sebagai Atasan</span>
          <span v-if="jumlahAtasan > 0" class="af-pill tabular-nums">{{ jumlahAtasan }}</span>
        </router-link>
        <router-link
          v-if="punyaManager && (jumlahManager > 0 || !punyaAtasan)"
          :to="{ name: 'approval', params: { peran: 'manager' } }"
          class="ds-btn"
          :class="punyaAtasan && jumlahAtasan > 0 ? 'ds-btn-secondary' : 'af-btn-primary'"
        >
          <span>Tinjau sebagai Manager</span>
          <span v-if="jumlahManager > 0" class="af-pill tabular-nums">{{ jumlahManager }}</span>
        </router-link>
      </div>
    </section>

    <!-- Kartu ringkasan data aktual -->
    <section class="summary-section" aria-label="Ringkasan pengajuan">
      <div
        v-if="memuatRingkasan"
        class="summary-grid"
        aria-busy="true"
        aria-label="Memuat ringkasan dashboard"
      >
        <div class="ds-card stat-card">
          <div class="skeleton" style="width: 38%; height: 14px; margin-bottom: 12px" />
          <div class="skeleton" style="width: 24%; height: 32px; margin-bottom: 12px" />
          <div class="skeleton" style="width: 72%; height: 14px" />
        </div>
      </div>

      <div v-else class="summary-grid">
        <article class="ds-card stat-card">
          <div class="stat-top">
            <div class="stat-head-left">
              <p class="stat-value tabular-nums">{{ totalMenunggu }}</p>
              <span class="stat-label">Pengajuan Menunggu</span>
            </div>
            <span class="stat-icon stat-icon-wait" aria-hidden="true">
              <Icon name="clock" size="sm" />
            </span>
          </div>
          <div class="stage-breakdown" aria-label="Rincian tahap menunggu">
            <span class="stage-chip">
              Atasan <strong class="tabular-nums">{{ menungguAtasan }}</strong>
            </span>
            <span class="stage-chip">
              Manager <strong class="tabular-nums">{{ menungguManager }}</strong>
            </span>
            <span class="stage-chip" :class="{ 'is-hrd-active': menungguHrd > 0 }">
              HRD <strong class="tabular-nums">{{ menungguHrd }}</strong>
            </span>
          </div>
          <router-link to="/riwayat/pengajuan" class="stat-link">
            <span>Pantau status pengajuan</span>
            <Icon name="chevron-right" size="sm" />
          </router-link>
        </article>
      </div>
    </section>

    <!-- Aksi cepat pengajuan -->
    <section class="actions-section" aria-labelledby="aksi-cepat-heading">
      <div class="section-head">
        <h2 id="aksi-cepat-heading" class="section-title">Buat Pengajuan Baru</h2>
      </div>

      <div class="quick-grid">
        <div class="ds-card quick-card">
          <div class="quick-main">
            <span class="quick-icon" aria-hidden="true">
              <Icon name="file" size="md" />
            </span>
            <div class="quick-copy">
              <h3 class="quick-title">Pengajuan Izin</h3>
              <p class="quick-desc">
                Izin mandiri atau kolektif untuk sakit, keperluan pribadi, dan jenis izin lainnya.
              </p>
            </div>
          </div>
          <div class="quick-actions">
            <router-link to="/pengajuan/izin" class="ds-btn ds-btn-primary quick-btn">
              <Icon name="plus" size="sm" />
              <span>Ajukan Izin</span>
            </router-link>
            <router-link :to="{ name: 'riwayat-pengajuan', query: { jenis: 'ijin' } }" class="ds-btn ds-btn-secondary quick-btn">
              <span>Riwayat Izin</span>
            </router-link>
          </div>
        </div>

        <div class="ds-card quick-card">
          <div class="quick-main">
            <span class="quick-icon" aria-hidden="true">
              <Icon name="clock" size="md" />
            </span>
            <div class="quick-copy">
              <h3 class="quick-title">Pengajuan Lembur</h3>
              <p class="quick-desc">
                Surat perintah lembur mandiri atau kolektif beserta rincian tanggal dan jam kerja.
              </p>
            </div>
          </div>
          <div class="quick-actions">
            <router-link to="/pengajuan/lembur" class="ds-btn ds-btn-primary quick-btn">
              <Icon name="plus" size="sm" />
              <span>Ajukan Lembur</span>
            </router-link>
            <router-link :to="{ name: 'riwayat-pengajuan', query: { jenis: 'lembur' } }" class="ds-btn ds-btn-secondary quick-btn">
              <span>Riwayat Lembur</span>
            </router-link>
          </div>
        </div>
      </div>
    </section>

    <!-- Aktivitas terbaru -->
    <section class="activity-section" aria-labelledby="aktivitas-heading">
      <div class="section-head section-head-stack">
        <div class="section-title-row">
          <h2 id="aktivitas-heading" class="section-title">Aktivitas Terbaru</h2>
          <router-link to="/riwayat/pengajuan" class="ds-btn ds-btn-ghost view-all-link">
            <span>Lihat semua</span>
            <Icon name="chevron-right" size="sm" />
          </router-link>
        </div>
        <p class="section-sub">Lima pengajuan terakhir yang Anda ajukan atau libatkan NIK Anda.</p>
      </div>

      <!-- Error aktivitas -->
      <div v-if="galatAktivitas" class="ds-error-box" role="alert">
        <div class="ds-error-body">
          <Icon name="alert-circle" size="sm" />
          <span>{{ galatAktivitas }}</span>
        </div>
        <button type="button" class="ds-btn-retry" @click="muatAktivitas">Coba lagi</button>
      </div>

      <!-- Skeleton aktivitas -->
      <div
        v-else-if="memuatAktivitas"
        class="ds-card activity-skeleton"
        aria-busy="true"
        aria-label="Memuat aktivitas terbaru"
      >
        <div v-for="n in 3" :key="n" class="skel-row">
          <div style="flex: 1; display: flex; flex-direction: column; gap: 8px">
            <div class="skeleton" style="width: 42%; height: 15px" />
            <div class="skeleton" style="width: 68%; height: 13px" />
          </div>
          <div class="skeleton" style="width: 112px; height: 26px" />
        </div>
      </div>

      <!-- Empty state aktivitas -->
      <div v-else-if="aktivitas.length === 0" class="ds-empty">
        <span class="ds-empty-icon" aria-hidden="true">
          <Icon name="inbox" size="md" />
        </span>
        <h3 class="ds-empty-title">Belum ada pengajuan tercatat</h3>
        <p class="ds-empty-desc">
          Pengajuan izin atau lembur yang Anda kirim, maupun pengajuan kolektif yang mencantumkan NIK Anda, akan tampil di sini.
        </p>
        <div class="ds-empty-actions">
          <router-link to="/pengajuan/izin" class="ds-btn ds-btn-primary">
            <Icon name="plus" size="sm" />
            <span>Ajukan Izin</span>
          </router-link>
          <router-link to="/pengajuan/lembur" class="ds-btn ds-btn-secondary">
            <Icon name="plus" size="sm" />
            <span>Ajukan Lembur</span>
          </router-link>
        </div>
      </div>

      <!-- Daftar aktivitas: tabel di desktop/tablet, card list di layar kecil -->
      <div v-else class="ds-card activity-wrap">
        <table class="activity-table">
          <thead>
            <tr>
              <th scope="col">Tiket &amp; Jenis</th>
              <th scope="col">Tanggal</th>
              <th scope="col">Tipe</th>
              <th scope="col">Status</th>
              <th scope="col" class="col-action">Detail</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in aktivitas" :key="`${item.jenis}-${item.tiket}`">
              <td>
                <div class="cell-primary">
                  <span class="type-tag" :class="item.jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
                    {{ item.jenis_label }}
                  </span>
                  <span class="ticket-code tabular-nums">{{ item.tiket }}</span>
                </div>
                <p v-if="item.jenis_nama" class="cell-sub">{{ item.jenis_nama }}</p>
              </td>
              <td class="tabular-nums">
                <span class="cell-date">{{ formatRentang(item.tanggal_mulai, item.tanggal_akhir, item.tanggal_list) }}</span>
                <p class="cell-sub">Dibuat {{ formatWaktuRingkas(item.tanggal_buat) }}</p>
              </td>
              <td>
                <span class="cell-type">
                  {{ item.tipe === "kolektif" ? `Kolektif (${item.jumlah_karyawan} orang)` : "Mandiri" }}
                </span>
                <p class="cell-sub">
                  {{ item.saya_pengaju ? "Diajukan oleh Anda" : `Pengaju: ${formatNama(item.pengaju_nama) || item.pengaju_nik}` }}
                </p>
              </td>
              <td>
                <StatusBadge :status="item.status" :label="item.status_label" />
              </td>
              <td class="col-action">
                <router-link
                  :to="{ name: 'tracking-detail', params: { jenis: item.jenis, tiket: item.tiket } }"
                  class="ds-btn ds-btn-ghost row-detail-btn"
                  :aria-label="`Lihat detail ${item.jenis_label} ${item.tiket}`"
                >
                  <span>Detail</span>
                  <Icon name="chevron-right" size="sm" />
                </router-link>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- Card list untuk layar kecil -->
        <ul class="activity-cards" aria-label="Daftar aktivitas terbaru">
          <li v-for="item in aktivitas" :key="`m-${item.jenis}-${item.tiket}`" class="act-card">
            <router-link
              :to="{ name: 'tracking-detail', params: { jenis: item.jenis, tiket: item.tiket } }"
              class="act-card-link"
            >
              <div class="act-card-top">
                <span class="type-tag" :class="item.jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
                  {{ item.jenis_label }}
                </span>
                <StatusBadge size="sm" :status="item.status" :label="item.status_label" />
              </div>

              <div class="ticket-code tabular-nums">{{ item.tiket }}</div>

              <p v-if="item.jenis_nama" class="act-card-kind">{{ item.jenis_nama }}</p>

              <div class="act-card-meta">
                <span class="tabular-nums">{{ formatRentang(item.tanggal_mulai, item.tanggal_akhir, item.tanggal_list) }}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {{ item.tipe === "kolektif" ? `Kolektif (${item.jumlah_karyawan} orang)` : "Mandiri" }}
                </span>
              </div>

              <div class="act-card-foot">
                <span class="tabular-nums">Diajukan {{ formatWaktuRingkas(item.tanggal_buat) }}</span>
                <span class="act-open-label">
                  Lihat detail
                  <Icon name="chevron-right" size="sm" />
                </span>
              </div>
            </router-link>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import api, { pesanError } from "@/api/axios";
import { useToast } from "@/composables/useToast";
import Icon from "@/components/Icons.vue";
import StatusBadge from "@/components/StatusBadge.vue";
import { formatNama, kelompokkanTanggalISO } from "@/utils/periode";

interface AktivitasItem {
  jenis: "ijin" | "lembur";
  jenis_label: string;
  tiket: string;
  tipe: string;
  status: string;
  status_label: string;
  tanggal_buat: string;
  tanggal_mulai: string | null;
  tanggal_akhir: string | null;
  tanggal_list?: string[] | null;
  pengaju_nik: string;
  pengaju_nama: string | null;
  saya_pengaju: boolean;
  jumlah_karyawan: number;
  jenis_nama: string | null;
}

const router = useRouter();
const auth = useAuthStore();
const toast = useToast();

const memuatRingkasan = ref(true);
const memuatAktivitas = ref(true);
const galatUtama = ref("");
const galatAktivitas = ref("");

const aktivitas = ref<AktivitasItem[]>([]);

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN_PENUH = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const sekarang = new Date();
const tanggalHariIni = `${HARI[sekarang.getDay()]}, ${sekarang.getDate()} ${BULAN_PENUH[sekarang.getMonth()]} ${sekarang.getFullYear()}`;

const sapaan = computed(() => {
  const jam = sekarang.getHours();
  if (jam < 11) return "Selamat pagi";
  if (jam < 15) return "Selamat siang";
  if (jam < 19) return "Selamat sore";
  return "Selamat malam";
});

const namaPengguna = computed(() => auth.profil?.nama || "Karyawan");

const punyaAtasan = computed(() => auth.punyaRole("atasan"));
const punyaManager = computed(() => auth.punyaRole("manager"));
const punyaApproval = computed(() => punyaAtasan.value || punyaManager.value);

const jumlahAtasan = computed(() => Number(auth.dashboard?.perlu_persetujuan?.sebagai_atasan || 0));
const jumlahManager = computed(() => Number(auth.dashboard?.perlu_persetujuan?.sebagai_manager || 0));
const totalApproval = computed(() => jumlahAtasan.value + jumlahManager.value);
const tujuanApprovalTunggal = computed<"atasan" | "manager" | null>(() => {
  const adaAtasan = punyaAtasan.value && jumlahAtasan.value > 0;
  const adaManager = punyaManager.value && jumlahManager.value > 0;
  if (adaAtasan && !adaManager) return "atasan";
  if (adaManager && !adaAtasan) return "manager";
  return null;
});

function bukaApprovalDariKartu(ev: MouseEvent) {
  if (!tujuanApprovalTunggal.value) return;
  if ((ev.target as HTMLElement | null)?.closest("a, button")) return;
  router.push({ name: "approval", params: { peran: tujuanApprovalTunggal.value } });
}

const menungguAtasan = computed(() => {
  const s = auth.dashboard?.pengajuan_saya;
  return Number(s?.izin?.menunggu_atasan || 0) + Number(s?.lembur?.menunggu_atasan || 0);
});

const menungguManager = computed(() => {
  const s = auth.dashboard?.pengajuan_saya;
  return Number(s?.izin?.menunggu_manager || 0) + Number(s?.lembur?.menunggu_manager || 0);
});

const menungguHrd = computed(() => {
  const s = auth.dashboard?.pengajuan_saya;
  return Number(s?.izin?.menunggu_hrd || 0) + Number(s?.lembur?.menunggu_hrd || 0);
});

const totalMenunggu = computed(
  () => menungguAtasan.value + menungguManager.value + menungguHrd.value
);

function formatTanggalPendek(tgl?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(tgl || ""));
  if (!m) return "-";
  return `${Number(m[3])} ${BULAN_PENUH[Number(m[2]) - 1]} ${m[1]}`;
}

function formatRentang(mulai?: string | null, akhir?: string | null, daftar?: string[] | null): string {
  if (Array.isArray(daftar) && daftar.length > 0) {
    const grup = kelompokkanTanggalISO(daftar);
    if (grup.length > 0) {
      return grup
        .map(([a, b]) => (a === b ? formatTanggalPendek(a) : `${formatTanggalPendek(a)} s.d. ${formatTanggalPendek(b)}`))
        .join(", ");
    }
  }
  if (!mulai) return "-";
  const a = String(mulai).slice(0, 10);
  const b = String(akhir || "").slice(0, 10);
  if (!b || b === a) return formatTanggalPendek(a);
  return `${formatTanggalPendek(a)} s.d. ${formatTanggalPendek(b)}`;
}

function formatWaktuRingkas(v?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(v || ""));
  if (!m) return formatTanggalPendek(v);
  return `${Number(m[3])} ${BULAN_PENUH[Number(m[2]) - 1]}, ${m[4]}:${m[5]}`;
}

async function muatRingkasan() {
  memuatRingkasan.value = true;
  galatUtama.value = "";
  try {
    await auth.muatDashboard();
  } catch (err) {
    galatUtama.value = `Gagal memuat ringkasan dashboard: ${pesanError(err)}`;
  } finally {
    memuatRingkasan.value = false;
  }
}

async function muatAktivitas() {
  memuatAktivitas.value = true;
  galatAktivitas.value = "";
  try {
    const { data } = await api.get("/tracking/pengajuan", {
      params: { jenis: "semua", page: 1, per_page: 5 },
    });
    aktivitas.value = data.data?.rows || [];
  } catch (err) {
    galatAktivitas.value = `Gagal memuat aktivitas terbaru: ${pesanError(err)}`;
    aktivitas.value = [];
  } finally {
    memuatAktivitas.value = false;
  }
}

async function muatSemua(manual = false) {
  await Promise.all([muatRingkasan(), muatAktivitas()]);
  if (manual && !galatUtama.value && !galatAktivitas.value) {
    toast.success("Ringkasan beranda diperbarui.");
  }
}

onMounted(() => {
  muatSemua(false);
});
</script>

<style scoped>
.home-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.home-alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 0;
  padding: 12px 14px;
}

.home-alert-body {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  flex: 1 1 240px;
  min-width: 0;
}

.home-alert-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.home-alert-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
}

.home-alert-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 11px;
  border-radius: var(--radius-sm);
  border: 1px solid currentColor;
  background: rgba(255, 255, 255, 0.55);
  color: inherit;
  font-size: 12.5px;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color var(--transition-fast), transform 120ms ease;
}

.home-alert-link:hover {
  background: rgba(255, 255, 255, 0.85);
}

.home-alert-link:active {
  transform: scale(0.97);
}

:root[data-theme="dark"] .home-alert-link {
  background: rgba(255, 255, 255, 0.08);
}

:root[data-theme="dark"] .home-alert-link:hover {
  background: rgba(255, 255, 255, 0.16);
}

.home-page > section {
  animation: rise-in 260ms var(--ease-spring) both;
}
.home-page > section:nth-child(2) { animation-delay: 40ms; }
.home-page > section:nth-child(3) { animation-delay: 80ms; }
.home-page > section:nth-child(4) { animation-delay: 120ms; }
.home-page > section:nth-child(5) { animation-delay: 160ms; }

/* Header */
.home-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: nowrap;
}

.head-copy {
  min-width: 0;
}

.head-date {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
}

.head-title {
  margin: 0;
  font-size: clamp(22px, 3vw, 27px);
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.refresh-btn {
  flex-shrink: 0;
  min-height: 36px;
  padding: 6px 11px;
  font-size: 12.5px;
  gap: 6px;
}

/* Focal Approval Block for Approvers */
.approval-focus {
  background: var(--accent-amber-soft);
  border: 1px solid var(--accent-amber-border);
  border-left-width: 4px;
  border-radius: var(--radius-lg);
  padding: 18px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.approval-focus.is-clickable {
  cursor: pointer;
}

.af-main {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
  flex: 1 1 320px;
}

.af-badge-icon {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background: rgba(180, 83, 9, 0.14);
  color: var(--accent-amber-text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.af-copy {
  min-width: 0;
}

.af-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 800;
  color: var(--accent-amber-text);
  line-height: 1.3;
}

.af-desc {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: var(--accent-amber-text);
  line-height: 1.45;
}

.af-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.af-btn-primary {
  background: var(--accent-amber);
  color: #ffffff;
}

.af-btn-primary:hover:not(:disabled) {
  background: var(--accent-amber-hover);
}

.af-pill {
  padding: 1px 7px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.22);
  font-size: 12px;
  font-weight: 800;
}

/* Summary Grid */
.summary-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
}

.stat-card {
  padding: 13px 15px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.stat-card-highlight {
  border-color: var(--accent-amber-border);
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.stat-head-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.stat-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-muted);
}

.stat-icon {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.stat-icon-wait {
  background: var(--status-wait-bg);
  color: var(--status-wait-text);
}

.stat-icon-brand {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
}

.stat-icon-amber {
  background: var(--accent-amber-soft);
  color: var(--accent-amber-text);
}

.stat-value {
  margin: 0;
  font-size: clamp(22px, 2.6vw, 26px);
  font-weight: 800;
  color: var(--text-primary);
  line-height: 1;
  letter-spacing: -0.02em;
}

.stat-fallback {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--danger);
}

.stat-sub {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.45;
}

.stage-breakdown {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stage-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 11.5px;
  font-weight: 600;
}

.stage-chip.is-hrd-active {
  background: var(--status-hrd-bg);
  color: var(--status-hrd-text);
  border: 1px solid var(--status-hrd-border);
}

.stat-link {
  margin-top: 2px;
  padding-top: 7px;
  border-top: 1px solid var(--bg-subtle);
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--brand-primary);
  min-height: 30px;
}

.stat-link:hover {
  color: var(--brand-hover);
  text-decoration: underline;
}

/* Section Headers */
.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.section-title {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.section-sub {
  margin: 3px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}

.section-head-stack {
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.view-all-link {
  min-height: 32px;
  padding: 4px 6px;
  font-size: 13px;
  white-space: nowrap;
  flex-shrink: 0;
}

/* Quick Actions */
.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.quick-card {
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 11px;
}

.quick-main {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}

.quick-icon {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-md);
  background: var(--brand-soft);
  color: var(--brand-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.quick-title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: var(--text-primary);
}

.quick-desc {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: var(--text-muted);
  line-height: 1.4;
}

.quick-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.quick-btn {
  min-height: 38px;
  padding: 7px 10px;
  font-size: 13px;
  gap: 5px;
  white-space: nowrap;
}

/* Activity Table (Desktop & Tablet) */
.activity-wrap {
  overflow: hidden;
}

.activity-skeleton {
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.skel-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.activity-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.activity-table th {
  padding: 11px 16px;
  background: var(--bg-subtle);
  border-bottom: 1px solid var(--border-default);
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.activity-table td {
  padding: 13px 16px;
  border-bottom: 1px solid var(--bg-subtle);
  vertical-align: middle;
}

.activity-table tbody tr:last-child td {
  border-bottom: none;
}

.activity-table tbody tr:hover {
  background: var(--bg-hover);
}

.col-action {
  text-align: left;
  white-space: nowrap;
}

.cell-primary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.type-tag {
  display: inline-block;
  padding: 2px 7px;
  border-radius: var(--radius-sm);
  font-size: 11.5px;
  font-weight: 700;
}

.tag-izin {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
}

.tag-lembur {
  background: var(--tag-lembur-bg);
  color: var(--tag-lembur-text);
}

.ticket-code {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.cell-date,
.cell-type {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.cell-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.row-detail-btn {
  padding: 6px 10px;
}

.row-detail-btn :deep(svg),
.stat-link :deep(svg),
.view-all-link :deep(svg),
.act-open-label :deep(svg) {
  transition: transform 180ms var(--ease-spring);
}

.row-detail-btn:hover :deep(svg),
.act-row:hover .row-detail-btn :deep(svg),
.stat-link:hover :deep(svg),
.view-all-link:hover :deep(svg),
.act-card-link:hover .act-open-label :deep(svg) {
  transform: translateX(3px);
}

/* Mobile Card List (hidden on desktop/tablet) */
.activity-cards {
  display: none;
  list-style: none;
  margin: 0;
  padding: 0;
}

/* Tablet range: 2-col summary grid so 3 cards never squeeze */
/* Phone breakpoint: stack grids + switch table to card list */
@media (max-width: 767px) {
  .home-page {
    gap: 18px;
  }

  .summary-grid,
  .quick-grid {
    grid-template-columns: 1fr;
  }

  .refresh-btn {
    width: 38px;
    height: 38px;
    min-height: 38px;
    padding: 0;
  }

  .refresh-label {
    display: none;
  }

  .approval-focus {
    padding: 15px 16px;
  }

  .af-actions,
  .af-actions .ds-btn {
    width: 100%;
  }

  .activity-table {
    display: none;
  }

  .activity-cards {
    display: flex;
    flex-direction: column;
  }

  .act-card {
    border-bottom: 1px solid var(--bg-subtle);
  }

  .act-card:last-child {
    border-bottom: none;
  }

  .act-card-link {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 15px;
    color: inherit;
    text-decoration: none;
    transition: background-color var(--transition-fast);
  }

  .act-card-link:hover,
  .act-card-link:active {
    background: var(--bg-hover);
  }

  .act-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .act-card-kind {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .act-card-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 12.5px;
    color: var(--text-muted);
  }

  .act-card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 6px;
    margin-top: 2px;
    border-top: 1px solid var(--bg-subtle);
    font-size: 12px;
    color: var(--text-muted);
  }

  .act-open-label {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-weight: 700;
    color: var(--brand-primary);
  }
}
</style>
