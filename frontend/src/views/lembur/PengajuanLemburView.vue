<template>
  <div>
    <h1 class="judul-halaman">Ajukan Lembur</h1>
    <p class="sub-halaman">Isi rincian waktu dan pekerjaan.</p>

    <!-- Toggle Mandiri / Kolektif -->
    <div class="tab-bar is-sliding" :class="{ 'is-second': tipe === 'kolektif' }">
      <span class="tab-slider" aria-hidden="true" />
      <button
        type="button"
        :class="{ aktif: tipe === 'mandiri' }"
        :disabled="modeEdit"
        @click="gantiTipe('mandiri')"
      >
        Mandiri
      </button>
      <button
        type="button"
        :class="{ aktif: tipe === 'kolektif' }"
        :disabled="modeEdit"
        @click="gantiTipe('kolektif')"
      >
        Kolektif
      </button>
    </div>

    <div v-if="modeEdit" class="notif notif-info">
      <strong>Ubah pengajuan {{ tiketEdit }}</strong> — perubahan hanya dapat dilakukan
      selama masih menunggu persetujuan Atasan.
      <button class="tautan-kecil" @click="batalEdit">Batal</button>
    </div>
    <div v-if="modeEdit && !bisaEdit" class="notif notif-gagal">
      Pengajuan ini sudah diproses Atasan sehingga tidak dapat diedit.
    </div>
    <div v-if="sukses" class="notif notif-sukses">
      <div>{{ sukses }}</div>
      <div v-if="tiketTerakhir || waUrl" class="notif-aksi">
        <router-link
          v-if="tiketTerakhir"
          :to="{ name: 'tracking-detail', params: { jenis: 'lembur', tiket: tiketTerakhir } }"
          class="tautan-kecil"
        >
          Lihat Status Tiket
        </router-link>
        <span v-if="tiketTerakhir && waUrl" aria-hidden="true">·</span>
        <a
          v-if="waUrl"
          :href="waUrl"
          target="_blank"
          rel="noopener"
          class="tautan-kecil"
        >
          Buka WhatsApp
        </a>
      </div>
    </div>
    <div v-if="gagal" class="notif notif-gagal">{{ galat }}</div>

    <Transition name="tab-fade" mode="out-in">
    <form ref="formEl" :key="tipe" class="kartu" novalidate @submit.prevent="kirim">
      <div class="wajib-catatan"><span class="bintang">*</span> Wajib diisi</div>

      <!-- Kolektif: satu tanggal + pabrik + filter bertingkat -->
      <template v-if="tipe === 'kolektif'">
        <div class="field" :class="{ 'is-error': cobaKirim && !tanggalKolektif }">
          <label class="wajib">Tanggal Lembur</label>
          <AppDateTimeInput v-model="tanggalKolektif" type="date" show-day required />
          <div v-if="cobaKirim && !tanggalKolektif" class="field-error">Tanggal lembur wajib diisi.</div>
        </div>
        <div class="field" :class="{ 'is-error': cobaKirim && !filter.pabrik }">
          <label class="wajib">Pabrik</label>
          <AppSelect
            v-model="filter.pabrik"
            placeholder="Pilih pabrik"
            aria-label="Pabrik"
            :options="opsiPabrik"
            @change="gantiPabrik"
          />
          <div v-if="cobaKirim && !filter.pabrik" class="field-error">Pabrik wajib dipilih.</div>
          <div class="bantuan">Manager pada pabrik inilah yang berhak approve berdasarkan unit.</div>
        </div>

        <div class="baris-form">
          <div class="field">
            <label>Departemen</label>
            <AppSelect
              v-model="filter.departemen"
              aria-label="Departemen"
              :options="opsiDepartemen"
              @change="gantiFilter"
            />
          </div>
          <div class="field">
            <label>Jabatan</label>
            <AppSelect
              v-model="filter.jabatan"
              aria-label="Jabatan"
              :options="opsiJabatan"
              @change="gantiFilter"
            />
          </div>
        </div>

        <div class="field">
          <label>Bagian</label>
          <AppSelect
            v-model="filter.bagian"
            aria-label="Bagian"
            :options="opsiBagian"
          />
        </div>
      </template>

      <div class="field">
        <label>Jenis Kerja</label>
        <input
          v-model="jenisKerja"
          type="text"
          maxlength="100"
          placeholder="Uraian pekerjaan lembur"
        />
      </div>

      <!-- ── MODE KOLEKTIF: popup pemilih karyawan + jam/uraian default + daftar karyawan ── -->
      <template v-if="tipe === 'kolektif'">
        <div class="field" :class="{ 'is-error': cobaKirim && baris.length === 0 }">
          <label class="wajib">Pilih Karyawan</label>
          <KaryawanPickerModal
            :pabrik="filter.pabrik"
            :pabrik-label="labelPabrik"
            :departemen="filter.departemen"
            :departemen-label="labelDepartemen"
            :jabatan="filter.jabatan"
            :jabatan-label="labelJabatan"
            :bagian="filter.bagian"
            :selected-items="selectedKaryawan"
            :disabled="!filter.pabrik"
            @confirm="terapkanPilihanKaryawan"
          />
          <div class="bantuan">
            Klik untuk membuka daftar karyawan sesuai filter pabrik/departemen/jabatan/bagian di atas.
          </div>
          <div v-if="cobaKirim && baris.length === 0" class="field-error">
            Minimal satu karyawan wajib dipilih.
          </div>
        </div>

        <div class="rincian">
          <div class="field" style="margin-bottom:0">
            <label>Jam &amp; Uraian Default (untuk pengisian massal)</label>
            <div class="jam-sebaris">
              <div class="field">
                <label>Jam Mulai</label>
                <AppDateTimeInput v-model="bawaan.jam_mulai" type="time" />
              </div>
              <div class="field">
                <label>Jam Selesai</label>
                <AppDateTimeInput v-model="bawaan.jam_akhir" type="time" />
              </div>
            </div>
            <div class="field" style="margin-bottom:8px">
              <label>Uraian Pekerjaan</label>
              <input
                v-model="bawaan.keterangan"
                type="text"
                maxlength="200"
                placeholder="Opsional, bisa disesuaikan per orang di bawah"
              />
            </div>
            <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:0">
              <input v-model="bawaan.panggilan" type="checkbox" />
              Panggil (lembur dipanggil)
            </label>
            <button
              v-if="baris.length > 0"
              type="button"
              class="btn-terapkan-semua"
              :class="{ 'is-done': !!terapkanInfo }"
              @click="terapkanDefaultKeSemua"
            >
              <svg v-if="terapkanInfo" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                <polyline points="9 14 12 17 15 14" />
                <line x1="12" y1="11" x2="12" y2="17" />
              </svg>
              <span>{{ terapkanInfo || `Terapkan ke semua daftar di bawah (${baris.length} orang)` }}</span>
            </button>
          </div>
        </div>

        <div class="field">
          <div class="baris-aksi" style="align-items:center;justify-content:space-between;margin-bottom:8px">
            <label class="wajib" style="margin:0">Daftar Karyawan Lembur ({{ baris.length }})</label>
            <button
              v-if="baris.length > 1"
              type="button"
              class="btn-hapus-semua"
              @click="baris = []"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
              </svg>
              <span>Hapus semua</span>
            </button>
          </div>

          <div v-if="baris.length === 0" class="bantuan" style="margin-top:4px">
            Belum ada karyawan dipilih. Klik <strong>Cari &amp; pilih karyawan</strong> di atas.
          </div>

          <TransitionGroup name="list-item" tag="div">
            <div v-for="(b, i) in baris" :key="b.nik || i" class="rincian">
              <div class="baris-aksi" style="align-items:center;justify-content:space-between;margin-bottom:8px">
                <div>
                  <strong>{{ formatNama(b.nama) || b.nik }}</strong>
                  <span class="bantuan" style="margin-left:6px">{{ b.nik }}</span>
                </div>
                <button class="btn-hapus" type="button" @click="hapusBaris(i)">Hapus</button>
              </div>

              <div class="jam-sebaris">
                <div class="field" :class="{ 'is-error': cobaKirim && !b.jam_mulai }">
                  <label class="wajib">Jam Mulai</label>
                  <AppDateTimeInput v-model="b.jam_mulai" type="time" required />
                  <div v-if="cobaKirim && !b.jam_mulai" class="field-error">Jam mulai wajib diisi.</div>
                </div>
                <div class="field" :class="{ 'is-error': cobaKirim && !b.jam_akhir }">
                  <label class="wajib">Jam Selesai</label>
                  <AppDateTimeInput v-model="b.jam_akhir" type="time" required />
                  <div v-if="cobaKirim && !b.jam_akhir" class="field-error">Jam selesai wajib diisi.</div>
                </div>
              </div>

              <div class="field" style="margin-bottom:8px">
                <label>Uraian Pekerjaan</label>
                <input v-model="b.keterangan" type="text" maxlength="200" placeholder="Tuliskan pekerjaan lembur" />
              </div>

              <label style="display:flex;gap:8px;align-items:center;font-size:13px">
                <input v-model="b.panggilan" type="checkbox" />
                Panggil (lembur dipanggil)
              </label>
            </div>
          </TransitionGroup>
        </div>
      </template>

      <!-- ── MODE MANDIRI: daftar tanggal lembur sendiri ── -->
      <div v-else class="field">
        <label class="wajib">Daftar Lembur</label>

        <div v-for="(b, i) in baris" :key="i" class="rincian">
          <div class="field" :class="{ 'is-error': cobaKirim && !b.tanggal }" style="margin-bottom:8px">
            <label class="wajib">Tanggal</label>
            <AppDateTimeInput v-model="b.tanggal" type="date" show-day required />
            <div v-if="cobaKirim && !b.tanggal" class="field-error">Tanggal wajib diisi.</div>
          </div>

          <div class="jam-sebaris">
            <div class="field" :class="{ 'is-error': cobaKirim && !b.jam_mulai }">
              <label class="wajib">Jam Mulai</label>
              <AppDateTimeInput v-model="b.jam_mulai" type="time" required />
              <div v-if="cobaKirim && !b.jam_mulai" class="field-error">Jam mulai wajib diisi.</div>
            </div>
            <div class="field" :class="{ 'is-error': cobaKirim && !b.jam_akhir }">
              <label class="wajib">Jam Selesai</label>
              <AppDateTimeInput v-model="b.jam_akhir" type="time" required />
              <div v-if="cobaKirim && !b.jam_akhir" class="field-error">Jam selesai wajib diisi.</div>
            </div>
          </div>

          <div class="field" style="margin-bottom:8px">
            <label>Uraian Pekerjaan</label>
            <input v-model="b.keterangan" type="text" maxlength="200" placeholder="Tuliskan pekerjaan lembur" />
          </div>

          <label style="display:flex;gap:8px;align-items:center;font-size:13px">
            <input v-model="b.panggilan" type="checkbox" />
            Panggil (lembur dipanggil)
          </label>

          <button
            v-if="baris.length > 1"
            class="btn-hapus"
            style="margin-top:8px"
            type="button"
            @click="hapusBaris(i)"
          >
            Hapus baris
          </button>
        </div>

        <button class="btn-tambah" type="button" @click="tambahBaris">
          <Icon name="plus" size="sm" /> Tambah tanggal lembur
        </button>
      </div>

      <div v-if="tipe === 'kolektif' && cek?.perlu_otorisasi" class="notif notif-info">
        Tanggal <strong>{{ formatTanggalDMY(tanggalKolektif) }}</strong> sudah lewat
        <strong>{{ cek?.selisih_hari }} hari</strong> dari hari ini. Pengajuan tetap dapat dikirim
        dan akan diperiksa saat persetujuan atasan.
      </div>

      <div v-if="modeEdit && peringatanEdit" class="notif notif-info">
        {{ peringatanEdit }}
      </div>

      <div v-if="gagal" class="notif notif-gagal" role="alert">{{ galat }}</div>

      <p v-if="!modeEdit && tujuanWa" class="wa-tujuan">
        Kirim ke: <strong>{{ tujuanWa }}</strong>
      </p>

      <button
        class="btn"
        :class="{ 'is-belum-lengkap': !formLengkap && !memuat }"
        :aria-disabled="!formLengkap"
        type="submit"
        :disabled="memuat || (modeEdit && !bisaEdit)"
      >
        {{
          memuat
            ? modeEdit
              ? "Menyimpan..."
              : "Mengirim..."
            : modeEdit
              ? "Perbarui Pengajuan"
              : "Kirim & Bagikan ke WhatsApp"
        }}
      </button>
    </form>
    </Transition>

    <div class="catatan">
      Alur: Karyawan → Atasan → Manager → HRD (karyawan tanpa atasan langsung ke Manager;
      pengajuan mandiri Manager langsung ke HRD). Nomor SPL (LEM.xxx) terbit setelah HRD
      menyetujui.
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { pesanError } from "@/api/axios";
import { useAuthStore } from "@/stores/auth";
import { buatUrlWhatsapp, labelTujuanWa } from "@/composables/useWhatsapp";
import Icon from "@/components/Icons.vue";
import AppSelect from "@/components/AppSelect.vue";
import AppDateTimeInput from "@/components/AppDateTimeInput.vue";
import KaryawanPickerModal, { type KaryawanPickerItem } from "@/components/KaryawanPickerModal.vue";
import { formatNama, formatTanggalDMY } from "@/utils/periode";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const formEl = ref<HTMLFormElement | null>(null);
const cobaKirim = ref(false);

interface Baris {
  nik: string;
  nama: string;
  tanggal: string;
  jam_mulai: string;
  jam_akhir: string;
  keterangan: string;
  panggilan: boolean;
}

const tipe = ref<"mandiri" | "kolektif">("mandiri");
const memuat = ref(false);
const sukses = ref("");
const tiketTerakhir = ref("");
const waUrl = ref("");
const gagal = ref(false);
const galat = ref("");

const tanggalKolektif = ref("");
const filter = reactive({ pabrik: "", departemen: "", jabatan: "", bagian: "" });
const bawaan = reactive({ jam_mulai: "", jam_akhir: "", keterangan: "", panggilan: false });
const jenisKerja = ref("");

interface Opsi { kode: string; nama: string }
const daftarPabrik = ref<{ kode: string; nama: string; manager_nik: string | null; manager_nama: string | null }[]>([]);
const daftarDepartemen = ref<Opsi[]>([]);
const daftarJabatan = ref<Opsi[]>([]);
const daftarBagian = ref<string[]>([]);

const opsiPabrik = computed(() =>
  daftarPabrik.value.map((p) => ({
    value: p.kode,
    label: p.nama,
    sub: p.manager_nik ? `Manager: ${formatNama(p.manager_nama)}` : undefined,
  }))
);
const opsiDepartemen = computed(() => [
  { value: "", label: "Semua Departemen" },
  ...daftarDepartemen.value.map((d) => ({ value: d.kode, label: d.nama })),
]);
const opsiJabatan = computed(() => [
  { value: "", label: "Semua Jabatan" },
  ...daftarJabatan.value.map((j) => ({ value: j.kode, label: j.nama })),
]);
const opsiBagian = computed(() => [
  { value: "", label: "Semua Bagian" },
  ...daftarBagian.value.map((b) => ({ value: b, label: b })),
]);

const labelPabrik = computed(
  () => daftarPabrik.value.find((p) => p.kode === filter.pabrik)?.nama || ""
);
const labelDepartemen = computed(
  () => daftarDepartemen.value.find((d) => d.kode === filter.departemen)?.nama || ""
);
const labelJabatan = computed(
  () => daftarJabatan.value.find((j) => j.kode === filter.jabatan)?.nama || ""
);

const baris = ref<Baris[]>([barisKosong()]);
const selectedKaryawan = computed<KaryawanPickerItem[]>(() =>
  baris.value.filter((b) => b.nik).map((b) => ({ nik: b.nik, nama: b.nama }))
);

const modeEdit = computed(() => !!route.query.edit);
const tiketEdit = computed(() => String(route.query.edit || ""));
const bisaEdit = ref(true);
const peringatanEdit = ref("");

const cek = ref<{ tanggal: string; selisih_hari: number; perlu_otorisasi: boolean } | null>(null);

const formLengkap = computed(() => {
  if (baris.value.length === 0) return false;
  if (tipe.value === "kolektif") {
    if (!tanggalKolektif.value || !filter.pabrik) return false;
    return baris.value.every((b) => !!b.nik && !!b.jam_mulai && !!b.jam_akhir);
  }
  return baris.value.every((b) => !!b.tanggal && !!b.jam_mulai && !!b.jam_akhir);
});

const tujuanWa = computed(() => {
  const p = auth.profil;
  if (!p) return "";
  if (p.atasan_nama) {
    const peran =
      p.atasan_nik && p.manager_nik && p.atasan_nik === p.manager_nik
        ? "Atasan / Manager"
        : "Atasan";
    return labelTujuanWa(peran, p.atasan_nama, p.atasan_jenkel);
  }
  if (!auth.punyaRole("manager") && p.manager_nama) {
    return labelTujuanWa("Manager", p.manager_nama, p.manager_jenkel);
  }
  return "";
});

async function muatCek() {
  if (tipe.value !== "kolektif" || !tanggalKolektif.value) {
    cek.value = null;
    return;
  }
  try {
    const { data } = await api.get("/pengajuan/lembur/cek-otorisasi", {
      params: { tanggal: tanggalKolektif.value },
    });
    cek.value = data.data;
  } catch {
    cek.value = null;
  }
}

watch(tanggalKolektif, muatCek);
watch(tipe, muatCek);

function barisKosong(): Baris {
  return {
    nik: "",
    nama: "",
    tanggal: "",
    jam_mulai: "",
    jam_akhir: "",
    keterangan: "",
    panggilan: false,
  };
}

function gantiTipe(t: "mandiri" | "kolektif") {
  if (modeEdit.value) return;
  tipe.value = t;
  cobaKirim.value = false;
  sukses.value = "";
  tiketTerakhir.value = "";
  waUrl.value = "";
  gagal.value = false;
  baris.value = t === "kolektif" ? [] : [barisKosong()];
  cek.value = null;
  filter.pabrik = "";
  filter.departemen = "";
  filter.jabatan = "";
  filter.bagian = "";
  daftarDepartemen.value = [];
  daftarBagian.value = [];
  if (t === "kolektif") void muatBertingkat();
}

async function gantiPabrik() {
  filter.departemen = "";
  filter.jabatan = "";
  filter.bagian = "";
  await muatBertingkat();
}

async function gantiFilter() {
  filter.bagian = "";
  await muatBertingkat();
}

function jamInput(v: unknown): string {
  const s = String(v || "").slice(0, 8);
  return s && s !== "00:00:00" ? s.slice(0, 5) : "";
}

async function muatEdit() {
  memuat.value = true;
  gagal.value = false;
  galat.value = "";
  peringatanEdit.value = "";
  try {
    const { data } = await api.get(
      `/tracking/pengajuan/lembur/${encodeURIComponent(tiketEdit.value)}`
    );
    const d = data.data;
    bisaEdit.value = !!d.bisa_edit;
    tipe.value = d.pl_tipe === "kolektif" ? "kolektif" : "mandiri";
    jenisKerja.value = d.pl_jenis_kerja || "";
    filter.pabrik = d.pl_pab_kode || "";
    filter.departemen = "";
    filter.jabatan = "";
    filter.bagian = d.pl_bagian || "";
    tanggalKolektif.value = String(d.pl_tanggal || d.tanggal_mulai || "").slice(0, 10);

    const karyawan = Array.isArray(d.daftar_karyawan) ? d.daftar_karyawan : [];
    const barisBaru: Baris[] = [];
    const semuaTanggal = new Set<string>();

    for (const k of karyawan) {
      const rincian = Array.isArray(k.rincian) ? k.rincian : [];
      for (const r of rincian) {
        semuaTanggal.add(String(r.tanggal || "").slice(0, 10));
        barisBaru.push({
          nik: String(k.nik),
          nama: k.nama || String(k.nik),
          tanggal: String(r.tanggal || "").slice(0, 10),
          jam_mulai: jamInput(r.jam_mulai),
          jam_akhir: jamInput(r.jam_akhir),
          keterangan: r.keterangan || "",
          panggilan: !!r.panggilan,
        });
      }
    }

    baris.value = barisBaru.length > 0 ? barisBaru : tipe.value === "kolektif" ? [] : [barisKosong()];

    if (tipe.value === "kolektif") {
      const tanggalUnik = [...semuaTanggal].filter(Boolean);
      if (!tanggalKolektif.value && tanggalUnik.length > 0) tanggalKolektif.value = tanggalUnik[0];
      if (tanggalUnik.length > 1) {
        peringatanEdit.value =
          "Tiket ini memuat lebih dari satu tanggal lembur. Form edit kolektif hanya " +
          "mendukung satu tanggal, yaitu " + formatTanggalDMY(tanggalKolektif.value) + ". Periksa kembali sebelum menyimpan.";
      }
    }

    if (!d.bisa_edit) {
      peringatanEdit.value = d.status_label + " — pengajuan sudah diproses, hanya dapat dilihat.";
    }
  } catch (err) {
    gagal.value = true;
    galat.value = pesanError(err);
    bisaEdit.value = false;
  } finally {
    memuat.value = false;
  }
}

function batalEdit() {
  router.push({ name: "riwayat-pengajuan" });
}

function tambahBaris() {
  baris.value.push(barisKosong());
}

function hapusBaris(i: number) {
  baris.value.splice(i, 1);
}

const terapkanInfo = ref("");
let terapkanTimer: number | undefined;

function terapkanDefaultKeSemua() {
  for (const b of baris.value) {
    if (bawaan.jam_mulai) b.jam_mulai = bawaan.jam_mulai;
    if (bawaan.jam_akhir) b.jam_akhir = bawaan.jam_akhir;
    if (bawaan.keterangan) b.keterangan = bawaan.keterangan;
    b.panggilan = bawaan.panggilan;
  }
  terapkanInfo.value = `Diterapkan ke ${baris.value.length} karyawan`;
  window.clearTimeout(terapkanTimer);
  terapkanTimer = window.setTimeout(() => {
    terapkanInfo.value = "";
  }, 1800);
}

function buatBarisKaryawan(k: { nik: string; nama: string }): Baris {
  return {
    nik: k.nik,
    nama: k.nama,
    tanggal: tanggalKolektif.value,
    jam_mulai: bawaan.jam_mulai,
    jam_akhir: bawaan.jam_akhir,
    keterangan: bawaan.keterangan,
    panggilan: bawaan.panggilan,
  };
}

function terapkanPilihanKaryawan(items: KaryawanPickerItem[]) {
  const lama = new Map(baris.value.map((b) => [b.nik, b]));
  baris.value = items.map((k) => lama.get(k.nik) || buatBarisKaryawan(k));
}

async function muatMaster() {
  const [p, j] = await Promise.all([
    api.get("/master/pabrik"),
    api.get("/master/jabatan"),
  ]);
  daftarPabrik.value = p.data.data;
  daftarJabatan.value = j.data.data;
}

/** Opsi Departemen & Bagian mengikuti Pabrik → Jabatan → Departemen. */
async function muatBertingkat() {
  if (tipe.value !== "kolektif" || !filter.pabrik) {
    daftarDepartemen.value = [];
    daftarBagian.value = [];
    return;
  }
  const params: Record<string, string> = { pabrik: filter.pabrik };
  const [d, b] = await Promise.all([
    api.get("/master/departemen", { params }),
    api.get("/master/bagian", {
      params: {
        pabrik: filter.pabrik,
        departemen: filter.departemen,
        jabatan: filter.jabatan,
      },
    }),
  ]);
  daftarDepartemen.value = d.data.data;
  daftarBagian.value = b.data.data;
  if (filter.bagian && !daftarBagian.value.includes(filter.bagian)) {
    daftarBagian.value.push(filter.bagian);
  }
}

function jamLengkap(v: string): string {
  if (!v) return "00:00:00";
  return /^\d{1,2}:\d{2}$/.test(v) ? `${v}:00` : v;
}

async function arahkanKeErrorPertama() {
  await nextTick();
  const target = formEl.value?.querySelector<HTMLElement>(".field.is-error");
  if (!target) return;
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  const kontrol = target.querySelector<HTMLElement>("input, textarea, button");
  kontrol?.focus({ preventScroll: true });
}

async function kirim() {
  if (!formLengkap.value) {
    cobaKirim.value = true;
    await arahkanKeErrorPertama();
    return;
  }

  memuat.value = true;
  gagal.value = false;
  sukses.value = "";
  tiketTerakhir.value = "";
  waUrl.value = "";
  try {
    const detail = baris.value.map((b) => ({
      nik: tipe.value === "mandiri" ? undefined : b.nik,
      tanggal: tipe.value === "mandiri" ? b.tanggal : tanggalKolektif.value,
      jam_mulai: jamLengkap(b.jam_mulai),
      jam_akhir: jamLengkap(b.jam_akhir),
      keterangan: b.keterangan,
      panggilan: b.panggilan ? 1 : 0,
    }));

    const body: Record<string, unknown> = { tipe: tipe.value, detail, jenis_kerja: jenisKerja.value };
    if (tipe.value === "kolektif") {
      body.tanggal = tanggalKolektif.value;
      body.pabrik = filter.pabrik;
      body.bagian = filter.bagian;
    }

    const { data } = modeEdit.value
      ? await api.put(`/pengajuan/lembur/${encodeURIComponent(tiketEdit.value)}`, body)
      : await api.post("/pengajuan/lembur", body);
    const tiket = String(data?.data?.tiket || "").trim();
    if (!data?.success || (!modeEdit.value && !tiket)) {
      throw new Error(data?.message || "Pengajuan lembur gagal tersimpan.");
    }
    sukses.value = data.message;
    tiketTerakhir.value = tiket;

    if (modeEdit.value) {
      router.push({ name: "tracking-detail", params: { jenis: "lembur", tiket: tiketEdit.value } });
      return;
    }

    const semuaTgl = detail.map((d) => d.tanggal).filter(Boolean).sort();
    const rentangTgl =
      semuaTgl.length > 1 && semuaTgl[0] !== semuaTgl[semuaTgl.length - 1]
        ? `${semuaTgl[0]} s.d. ${semuaTgl[semuaTgl.length - 1]}`
        : semuaTgl[0] || "-";
    const statusAwal = String(data.data?.status || "menunggu_atasan");
    const penerimaNama =
      statusAwal === "menunggu_manager"
        ? auth.profil?.manager_nama
        : auth.profil?.atasan_nama;
    const penerimaJenkel =
      statusAwal === "menunggu_manager"
        ? auth.profil?.manager_jenkel
        : auth.profil?.atasan_jenkel;

    waUrl.value = buatUrlWhatsapp({
      jenis: "Lembur",
      tiket,
      tipe: tipe.value,
      status: statusAwal,
      pengajuNama: auth.profil?.nama,
      pengajuNik: auth.profil?.nik,
      penerimaNama,
      penerimaJenkel,
      tanggal: rentangTgl,
      rincian: jenisKerja.value.trim(),
      jumlahKaryawan: tipe.value === "kolektif" ? new Set(detail.map((d) => d.nik)).size : 1,
    });
    window.open(waUrl.value, "_blank", "noopener");
    baris.value = tipe.value === "kolektif" ? [] : [barisKosong()];
    cobaKirim.value = false;
    jenisKerja.value = "";
    bawaan.jam_mulai = "";
    bawaan.jam_akhir = "";
    bawaan.keterangan = "";
    bawaan.panggilan = false;
    cek.value = null;
    filter.pabrik = "";
    filter.departemen = "";
    filter.jabatan = "";
    filter.bagian = "";
    daftarDepartemen.value = [];
    daftarBagian.value = [];
  } catch (err) {
    waUrl.value = "";
    sukses.value = "";
    tiketTerakhir.value = "";
    gagal.value = true;
    galat.value = pesanError(err);
  } finally {
    memuat.value = false;
  }
}

onMounted(async () => {
  await muatMaster();
  if (modeEdit.value) await muatEdit();
  if (tipe.value === "kolektif") await muatBertingkat();
});
</script>
