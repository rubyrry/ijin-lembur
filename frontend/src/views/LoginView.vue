<template>
  <main class="login-page">
    <div class="login-shell" :class="{ 'is-shaking': shaking }">
      <!-- Panel identitas & alur (desktop samping kiri, mobile header ringkas) -->
      <section class="brand-panel" aria-label="Informasi portal">
        <div class="brand-head">
          <div class="brand-logo-box">
            <img
              src="/img/logo_izin_lembur.png"
              alt="Logo Izin &amp; Lembur"
              width="44"
              height="44"
              fetchpriority="high"
              class="brand-logo-img"
            />
          </div>
          <div class="brand-copy">
            <p class="brand-org">Kencana HRIS</p>
            <p class="brand-app">Portal Izin &amp; Lembur</p>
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
                <span>Otorisasi lanjutan di tingkat unit</span>
              </div>
            </li>
            <li class="flow-step">
              <span class="flow-num tabular-nums" aria-hidden="true">4</span>
              <div class="flow-text">
                <strong>Verifikasi HRD</strong>
                <span>Penerbitan dokumen resmi melalui portal HRD</span>
              </div>
            </li>
          </ol>
        </div>

        <p class="brand-foot">&copy; {{ tahun }} Kencana HRIS</p>
      </section>

      <!-- Panel form login -->
      <section class="form-panel" aria-labelledby="login-heading">
        <div class="form-head">
          <h1 id="login-heading" class="form-title">Masuk ke Akun</h1>
          <p class="form-subtitle">Gunakan NIK karyawan Anda untuk melanjutkan.</p>
        </div>

        <form class="login-form" novalidate @submit.prevent="kirim">
          <FormField
            label="NIK"
            for-id="input-nik"
            required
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
            required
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

          <Transition name="fade-slide">
            <div v-if="gagal" class="server-error" role="alert">
              <Icon name="alert-circle" size="sm" class="server-error-icon" />
              <span>{{ galat }}</span>
            </div>
          </Transition>

          <button class="ds-btn ds-btn-primary submit-btn" type="submit" :disabled="memuat">
            <Icon v-if="memuat" name="spinner" size="sm" />
            <span>{{ memuat ? "Memproses masuk..." : "Masuk" }}</span>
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
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { pesanError } from "@/api/axios";
import FormField from "@/components/FormField.vue";
import Icon from "@/components/Icons.vue";

const auth = useAuthStore();
const router = useRouter();

const nik = ref("");
const password = ref("");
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
    await auth.login(nik.value.trim(), password.value);
    router.push({ name: "dashboard" });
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
  min-height: 100dvh;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  padding-left: calc(16px + env(safe-area-inset-left));
  padding-right: calc(16px + env(safe-area-inset-right));
  padding-bottom: calc(28px + env(safe-area-inset-bottom));
  background: var(--bg-canvas);
}

.login-shell {
  width: 100%;
  max-width: 880px;
  display: grid;
  grid-template-columns: 1fr 1.05fr;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  overflow: hidden;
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
  background: var(--brand-ink);
  color: #ffffff;
  padding: 32px 28px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.brand-head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-logo-box {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: #ffffff;
  padding: 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.brand-logo-img {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  object-fit: contain;
  display: block;
}

.brand-copy {
  min-width: 0;
}

.brand-org {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #94a3b8;
}

.brand-app {
  margin: 2px 0 0;
  font-size: 19px;
  font-weight: 800;
  color: #ffffff;
  line-height: 1.2;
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
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.flow-step {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.flow-num {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: var(--brand-primary);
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
  right: 2px;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border: none;
  border-radius: var(--radius-md);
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

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: opacity var(--transition-fast), transform var(--transition-fast);
}

.fade-slide-enter-from,
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* Tablet range: single spacious card */
@media (max-width: 879px) {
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
    padding: 20px 14px calc(24px + env(safe-area-inset-bottom));
    align-items: center;
  }

  .brand-panel {
    padding: 18px 16px;
  }

  .brand-logo-box {
    width: 46px;
    height: 46px;
  }

  .brand-logo-img {
    width: 36px;
    height: 36px;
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
