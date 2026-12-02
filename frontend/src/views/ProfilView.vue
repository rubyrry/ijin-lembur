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
      <div v-if="atasanSamaManager" class="profil-baris">
        <span class="k">Atasan / Manager</span>
        <span class="v">{{ p?.atasan_nama || p?.atasan_nik }}</span>
      </div>
      <template v-else>
        <div v-if="tampilAtasan" class="profil-baris">
          <span class="k">Atasan</span>
          <span class="v">{{ p?.atasan_nama || p?.atasan_nik }}</span>
        </div>
        <div v-if="tampilManager" class="profil-baris">
          <span class="k">Manager</span>
          <span class="v">{{ p?.manager_nama || p?.manager_nik || "Belum diatur" }}</span>
        </div>
      </template>
      <div class="profil-baris">
        <span class="k">Role</span>
        <span class="v">{{ auth.labelRole }}</span>
      </div>
    </div>

    <div class="kartu">
      <div class="judul-bagian" style="margin-top:0">Ganti Password Mobile</div>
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

    <button class="btn" style="background:var(--merah);margin-top:12px" @click="keluar">
      Keluar
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { pesanError } from "@/api/axios";
import Icon from "@/components/Icons.vue";

const auth = useAuthStore();
const router = useRouter();
const p = computed(() => auth.profil);
const isManager = computed(() => {
  const jab = String(p.value?.jabatan_nama || p.value?.jabatan || "").toUpperCase();
  return (
    auth.punyaRole("manager") ||
    jab.includes("MANAGER") ||
    (!!p.value?.manager_nik && p.value.manager_nik === p.value.nik)
  );
});
const tampilAtasan = computed(
  () => !!p.value?.atasan_nik && p.value.atasan_nik !== p.value.nik
);
const tampilManager = computed(
  () => !isManager.value && p.value?.manager_nik !== p.value?.nik
);
const atasanSamaManager = computed(
  () =>
    tampilAtasan.value &&
    tampilManager.value &&
    !!p.value?.manager_nik &&
    p.value.atasan_nik === p.value.manager_nik
);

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
  right: 2px;
  top: 50%;
  transform: translateY(-50%);
  width: 42px;
  height: 42px;
  border: none;
  border-radius: var(--radius-md);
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
</style>
