<template>
  <div>
    <div v-if="galat" class="notif notif-gagal">
      {{ galat }}
      <button class="tautan-kecil" @click="muat">Coba lagi</button>
    </div>

    <div v-if="memuat && items.length === 0" class="skeleton-stack" aria-busy="true" aria-label="Memuat notifikasi">
      <div v-for="n in 3" :key="n" class="skeleton-card">
        <div class="skeleton" style="width: 60%; height: 15px" />
        <div class="skeleton" style="width: 85%; height: 13px" />
      </div>
    </div>

    <template v-else>
      <div v-if="daftar.length > 0" class="notif-toolbar">
        <span class="notif-toolbar-info">
          {{ jumlahBelumDibaca > 0 ? `${jumlahBelumDibaca} belum dibaca` : "Semua notifikasi sudah dibaca" }}
        </span>
        <button
          v-if="jumlahBelumDibaca > 0"
          type="button"
          class="btn-baca-semua"
          @click="bacaSemua"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 6 7 17l-5-5" />
            <path d="m22 10-7.5 7.5L13 16" />
          </svg>
          <span>Tandai sudah dibaca</span>
        </button>
      </div>

      <button
        v-for="n in daftar"
        :key="n.id"
        type="button"
        class="daftar-item item-klik notif-item"
        :class="{ 'notif-baru': n.baru }"
        @click="buka(n)"
      >
        <div class="atas">
          <span class="nomor">
            <span v-if="n.baru" class="titik-baru" aria-label="Belum dibaca"></span>
            {{ n.jenis_label }} · {{ n.tiket }}
          </span>
          <span class="badge" :class="badgeKelas(n)">
            {{ n.kategori === "pending" ? "Menunggu" : adalahAutoAcc(n) ? "Diajukan" : n.status_label }}
          </span>
        </div>
        <div class="notif-judul">
          {{ formatJudul(n) }}
          <span v-if="n.baru" class="tag-baru">BARU</span>
        </div>
        <div class="meta">{{ formatPesan(n) }}</div>
        <div class="meta" v-if="n.untuk === 'peserta' && !adalahAutoAcc(n) && n.kategori !== 'diajukan'">
          Anda terdaftar pada pengajuan ini (bukan pengaju).
        </div>
        <div class="meta" v-else-if="n.untuk === 'atasan'">
          Pengajuan dari anggota tim Anda ({{ formatNama(n.pengaju_nama) || n.pengaju_nik }}).
        </div>
        <div class="meta" v-else-if="n.untuk === 'manager'">
          Pengajuan di unit Anda ({{ formatNama(n.pengaju_nama) || n.pengaju_nik }}).
        </div>
        <div class="meta" v-else-if="n.untuk === 'atasan_manager'">
          Pengajuan dari anggota tim / unit Anda ({{ formatNama(n.pengaju_nama) || n.pengaju_nik }}).
        </div>
        <div class="meta" v-if="n.nomor_dokumen">Dokumen: {{ n.nomor_dokumen }}</div>
        <div class="meta waktu">
          {{ waktu(n.pada) }}
          <Icon name="chevron-right" size="sm" />
        </div>
      </button>

      <div v-if="daftar.length === 0" class="kosong">Belum ada notifikasi 30 hari terakhir.</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useToast } from "@/composables/useToast";
import { pesanError } from "@/api/axios";
import Icon from "@/components/Icons.vue";
import { formatNama } from "@/utils/periode";

const auth = useAuthStore();
const router = useRouter();
const toast = useToast();

const memuat = ref(false);
const galat = ref("");
let timer: number | undefined;

const items = computed<any[]>(() => auth.notifikasi?.items || []);
const daftar = computed(() =>
  items.value.map((n) => ({ ...n, baru: !auth.notifDibaca.includes(String(n.id)) }))
);
const jumlahBelumDibaca = computed(() => daftar.value.filter((n) => n.baru).length);

function bacaSemua() {
  if (jumlahBelumDibaca.value === 0) return;
  auth.tandaiSemuaNotifDibaca();
  toast.success("Semua notifikasi ditandai sudah dibaca.", 2800);
}

function adalahAutoAcc(n: any) {
  return (
    n?.kategori === "keputusan" &&
    n?.status === "disetujui" &&
    bersihAlasan(n?.catatan).startsWith("Disetujui otomatis (")
  );
}

function formatJudul(n: any) {
  if (n.kategori === "pending") {
    const peranLabel =
      n.peran_label ||
      (n.atasan_sekaligus_manager ? "Atasan / Manager" : n.peran === "manager" ? "Manager" : "Atasan");
    return `Pengajuan ${n.jenis_label || ""} menunggu persetujuan Anda sebagai ${peranLabel}`.replace(/\s+/g, " ");
  }
  if (n.kategori === "diajukan") {
    const nama = formatNama(n.pengaju_nama) || n.pengaju_nik || "Rekan kerja";
    return `${nama} mengajukan ${n.jenis_label || "pengajuan"} untuk Anda`;
  }
  if (adalahAutoAcc(n)) {
    const tahap = String(n.judul || "").replace(/\s+menyetujui.*$/i, "").trim() || "Atasan";
    const jenis = n.jenis_label || "pengajuan";
    return n.untuk === "peserta"
      ? `${tahap} mengajukan ${jenis} untuk Anda`
      : `${tahap} mengajukan ${jenis}`;
  }
  return n.judul;
}

function bersihAlasan(v: unknown) {
  return String(v || "").replace(/^[12]\.\s*/, "").trim();
}

function formatDaftarOleh(v: unknown) {
  return String(v || "")
    .split(",")
    .map((x) => {
      const s = x.trim();
      if (!s) return "";
      if (/^hrd$/i.test(s)) return "HRD";
      return formatNama(s);
    })
    .filter(Boolean)
    .join(", ");
}

function formatPesan(n: any) {
  if (n.kategori === "pending") {
    const nama = formatNama(n.pengaju_nama) || n.pengaju_nik || "-";
    return `${nama} · ${Number(n.jumlah_karyawan || 0)} karyawan`;
  }
  if (n.kategori === "diajukan") {
    const nama = formatNama(n.pengaju_nama) || n.pengaju_nik || "-";
    return `Diajukan oleh ${nama}.`;
  }
  if (n.kategori === "keputusan") {
    const oleh = formatDaftarOleh(n.oleh) || "HRD";
    if (n.kategori === "diajukan") {
    const nama = formatNama(n.pengaju_nama) || n.pengaju_nik || "Rekan kerja";
    return `${nama} mengajukan ${n.jenis_label || "pengajuan"} untuk Anda`;
  }
  if (adalahAutoAcc(n)) {
      return `Diajukan oleh ${oleh} (disetujui otomatis pada tahap ini).`;
    }
    const setuju = n.status === "disetujui";
    let teks = n.langsung_hrd
      ? `${setuju ? "Disetujui" : "Ditolak"} langsung oleh ${oleh}${n.tanpa_tahap ? ` (tanpa melalui ${n.tanpa_tahap})` : ""}.`
      : setuju
        ? `Disetujui oleh ${oleh}.`
        : `Ditolak oleh ${oleh}.`;
    const alasan = bersihAlasan(n.alasan);
    const catatan = bersihAlasan(n.catatan);
    if (!setuju) {
      if (alasan) teks += ` Alasan: ${alasan}.`;
      if (catatan) teks += ` Catatan: ${catatan}`;
    } else if (n.nomor_dokumen) {
      teks += ` Dokumen ${n.nomor_dokumen} terbit.`;
    } else if (catatan) {
      teks += ` Catatan: ${catatan}`;
    }
    return teks;
  }
  if (n.kategori === "verifikasi_hrd") {
    const oleh = formatDaftarOleh(n.oleh) || "HRD";
    const ringkasan = String(n.ringkasan || "")
      .trim()
      .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");
    return ringkasan
      ? `Diperbarui oleh ${oleh}. ${ringkasan}`
      : `Data pengajuan diverifikasi/diperbarui oleh ${oleh}.`;
  }
  return String(n.pesan || "").replace(/Alasan:\s*[12]\.\s*/gi, "Alasan: ");
}

function badgeKelas(n: any) {
  if (n.kategori === "pending") return "badge-menunggu";
  if (n.kategori === "diajukan" || adalahAutoAcc(n)) return "badge-info";
  if (n.kategori === "verifikasi_hrd" || n.status === "diubah_hrd") return "badge-info";
  if (n.kategori === "batal_hrd" || n.status === "dibatalkan") return "badge-ditolak";
  if (n.status === "disetujui") return "badge-diterima";
  if (n.status === "ditolak") return "badge-ditolak";
  return "badge-menunggu";
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
function waktu(v: any) {
  const s = String(v || "");
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (!m) return s || "-";
  return `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]} ${m[4]}:${m[5]}`;
}

function buka(n: any) {
  if (!n?.id) return;
  auth.tandaiNotifDibaca(String(n.id));
  if (n.tautan) router.push(n.tautan);
}

async function muat() {
  memuat.value = true;
  galat.value = "";
  try {
    await auth.muatNotifikasi();
  } catch (err) {
    galat.value = pesanError(err);
  } finally {
    memuat.value = false;
  }
}

onMounted(() => {
  muat();
  timer = window.setInterval(muat, 30000);
});
onUnmounted(() => {
  if (timer) window.clearInterval(timer);
});
</script>

<style scoped>
.notif-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.notif-toolbar-info {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.btn-baca-semua {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  color: var(--brand-soft-text);
  font-size: 12.5px;
  font-weight: 700;
  font-family: inherit;
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.btn-baca-semua:hover {
  background: var(--brand-soft);
  border-color: var(--brand-primary);
}
</style>
