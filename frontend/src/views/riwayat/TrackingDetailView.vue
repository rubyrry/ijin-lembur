<template>
  <div>
    <div v-if="galat" class="notif notif-gagal">
      {{ galat }}
      <button class="tautan-kecil" @click="muat">Coba lagi</button>
    </div>

    <div v-if="memuat && !data" class="kosong">Memuat detail pengajuan...</div>

    <template v-else-if="data">
      <div class="kartu">
        <div class="detail-head">
          <div class="detail-head-top">
            <span class="type-tag" :class="data.jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
              {{ data.jenis_label }}
            </span>
            <StatusBadge size="sm" :status="statusTiket" :label="data.status_label" />
          </div>
          <div class="detail-head-tiket">{{ data.tiket }}</div>
        </div>

        <div class="profil-baris">
          <span class="k">Pengaju</span>
          <span class="v">
            {{ formatNama(data.pengaju_nama) || "-" }}
            <div class="meta">{{ data[data.jenis === "ijin" ? "pj_pengaju_nik" : "pl_pengaju_nik"] }}</div>
          </span>
        </div>
        <div class="profil-baris">
          <span class="k">Jenis</span>
          <span class="v">{{ data.jenis_nama || data.jenis_label }}</span>
        </div>
        <div class="profil-baris">
          <span class="k">Hari, Tanggal</span>
          <span class="v">{{ rentang }}</span>
        </div>
        <div v-if="teksJam" class="profil-baris">
          <span class="k">Jam</span>
          <span class="v">{{ teksJam }}</span>
        </div>
        <div class="profil-baris">
          <span class="k">Tipe</span>
          <span class="v">
            {{ (data.jenis === "ijin" ? data.pj_tipe : data.pl_tipe) === "kolektif"
              ? `Kolektif · ${daftar.length} karyawan`
              : "Mandiri" }}
          </span>
        </div>
        <div class="profil-baris" v-if="data.jenis === 'ijin' && keterangan">
          <span class="k">Keterangan</span>
          <span class="v">{{ keterangan }}</span>
        </div>
        <div class="profil-baris" v-if="data.alasan || data.pj_alasan">
          <span class="k">Alasan</span>
          <span class="v">{{ data.alasan || data.pj_alasan }}</span>
        </div>
        <div class="profil-baris">
          <span class="k">Diajukan</span>
          <span class="v">{{ waktu(data[data.jenis === "ijin" ? "pj_tanggal_buat" : "pl_tanggal_buat"]) }}</span>
        </div>
      </div>

      <div v-if="data.bisa_edit" class="notif notif-info">
        Pengajuan masih <strong>menunggu Atasan</strong> dan belum diproses. Anda dapat
        mengubah data pengajuan.
      </div>
      <div v-else-if="statusTiket === 'menunggu_atasan'" class="notif notif-info">
        Pengajuan sudah diproses Atasan (sebagian/seluruhnya), sehingga edit dikunci.
      </div>

      <div v-if="data.bisa_edit || bisaBagikanWa" class="aksi-baris" style="margin-bottom: 12px">
        <button v-if="data.bisa_edit" type="button" class="btn" @click="edit">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
          Edit Pengajuan
        </button>
        <div v-if="bisaBagikanWa" style="width: 100%">
          <p v-if="tujuanWa" class="wa-tujuan">
            Kirim ke: <strong>{{ tujuanWa }}</strong>
          </p>
          <button type="button" class="btn btn-wa" @click="bagikanWa">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M20.52 3.48A11.82 11.82 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.07 21.82h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.71.97.99-3.62-.24-.37a9.87 9.87 0 0 1-1.52-5.27c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.91 9.88zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
            </svg>
            Bagikan via WhatsApp
          </button>
        </div>
      </div>
      <!-- Tahapan approval -->
      <div class="judul-bagian">Tahapan Persetujuan</div>
      <div class="timeline">
        <div
          v-for="(t, idx) in tahapanTampil"
          :key="t.tahap"
          class="timeline-item"
          :class="`is-${t.visual}`"
        >
          <div class="timeline-rail">
            <span class="timeline-dot" aria-hidden="true">
              <svg v-if="t.visual === 'done'" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <svg v-else-if="t.visual === 'rejected'" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </span>
            <span
              v-if="idx < tahapanTampil.length - 1"
              class="timeline-line"
              :class="`fill-${t.lineFill}`"
              aria-hidden="true"
            >
              <span class="timeline-line-fill" />
            </span>
          </div>
          <div class="timeline-isi">
            <div class="atas">
              <span class="nomor">{{ t.label }}</span>
              <span class="badge" :class="t.badgeClass">{{ t.badgeText }}</span>
            </div>
            <div class="meta" v-if="t.oleh_nama || t.oleh_nik">
              Oleh: {{ formatNama(t.oleh_nama) || t.oleh_nik }}
            </div>
            <div class="meta" v-if="t.pada">Pada: {{ waktu(t.pada) }}</div>
            <div class="meta" v-if="t.catatan">Catatan: {{ bersihAlasan(t.catatan) }}</div>
            <div class="meta" v-if="t.visual === 'stopped'">Tidak diproses karena ditolak di tahap sebelumnya.</div>
            <div class="meta" v-else-if="t.status === 'menunggu'">Belum diproses.</div>
          </div>
        </div>
      </div>

      <!-- Keputusan rinci (per aksi, dikelompokkan per keputusan) -->
      <template v-if="(data.keputusan || []).length > 0">
        <div class="judul-bagian">Riwayat Keputusan</div>
        <div class="timeline">
          <div
            v-for="(k, idx) in data.keputusan"
            :key="idx"
            class="timeline-item"
            :class="k.status === 'setuju' ? 'is-done' : 'is-rejected'"
          >
            <div class="timeline-rail">
              <span class="timeline-dot" aria-hidden="true">
                <svg v-if="k.status === 'setuju'" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <svg v-else width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </span>
              <span
                v-if="idx < data.keputusan.length - 1"
                class="timeline-line"
                :class="k.status === 'setuju' ? 'fill-full' : ''"
                aria-hidden="true"
              >
                <span class="timeline-line-fill" />
              </span>
            </div>
            <div class="timeline-isi">
              <div class="atas">
                <span class="nomor">{{ k.tahap_label }}</span>
                <span class="badge" :class="k.status === 'setuju' ? 'badge-diterima' : 'badge-ditolak'">
                  {{ k.status_label }}<template v-if="(k.niks?.length || k.jumlah_nik) > 1"> · {{ k.niks?.length || k.jumlah_nik }} Orang</template>
                </span>
              </div>
              <div class="riwayat-grid">
                <span class="riwayat-lbl">Oleh</span>
                <span class="riwayat-val">{{ formatOleh(k.oleh_nama, k.oleh_nik) }}</span>
                <span class="riwayat-lbl">Waktu</span>
                <span class="riwayat-val">{{ waktu(k.pada) }}</span>
                <template v-if="k.alasan">
                  <span class="riwayat-lbl">Alasan</span>
                  <span class="riwayat-val">{{ bersihAlasan(k.alasan) }}</span>
                </template>
                <template v-if="k.catatan">
                  <span class="riwayat-lbl">Catatan</span>
                  <span class="riwayat-val">{{ bersihAlasan(k.catatan) }}</span>
                </template>
                <template v-if="k.niks?.length">
                  <span class="riwayat-lbl">Karyawan</span>
                  <div class="riwayat-val riwayat-kar-list">
                    <span v-for="(nama, j) in daftarNamaNik(k.niks)" :key="j">{{ nama }}</span>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Karyawan -->
      <div class="judul-bagian">Karyawan ({{ daftar.length }})</div>
      <div v-for="k in daftar" :key="k.nik" class="daftar-item">
        <div class="atas">
          <span class="nomor">{{ formatNama(k.nama) || k.nik }}</span>
          <span class="badge badge-menunggu" v-if="k.nomor_dokumen">Dokumen</span>
        </div>
        <div class="meta">{{ k.nik }} · {{ k.jabatan || "-" }} · {{ k.bagian || "-" }}</div>
        <div v-for="(r, i) in k.rincian || []" :key="i" class="meta">
          {{ formatTanggalDMY(r.tanggal) }}
          <span v-if="formatRentangJam(r.jam_mulai, r.jam_akhir)">
            · {{ formatRentangJam(r.jam_mulai, r.jam_akhir) }}
          </span>
          <span
            v-if="jenis === 'lembur'"
            class="badge"
            :class="r.panggilan ? 'badge-menunggu' : 'badge-netral'"
            style="margin-left: 4px"
          >
            {{ r.panggilan ? "Panggilan" : "Biasa" }}
          </span>
          <span v-if="r.keterangan"> · {{ r.keterangan }}</span>
        </div>
        <div class="meta" v-if="k.nomor_dokumen">Dokumen: {{ k.nomor_dokumen }}</div>
      </div>

      <!-- Lampiran -->
      <template v-if="data.lampiran">
        <div class="judul-bagian">Lampiran</div>
        <div class="kartu">
          <div class="lampiran-meta">
            <span>{{ data.lampiran.nama }} · {{ ukuran(data.lampiran.ukuran) }}</span>
          </div>
          <div v-if="galatLampiran" class="notif notif-gagal" style="margin-top: 8px">
            {{ galatLampiran }}
          </div>
          <div v-else-if="lampiranGambar" class="lampiran-frame">
            <img
              :src="lampiranUrl"
              alt="Lampiran pengajuan"
              class="gambar-lampiran"
              title="Klik untuk memperbesar"
              @click="pratinjauPenuh = true"
            />
          </div>
          <div v-if="lampiranUrl" class="lampiran-actions">
            <button
              v-if="lampiranGambar"
              type="button"
              class="btn-lampiran btn-lampiran-primary"
              @click="pratinjauPenuh = true"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
              Perbesar
            </button>
            <a
              :href="lampiranUrl"
              :download="data.lampiran.nama || 'lampiran'"
              class="btn-lampiran"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Unduh
            </a>
          </div>
        </div>
        <div
          v-if="pratinjauPenuh && lampiranUrl"
          class="lampiran-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau lampiran"
          @click.self="pratinjauPenuh = false"
        >
          <img :src="lampiranUrl" :alt="data.lampiran.nama || 'Lampiran pengajuan'" />
          <button type="button" class="lampiran-lightbox-tutup" @click="pratinjauPenuh = false">
            Tutup
          </button>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { pesanError } from "@/api/axios";
import StatusBadge from "@/components/StatusBadge.vue";
import { useAuthStore } from "@/stores/auth";
import { buatUrlWhatsapp, labelTujuanWa } from "@/composables/useWhatsapp";
import { formatNama, formatRentangHariDMY, formatTanggalDMY } from "@/utils/periode";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const jenis = computed(() => String(route.params.jenis || ""));
const tiket = computed(() => String(route.params.tiket || ""));

const data = ref<any>(null);
const memuat = ref(false);
const galat = ref("");
const galatLampiran = ref("");
const lampiranUrl = ref("");
const pratinjauPenuh = ref(false);

const daftar = computed<any[]>(() => data.value?.daftar_karyawan || []);
const statusTiket = computed(() =>
  String(data.value?.status || data.value?.pj_status || data.value?.pl_status || "")
);
const lampiranGambar = computed(
  () =>
    !!lampiranUrl.value &&
    String(data.value?.lampiran?.mime || "").startsWith("image/")
);
const rentangIso = computed(() => {
  const a = String(data.value?.tanggal_mulai || "").slice(0, 10);
  const b = String(data.value?.tanggal_akhir || "").slice(0, 10);
  if (!a) return "-";
  return b && b !== a ? `${a} s.d. ${b}` : a;
});
const rentang = computed(() =>
  formatRentangHariDMY(data.value?.tanggal_mulai, data.value?.tanggal_akhir)
);
const bisaBagikanWa = computed(() => {
  if (!data.value) return false;
  const st = String(data.value.status || data.value.pj_status || data.value.pl_status || "");
  const pengajuNik = String(
    data.value[data.value.jenis === "ijin" ? "pj_pengaju_nik" : "pl_pengaju_nik"] || ""
  );
  const sayaPengaju = pengajuNik === String(auth.profil?.nik || "");
  if (!sayaPengaju) return false;
  if (st === "menunggu_atasan") return true;
  if (st === "menunggu_manager") {
    // Hanya tampil bagi pengaju tanpa atasan langsung; bila Atasan sudah menyetujui, Atasan yang meneruskan via WA.
    const sudahDiputusAtasan = (data.value.keputusan || []).some(
      (k: any) => String(k.tahap) === "atasan"
    );
    return !sudahDiputusAtasan;
  }
  return false;
});
const tujuanWa = computed(() => {
  if (!bisaBagikanWa.value || !data.value) return "";
  const p = auth.profil;
  const st = String(data.value.status || data.value.pj_status || data.value.pl_status || "");
  if (st === "menunggu_manager") {
    return labelTujuanWa("Manager", p?.manager_nama, p?.manager_jenkel);
  }
  const peran =
    p?.atasan_nik && p?.manager_nik && p.atasan_nik === p.manager_nik
      ? "Atasan / Manager"
      : "Atasan";
  return labelTujuanWa(peran, p?.atasan_nama, p?.atasan_jenkel);
});
const teksJam = computed(() => {
  if (!data.value) return "";
  if (data.value.jenis === "ijin") {
    const a = jam(data.value.pj_jam);
    const b = jam(data.value.pj_jam2);
    if (!a && !b) return "";
    return a && b ? `${a} - ${b}` : a || b;
  }
  const unik = new Set<string>();
  for (const k of daftar.value) {
    for (const r of k.rincian || []) {
      const a = jam(r.jam_mulai);
      const b = jam(r.jam_akhir);
      if (a || b) unik.add(a && b ? `${a} - ${b}` : a || b);
    }
  }
  return [...unik].join(", ");
});
const KETERANGAN: Record<number, string> = { 0: "Sakit", 1: "Ijin", 2: "Alpha", 3: "Lain Lain" };
const keterangan = computed(() => {
  if (!data.value || data.value.jenis !== "ijin") return "";
  return KETERANGAN[Number(data.value.pj_keterangan)] || "";
});

function bersihAlasan(v: unknown) {
  return String(v || "").replace(/^[12]\.\s*/, "");
}

const tahapanTampil = computed(() => {
  const list: any[] = data.value?.tahapan || [];
  const idxTolak = list.findIndex((x) => x.status === "ditolak");
  const idxAktif = idxTolak >= 0 ? -1 : list.findIndex((x) => x.status === "menunggu" || x.status === "sebagian");

  return list.map((t, i) => {
    let visual: "done" | "rejected" | "active" | "stopped" | "idle" = "idle";
    let badgeText = t.status_label;
    let badgeClass = "badge-netral";

    if (t.status === "disetujui") {
      visual = "done";
      badgeClass = "badge-diterima";
    } else if (t.status === "ditolak") {
      visual = "rejected";
      badgeClass = "badge-ditolak";
    } else if (idxTolak >= 0 && i > idxTolak) {
      visual = "stopped";
      badgeText = "Dihentikan";
      badgeClass = "badge-netral";
    } else if (i === idxAktif) {
      visual = "active";
      badgeClass = "badge-menunggu";
    } else {
      visual = "idle";
      badgeClass = "badge-netral";
    }

    const next = list[i + 1];
    let lineFill: "none" | "half" | "full" = "none";
    if (visual === "done" && next) {
      if (next.status === "disetujui" || next.status === "ditolak") {
        lineFill = "full";
      } else {
        lineFill = "half";
      }
    }

    return { ...t, visual, badgeText, badgeClass, lineFill };
  });
});

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
function waktu(v: any) {
  const s = String(v || "");
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (!m) return s.slice(0, 10) || "-";
  return `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]} ${m[4]}:${m[5]}`;
}
function jam(v: any) {
  const s = String(v || "").slice(0, 8);
  return s && s !== "00:00:00" ? s.slice(0, 5) : "";
}
function formatRentangJam(mulai: any, akhir: any) {
  const a = jam(mulai);
  const b = jam(akhir);
  if (!a && !b) return "";
  return a && b ? `${a} - ${b}` : a || b;
}
function formatOleh(nama: unknown, nik: unknown) {
  const n = formatNama(nama);
  const k = String(nik || "").trim();
  if (n && k && n.toLowerCase() !== k.toLowerCase()) return `${n} (${k})`;
  return n || k || "-";
}
function daftarNamaNik(niks: any[]) {
  const peta = new Map<string, string>();
  for (const k of daftar.value) {
    const nama = formatNama(k?.nama);
    if (k?.nik && nama) peta.set(String(k.nik), nama);
  }
  return (niks || [])
    .map((nik) => {
      const s = String(nik || "").trim();
      const nama = peta.get(s);
      return nama ? `${nama} (${s})` : s;
    })
    .filter(Boolean);
}
function ukuran(v: any) {
  const n = Number(v || 0);
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function edit() {
  router.push({
    name: jenis.value === "lembur" ? "pengajuan-lembur" : "pengajuan-izin",
    query: { edit: tiket.value },
  });
}

async function muatLampiran() {
  galatLampiran.value = "";
  if (lampiranUrl.value) {
    URL.revokeObjectURL(lampiranUrl.value);
    lampiranUrl.value = "";
  }
  if (!data.value?.lampiran?.id) return;
  try {
    const res = await api.get(`/pengajuan/ijin/lampiran/${data.value.lampiran.id}`, {
      responseType: "blob",
    });
    lampiranUrl.value = URL.createObjectURL(res.data);
  } catch (err) {
    galatLampiran.value = pesanError(err);
  }
}

async function muat() {
  memuat.value = true;
  galat.value = "";
  try {
    const res = await api.get(
      `/tracking/pengajuan/${jenis.value}/${encodeURIComponent(tiket.value)}`
    );
    data.value = res.data.data;
    await muatLampiran();
  } catch (err) {
    galat.value = pesanError(err);
    data.value = null;
  } finally {
    memuat.value = false;
  }
}

function bagikanWa() {
  if (!data.value) return;
  const d = data.value;
  const status = String(d.status || d.pj_status || d.pl_status || "");
  const penerimaNama =
    status === "menunggu_manager"
      ? auth.profil?.manager_nama
      : auth.profil?.atasan_nama;
  const penerimaJenkel =
    status === "menunggu_manager"
      ? auth.profil?.manager_jenkel
      : auth.profil?.atasan_jenkel;

  const url = buatUrlWhatsapp({
    jenis: d.jenis === "lembur" ? "Lembur" : "Izin",
    tiket: String(d.tiket || ""),
    tipe: (d.jenis === "ijin" ? d.pj_tipe : d.pl_tipe) === "kolektif" ? "kolektif" : "mandiri",
    status,
    pengajuNama: d.pengaju_nama || auth.profil?.nama,
    pengajuNik: String(d[d.jenis === "ijin" ? "pj_pengaju_nik" : "pl_pengaju_nik"] || ""),
    penerimaNama,
    penerimaJenkel,
    tanggal: rentangIso.value,
    jenisIzin: d.jenis === "ijin" ? String(d.jenis_nama || "") : undefined,
    keterangan: d.jenis === "ijin" ? keterangan.value : undefined,
    rincian: d.jenis === "lembur" ? String(d.jenis_nama || "") : undefined,
    alasan: String(d.alasan || d.pj_alasan || "").trim(),
    jumlahKaryawan: daftar.value.length,
    adaLampiran: !!d.lampiran,
  });
  window.open(url, "_blank", "noopener");
}

onMounted(muat);
onUnmounted(() => {
  if (lampiranUrl.value) URL.revokeObjectURL(lampiranUrl.value);
});
</script>
