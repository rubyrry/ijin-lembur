<template>
  <div>
    <h1 class="judul-halaman">Ajukan Izin</h1>
    <p class="sub-halaman">Lengkapi informasi pengajuan.</p>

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

    <div v-if="sukses" class="notif notif-sukses">
      <div>{{ sukses }}</div>
      <div v-if="tiketTerakhir || waUrl" class="notif-aksi">
        <router-link
          v-if="tiketTerakhir"
          :to="{ name: 'tracking-detail', params: { jenis: 'ijin', tiket: tiketTerakhir } }"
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

    <div v-if="modeEdit" class="notif notif-info">
      <strong>Ubah pengajuan {{ tiketEdit }}</strong> — perubahan hanya dapat dilakukan
      selama masih menunggu persetujuan Atasan.
      <button class="tautan-kecil" @click="batalEdit">Batal</button>
    </div>
    <div v-if="modeEdit && !bisaEdit" class="notif notif-gagal">
      Pengajuan ini sudah diproses Atasan sehingga tidak dapat diedit.
    </div>

    <Transition name="tab-fade" mode="out-in">
    <form ref="formEl" :key="tipe" class="kartu" novalidate @submit.prevent="kirim">
      <div class="wajib-catatan"><span class="bintang">*</span> Wajib diisi</div>

      <!-- Jenis izin -->
      <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.jenis }">
        <label class="wajib">Jenis Izin</label>
        <AppSelect
          v-model="form.jenis_id"
          placeholder="Pilih jenis izin"
          aria-label="Jenis Izin"
          :options="opsiJenis"
        />
        <div v-if="cobaKirim && galatField.jenis" class="field-error">{{ galatField.jenis }}</div>
        <div v-if="spesifikasi" class="bantuan">{{ spesifikasi.catatan_jam }}</div>
      </div>

      <!-- Tanggal: mandiri = rentang, kolektif = satu tanggal -->
      <template v-if="tipe === 'mandiri'">
        <div class="baris-form">
          <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.tanggal }">
            <label class="wajib">Tanggal Mulai</label>
            <AppDateTimeInput v-model="form.tanggal" type="date" show-day required />
            <div v-if="cobaKirim && galatField.tanggal" class="field-error">{{ galatField.tanggal }}</div>
          </div>
          <div class="field">
            <label>Tanggal Selesai</label>
            <AppDateTimeInput v-model="form.tanggal2" type="date" show-day />
            <div class="bantuan">Kosongkan bila hanya 1 hari</div>
          </div>
        </div>
      </template>
      <template v-else>
        <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.tanggal }">
          <label class="wajib">Tanggal Izin</label>
          <AppDateTimeInput v-model="form.tanggal" type="date" show-day required />
          <div v-if="cobaKirim && galatField.tanggal" class="field-error">{{ galatField.tanggal }}</div>
          <div class="bantuan">Satu tanggal untuk seluruh karyawan yang dipilih.</div>
        </div>
      </template>

      <!-- Jam sesuai spesifikasi jenis izin -->
      <div
        v-if="spesifikasi?.pakai_jam"
        :class="spesifikasi.pakai_jam2 ? 'jam-sebaris' : ''"
        style="margin-bottom: 12px"
      >
        <div class="field">
          <label>Jam Mulai</label>
          <AppDateTimeInput v-model="form.jam" type="time" />
        </div>
        <div v-if="spesifikasi.pakai_jam2" class="field">
          <label>Jam Selesai</label>
          <AppDateTimeInput v-model="form.jam2" type="time" />
        </div>
      </div>

      <!-- Keterangan -->
      <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.keterangan }">
        <label class="wajib">Keterangan</label>
        <AppSelect
          v-model="form.keterangan"
          placeholder="Pilih keterangan"
          aria-label="Keterangan"
          :options="opsiKeterangan"
        />
        <div v-if="cobaKirim && galatField.keterangan" class="field-error">{{ galatField.keterangan }}</div>
      </div>

      <!-- Kolektif: filter + pilih karyawan -->
      <template v-if="tipe === 'kolektif'">
        <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.pabrik }">
          <label class="wajib">Pabrik</label>
          <AppSelect
            v-model="filter.pabrik"
            placeholder="Pilih pabrik"
            aria-label="Pabrik"
            :options="opsiPabrik"
            @change="gantiPabrik"
          />
          <div v-if="cobaKirim && galatField.pabrik" class="field-error">{{ galatField.pabrik }}</div>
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

        <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.karyawan }">
          <label class="wajib">Pilih Karyawan</label>
          <KaryawanPickerModal
            :pabrik="filter.pabrik"
            :pabrik-label="labelPabrik"
            :departemen="filter.departemen"
            :departemen-label="labelDepartemen"
            :jabatan="filter.jabatan"
            :jabatan-label="labelJabatan"
            :bagian="filter.bagian"
            :selected-items="dipilih"
            :disabled="!filter.pabrik"
            @confirm="terapkanPilihanKaryawan"
          />
          <div class="bantuan">
            Klik untuk membuka daftar karyawan sesuai filter pabrik/departemen/jabatan/bagian di atas.
          </div>
          <div v-if="cobaKirim && galatField.karyawan" class="field-error">{{ galatField.karyawan }}</div>
        </div>

        <div class="field">
          <div class="baris-aksi" style="align-items:center;justify-content:space-between;margin-bottom:8px">
            <label class="wajib" style="margin:0">Daftar Karyawan ({{ dipilih.length }})</label>
            <button
              v-if="dipilih.length"
              class="btn-hapus-semua"
              type="button"
              @click="hapusSemua"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
              </svg>
              <span>Hapus semua</span>
            </button>
          </div>
          <TransitionGroup name="list-item" tag="div">
            <span
              v-for="k in dipilih"
              :key="k.nik"
              class="tag-nik"
              role="button"
              @click="hapusNik(k.nik)"
            >
              {{ formatNama(k.nama) }} ({{ k.nik }}) ×
            </span>
          </TransitionGroup>
          <span v-if="!dipilih.length" class="bantuan">Belum ada karyawan dipilih.</span>
        </div>
      </template>

      <!-- Keterangan / alasan (pakai :value + @input agar langsung update saat mengetik di keyboard HP/IME) -->
      <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.alasan }">
        <label class="wajib">Alasan</label>
        <textarea
          :value="form.alasan"
          maxlength="100"
          placeholder="Contoh: Keperluan keluarga"
          @input="form.alasan = ($event.target as HTMLTextAreaElement).value"
        ></textarea>
        <div v-if="cobaKirim && galatField.alasan" class="field-error">{{ galatField.alasan }}</div>
        <div class="bantuan">{{ form.alasan.length }}/100 karakter</div>
      </div>

      <!-- Lampiran: hanya tampil dan wajib untuk keterangan Sakit -->
      <div v-if="form.keterangan === 0" class="field" :class="{ 'is-error': cobaKirim && !!galatField.lampiran }">
        <label class="wajib">Lampiran (foto surat dokter)</label>
        <button class="btn-tambah" type="button" @click="pilihLampiran">
          <Icon name="plus" size="sm" />
          Tambah foto surat dokter (wajib)
        </button>
        <input
          ref="fileInput"
          type="file"
          accept="image/*"
          @change="handleFile"
          style="display:none"
        />
        <div v-if="cobaKirim && galatField.lampiran" class="field-error">{{ galatField.lampiran }}</div>
        <div class="bantuan" v-if="namaLampiran">Terunggah: {{ namaLampiran }}</div>
        <img
          v-if="pratinjauLampiran"
          :src="pratinjauLampiran"
          alt="Pratinjau lampiran"
          style="max-width:100%;max-height:200px;border-radius:10px;margin-top:6px;border:1px solid var(--border-default)"
        />
        <div class="bantuan">
          Pilih dari galeri atau kamera HP. Format JPG/PNG/WEBP/GIF, maks 5 MB.
          Wajib diisi karena keterangannya <strong>Sakit</strong>.
          Lampiran lama dipertahankan bila tidak diganti.
        </div>
      </div>

      <label
        v-if="perluKonfirmasi"
        style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:12px"
      >
        <input v-model="konfirmasiDuplikat" type="checkbox" />
        Saya sudah mengecek tanggal ini dan tetap ingin mengirim pengajuan duplikat.
      </label>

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
      pengajuan mandiri Manager langsung ke HRD). Nomor izin (IJN.xxx) terbit setelah HRD
      menyetujui.
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { pesanError } from "@/api/axios";
import { useAuthStore } from "@/stores/auth";
import { buatUrlWhatsapp, labelTujuanWa } from "@/composables/useWhatsapp";
import { formatNama } from "@/utils/periode";
import AppSelect from "@/components/AppSelect.vue";
import AppDateTimeInput from "@/components/AppDateTimeInput.vue";
import KaryawanPickerModal, { type KaryawanPickerItem } from "@/components/KaryawanPickerModal.vue";
import Icon from "@/components/Icons.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const fileInput = ref<HTMLInputElement | null>(null);
const formEl = ref<HTMLFormElement | null>(null);
const cobaKirim = ref(false);

interface JenisIzin {
  id: number;
  nama: string;
  form: { catatan_jam: string; pakai_jam: boolean; pakai_jam2: boolean };
}

interface Opsi {
  kode: string;
  nama: string;
}

interface Karyawan {
  nik: string;
  nama: string;
  jabatan: string;
  bagian: string;
}

const daftarKeterangan = [
  { nilai: 0, label: "Sakit" },
  { nilai: 1, label: "Ijin" },
  { nilai: 2, label: "Alpha" },
  { nilai: 3, label: "Lain Lain" },
];

const daftarJenis = ref<JenisIzin[]>([]);
const daftarPabrik = ref<Opsi[]>([]);
const daftarDepartemen = ref<Opsi[]>([]);
const daftarJabatan = ref<Opsi[]>([]);
const daftarBagian = ref<string[]>([]);

const opsiJenis = computed(() => daftarJenis.value.map((j) => ({ value: j.id, label: j.nama })));
const opsiKeterangan = daftarKeterangan.map((k) => ({ value: k.nilai, label: k.label }));
const opsiPabrik = computed(() => daftarPabrik.value.map((p) => ({ value: p.kode, label: p.nama })));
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
const dipilih = ref<Karyawan[]>([]);

const filter = reactive({ pabrik: "", departemen: "", jabatan: "", bagian: "" });

const tipe = ref<"mandiri" | "kolektif">("mandiri");
const memuat = ref(false);
const sukses = ref("");
const tiketTerakhir = ref("");
const waUrl = ref("");
const gagal = ref(false);
const galat = ref("");
const perluKonfirmasi = ref(false);
const konfirmasiDuplikat = ref(false);

const modeEdit = computed(() => !!route.query.edit);
const tiketEdit = computed(() => String(route.query.edit || ""));
const bisaEdit = ref(true);

const form = reactive({
  jenis_id: 0,
  tanggal: "",
  tanggal2: "",
  jam: "",
  jam2: "",
  keterangan: -1,
  alasan: "",
  lampiran_id: 0,
});

const namaLampiran = ref("");
const pratinjauLampiran = ref("");

const spesifikasi = computed(() => daftarJenis.value.find((j) => j.id === form.jenis_id)?.form);

const galatField = computed(() => ({
  jenis: !form.jenis_id ? "Jenis izin wajib dipilih." : "",
  tanggal: !form.tanggal ? "Tanggal wajib diisi." : "",
  keterangan: form.keterangan < 0 ? "Keterangan wajib dipilih." : "",
  pabrik: tipe.value === "kolektif" && !filter.pabrik ? "Pabrik wajib dipilih." : "",
  karyawan:
    tipe.value === "kolektif" && dipilih.value.length === 0
      ? "Minimal satu karyawan wajib dipilih."
      : "",
  alasan: !form.alasan.trim() ? "Alasan wajib diisi." : "",
  lampiran:
    form.keterangan === 0 && !form.lampiran_id && !namaLampiran.value
      ? "Foto surat dokter wajib dilampirkan."
      : "",
}));

const formLengkap = computed(() => Object.values(galatField.value).every((msg) => !msg));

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

function gantiTipe(t: "mandiri" | "kolektif") {
  if (modeEdit.value) return;
  tipe.value = t;
  cobaKirim.value = false;
  sukses.value = "";
  gagal.value = false;
  galat.value = "";
  perluKonfirmasi.value = false;
  konfirmasiDuplikat.value = false;
  form.tanggal = "";
  form.tanggal2 = "";
  form.keterangan = -1;
  dipilih.value = [];
  filter.pabrik = "";
  filter.departemen = "";
  filter.jabatan = "";
  filter.bagian = "";
  daftarDepartemen.value = [];
  daftarBagian.value = [];
  if (t === "kolektif") void muatBertingkat();
}

async function muatJenis() {
  const { data } = await api.get("/master/jenis-izin");
  daftarJenis.value = data.data;
}

async function muatMaster() {
  const [p, j] = await Promise.all([
    api.get("/master/pabrik"),
    api.get("/master/jabatan"),
  ]);
  daftarPabrik.value = p.data.data;
  daftarJabatan.value = j.data.data;
}

async function muatBertingkat() {
  const params: Record<string, string> = {};
  if (filter.pabrik) params.pabrik = filter.pabrik;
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
}

/** Pabrik adalah filter utama: ganti pabrik → dep/jab/bagian ikut direset. */
async function gantiPabrik() {
  filter.departemen = "";
  filter.jabatan = "";
  filter.bagian = "";
  await muatBertingkat();
}

/** Ganti Departemen/Jabatan → pilihan Bagian ikut tersaring. */
async function gantiFilter() {
  filter.bagian = "";
  await muatBertingkat();
}

function terapkanPilihanKaryawan(items: KaryawanPickerItem[]) {
  dipilih.value = items.map((k) => ({
    nik: k.nik,
    nama: k.nama,
    jabatan: k.jabatan || "",
    bagian: k.bagian || "",
  }));
}

function hapusNik(nik: string) {
  dipilih.value = dipilih.value.filter((d) => d.nik !== nik);
}

function hapusSemua() {
  dipilih.value = [];
}

async function pilihLampiran() {
  if (!fileInput.value) return;
  fileInput.value.click();
}

/** Normalisasi & kompres foto kamera HP ke JPEG maks 1600px agar kompatibel lintas browser & ringan di DB. */
async function siapkanGambarLampiran(file: File): Promise<File> {
  const standar = /^image\/(jpeg|png|webp|gif)$/i.test(file.type);
  if (standar && file.size <= 1.5 * 1024 * 1024) return file;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("gagal decode"));
      el.src = url;
    });
    const maxSisi = 1600;
    const skala = Math.min(1, maxSisi / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * skala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * skala));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85)
    );
    if (!blob) return file;
    const namaDasar = file.name.replace(/\.[^.]+$/, "") || "surat-dokter";
    return new File([blob], `${namaDasar}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function handleFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const fileAsli = input.files?.[0];
  if (!fileAsli) return;
  const file = await siapkanGambarLampiran(fileAsli);
  const fd = new FormData();
  fd.append("file", file);
  try {
    const { data } = await api.post("/upload/lampiran", fd);
    form.lampiran_id = data.data.id;
    namaLampiran.value = data.data.nama;
    gagal.value = false;
    if (pratinjauLampiran.value) URL.revokeObjectURL(pratinjauLampiran.value);
    const blob = await api.get(`/pengajuan/ijin/lampiran/${data.data.id}`, {
      responseType: "blob",
    });
    pratinjauLampiran.value = URL.createObjectURL(blob.data);
    input.value = "";
  } catch (err) {
    gagal.value = true;
    galat.value = pesanError(err);
    input.value = "";
  }
}

/** Muat data tiket untuk mode edit. */
async function muatEdit() {
  memuat.value = true;
  gagal.value = false;
  galat.value = "";
  try {
    const { data } = await api.get(
      `/tracking/pengajuan/ijin/${encodeURIComponent(tiketEdit.value)}`
    );
    const d = data.data;
    bisaEdit.value = !!d.bisa_edit;
    tipe.value = d.pj_tipe === "kolektif" ? "kolektif" : "mandiri";
    form.jenis_id = Number(d.pj_ji_id) || 0;
    form.tanggal = String(d.pj_ij_tanggal || "").slice(0, 10);
    const tgl2 = String(d.pj_ij_tanggal2 || "").slice(0, 10);
    form.tanggal2 = tgl2 && tgl2 !== form.tanggal ? tgl2 : "";
    form.jam = String(d.pj_jam || "").slice(0, 5) === "00:00" ? "" : String(d.pj_jam || "").slice(0, 5);
    form.jam2 = String(d.pj_jam2 || "").slice(0, 5) === "00:00" ? "" : String(d.pj_jam2 || "").slice(0, 5);
    form.keterangan = Number(d.pj_keterangan ?? 3);
    form.alasan = d.pj_alasan || "";
    form.lampiran_id = 0;
    dipilih.value = (d.daftar_karyawan || []).map((k: Karyawan) => ({
      nik: k.nik,
      nama: k.nama || k.nik,
      jabatan: k.jabatan || "",
      bagian: k.bagian || "",
    }));
    if (d.lampiran?.id) {
      namaLampiran.value = d.lampiran.nama || "lampiran tersimpan";
      form.lampiran_id = d.lampiran.id;
      try {
        const blob = await api.get(`/pengajuan/ijin/lampiran/${d.lampiran.id}`, {
          responseType: "blob",
        });
        if (pratinjauLampiran.value) URL.revokeObjectURL(pratinjauLampiran.value);
        pratinjauLampiran.value = URL.createObjectURL(blob.data);
      } catch {
        /* pratinjau opsional */
      }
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
    const jenisNama = daftarJenis.value.find((j) => j.id === form.jenis_id)?.nama || "";
    const ketNama = daftarKeterangan.find((k) => k.nilai === form.keterangan)?.label || "";
    const rentangTgl =
      tipe.value === "kolektif" || !form.tanggal2 || form.tanggal2 === form.tanggal
        ? form.tanggal
        : `${form.tanggal} s.d. ${form.tanggal2}`;

    const body: Record<string, unknown> = {
      tipe: tipe.value,
      jenis_id: form.jenis_id,
      tanggal: form.tanggal,
      tanggal2: tipe.value === "kolektif" ? form.tanggal : form.tanggal2 || form.tanggal,
      jam: form.jam || "00:00:00",
      jam2: form.jam2 || "00:00:00",
      keterangan: form.keterangan,
      alasan: form.alasan,
    };
    if (tipe.value === "kolektif") body.niks = dipilih.value.map((d) => d.nik);
    if (form.keterangan === 0 && form.lampiran_id) body.lampiran_id = form.lampiran_id;
    if (konfirmasiDuplikat.value) body.konfirmasi_duplikat = true;

    const { data } = modeEdit.value
      ? await api.put(`/pengajuan/ijin/${encodeURIComponent(tiketEdit.value)}`, body)
      : await api.post("/pengajuan/ijin", body);
    const tiket = String(data?.data?.tiket || "").trim();
    if (!data?.success || (!modeEdit.value && !tiket)) {
      throw new Error(data?.message || "Pengajuan izin gagal tersimpan.");
    }
    sukses.value = data.message;
    tiketTerakhir.value = tiket;
    perluKonfirmasi.value = false;
    konfirmasiDuplikat.value = false;

    if (modeEdit.value) {
      router.push({ name: "tracking-detail", params: { jenis: "ijin", tiket: tiketEdit.value } });
      return;
    }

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
      jenis: "Izin",
      tiket,
      tipe: tipe.value,
      status: statusAwal,
      pengajuNama: auth.profil?.nama,
      pengajuNik: auth.profil?.nik,
      penerimaNama,
      penerimaJenkel,
      tanggal: rentangTgl,
      jenisIzin: jenisNama,
      keterangan: ketNama,
      alasan: form.alasan.trim(),
      jumlahKaryawan: tipe.value === "kolektif" ? dipilih.value.length : 1,
      adaLampiran: form.keterangan === 0 && !!(form.lampiran_id || namaLampiran.value),
    });
    window.open(waUrl.value, "_blank", "noopener");
    form.jenis_id = 0;
    form.tanggal = "";
    form.tanggal2 = "";
    form.jam = "";
    form.jam2 = "";
    form.keterangan = -1;
    form.alasan = "";
    cobaKirim.value = false;
    form.lampiran_id = 0;
    namaLampiran.value = "";
    pratinjauLampiran.value = "";
    dipilih.value = [];
    filter.pabrik = "";
    filter.departemen = "";
    filter.jabatan = "";
    filter.bagian = "";
  } catch (err: any) {
    waUrl.value = "";
    sukses.value = "";
    gagal.value = true;
    galat.value = pesanError(err);
    perluKonfirmasi.value = /konfirmasi_duplikat/i.test(galat.value);
  } finally {
    memuat.value = false;
  }
}

onMounted(async () => {
  await muatJenis();
  await muatMaster();
  if (modeEdit.value) await muatEdit();
  if (tipe.value === "kolektif") await muatBertingkat();
});

onUnmounted(() => {
  if (pratinjauLampiran.value) URL.revokeObjectURL(pratinjauLampiran.value);
});
</script>
