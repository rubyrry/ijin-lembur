<template>
  <main class="login-page">
    <div class="login-aurora" aria-hidden="true">
      <span class="aurora-blob b1" />
      <span class="aurora-blob b2" />
      <span class="aurora-blob b3" />
    </div>
    <div class="login-stage">
    <div class="login-shell" :class="{ 'is-shaking': shaking }">
      <!-- Panel identitas & alur (desktop samping kiri, mobile header ringkas) -->
      <section class="brand-panel" aria-label="Informasi portal">
        <span class="brand-glow g1" aria-hidden="true" />
        <span class="brand-glow g2" aria-hidden="true" />
        <div class="brand-head">
          <div class="brand-logo-box">
            <img
              src="/img/sip.png"
              alt="Logo SIP"
              width="42"
              height="42"
              fetchpriority="high"
              class="brand-logo-img"
            />
          </div>
          <div class="brand-copy">
            <p class="brand-org">Portal Karyawan</p>
            <p class="brand-app">Sistem Izin Pegawai</p>
          </div>
        </div>

        <p class="brand-desc">
          Ajukan izin atau lembur dan pantau status persetujuan secara transparan di setiap tahap.
        </p>

        <div class="flow-preview" aria-label="Alur persetujuan pengajuan">
          <p class="flow-title">Alur Persetujuan</p>
          <ol class="flow-list">
            <li class="flow-step">
              <span class="flow-num tabular-nums" aria-hidden="true">1</span>
              <div class="flow-text">
                <strong>Karyawan Mengajukan</strong>
                <span>Mandiri atau kolektif sesuai jadwal kerja</span>
              </div>
            </li>
            <li class="flow-step">
              <span class="flow-num tabular-nums" aria-hidden="true">2</span>
              <div class="flow-text">
                <strong>Persetujuan Atasan</strong>
                <span>Pemeriksaan awal oleh atasan langsung</span>
              </div>
            </li>
            <li class="flow-step">
              <span class="flow-num tabular-nums" aria-hidden="true">3</span>
              <div class="flow-text">
                <strong>Persetujuan Manager</strong>
                <span>Persetujuan lanjutan oleh Manager terkait</span>
              </div>
            </li>
            <li class="flow-step">
              <span class="flow-num tabular-nums" aria-hidden="true">4</span>
              <div class="flow-text">
                <strong>Verifikasi HRD</strong>
                <span>Penerbitan dokumen resmi melalui HRIS</span>
              </div>
            </li>
          </ol>
        </div>

        <p class="brand-foot">&copy; {{ tahun }} SIP &middot; Sistem Izin Pegawai</p>
      </section>

      <!-- Panel form login -->
      <section class="form-panel" aria-labelledby="login-heading">
        <template v-if="tahap === 'kredensial'">
          <div class="form-head">
            <h1 id="login-heading" class="form-title">Masuk ke Akun</h1>
            <p class="form-subtitle">
              {{
                akunTersimpan
                  ? "Akun Anda tersimpan di browser ini. Klik Masuk untuk lanjut verifikasi wajah."
                  : "Gunakan NIK karyawan Anda untuk melanjutkan."
              }}
            </p>
          </div>

          <div v-if="akunTersimpan" class="saved-account-box">
            <div class="saved-account-card">
              <div class="saved-avatar" aria-hidden="true">
                {{ inisialAkunTersimpan }}
              </div>
              <div class="saved-info">
                <strong class="saved-nama">{{ akunTersimpan.nama }}</strong>
                <span class="saved-nik tabular-nums">NIK {{ akunTersimpan.nik }}</span>
              </div>
            </div>

            <Transition name="fade-slide">
              <div v-if="gagal" class="server-error" role="alert">
                <Icon name="alert-circle" size="sm" class="server-error-icon" />
                <span>{{ galat }}</span>
              </div>
            </Transition>

            <button
              type="button"
              class="ds-btn ds-btn-primary submit-btn"
              :disabled="memuat"
              @click="kirimAkunTersimpan"
            >
              <Icon v-if="memuat" name="spinner" size="sm" />
              <span>{{ memuat ? "Memeriksa akun..." : "Masuk" }}</span>
            </button>

            <button
              type="button"
              class="saved-switch-btn"
              :disabled="memuat"
              @click="lupakanAkunTersimpan"
            >
              Ganti Akun / Lupakan Browser Ini
            </button>
          </div>

          <form v-else class="login-form" novalidate @submit.prevent="kirim">
            <FormField
              label="NIK"
              for-id="input-nik"
              :error="nikError"
              error-id="nik-error"
            >
              <div class="input-wrap">
                <input
                  id="input-nik"
                  ref="nikInput"
                  v-model="nik"
                  type="text"
                  name="nik"
                  autocomplete="username"
                  inputmode="text"
                  enterkeyhint="next"
                  placeholder="Contoh: 001234567"
                  aria-required="true"
                  :disabled="memuat"
                  :aria-invalid="!!nikError"
                  :aria-describedby="nikError ? 'nik-error' : undefined"
                  @input="onNikInput"
                  @blur="validasiNik"
                  @keydown.enter.prevent="fokusPassword"
                />
                <button
                  v-if="nik && !memuat"
                  type="button"
                  class="input-action"
                  aria-label="Hapus NIK"
                  @click="bersihkanNik"
                >
                  <Icon name="x" size="sm" />
                </button>
              </div>
            </FormField>

            <FormField
              label="Password"
              for-id="input-password"
              :error="passwordError"
              error-id="password-error"
            >
              <template #label-extra>
                <span v-if="capsLockOn" class="caps-badge" role="status">Caps Lock aktif</span>
              </template>

              <div class="input-wrap">
                <input
                  id="input-password"
                  ref="passwordInput"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  name="password"
                  autocomplete="current-password"
                  enterkeyhint="go"
                  placeholder="Masukkan password Anda"
                  aria-required="true"
                  :disabled="memuat"
                  :aria-invalid="!!passwordError"
                  :aria-describedby="passwordError ? 'password-error' : undefined"
                  @input="onPasswordInput"
                  @blur="onPasswordBlur"
                  @keydown="cekCapsLock"
                  @keyup="cekCapsLock"
                  @keydown.enter.prevent="kirim"
                />
                <button
                  type="button"
                  class="input-action"
                  :aria-label="showPassword ? 'Sembunyikan password' : 'Tampilkan password'"
                  :aria-pressed="showPassword"
                  :disabled="memuat"
                  @click="showPassword = !showPassword"
                >
                  <Icon :name="showPassword ? 'eye-off' : 'eye'" size="sm" />
                </button>
              </div>
            </FormField>

            <label class="remember-check">
              <input v-model="ingatSaya" type="checkbox" :disabled="memuat" />
              <span>Ingat saya di browser ini</span>
            </label>

            <Transition name="fade-slide">
              <div v-if="gagal" class="server-error" role="alert">
                <Icon name="alert-circle" size="sm" class="server-error-icon" />
                <span>{{ galat }}</span>
              </div>
            </Transition>

            <button class="ds-btn ds-btn-primary submit-btn" type="submit" :disabled="memuat">
              <Icon v-if="memuat" name="spinner" size="sm" />
              <span>{{ memuat ? "Memeriksa akun..." : "Lanjut" }}</span>
            </button>
          </form>

          <div class="hint-box" role="note">
            <Icon name="info" size="sm" class="hint-icon" />
            <div class="hint-body">
              <p class="hint-text">
                <strong>Password awal akun:</strong> tahun lahir Anda (contoh NIK
                <code class="tabular-nums">001234567</code> dengan password
                <code class="tabular-nums">1990</code>). Anda dapat menggantinya di menu Profil setelah masuk.
              </p>
              <p class="hint-text">
                <strong>Lupa password?</strong> Hubungi HRD untuk mereset ke password awal (tahun lahir).
              </p>
              <p v-if="panduanVideoUrl || panduanManualUrl" class="hint-text hint-panduan">
                <strong>Butuh panduan penggunaan?</strong>
                <template v-if="panduanVideoUrl && panduanManualUrl">
                  Tonton
                  <a :href="panduanVideoUrl" target="_blank" rel="noopener" class="hint-link">Video Tutorial</a>
                  atau baca
                  <button
                    v-if="panduanManualTipe === 'pdf'"
                    type="button"
                    class="hint-link hint-link-btn"
                    @click="pdfViewerOpen = true"
                  >
                    Buku Panduan
                  </button>
                  <a v-else :href="panduanManualUrl" target="_blank" rel="noopener" class="hint-link">Buku Panduan</a>.
                </template>
                <template v-else-if="panduanVideoUrl">
                  Tonton
                  <a :href="panduanVideoUrl" target="_blank" rel="noopener" class="hint-link">Video Tutorial</a>.
                </template>
                <template v-else>
                  Baca
                  <button
                    v-if="panduanManualTipe === 'pdf'"
                    type="button"
                    class="hint-link hint-link-btn"
                    @click="pdfViewerOpen = true"
                  >
                    Buku Panduan
                  </button>
                  <a v-else :href="panduanManualUrl" target="_blank" rel="noopener" class="hint-link">Buku Panduan</a>.
                </template>
              </p>
            </div>
          </div>
        </template>

        <!-- Tahap 2: Verifikasi Foto Wajah Login -->
        <div v-else class="verif-panel">
          <div class="verif-head">
            <div>
              <h1 id="login-heading" class="form-title">Verifikasi Wajah</h1>
              <p class="form-subtitle">
                Halo, <strong>{{ namaVerif }}</strong>
                <span class="tabular-nums"> ({{ nikVerif }})</span>
              </p>
            </div>
            <button
              type="button"
              class="verif-back"
              :disabled="menyimpanVerif"
              @click="kembaliKeKredensial"
            >
              Ganti akun
            </button>
          </div>

          <div class="cam-frame" :class="{ 'is-ready': kameraStatus === 'aktif' }">
            <video
              v-show="kameraStatus === 'aktif'"
              ref="videoEl"
              class="cam-video"
              autoplay
              playsinline
              muted
            />
            <div v-if="kameraStatus === 'aktif'" class="cam-guide" aria-hidden="true" />
            <div v-if="kameraStatus === 'memuat'" class="cam-placeholder">
              <Icon name="spinner" size="md" />
              <strong>Menyiapkan kamera depan...</strong>
              <span>Izinkan akses kamera pada popup browser untuk melanjutkan.</span>
            </div>
            <div v-else-if="kameraStatus !== 'aktif'" class="cam-placeholder is-warn">
              <Icon name="camera" size="lg" />
              <strong>{{ judulKameraGagal }}</strong>
              <span>{{ pesanKameraGagal }}</span>
              <button
                v-if="kameraStatus === 'ditolak' || kameraStatus === 'galat'"
                type="button"
                class="cam-retry-btn"
                :disabled="menyimpanVerif"
                @click="nyalakanKamera"
              >
                <Icon name="refresh" size="sm" />
                <span>Coba Aktifkan Kamera</span>
              </button>
            </div>
          </div>

          <div class="consent-box" role="region" aria-label="Pemberitahuan privasi foto wajah">
            <p class="consent-info">
              Foto wajah diambil saat login untuk kebutuhan verifikasi pengajuan izin &amp; lembur pada sesi ini.
              Foto hanya dapat dilihat oleh admin HRD yang berwenang dan akan dihapus otomatis setelah
              <strong>{{ retensiHari }} hari</strong>.
            </p>
            <label class="consent-check">
              <input
                v-model="setujuFoto"
                type="checkbox"
                :disabled="menyimpanVerif"
              />
              <span>Saya memahami dan menyetujui pengambilan foto wajah untuk verifikasi login.</span>
            </label>
          </div>

          <Transition name="fade-slide">
            <div v-if="gagal" class="server-error" role="alert">
              <Icon name="alert-circle" size="sm" class="server-error-icon" />
              <span>{{ galat }}</span>
            </div>
          </Transition>

          <div class="verif-actions">
            <button
              v-if="kameraStatus === 'aktif'"
              type="button"
              class="ds-btn ds-btn-primary submit-btn"
              :disabled="menyimpanVerif || !setujuFoto"
              @click="ambilFotoDanMasuk"
            >
              <Icon v-if="menyimpanVerif" name="spinner" size="sm" />
              <Icon v-else name="camera" size="sm" />
              <span>{{ menyimpanVerif ? "Menyimpan verifikasi..." : "Ambil Foto & Masuk" }}</span>
            </button>

            <button
              type="button"
              :class="[
                'ds-btn',
                bolehLewati ? 'ds-btn-primary submit-btn' : 'skip-btn is-disabled-cam',
              ]"
              :disabled="menyimpanVerif || !bolehLewati"
              :title="
                kameraStatus === 'memuat'
                  ? 'Menunggu pemeriksaan / izin kamera browser'
                  : kameraStatus === 'aktif'
                    ? 'Kamera terdeteksi aktif — silakan ambil foto wajah untuk masuk'
                    : kameraStatus === 'ditolak'
                      ? 'Perangkat memiliki kamera — izinkan akses kamera pada browser'
                      : undefined
              "
              @click="lewatiKameraDanMasuk"
            >
              <Icon v-if="menyimpanVerif && bolehLewati" name="spinner" size="sm" />
              <span>
                {{
                  !bolehLewati
                    ? "Lewati (Perangkat Tanpa Kamera / PC)"
                    : menyimpanVerif
                      ? "Memproses masuk..."
                      : "Masuk Tanpa Foto (Lewati)"
                }}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <div class="login-controls" role="toolbar" aria-label="Pengaturan tampilan">
      <FontSizeMenu trigger-class="login-ctrl-btn" placement="top" />
      <span class="login-ctrl-sep" aria-hidden="true" />
      <button
        type="button"
        class="login-ctrl-btn theme-toggle-btn"
        :aria-label="isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'"
        :title="isDark ? 'Mode terang' : 'Mode gelap'"
        @click="toggleTheme"
      >
        <svg v-if="isDark" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
        <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      </button>
    </div>
    </div>

    <PdfViewerModal
      :open="pdfViewerOpen"
      endpoint="/public/panduan/user_manual/file"
      :judul="panduanManualNama || 'Buku Panduan SIP'"
      @close="pdfViewerOpen = false"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  useAuthStore,
  bacaAkunTersimpan,
  hapusAkunTersimpan,
  type RememberedAccount,
} from "@/stores/auth";
import api, { pesanError } from "@/api/axios";
import { formatNama } from "@/utils/periode";
import FormField from "@/components/FormField.vue";
import Icon from "@/components/Icons.vue";
import FontSizeMenu from "@/components/FontSizeMenu.vue";
import PdfViewerModal from "@/components/PdfViewerModal.vue";
import { useTheme } from "@/composables/useTheme";

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const { isDark, toggleTheme } = useTheme();

const nik = ref("");
const password = ref("");
const ingatSaya = ref(false);
const akunTersimpan = ref<RememberedAccount | null>(bacaAkunTersimpan());
const inisialAkunTersimpan = computed(() => {
  const nama = (akunTersimpan.value?.nama || "").trim();
  if (!nama) return "?";
  const bagian = nama.split(/\s+/).filter(Boolean);
  return bagian.length >= 2
    ? (bagian[0][0] + bagian[1][0]).toUpperCase()
    : nama.slice(0, 2).toUpperCase();
});
const showPassword = ref(false);
const capsLockOn = ref(false);
const memuat = ref(false);
const gagal = ref(false);
const galat = ref("");
const nikError = ref("");
const passwordError = ref("");
const nikTouched = ref(false);
const passwordTouched = ref(false);
const shaking = ref(false);
const tahun = new Date().getFullYear();

const nikInput = ref<HTMLInputElement | null>(null);
const passwordInput = ref<HTMLInputElement | null>(null);
const panduanVideoUrl = ref("");
const panduanManualUrl = ref("");
const panduanManualTipe = ref<"link" | "pdf">("link");
const panduanManualNama = ref("Buku Panduan SIP");
const pdfViewerOpen = ref(false);

async function muatPanduanPublik() {
  try {
    const { data } = await api.get("/public/panduan");
    const d = data?.data;
    if (d?.video_tutorial?.tersedia && d.video_tutorial.url) {
      panduanVideoUrl.value = String(d.video_tutorial.url);
    }
    if (d?.user_manual?.tersedia && d.user_manual.url) {
      panduanManualUrl.value = String(d.user_manual.url);
      panduanManualTipe.value = d.user_manual.tipe === "pdf" ? "pdf" : "link";
      panduanManualNama.value = String(d.user_manual.file_nama || d.user_manual.judul || "Buku Panduan SIP");
    }
  } catch {
    /* abaikan jika panduan belum tersedia */
  }
}

onMounted(() => {
  void muatPanduanPublik();
});

// Tahap 2: verifikasi foto wajah saat login
const tahap = ref<"kredensial" | "verifikasi">("kredensial");
const loginToken = ref("");
const nikVerif = ref("");
const namaVerif = ref("");
const retensiHari = ref(90);
const setujuFoto = ref(false);
const menyimpanVerif = ref(false);
const kameraStatus = ref<"memuat" | "aktif" | "tidak_ada" | "ditolak" | "galat">("memuat");
const alasanKameraGagal = ref("");
const videoEl = ref<HTMLVideoElement | null>(null);
let mediaStream: MediaStream | null = null;

const judulKameraGagal = computed(() => {
  if (kameraStatus.value === "ditolak") return "Izin kamera ditolak";
  if (kameraStatus.value === "tidak_ada") return "Kamera tidak tersedia";
  return "Kamera tidak dapat dibuka";
});

const bolehLewati = computed(
  () => kameraStatus.value === "tidak_ada" || kameraStatus.value === "galat"
);

const pesanKameraGagal = computed(
  () =>
    alasanKameraGagal.value ||
    "Jika Anda menggunakan PC/komputer tanpa webcam, klik tombol Lewati di bawah untuk tetap masuk."
);

function matikanKamera() {
  if (mediaStream) {
    for (const t of mediaStream.getTracks()) t.stop();
    mediaStream = null;
  }
  if (videoEl.value) {
    videoEl.value.srcObject = null;
  }
}

async function nyalakanKamera() {
  matikanKamera();
  kameraStatus.value = "memuat";
  alasanKameraGagal.value = "";

  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    kameraStatus.value = "tidak_ada";
    alasanKameraGagal.value =
      typeof window !== "undefined" && !window.isSecureContext
        ? "Browser membatasi akses kamera pada koneksi non-HTTPS. Anda dapat melanjutkan dengan tombol Lewati."
        : "Perangkat/browser ini tidak mendukung kamera. Gunakan tombol Lewati untuk tetap masuk.";
    return;
  }

  // Cek apakah perangkat benar-benar memiliki kamera sebelum meminta izin.
  if (typeof navigator.mediaDevices.enumerateDevices === "function") {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (devices.length > 0 && !devices.some((d) => d.kind === "videoinput")) {
        kameraStatus.value = "tidak_ada";
        alasanKameraGagal.value =
          "Webcam/kamera tidak terdeteksi di perangkat ini. Klik Lewati untuk tetap masuk.";
        return;
      }
    } catch {
      // Lanjutkan ke getUserMedia bila enumerateDevices dibatasi browser.
    }
  }

  try {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: "user" }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
    } catch (frontErr: any) {
      const n = String(frontErr?.name || "");
      if (n !== "OverconstrainedError" && n !== "ConstraintNotSatisfiedError") throw frontErr;
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
    }
    // Pastikan pengguna masih di tahap verifikasi (belum menekan Ganti akun).
    if (tahap.value !== "verifikasi") {
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    mediaStream = stream;
    kameraStatus.value = "aktif";
    await nextTick();
    if (videoEl.value) {
      videoEl.value.srcObject = stream;
      await videoEl.value.play().catch(() => {});
    }
  } catch (err: any) {
    const namaErr = String(err?.name || "");
    if (namaErr === "NotAllowedError" || namaErr === "PermissionDeniedError") {
      kameraStatus.value = "ditolak";
      alasanKameraGagal.value =
        "Perangkat ini memiliki kamera. Izinkan akses kamera pada browser Anda, lalu klik Coba Aktifkan Kamera.";
    } else if (namaErr === "NotFoundError" || namaErr === "DevicesNotFoundError") {
      kameraStatus.value = "tidak_ada";
      alasanKameraGagal.value =
        "Webcam/kamera tidak terdeteksi di perangkat ini. Klik Lewati untuk tetap masuk.";
    } else {
      kameraStatus.value = "galat";
      alasanKameraGagal.value =
        "Kamera sedang dipakai aplikasi lain atau tidak merespons. Coba lagi atau klik Lewati.";
    }
  }
}

function tangkapFrameKompres(): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = videoEl.value;
    if (!video || !video.videoWidth || !video.videoHeight) {
      reject(new Error("Tampilan kamera belum siap, tunggu sebentar lalu coba lagi."));
      return;
    }
    const maxSisi = 480;
    const rasio = Math.min(1, maxSisi / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(1, Math.round(video.videoWidth * rasio));
    const h = Math.max(1, Math.round(video.videoHeight * rasio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Gagal memproses gambar kamera."));
      return;
    }
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("Gagal mengonversi foto wajah."));
        else resolve(blob);
      },
      "image/jpeg",
      0.68
    );
  });
}

function arahkanSetelahLogin() {
  const raw = route.query.redirect;
  const tujuan =
    typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
  router.push(tujuan || { name: "dashboard" });
}

function kembaliKeKredensial() {
  matikanKamera();
  tahap.value = "kredensial";
  loginToken.value = "";
  setujuFoto.value = false;
  gagal.value = false;
  galat.value = "";
}

async function ambilFotoDanMasuk() {
  if (menyimpanVerif.value) return;
  if (!setujuFoto.value) {
    gagal.value = true;
    galat.value = "Centang persetujuan pengambilan foto terlebih dahulu.";
    triggerShake();
    return;
  }
  menyimpanVerif.value = true;
  gagal.value = false;
  galat.value = "";
  try {
    const blob = await tangkapFrameKompres();
    await auth.selesaikanVerifikasiLogin({
      login_token: loginToken.value,
      mode: "foto",
      consent: true,
      foto: blob,
    });
    matikanKamera();
    arahkanSetelahLogin();
  } catch (err) {
    gagal.value = true;
    galat.value = pesanError(err);
    triggerShake();
  } finally {
    menyimpanVerif.value = false;
  }
}

async function lewatiKameraDanMasuk() {
  if (menyimpanVerif.value || !bolehLewati.value) return;
  menyimpanVerif.value = true;
  gagal.value = false;
  galat.value = "";
  const statusLewati =
    kameraStatus.value === "ditolak"
      ? "dilewati_izin_ditolak"
      : kameraStatus.value === "aktif"
        ? "dilewati_pengguna"
        : "dilewati_tanpa_kamera";
  const alasanLewati =
    kameraStatus.value === "ditolak"
      ? "Izin kamera ditolak oleh browser"
      : kameraStatus.value === "aktif"
        ? "Dilewati pengguna (opsi tanpa kamera / PC)"
        : alasanKameraGagal.value || "Perangkat tanpa kamera / webcam";
  try {
    await auth.selesaikanVerifikasiLogin({
      login_token: loginToken.value,
      mode: "lewati",
      consent: setujuFoto.value,
      status_lewati: statusLewati,
      alasan_lewati: alasanLewati,
    });
    matikanKamera();
    arahkanSetelahLogin();
  } catch (err) {
    gagal.value = true;
    galat.value = pesanError(err);
    triggerShake();
  } finally {
    menyimpanVerif.value = false;
  }
}

onUnmounted(() => {
  matikanKamera();
});

function triggerShake() {
  shaking.value = false;
  requestAnimationFrame(() => {
    shaking.value = true;
    window.setTimeout(() => {
      shaking.value = false;
    }, 340);
  });
}

function cekCapsLock(e: KeyboardEvent) {
  capsLockOn.value = !!e.getModifierState?.("CapsLock");
}

function validasiNik(): boolean {
  nikTouched.value = true;
  const bersih = nik.value.trim();
  if (!bersih) {
    nikError.value = "NIK wajib diisi.";
    return false;
  }
  nikError.value = "";
  return true;
}

function validasiPassword(): boolean {
  passwordTouched.value = true;
  if (!password.value) {
    passwordError.value = "Password wajib diisi.";
    return false;
  }
  passwordError.value = "";
  return true;
}

function onNikInput() {
  if (nikTouched.value) validasiNik();
  else nikError.value = "";
  if (gagal.value) {
    gagal.value = false;
    galat.value = "";
  }
}

function onPasswordInput() {
  if (passwordTouched.value) validasiPassword();
  else passwordError.value = "";
  if (gagal.value) {
    gagal.value = false;
    galat.value = "";
  }
}

function onPasswordBlur() {
  capsLockOn.value = false;
  validasiPassword();
}

function bersihkanNik() {
  nik.value = "";
  nikError.value = "";
  gagal.value = false;
  galat.value = "";
  nikInput.value?.focus();
}

function fokusPassword() {
  if (!validasiNik()) {
    triggerShake();
    nikInput.value?.focus();
    return;
  }
  passwordInput.value?.focus();
}

function lupakanAkunTersimpan() {
  hapusAkunTersimpan();
  akunTersimpan.value = null;
  gagal.value = false;
  galat.value = "";
  void nextTick(() => nikInput.value?.focus());
}

async function kirimAkunTersimpan() {
  if (memuat.value || !akunTersimpan.value) return;
  memuat.value = true;
  gagal.value = false;
  galat.value = "";
  const tersimpan = akunTersimpan.value;
  try {
    const res = await auth.mulaiLoginIngat(tersimpan.token);
    loginToken.value = res.login_token;
    nikVerif.value = res.user?.nik || tersimpan.nik;
    namaVerif.value = formatNama(res.user?.nama || "") || res.user?.nama || tersimpan.nama;
    retensiHari.value = Number(res.retensi_hari) || 90;
    setujuFoto.value = false;
    tahap.value = "verifikasi";
    await nextTick();
    void nyalakanKamera();
  } catch (err: any) {
    const status = err?.response?.status;
    if (status === 401 || status === 403) {
      hapusAkunTersimpan();
      akunTersimpan.value = null;
      nik.value = tersimpan.nik;
      password.value = "";
    }
    gagal.value = true;
    galat.value = pesanError(err);
    triggerShake();
  } finally {
    memuat.value = false;
  }
}

async function kirim() {
  if (memuat.value) return;

  const nikOk = validasiNik();
  const passOk = validasiPassword();
  if (!nikOk || !passOk) {
    triggerShake();
    if (!nikOk) nikInput.value?.focus();
    else passwordInput.value?.focus();
    return;
  }

  memuat.value = true;
  gagal.value = false;
  galat.value = "";

  try {
    const res = await auth.mulaiLogin(nik.value.trim(), password.value, ingatSaya.value);
    loginToken.value = res.login_token;
    nikVerif.value = res.user?.nik || nik.value.trim();
    namaVerif.value = formatNama(res.user?.nama || "") || res.user?.nama || nikVerif.value;
    retensiHari.value = Number(res.retensi_hari) || 90;
    setujuFoto.value = false;
    tahap.value = "verifikasi";
    await nextTick();
    void nyalakanKamera();
  } catch (err) {
    gagal.value = true;
    galat.value = pesanError(err);
    triggerShake();
  } finally {
    memuat.value = false;
  }
}
</script>

<style scoped>
.login-page {
  position: relative;
  overflow-x: hidden;
  min-height: 100dvh;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 56px 16px;
  padding-top: calc(56px + env(safe-area-inset-top));
  padding-left: calc(16px + env(safe-area-inset-left));
  padding-right: calc(16px + env(safe-area-inset-right));
  padding-bottom: calc(56px + env(safe-area-inset-bottom));
  background: linear-gradient(140deg, #f3f1ec 0%, #edf1f7 55%, #f5f2eb 100%);
}

/* Opsi 1A: Aurora Halus di lapisan belakang kartu (tidak menimpa form) */
.login-aurora {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}

.aurora-blob {
  position: absolute;
  border-radius: 999px;
  filter: blur(56px);
  opacity: 0.56;
  will-change: transform;
}

.aurora-blob.b1 {
  width: 460px;
  height: 460px;
  top: -130px;
  left: -90px;
  background: radial-gradient(circle, #93c5fd 0%, rgba(147, 197, 253, 0) 70%);
  animation: aurora-drift-1 8s ease-in-out infinite alternate;
}

.aurora-blob.b2 {
  width: 500px;
  height: 500px;
  bottom: -150px;
  right: -90px;
  background: radial-gradient(circle, #60a5fa 0%, rgba(96, 165, 250, 0) 70%);
  animation: aurora-drift-2 9.5s ease-in-out infinite alternate;
}

.aurora-blob.b3 {
  width: 360px;
  height: 360px;
  top: 24%;
  left: 44%;
  opacity: 0.44;
  background: radial-gradient(circle, #fde68a 0%, rgba(253, 230, 138, 0) 72%);
  animation: aurora-drift-3 11s ease-in-out infinite alternate;
}

@keyframes aurora-drift-1 {
  0% { transform: translate(0, 0) scale(1); }
  100% { transform: translate(115px, 68px) scale(1.18); }
}

@keyframes aurora-drift-2 {
  0% { transform: translate(0, 0) scale(1); }
  100% { transform: translate(-120px, -72px) scale(1.16); }
}

@keyframes aurora-drift-3 {
  0% { transform: translate(-45px, 24px) scale(0.94); }
  100% { transform: translate(75px, -55px) scale(1.15); }
}

.login-stage {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 880px;
}

.login-shell {
  position: relative;
  z-index: 1;
  width: 100%;
  display: grid;
  grid-template-columns: 1fr 1.05fr;
  background: transparent;
  border: none;
  border-radius: 18px;
  box-shadow:
    0 28px 64px -18px rgba(11, 34, 63, 0.26),
    0 12px 26px -10px rgba(11, 34, 63, 0.14),
    0 2px 6px rgba(11, 34, 63, 0.07),
    0 0 0 1px rgba(11, 34, 63, 0.08);
  overflow: hidden;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 280ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .login-shell:hover {
    transform: translateY(-2px);
    box-shadow:
      0 34px 72px -18px rgba(11, 34, 63, 0.30),
      0 16px 32px -10px rgba(11, 34, 63, 0.16),
      0 3px 8px rgba(11, 34, 63, 0.08),
      0 0 0 1px rgba(20, 76, 138, 0.10);
  }
}

.login-shell.is-shaking {
  animation: card-shake 0.32s cubic-bezier(0.36, 0.07, 0.19, 0.97);
}

@keyframes card-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-5px); }
  45% { transform: translateX(5px); }
  70% { transform: translateX(-3px); }
}

/* Brand & workflow column */
.brand-panel {
  position: relative;
  overflow: hidden;
  background: linear-gradient(155deg, #091d38 0%, #0f2c52 55%, #0a1f3b 100%);
  color: #ffffff;
  padding: 32px 28px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.brand-panel > *:not(.brand-glow) {
  position: relative;
  z-index: 1;
}

.brand-glow {
  position: absolute;
  border-radius: 999px;
  pointer-events: none;
  z-index: 0;
}

.brand-glow.g1 {
  width: 240px;
  height: 240px;
  top: -80px;
  right: -70px;
  background: radial-gradient(circle, rgba(56, 189, 248, 0.28) 0%, transparent 70%);
  animation: aurora-drift-1 7.5s ease-in-out infinite alternate;
}

.brand-glow.g2 {
  width: 190px;
  height: 190px;
  bottom: -70px;
  left: -60px;
  background: radial-gradient(circle, rgba(59, 130, 246, 0.22) 0%, transparent 70%);
  animation: aurora-drift-2 9s ease-in-out infinite alternate;
}

.brand-head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-logo-box {
  width: 52px;
  height: 52px;
  background: transparent;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.brand-logo-img {
  width: 50px;
  height: 50px;
  object-fit: contain;
  display: block;
  border-radius: 11px;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.28));
}

.brand-copy {
  min-width: 0;
}

.brand-org {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(125, 211, 252, 0.9);
}

.brand-app {
  margin: 3px 0 0;
  font-size: 18px;
  font-weight: 800;
  color: #ffffff;
  line-height: 1.25;
}

.brand-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: #cbd5e1;
}

.flow-preview {
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
}

.flow-title {
  margin: 0 0 12px;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #94a3b8;
}

.flow-list {
  position: relative;
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.flow-list::before {
  content: "";
  position: absolute;
  left: 11.5px;
  top: 14px;
  bottom: 14px;
  width: 1.5px;
  background: linear-gradient(180deg, rgba(96, 165, 250, 0.55) 0%, rgba(96, 165, 250, 0.14) 100%);
}

.flow-step {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.flow-num {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: var(--brand-primary);
  box-shadow: 0 0 0 3px #0e294c;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}

.flow-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.flow-text strong {
  font-size: 13.5px;
  font-weight: 700;
  color: #ffffff;
}

.flow-text span {
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.35;
}

.brand-foot {
  margin: auto 0 0;
  padding-top: 12px;
  font-size: 12px;
  color: #94a3b8;
}

/* Form column */
.form-panel {
  padding: 36px 32px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: var(--bg-surface);
}

.form-head {
  margin-bottom: 22px;
}

.form-title {
  margin: 0;
  font-size: clamp(21px, 2.4vw, 24px);
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.form-subtitle {
  margin: 6px 0 0;
  font-size: 14px;
  color: var(--text-muted);
}

.login-form {
  display: flex;
  flex-direction: column;
}

.input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.login-form .input-wrap input {
  padding-right: 48px;
}

.input-action {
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
  transition: color var(--transition-fast), background-color var(--transition-fast);
}

.input-action:hover:not(:disabled) {
  color: var(--brand-primary);
  background: var(--brand-soft);
}

.input-action:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: -2px;
}

.caps-badge {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--status-wait-text);
  background: var(--status-wait-bg);
  border: 1px solid var(--status-wait-border);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  line-height: 1.3;
}

.server-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--danger-bg);
  border: 1px solid var(--danger-border);
  color: var(--danger);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}

.server-error-icon {
  margin-top: 1px;
  flex-shrink: 0;
}

.submit-btn {
  width: 100%;
  min-height: 46px;
  margin-top: 4px;
  font-size: 15px;
  background: linear-gradient(180deg, #1a5ca3 0%, #12457e 100%);
  box-shadow: 0 6px 14px -4px rgba(20, 76, 138, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.18);
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, filter 180ms ease;
}

.submit-btn:hover:not(:disabled) {
  transform: translateY(-1px) scale(1.012);
  box-shadow: 0 10px 20px -6px rgba(20, 76, 138, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.22);
  filter: brightness(1.04);
}

.submit-btn:active:not(:disabled) {
  transform: scale(0.97);
  box-shadow: 0 3px 8px -2px rgba(20, 76, 138, 0.4);
}

.hint-box {
  margin-top: 22px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  border: 1px solid var(--border-default);
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.hint-icon {
  color: var(--brand-primary);
  margin-top: 2px;
  flex-shrink: 0;
}

.hint-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hint-text {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-primary);
  line-height: 1.45;
}

.hint-text code {
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  padding: 1px 5px;
  border-radius: 4px;
  font-weight: 700;
  font-size: 12px;
}

.hint-panduan {
  padding-top: 6px;
  border-top: 1px dashed var(--border-default);
}

.hint-link {
  color: var(--brand-primary);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.hint-link:hover {
  opacity: 0.85;
}

.hint-link-btn {
  display: inline;
  padding: 0;
  border: none;
  background: transparent;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: opacity var(--transition-fast), transform var(--transition-fast);
}

.fade-slide-enter-from,
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* Tahap 2: Verifikasi Wajah */
.verif-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.verif-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.verif-back {
  flex-shrink: 0;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: color var(--transition-fast), border-color var(--transition-fast), background-color var(--transition-fast);
}

.verif-back:hover:not(:disabled) {
  color: var(--brand-primary);
  border-color: var(--brand-primary);
  background: var(--brand-soft);
}

.cam-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  max-height: 250px;
  border-radius: 12px;
  overflow: hidden;
  background: #0f172a;
  border: 1px solid var(--border-default);
  display: flex;
  align-items: center;
  justify-content: center;
}

.cam-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: scaleX(-1);
  display: block;
}

.cam-guide {
  position: absolute;
  width: 126px;
  height: 158px;
  border-radius: 999px;
  border: 2px dashed rgba(255, 255, 255, 0.72);
  box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.24);
  pointer-events: none;
}

.cam-placeholder {
  padding: 18px 16px;
  text-align: center;
  color: #e2e8f0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  line-height: 1.45;
}

.cam-placeholder strong {
  font-size: 14px;
  color: #ffffff;
}

.cam-placeholder.is-warn {
  color: #cbd5e1;
}

.cam-retry-btn {
  margin-top: 4px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.cam-retry-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.2);
}

.consent-box {
  padding: 11px 13px;
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  border: 1px solid var(--border-default);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.consent-info {
  margin: 0;
  font-size: 12px;
  line-height: 1.48;
  color: var(--text-muted);
}

.consent-info strong {
  color: var(--text-primary);
}

.consent-check {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.4;
  cursor: pointer;
}

.consent-check input[type="checkbox"] {
  width: 16px;
  height: 16px;
  margin-top: 2px;
  accent-color: var(--brand-primary);
  flex-shrink: 0;
}

.verif-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skip-btn {
  width: 100%;
  min-height: 40px;
  background: var(--bg-subtle);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
  font-size: 13.5px;
  font-weight: 600;
}

.skip-btn:hover:not(:disabled) {
  background: var(--bg-surface);
  border-color: var(--brand-primary);
  color: var(--brand-primary);
}

.skip-btn.is-disabled-cam,
.skip-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  pointer-events: none;
}

/* Tablet range: single spacious card */
@media (max-width: 879px) {
  .login-stage {
    max-width: 460px;
  }

  .login-shell {
    max-width: 460px;
    grid-template-columns: 1fr;
  }

  .brand-panel {
    padding: 20px 22px;
    gap: 10px;
  }

  .flow-preview,
  .brand-foot {
    display: none;
  }

  .form-panel {
    padding: 24px 22px;
  }
}

/* Phone breakpoint */
@media (max-width: 480px) {
  .login-page {
    padding: calc(56px + env(safe-area-inset-top)) 14px calc(56px + env(safe-area-inset-bottom));
    align-items: center;
  }

  .brand-panel {
    padding: 18px 16px;
  }

  .brand-logo-box {
    width: 44px;
    height: 44px;
    padding: 0;
  }

  .brand-logo-img {
    width: 42px;
    height: 42px;
  }

  .brand-app {
    font-size: 17px;
  }

  .brand-desc {
    font-size: 13px;
  }

  .form-panel {
    padding: 20px 16px;
  }
}
</style>

<style>
:root[data-theme="dark"] .login-page {
  background: linear-gradient(140deg, #0b1220 0%, #0f1b2e 55%, #0c1424 100%);
}

:root[data-theme="dark"] .login-page .aurora-blob.b1 {
  opacity: 0.26;
  background: radial-gradient(circle, #3b82f6 0%, rgba(59, 130, 246, 0) 70%);
}

:root[data-theme="dark"] .login-page .aurora-blob.b2 {
  opacity: 0.28;
  background: radial-gradient(circle, #1d4ed8 0%, rgba(29, 78, 216, 0) 70%);
}

:root[data-theme="dark"] .login-page .aurora-blob.b3 {
  opacity: 0.18;
  background: radial-gradient(circle, #38bdf8 0%, rgba(56, 189, 248, 0) 72%);
}

:root[data-theme="dark"] .login-page .login-shell {
  box-shadow:
    0 28px 64px -16px rgba(0, 0, 0, 0.65),
    0 10px 24px -8px rgba(0, 0, 0, 0.45),
    0 0 0 1px rgba(148, 163, 184, 0.16);
}

.login-controls {
  position: absolute;
  top: calc(100% + 12px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid var(--border-default);
  box-shadow: 0 4px 12px -4px rgba(15, 23, 42, 0.12);
}

@media (max-height: 620px) {
  .login-controls {
    position: relative;
    top: auto;
    left: auto;
    transform: none;
    display: flex;
    width: fit-content;
    margin: 12px auto 0;
  }
}

.login-ctrl-sep {
  width: 1px;
  height: 14px;
  background: var(--border-default);
}

.login-controls .login-ctrl-btn {
  width: 32px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.login-controls .login-ctrl-btn .fs-aa {
  font-size: 12.5px;
  font-weight: 700;
}

.login-controls .login-ctrl-btn:hover {
  background: var(--bg-subtle);
  color: var(--brand-primary);
}

.login-controls .login-ctrl-btn:active {
  transform: scale(0.95);
}

.login-controls .login-ctrl-btn:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: -2px;
}

:root[data-theme="dark"] .login-controls {
  background: rgba(15, 27, 46, 0.78);
  border-color: rgba(148, 163, 184, 0.18);
  box-shadow: 0 8px 20px -6px rgba(0, 0, 0, 0.45);
}

.remember-check {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.25;
  color: var(--text-secondary);
  cursor: pointer;
  user-select: none;
  margin: -4px 0 12px;
  padding: 2px 0 2px 2px;
}

.remember-check input {
  appearance: none;
  -webkit-appearance: none;
  width: 17px;
  height: 17px;
  min-width: 17px;
  min-height: 17px;
  padding: 0;
  margin: 0;
  border-radius: 2.5px;
  border: 1.5px solid var(--border-strong, #94a3b8);
  background-color: var(--bg-surface, #ffffff);
  background-position: center;
  background-repeat: no-repeat;
  background-size: 11px 11px;
  box-shadow: none;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}

.remember-check input:checked {
  background-color: var(--brand-primary);
  border-color: var(--brand-primary);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23ffffff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 8.5l3 3 6-6.5'/%3E%3C/svg%3E");
}

.remember-check input:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px rgba(27, 94, 158, 0.22);
}

.saved-account-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.saved-account-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
}

.saved-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--brand-primary);
  color: #fff;
  font-weight: 700;
  font-size: 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.saved-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.saved-nama {
  font-size: 15px;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.saved-nik {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.saved-switch-btn {
  background: transparent;
  border: none;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 500;
  padding: 6px 8px;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.saved-switch-btn:hover {
  color: var(--brand-primary);
}
</style>
