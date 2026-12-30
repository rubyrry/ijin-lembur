<template>
  <div>
    <div class="kartu">
      <div class="judul-bagian" style="margin-top:0">Data Karyawan</div>
      <div class="profil-baris"><span class="k">NIK</span><span class="v">{{ p?.nik }}</span></div>
      <div class="profil-baris"><span class="k">Nama</span><span class="v">{{ p?.nama }}</span></div>
      <div class="profil-baris"><span class="k">Pabrik</span><span class="v">{{ p?.pabrik_nama || p?.pabrik }}</span></div>
      <div class="profil-baris"><span class="k">Departemen</span><span class="v">{{ p?.departemen_nama || p?.departemen || "-" }}</span></div>
      <div class="profil-baris"><span class="k">Jabatan</span><span class="v">{{ p?.jabatan_nama || p?.jabatan || "-" }}</span></div>
      <div class="profil-baris"><span class="k">Bagian</span><span class="v">{{ p?.bagian || "-" }}</span></div>
      <div v-if="p?.langsung_hrd" class="profil-baris">
        <span class="k">Alur Persetujuan</span>
        <span class="v">Langsung ke HRD</span>
      </div>
      <template v-else>
        <div class="profil-baris">
          <span class="k">Atasan Langsung</span>
          <span class="v">
            <template v-if="p?.atasan_aktif && p?.atasan_nik">
              {{ p.atasan_nama || p.atasan_nik }}
              <span v-if="p.atasan_jabatan" class="meta"> ({{ p.atasan_jabatan }})</span>
            </template>
            <template v-else-if="p?.atasan_nik">
              {{ p.atasan_nama || p.atasan_nik }} <span class="meta">(Tidak aktif)</span>
            </template>
            <template v-else>Belum diatur</template>
          </span>
        </div>
        <div v-if="(p?.rantai_atasan?.length || 0) > 1" class="profil-baris">
          <span class="k">Jenjang Persetujuan</span>
          <span class="v">
            {{ (p?.rantai_atasan || []).map((n) => `${n.nama}${n.jabatan ? ` (${n.jabatan})` : ""}`).join(" → ") }} → HRD
          </span>
        </div>
        <div v-else-if="p?.manager_nik && p.manager_nik !== p.atasan_nik" class="profil-baris">
          <span class="k">Manager</span>
          <span class="v">{{ p.manager_nama || p.manager_nik }}</span>
        </div>
      </template>
      <div v-if="(p?.bawahan_langsung || 0) > 0 || (p?.total_bawahan || 0) > 0" class="profil-baris">
        <span class="k">Bawahan</span>
        <span class="v">
          <template v-if="(p?.total_bawahan || 0) > (p?.bawahan_langsung || 0)">
            {{ p?.bawahan_langsung }} langsung · {{ p?.total_bawahan }} total
          </template>
          <template v-else>
            {{ p?.bawahan_langsung || p?.total_bawahan }} langsung
          </template>
        </span>
      </div>
    </div>

    <div v-if="p?.peringatan_atasan" class="notif notif-peringatan" role="alert" style="margin-bottom: 12px">
      <strong>Perlu Pengaturan Atasan Langsung:</strong> {{ p.peringatan_atasan }}
      Pengajuan izin/lembur tetap dapat dikirim, namun tidak dapat diteruskan ke tahap berikutnya sampai HRD mengatur atasan langsung (atau diproses langsung oleh HRD).
    </div>

    <div class="kartu">
      <div class="judul-bagian" style="margin-top:0">Informasi BPJS</div>
      <div class="profil-baris">
        <span class="k">Status BPJS</span>
        <span class="v">
          <span class="bpjs-badge" :class="kelasStatusBpjs">{{ p?.status_bpjs || "Belum Ada" }}</span>
        </span>
      </div>
      <div class="profil-baris">
        <span class="k">BPJS Kesehatan</span>
        <span class="v tabular-nums">{{ p?.no_bpjs_kesehatan || "-" }}</span>
      </div>
      <div class="profil-baris">
        <span class="k">BPJS Ketenagakerjaan</span>
        <span class="v tabular-nums">{{ p?.no_bpjs_ketenagakerjaan || "-" }}</span>
      </div>
    </div>

    <div class="kartu">
      <div class="judul-bagian" style="margin-top:0">Status Surat Peringatan (SP)</div>
      <div class="profil-baris">
        <span class="k">Status SP</span>
        <span class="v">
          <span class="bpjs-badge" :class="kelasStatusSp">{{ labelStatusSp }}</span>
        </span>
      </div>
      <div v-if="p?.sp_aktif" class="profil-baris">
        <span class="k">Masa Berlaku</span>
        <span class="v tabular-nums">
          {{ formatRentangDMY(p.sp_aktif.periode_mulai, p.sp_aktif.periode_akhir) }}
        </span>
      </div>
    </div>

    <div class="kartu">
      <div class="judul-bagian" style="margin-top:0">Ukuran Teks</div>
      <div class="fs-seg" role="radiogroup" aria-label="Ukuran teks">
        <button
          v-for="opt in fontSizeOptions"
          :key="opt.value"
          type="button"
          role="radio"
          :aria-checked="fontSize === opt.value"
          class="fs-seg-btn"
          :class="{ aktif: fontSize === opt.value }"
          @click="setFontSize(opt.value)"
        >
          {{ opt.label }}
        </button>
      </div>
      <div class="bantuan" style="margin-top: 8px">
        Mengatur skala ukuran teks agar lebih nyaman dibaca di HP maupun desktop.
      </div>
    </div>

    <div v-if="punyaBawahan" class="kartu">
      <div class="rem-head">
        <div class="judul-bagian" style="margin:0">Pengingat Email Harian</div>
        <span class="rem-badge" :class="jamTersimpan > 0 && emailTersimpan ? 'is-aktif' : 'is-nonaktif'">
          {{ jamTersimpan > 0 && emailTersimpan ? `Aktif · ${labelJamReminder(jamTersimpan)}` : "Nonaktif" }}
        </span>
      </div>
      <Transition name="tab-fade">
        <div v-if="remSukses" class="notif notif-sukses" role="status">{{ remSukses }}</div>
      </Transition>
      <Transition name="tab-fade">
        <div v-if="remGalat" class="notif notif-gagal" role="alert">{{ remGalat }}</div>
      </Transition>

      <form novalidate @submit.prevent="simpanReminder">
        <div class="field">
          <label for="input-email-reminder">Alamat Email</label>
          <input
            id="input-email-reminder"
            v-model="emailReminder"
            type="email"
            autocomplete="email"
            placeholder="nama@email.com"
            :disabled="menyimpanRem"
          />
          <button
            v-if="!emailTersimpan && p?.email && emailReminder.trim() !== p.email"
            type="button"
            class="rem-saran-btn"
            :disabled="menyimpanRem"
            @click="emailReminder = p.email"
          >
            Gunakan email: <strong>{{ p.email }}</strong>
          </button>
          <div class="bantuan">
            Rekap pengajuan izin &amp; lembur yang menunggu persetujuan Anda akan dikirim 1&times; per hari kerja (melewati Minggu &amp; hari libur).
          </div>
        </div>

        <div class="field">
          <label>Jam Pengiriman</label>
          <div
            class="fs-seg"
            role="radiogroup"
            aria-label="Jam pengingat email"
            :style="{ '--seg-idx': Math.max(0, OPSI_JAM_REMINDER.findIndex((o) => o.value === jamReminder)) }"
          >
            <span class="fs-seg-thumb" aria-hidden="true" />
            <button
              v-for="opt in OPSI_JAM_REMINDER"
              :key="opt.value"
              type="button"
              role="radio"
              :aria-checked="jamReminder === opt.value"
              class="fs-seg-btn"
              :class="{ aktif: jamReminder === opt.value }"
              :disabled="menyimpanRem"
              @click="pilihJamReminder(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div v-if="emailPerluSimpan || emailTersimpan" class="rem-actions">
          <button
            v-if="emailPerluSimpan"
            class="btn"
            type="submit"
            :disabled="menyimpanRem || mengirimTes"
          >
            {{ menyimpanRem ? "Menyimpan..." : "Simpan Email" }}
          </button>
          <button
            v-if="emailTersimpan"
            type="button"
            class="btn btn-sekunder"
            :disabled="menyimpanRem || mengirimTes"
            @click="kirimEmailTes"
          >
            {{ mengirimTes ? "Mengirim tes..." : "Kirim Email Tes" }}
          </button>
        </div>
      </form>
    </div>

    <div id="ganti-password" class="kartu">
      <div class="judul-bagian" style="margin-top:0">Ganti Password Mobile</div>
      <div v-if="p?.masih_password_awal" class="notif notif-peringatan" role="alert">
        Akun Anda masih memakai <strong>password awal (tahun lahir)</strong>. Segera ganti dengan password pribadi Anda.
      </div>
      <Transition name="tab-fade">
        <div v-if="sukses" class="notif notif-sukses" role="status">{{ sukses }}</div>
      </Transition>
      <Transition name="tab-fade">
        <div v-if="gagal" class="notif notif-gagal" role="alert">{{ galat }}</div>
      </Transition>

      <form novalidate @submit.prevent="ganti">
        <div class="field">
          <label class="wajib">Password Lama</label>
          <div class="pwd-wrap">
            <input
              :value="lama"
              :type="showLama ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="Masukkan password saat ini"
              required
              @input="lama = ($event.target as HTMLInputElement).value"
            />
            <button
              type="button"
              class="pwd-eye"
              :aria-label="showLama ? 'Sembunyikan password lama' : 'Tampilkan password lama'"
              :aria-pressed="showLama"
              @click="showLama = !showLama"
            >
              <Icon :name="showLama ? 'eye-off' : 'eye'" size="sm" />
            </button>
          </div>
        </div>
        <div class="field">
          <label class="wajib">Password Baru</label>
          <div class="pwd-wrap">
            <input
              :value="baru"
              :type="showBaru ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="Minimal 4 karakter"
              minlength="4"
              required
              @input="baru = ($event.target as HTMLInputElement).value"
            />
            <button
              type="button"
              class="pwd-eye"
              :aria-label="showBaru ? 'Sembunyikan password baru' : 'Tampilkan password baru'"
              :aria-pressed="showBaru"
              @click="showBaru = !showBaru"
            >
              <Icon :name="showBaru ? 'eye-off' : 'eye'" size="sm" />
            </button>
          </div>
          <div class="bantuan">Minimal 4 karakter.</div>
        </div>
        <div class="field">
          <label class="wajib">Ulangi Password Baru</label>
          <div class="pwd-wrap">
            <input
              :value="ulangi"
              :type="showUlangi ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="Ketik ulang password baru"
              required
              @input="ulangi = ($event.target as HTMLInputElement).value"
            />
            <button
              type="button"
              class="pwd-eye"
              :aria-label="showUlangi ? 'Sembunyikan ulangi password baru' : 'Tampilkan ulangi password baru'"
              :aria-pressed="showUlangi"
              @click="showUlangi = !showUlangi"
            >
              <Icon :name="showUlangi ? 'eye-off' : 'eye'" size="sm" />
            </button>
          </div>
        </div>
        <button
          class="btn"
          :class="{ 'is-belum-lengkap': !formLengkap && !memuat }"
          type="submit"
          :disabled="memuat || !formLengkap"
        >
          {{ memuat ? "Menyimpan..." : "Simpan Password" }}
        </button>
        <div class="bantuan" style="margin-top: 10px">
          Lupa password? Hubungi HRD untuk mereset ke password awal (tahun lahir).
        </div>
      </form>
    </div>

    <button type="button" class="btn btn-bahaya" style="margin-top:12px" @click="keluar">
      <Icon name="logout" size="sm" />
      <span>Keluar</span>
    </button>

    <Teleport to="body">
      <Transition name="rem-modal">
        <div
          v-if="konfirmasiJamTarget !== null"
          class="rem-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi perubahan jam pengingat"
          @click.self="batalKonfirmasiJam"
        >
          <div class="rem-modal-card">
            <div class="rem-modal-title">Simpan Perubahan Pengingat?</div>
            <p class="rem-modal-body">
              <template v-if="konfirmasiJamTarget === 0">
                Pengingat email harian akan <strong>dinonaktifkan</strong>. Lanjutkan menyimpan perubahan ini?
              </template>
              <template v-else>
                Rekap pengajuan harian akan dikirim setiap hari kerja pukul
                <strong>{{ labelJamReminder(konfirmasiJamTarget) }}</strong>
                <template v-if="emailReminder.trim()"> ke <strong>{{ emailReminder.trim() }}</strong></template>.
                Simpan sekarang?
              </template>
            </p>
            <div class="rem-modal-actions">
              <button type="button" class="btn btn-sekunder" :disabled="menyimpanRem" @click="batalKonfirmasiJam">
                Batal
              </button>
              <button type="button" class="btn" :disabled="menyimpanRem" @click="konfirmasiSimpanJam">
                {{ menyimpanRem ? "Menyimpan..." : "Ya, Simpan" }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { pesanError } from "@/api/axios";
import Icon from "@/components/Icons.vue";
import { useFontSize } from "@/composables/useFontSize";
import { formatRentangDMY } from "@/utils/periode";

const { fontSize, setFontSize, options: fontSizeOptions } = useFontSize();

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const p = computed(() => auth.profil);
const punyaBawahan = computed(
  () =>
    auth.punyaRole("atasan") ||
    auth.punyaRole("manager") ||
    Number(p.value?.total_bawahan || 0) > 0
);

const OPSI_JAM_REMINDER = [
  { value: 8, label: "08:00 WIB" },
  { value: 9, label: "09:00 WIB" },
  { value: 0, label: "Nonaktif" },
];
const emailReminder = ref("");
const jamReminder = ref<number>(0);
const konfirmasiJamTarget = ref<number | null>(null);
const menyimpanRem = ref(false);
const mengirimTes = ref(false);
const remSukses = ref("");
const remGalat = ref("");

const jamTersimpan = computed(() => Number(p.value?.reminder_email_jam ?? 0));
const emailTersimpan = computed(() => (p.value?.reminder_email || "").trim());
const emailPerluSimpan = computed(() => emailReminder.value.trim() !== emailTersimpan.value);

function labelJamReminder(jam: number): string {
  return OPSI_JAM_REMINDER.find((o) => o.value === jam)?.label || `${jam}:00 WIB`;
}

function pilihJamReminder(jam: number) {
  if (menyimpanRem.value) return;
  if (jam === jamTersimpan.value) {
    jamReminder.value = jam;
    konfirmasiJamTarget.value = null;
    return;
  }
  konfirmasiJamTarget.value = jam;
}

function batalKonfirmasiJam() {
  if (menyimpanRem.value) return;
  konfirmasiJamTarget.value = null;
}

async function konfirmasiSimpanJam() {
  if (konfirmasiJamTarget.value === null || menyimpanRem.value) return;
  const target = konfirmasiJamTarget.value;
  remSukses.value = "";
  remGalat.value = "";
  menyimpanRem.value = true;
  try {
    const res = await auth.simpanPreferensiReminder(emailReminder.value.trim(), target);
    jamReminder.value = target;
    konfirmasiJamTarget.value = null;
    remSukses.value = res?.message || "Pengaturan pengingat email disimpan.";
  } catch (err) {
    konfirmasiJamTarget.value = null;
    remGalat.value = pesanError(err);
  } finally {
    menyimpanRem.value = false;
  }
}

watch(
  p,
  (val) => {
    if (!val) return;
    jamReminder.value = Number(val.reminder_email_jam ?? 0);
    emailReminder.value = val.reminder_email || "";
  },
  { immediate: true }
);

async function simpanReminder() {
  if (menyimpanRem.value) return;
  remSukses.value = "";
  remGalat.value = "";
  menyimpanRem.value = true;
  try {
    const res = await auth.simpanPreferensiReminder(emailReminder.value.trim(), jamReminder.value);
    remSukses.value = res?.message || "Pengaturan pengingat email disimpan.";
  } catch (err) {
    remGalat.value = pesanError(err);
  } finally {
    menyimpanRem.value = false;
  }
}

async function kirimEmailTes() {
  if (mengirimTes.value) return;
  remSukses.value = "";
  remGalat.value = "";
  mengirimTes.value = true;
  try {
    const res = await auth.kirimTesReminderEmail();
    remSukses.value = res?.message || "Email uji coba berhasil dikirim.";
  } catch (err) {
    remGalat.value = pesanError(err);
  } finally {
    mengirimTes.value = false;
  }
}

const kelasStatusBpjs = computed(() => {
  const kode = Number(p.value?.status_bpjs_kode || 0);
  if (kode >= 1 && kode <= 4) return "bpjs-aktif";
  if (kode === 5) return "bpjs-nonaktif";
  return "bpjs-kosong";
});

const labelStatusSp = computed(() => {
  const sp = p.value?.sp_aktif;
  if (!sp?.tingkatan) return "Tidak Ada SP Aktif";
  const t = sp.tingkatan.trim();
  if (/^pembinaan$/i.test(t)) return "Pembinaan";
  if (/^[123]\b/.test(t)) return `SP ${t}`;
  return t;
});

const kelasStatusSp = computed(() => {
  const sp = p.value?.sp_aktif;
  if (!sp?.tingkatan) return "bpjs-aktif";
  const t = sp.tingkatan.trim().toLowerCase();
  if (t.startsWith("2") || t.startsWith("3")) return "bpjs-nonaktif";
  return "sp-peringatan";
});

function keluar() {
  auth.logout();
  router.push({ name: "login" });
}

const lama = ref("");
const baru = ref("");
const ulangi = ref("");
const showLama = ref(false);
const showBaru = ref(false);
const showUlangi = ref(false);
const memuat = ref(false);
const sukses = ref("");
const gagal = ref(false);
const galat = ref("");
let notifTimer: number | undefined;

const formLengkap = computed(
  () => lama.value.length > 0 && baru.value.length > 0 && ulangi.value.length > 0
);

function tampilkanNotif(tipe: "sukses" | "gagal", pesan: string) {
  window.clearTimeout(notifTimer);
  if (tipe === "sukses") {
    gagal.value = false;
    galat.value = "";
    sukses.value = pesan;
  } else {
    sukses.value = "";
    gagal.value = true;
    galat.value = pesan;
  }
  notifTimer = window.setTimeout(() => {
    sukses.value = "";
    gagal.value = false;
    galat.value = "";
  }, 4000);
}

async function ganti() {
  if (!formLengkap.value) return;
  if (baru.value.length < 4) {
    tampilkanNotif("gagal", "Password baru minimal 4 karakter");
    return;
  }
  if (baru.value !== ulangi.value) {
    tampilkanNotif("gagal", "Ulangi password baru tidak sama");
    return;
  }
  memuat.value = true;
  window.clearTimeout(notifTimer);
  gagal.value = false;
  sukses.value = "";
  try {
    await auth.gantiPassword(lama.value, baru.value);
    tampilkanNotif("sukses", "Password berhasil diubah");
    lama.value = "";
    baru.value = "";
    ulangi.value = "";
  } catch (err) {
    tampilkanNotif("gagal", pesanError(err));
  } finally {
    memuat.value = false;
  }
}

onMounted(async () => {
  if (route.hash === "#ganti-password") {
    await nextTick();
    document.getElementById("ganti-password")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

onUnmounted(() => {
  window.clearTimeout(notifTimer);
});
</script>

<style scoped>
.pwd-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.pwd-wrap input {
  padding-right: 46px;
}

.pwd-eye {
  position: absolute;
  right: 5px;
  top: 50%;
  transform: translateY(-50%);
  width: 34px;
  height: 34px;
  padding: 0;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color var(--transition-fast), background-color var(--transition-fast);
}

.pwd-eye:hover {
  color: var(--brand-primary);
  background: var(--brand-soft);
}

.pwd-eye:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: -2px;
}

.fs-seg {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 4px;
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.08));
}

.fs-seg-thumb {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc((100% - 20px) / 3);
  border-radius: calc(var(--radius-md) - 2px);
  background: var(--brand-primary);
  box-shadow: 0 2px 6px rgba(15, 39, 71, 0.22);
  transform: translateX(calc(var(--seg-idx, 0) * (100% + 6px)));
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
  z-index: 0;
}

.fs-seg-btn {
  position: relative;
  z-index: 1;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.55);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 700;
  font-family: inherit;
  padding: 8px 6px;
  border-radius: calc(var(--radius-md) - 2px);
  cursor: pointer;
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.fs-seg-btn:hover:not(.aktif):not(:disabled) {
  background: rgba(255, 255, 255, 0.9);
  border-color: rgba(22, 78, 135, 0.32);
  color: var(--text-primary);
}

.fs-seg-btn.aktif {
  background: transparent;
  border-color: transparent;
  color: #ffffff;
}

.fs-seg:not(:has(.fs-seg-thumb)) .fs-seg-btn.aktif {
  background: var(--brand-primary);
}

.fs-seg-btn:focus {
  outline: none;
}

.fs-seg-btn:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: 2px;
}

.bpjs-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
}

.sp-peringatan {
  background: var(--status-warn-bg, #fef3c7);
  color: var(--status-warn-text, #92400e);
}

.bpjs-aktif {
  background: var(--status-success-bg, #dcfce7);
  color: var(--status-success-text, #166534);
}

.bpjs-nonaktif {
  background: var(--status-danger-bg, #fee2e2);
  color: var(--status-danger-text, #991b1b);
}

.bpjs-kosong {
  background: var(--bg-subtle);
  color: var(--text-muted);
}

.rem-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rem-actions .btn {
  flex: 1 1 140px;
}

.rem-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  background: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.rem-modal-card {
  width: 100%;
  max-width: 380px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-primary, #0f172a);
  border-radius: var(--radius-lg, 14px);
  border: 1px solid var(--border-subtle, rgba(15, 23, 42, 0.1));
  box-shadow: 0 20px 44px rgba(15, 23, 42, 0.25);
  padding: 18px;
}

.rem-modal-title {
  font-size: 16px;
  font-weight: 800;
  margin-bottom: 8px;
}

.rem-modal-body {
  margin: 0 0 16px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text-secondary, #475569);
  word-break: break-word;
}

.rem-modal-actions {
  display: flex;
  gap: 8px;
}

.rem-modal-actions .btn {
  flex: 1;
}

.rem-modal-enter-active,
.rem-modal-leave-active {
  transition: opacity 0.22s ease;
}

.rem-modal-enter-active .rem-modal-card,
.rem-modal-leave-active .rem-modal-card {
  transition:
    transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.22s ease;
}

.rem-modal-enter-from,
.rem-modal-leave-to {
  opacity: 0;
}

.rem-modal-enter-from .rem-modal-card,
.rem-modal-leave-to .rem-modal-card {
  opacity: 0;
  transform: translateY(10px) scale(0.96);
}

.rem-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.rem-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}

.rem-badge.is-aktif {
  background: var(--status-success-bg, rgba(16, 185, 129, 0.14));
  color: var(--status-success-text, #047857);
}

.rem-badge.is-nonaktif {
  background: var(--bg-subtle);
  color: var(--text-muted);
}

.rem-saran-btn {
  margin-top: 6px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px dashed var(--border-strong, var(--border-default));
  background: var(--bg-subtle);
  color: var(--brand-primary);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease, transform 120ms ease;
}

.rem-saran-btn:hover {
  background: var(--bg-hover, var(--bg-subtle));
}

.rem-saran-btn:active {
  transform: scale(0.98);
}
</style>
