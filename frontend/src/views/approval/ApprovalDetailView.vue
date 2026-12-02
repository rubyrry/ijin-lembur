<template>
  <div>
    <div v-if="galat" class="notif notif-gagal">
      {{ galat }}
      <button class="tautan-kecil" @click="muat">Coba lagi</button>
    </div>
    <div v-if="pesan" class="notif notif-sukses">
      <div>{{ pesan }}</div>
      <div v-if="waUrl" class="notif-aksi">
        <a :href="waUrl" target="_blank" rel="noopener" class="tautan-kecil">Buka WhatsApp</a>
      </div>
    </div>
    <div v-if="memuat && !data" class="kosong">Memuat detail pengajuan...</div>

    <template v-else-if="data">
      <div class="kartu">
        <div class="detail-head">
          <div class="detail-head-top">
            <span class="type-tag" :class="jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
              {{ jenis === "lembur" ? "Lembur" : "Izin" }}
            </span>
            <StatusBadge size="sm" :status="statusValue" :label="statusLabel" />
          </div>
          <div class="detail-head-tiket">{{ tiket }}</div>
        </div>

        <div class="profil-baris">
          <span class="k">Pengaju</span>
          <span class="v">
            {{ formatNama(data.pengaju?.nama) || "-" }}
            <div class="meta">{{ data.pengaju?.nik }} · {{ data.pengaju?.pabrik || "-" }}</div>
          </span>
        </div>
        <div class="profil-baris">
          <span class="k">Jenis</span>
          <span class="v">{{ data.jenis_nama || (jenis === "ijin" ? "Izin" : "Lembur") }}</span>
        </div>
        <div class="profil-baris">
          <span class="k">Hari, Tanggal</span>
          <span class="v">{{ teksTanggal }}</span>
        </div>
        <div v-if="teksJam" class="profil-baris">
          <span class="k">Jam</span>
          <span class="v">{{ teksJam }}</span>
        </div>
        <div v-if="jenis === 'ijin' && keteranganLabel" class="profil-baris">
          <span class="k">Keterangan</span>
          <span class="v">{{ keteranganLabel }}</span>
        </div>
        <div class="profil-baris">
          <span class="k">Tipe</span>
          <span class="v">
            {{ (jenis === "ijin" ? data.pj_tipe : data.pl_tipe) === "kolektif"
              ? `Kolektif · ${daftar.length} karyawan`
              : "Mandiri" }}
          </span>
        </div>
        <div v-if="data.pj_alasan" class="profil-baris">
          <span class="k">Alasan</span>
          <span class="v">{{ data.pj_alasan }}</span>
        </div>
      </div>

      <template v-if="data.lampiran">
        <div class="judul-bagian">Lampiran</div>
        <div class="kartu">
          <div class="lampiran-meta">
            <span>{{ data.lampiran.nama }} · {{ ukuran(data.lampiran.ukuran) }}</span>
          </div>
          <div v-if="galatLampiran" class="notif notif-gagal" style="margin-top: 8px">
            {{ galatLampiran }}
          </div>
          <div
            v-else-if="lampiranUrl && String(data.lampiran.mime || '').startsWith('image/')"
            class="lampiran-frame"
          >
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
              v-if="String(data.lampiran.mime || '').startsWith('image/')"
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

      <div v-if="!bisaProses" class="notif notif-info">
        Pengajuan ini tidak berada pada tahap {{ labelPeran }} (status:
        {{ statusLabel }}). Tidak ada aksi yang bisa dilakukan.
      </div>
      <div v-if="bisaBagikanKeManager" style="margin-bottom: 12px">
        <p v-if="tujuanWaManager" class="wa-tujuan">
          Kirim ke: <strong>{{ tujuanWaManager }}</strong>
        </p>
        <button type="button" class="btn btn-wa" @click="bagikanKeManager">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.52 3.48A11.82 11.82 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.07 21.82h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.71.97.99-3.62-.24-.37a9.87 9.87 0 0 1-1.52-5.27c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.91 9.88zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
          </svg>
          Bagikan ke Manager via WhatsApp
        </button>
      </div>

      <div class="judul-bagian">Karyawan ({{ daftar.length }})</div>
      <div v-if="bisaPilihBanyak" style="display: flex; gap: 8px; margin-bottom: 10px">
        <button type="button" class="btn btn-kecil" @click="pilihSemua">Pilih semua</button>
        <button type="button" class="btn btn-kecil btn-netral" @click="dipilih = []">Kosongkan</button>
      </div>

      <component
        :is="bisaPilihBanyak && !sudahSetuju(k.nik) ? 'label' : 'div'"
        v-for="k in daftar"
        :key="k.nik"
        class="pilih-item"
        :class="{
          terpilih: bisaPilihBanyak && !sudahSetuju(k.nik) && dipilih.includes(k.nik),
          terkunci: !bisaPilihBanyak || sudahSetuju(k.nik),
        }"
      >
        <input
          v-if="bisaPilihBanyak && !sudahSetuju(k.nik)"
          type="checkbox"
          :checked="dipilih.includes(k.nik)"
          @change="toggle(k.nik)"
        />
        <span style="flex: 1">
          <span class="nama">{{ formatNama(k.nama) || k.nik }}</span>
          <span class="ket"> · {{ k.nik }}</span>
          <div v-if="k.jabatan || k.bagian" class="ket">
            {{ k.jabatan || "-" }} · {{ k.bagian || "-" }}
          </div>
          <div v-for="(r, i) in k.rincian || []" :key="i" class="ket">
            {{ teksTanggalRincian(r) }}
            <span v-if="teksJamRincian(r)"> · {{ teksJamRincian(r) }}</span>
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
          <div v-if="k.nomor_dokumen" class="ket">Dokumen: {{ k.nomor_dokumen }}</div>
          <span v-if="statusKaryawan(k.nik)" class="badge" :class="badgeKaryawan(k.nik)">
            {{ statusKaryawan(k.nik) }}
          </span>
        </span>
      </component>

      <template v-if="bisaProses">
        <div class="judul-bagian">Keputusan Anda ({{ labelPeran }})</div>
        <div class="kartu">
          <div class="field">
            <label>Catatan (opsional)</label>
            <textarea
              v-model="catatan"
              maxlength="160"
              placeholder="Catatan untuk pengaju / tahap berikutnya"
            ></textarea>
          </div>

          <template v-if="modeTolak">
            <div class="judul-bagian" style="margin-top: 0">Alasan Penolakan</div>
            <label class="pilih-item" :class="{ terpilih: alasan === '1' }">
              <input v-model="alasan" type="radio" value="1" />
              <span class="nama">Tidak Sesuai</span>
            </label>
            <label class="pilih-item" :class="{ terpilih: alasan === '2' }">
              <input v-model="alasan" type="radio" value="2" />
              <span class="nama">Melewati Jam</span>
            </label>
            <div style="display: flex; gap: 8px; margin-top: 12px">
              <button class="btn btn-arus" :disabled="proses" @click="modeTolak = false">
                Batal
              </button>
              <button
                class="btn"
                style="background: var(--merah)"
                :disabled="proses || !alasan"
                @click="kirim('tolak')"
              >
                {{ proses ? "Memproses..." : "Tolak Pengajuan" }}
              </button>
            </div>
          </template>

          <template v-else>
            <p v-if="perluTeruskanKeManager && tujuanWaManager" class="wa-tujuan">
              Kirim ke: <strong>{{ tujuanWaManager }}</strong>
            </p>
            <button
              class="btn"
              :disabled="proses || dipilih.length === 0"
              @click="kirim('setuju')"
            >
              {{ labelTombolSetuju }}
            </button>
            <button
              class="btn btn-arus"
              style="margin-top: 8px; color: var(--merah); border-color: var(--merah)"
              :disabled="proses"
              @click="modeTolak = true"
            >
              Tolak Pengajuan
            </button>
          </template>
        </div>
      </template>

      <template v-if="riwayatKeputusan.length > 0">
        <div class="judul-bagian">Riwayat Keputusan</div>
        <div class="timeline">
          <div
            v-for="(k, idx) in riwayatKeputusan"
            :key="k.kunci"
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
                v-if="idx < riwayatKeputusan.length - 1"
                class="timeline-line"
                :class="k.status === 'setuju' ? 'fill-full' : ''"
                aria-hidden="true"
              >
                <span class="timeline-line-fill" />
              </span>
            </div>
            <div class="timeline-isi">
              <div class="atas">
                <span class="nomor">{{ k.tahapLabel }}</span>
                <span
                  class="badge"
                  :class="k.status === 'setuju' ? 'badge-diterima' : 'badge-ditolak'"
                >
                  {{ k.status === "setuju" ? "Setuju" : "Tolak" }}<template v-if="k.karyawan.length > 1"> · {{ k.karyawan.length }} Orang</template>
                </span>
              </div>
              <div class="riwayat-grid">
                <span class="riwayat-lbl">Oleh</span>
                <span class="riwayat-val">{{ k.oleh }}</span>
                <span class="riwayat-lbl">Waktu</span>
                <span class="riwayat-val">{{ k.pada }}</span>
                <template v-if="k.alasan">
                  <span class="riwayat-lbl">Alasan</span>
                  <span class="riwayat-val">{{ k.alasan }}</span>
                </template>
                <template v-if="k.catatan">
                  <span class="riwayat-lbl">Catatan</span>
                  <span class="riwayat-val">{{ k.catatan }}</span>
                </template>
                <template v-if="k.karyawan.length">
                  <span class="riwayat-lbl">Karyawan</span>
                  <div class="riwayat-val riwayat-kar-list">
                    <span v-for="(nama, j) in k.karyawan" :key="j">{{ nama }}</span>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import api, { pesanError } from "@/api/axios";
import StatusBadge from "@/components/StatusBadge.vue";
import { buatUrlWhatsapp, labelTujuanWa } from "@/composables/useWhatsapp";
import { BULAN_PENUH, formatNama, formatTanggalDMY, formatTanggalHariDMY } from "@/utils/periode";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const peran = computed(() => String(route.params.peran || "atasan"));
const jenis = computed(() => String(route.params.jenis || "ijin"));
const tiket = computed(() => String(route.params.tiket || ""));

const data = ref<any>(null);
const memuat = ref(false);
const galat = ref("");
const pesan = ref("");
const waUrl = ref("");
const lampiranUrl = ref("");
const galatLampiran = ref("");
const pratinjauPenuh = ref(false);

const dipilih = ref<string[]>([]);
const catatan = ref("");
const alasan = ref("1");
const modeTolak = ref(false);
const proses = ref(false);

const statusKey = computed(() => (jenis.value === "ijin" ? "pj_status" : "pl_status"));
const statusValue = computed(() => String(data.value?.[statusKey.value] || ""));
const statusLabel = computed(
  () => data.value?.status_label || data.value?.[`${statusKey.value}_label`] || statusValue.value
);
const statusTahap = computed(() =>
  peran.value === "atasan" ? "menunggu_atasan" : "menunggu_manager"
);
const bisaProses = computed(() => !!data.value && statusValue.value === statusTahap.value);
const atasanSekaligusManager = computed(() => {
  if (peran.value !== "atasan" || !data.value) return false;
  const mgrNik = String(data.value.pengaju?.manager_nik || "").trim();
  const loginNik = String(auth.profil?.nik || "").trim();
  return !!mgrNik && !!loginNik && mgrNik === loginNik;
});
const labelPeran = computed(() =>
  atasanSekaligusManager.value
    ? "Atasan / Manager"
    : peran.value === "manager"
      ? "Manager"
      : "Atasan"
);
const perluTeruskanKeManager = computed(
  () => peran.value === "atasan" && !atasanSekaligusManager.value
);
const bisaBagikanKeManager = computed(
  () =>
    !!data.value &&
    perluTeruskanKeManager.value &&
    statusValue.value === "menunggu_manager"
);
const tujuanWaManager = computed(() =>
  data.value
    ? labelTujuanWa("Manager", data.value.pengaju?.manager_nama, data.value.pengaju?.manager_jenkel)
    : ""
);
const labelTombolSetuju = computed(() => {
  if (proses.value) return "Memproses...";
  if (perluTeruskanKeManager.value) {
    return daftar.value.length <= 1
      ? "Setujui & Bagikan ke WhatsApp"
      : `Setujui ${dipilih.value.length} Karyawan & Bagikan ke WhatsApp`;
  }
  return daftar.value.length <= 1 ? "Setujui" : `Setujui ${dipilih.value.length} Karyawan`;
});
const daftar = computed<any[]>(() => data.value?.daftar_karyawan || []);
const bisaPilihBanyak = computed(() => bisaProses.value && daftar.value.length > 1);

const petaApproval = computed(() => {
  const m = new Map<string, any>();
  for (const a of data.value?.approval || []) {
    if (String(a.pa_tahap) === peran.value) m.set(String(a.pa_nik), a);
  }
  return m;
});

const KETERANGAN: Record<number, string> = {
  0: "Sakit",
  1: "Ijin",
  2: "Alpha",
  3: "Lain Lain",
};
const keteranganLabel = computed(() => {
  if (!data.value || jenis.value !== "ijin") return "";
  return KETERANGAN[Number(data.value.pj_keterangan)] || "";
});

function tanggalDari(nilai: any) {
  return String(nilai || "").slice(0, 10);
}
function jamDari(nilai: any) {
  const s = String(nilai || "").slice(0, 8);
  return s && s !== "00:00:00" ? s.slice(0, 5) : "";
}

const daftarTanggal = computed(() => {
  if (!data.value) return [] as string[];
  if (jenis.value === "ijin") {
    const a = tanggalDari(data.value.pj_ij_tanggal);
    const b = tanggalDari(data.value.pj_ij_tanggal2);
    return a ? (b && b !== a ? [a, b] : [a]) : [];
  }
  const set = new Set<string>();
  for (const k of daftar.value) {
    for (const r of k.rincian || []) {
      const t = tanggalDari(r.tanggal);
      if (t) set.add(t);
    }
  }
  return [...set].sort();
});

const teksTanggalIso = computed(() => {
  const t = daftarTanggal.value;
  if (t.length === 0) return "-";
  return t.length === 1 ? t[0] : `${t[0]} s.d. ${t[t.length - 1]}`;
});

const teksTanggal = computed(() => {
  const t = daftarTanggal.value;
  if (t.length === 0) return "-";
  return t.length === 1
    ? formatTanggalHariDMY(t[0])
    : `${formatTanggalHariDMY(t[0])} s.d. ${formatTanggalHariDMY(t[t.length - 1])}`;
});

const teksJam = computed(() => {
  if (!data.value) return "";
  if (jenis.value === "ijin") {
    const a = jamDari(data.value.pj_jam);
    const b = jamDari(data.value.pj_jam2);
    if (!a && !b) return "";
    return a && b ? `${a} - ${b}` : a || b;
  }
  const unik = new Set<string>();
  for (const k of daftar.value) {
    for (const r of k.rincian || []) {
      const a = jamDari(r.jam_mulai);
      const b = jamDari(r.jam_akhir);
      if (a || b) unik.add(a && b ? `${a} - ${b}` : a || b);
    }
  }
  return [...unik].join(", ");
});

function teksTanggalRincian(r: any) {
  return formatTanggalDMY(r?.tanggal);
}
function formatWaktuPada(v: unknown) {
  const s = String(v || "");
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (!m) return formatTanggalDMY(s);
  return `${Number(m[3])} ${BULAN_PENUH[Number(m[2]) - 1]} ${m[1]} ${m[4]}:${m[5]}`;
}
function teksJamRincian(r: any) {
  const a = jamDari(r?.jam_mulai);
  const b = jamDari(r?.jam_akhir);
  if (!a && !b) return "";
  return a && b ? `${a} - ${b}` : a || b;
}

function ukuran(n: unknown) {
  const b = Number(n || 0);
  if (!b) return "-";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function kosongkanLampiran() {
  if (lampiranUrl.value) {
    URL.revokeObjectURL(lampiranUrl.value);
    lampiranUrl.value = "";
  }
}

async function muatLampiran() {
  galatLampiran.value = "";
  kosongkanLampiran();
  const id = data.value?.lampiran?.id;
  if (!id) return;
  try {
    const res = await api.get(`/pengajuan/ijin/lampiran/${id}`, {
      responseType: "blob",
    });
    lampiranUrl.value = URL.createObjectURL(res.data);
  } catch (err) {
    galatLampiran.value = pesanError(err);
  }
}

function labelTahap(t: string) {
  if (t === "atasan") return "Atasan";
  if (t === "manager") return "Manager";
  if (t === "hrd") return "HRD";
  return t;
}
function formatNamaNik(nama: unknown, nik: unknown) {
  const n = formatNama(nama);
  const k = String(nik || "").trim();
  if (n && k) return `${n} (${k})`;
  return n || k || "-";
}
function labelKaryawanApproval(a: any) {
  const nik = String(a?.pa_nik || "").trim();
  const nama = a?.pa_nama || daftar.value.find((k) => String(k.nik) === nik)?.nama;
  return formatNamaNik(nama, nik);
}
function labelOlehApproval(a: any) {
  const by = String(a?.pa_by || "").trim();
  const nama =
    a?.pa_by_nama ||
    (by && by === String(auth.profil?.nik || "").trim() ? auth.profil?.nama : "");
  return formatNamaNik(nama, by);
}

const riwayatKeputusan = computed(() => {
  const list: any[] = data.value?.approval || [];
  const urutan: Record<string, number> = { atasan: 1, manager: 2, hrd: 3 };
  const sorted = [...list].sort((a, b) => {
    const t = String(a.pa_pada || "").localeCompare(String(b.pa_pada || ""));
    if (t !== 0) return t;
    return (urutan[String(a.pa_tahap)] || 9) - (urutan[String(b.pa_tahap)] || 9);
  });

  const grup = new Map<string, any>();
  for (const a of sorted) {
    const status = Number(a.pa_status) === 1 ? "setuju" : "tolak";
    const alasanTeks = bersihAlasan(a.pa_alasan).trim();
    const catatanTeks = bersihAlasan(a.pa_catatan).trim();
    const by = String(a.pa_by || "").trim();
    const pada = String(a.pa_pada || "").trim();
    const kunci = [a.pa_tahap, status, alasanTeks, catatanTeks, by, pada].join("|");

    let item = grup.get(kunci);
    if (!item) {
      item = {
        kunci,
        tahapLabel: labelTahap(String(a.pa_tahap || "")),
        status,
        oleh: labelOlehApproval(a),
        pada: formatWaktuPada(a.pa_pada),
        alasan: alasanTeks,
        catatan: catatanTeks,
        karyawan: [] as string[],
      };
      grup.set(kunci, item);
    }
    item.karyawan.push(labelKaryawanApproval(a));
  }
  return [...grup.values()];
});
function bersihAlasan(v: unknown) {
  return String(v || "").replace(/^[12]\.\s*/, "");
}

function sudahSetuju(nik: string) {
  return Number(petaApproval.value.get(String(nik))?.pa_status) === 1;
}
function statusKaryawan(nik: string) {
  const a = petaApproval.value.get(String(nik));
  if (!a) return "";
  return Number(a.pa_status) === 1 ? "Disetujui" : "Ditolak";
}
function badgeKaryawan(nik: string) {
  return statusKaryawan(nik) === "Disetujui" ? "badge-diterima" : "badge-ditolak";
}

function toggle(nik: string) {
  if (!bisaProses.value || sudahSetuju(nik)) return;
  const i = dipilih.value.indexOf(nik);
  if (i >= 0) dipilih.value = dipilih.value.filter((x) => x !== nik);
  else dipilih.value = [...dipilih.value, nik];
}
function pilihSemua() {
  dipilih.value = daftar.value
    .map((k) => String(k.nik))
    .filter((n) => !sudahSetuju(n));
}

async function muat() {
  memuat.value = true;
  galat.value = "";
  try {
    const { data: res } = await api.get(
      `/approval/${peran.value}/${jenis.value}/${encodeURIComponent(tiket.value)}`
    );
    data.value = res.data;
    dipilih.value = (data.value.daftar_karyawan || [])
      .map((k: any) => String(k.nik))
      .filter((n: string) => !sudahSetuju(n));
    await muatLampiran();
  } catch (err) {
    galat.value = pesanError(err);
    data.value = null;
  } finally {
    memuat.value = false;
  }
}

function buatTautanWaManager(): string {
  const d = data.value;
  if (!d) return "";
  return buatUrlWhatsapp({
    jenis: jenis.value === "lembur" ? "Lembur" : "Izin",
    tiket: tiket.value,
    tipe: (jenis.value === "ijin" ? d.pj_tipe : d.pl_tipe) === "kolektif" ? "kolektif" : "mandiri",
    status: "menunggu_manager",
    pengajuNama: d.pengaju?.nama || "",
    pengajuNik: String(d.pengaju?.nik || ""),
    diteruskanOlehNama: auth.profil?.nama || "",
    penerimaNama: d.pengaju?.manager_nama || null,
    penerimaJenkel: d.pengaju?.manager_jenkel ?? null,
    tanggal: teksTanggalIso.value,
    jenisIzin: jenis.value === "ijin" ? String(d.jenis_nama || "") : undefined,
    keterangan: jenis.value === "ijin" ? keteranganLabel.value : undefined,
    rincian: jenis.value === "lembur" ? String(d.jenis_nama || "") : undefined,
    alasan: String(d.pj_alasan || "").trim(),
    jumlahKaryawan: daftar.value.length,
    adaLampiran: !!d.lampiran,
  });
}

function bagikanKeManager() {
  const url = buatTautanWaManager();
  if (!url) return;
  waUrl.value = url;
  window.open(url, "_blank", "noopener");
}

async function kirim(aksi: "setuju" | "tolak") {
  if (proses.value || !bisaProses.value) return;
  if (aksi === "setuju" && dipilih.value.length === 0) {
    galat.value = "Pilih minimal satu karyawan yang disetujui";
    return;
  }
  if (aksi === "tolak" && !alasan.value) {
    galat.value = "Alasan penolakan wajib dipilih";
    return;
  }

  proses.value = true;
  galat.value = "";
  pesan.value = "";
  waUrl.value = "";
  try {
    const body: Record<string, unknown> = {
      aksi,
      catatan: catatan.value.trim(),
    };
    if (aksi === "setuju") body.niks = dipilih.value;
    else body.alasan = alasan.value;

    const { data: res } = await api.post(
      `/approval/${peran.value}/${jenis.value}/${encodeURIComponent(tiket.value)}`,
      body
    );
    pesan.value = res.message || "Keputusan tersimpan";
    modeTolak.value = false;
    catatan.value = "";
    const lanjutWaManager =
      peran.value === "atasan" &&
      aksi === "setuju" &&
      !!res?.data?.lengkap &&
      String(res?.data?.status || "") === "menunggu_manager";
    await muat();
    if (lanjutWaManager) {
      bagikanKeManager();
    }
    await Promise.allSettled([auth.muatNotifikasi(), auth.muatDashboard()]);
  } catch (err) {
    galat.value = pesanError(err);
  } finally {
    proses.value = false;
  }
}

onMounted(muat);
onUnmounted(kosongkanLampiran);
</script>
