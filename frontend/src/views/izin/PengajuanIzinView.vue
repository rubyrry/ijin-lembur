<template>
  <div>
    <div class="izin-head-row">
      <div>
        <h1 class="judul-halaman">Ajukan Izin</h1>
        <p class="sub-halaman">Lengkapi informasi pengajuan.</p>
      </div>
      <button type="button" class="btn-aturan-izin" @click="bukaPopupAturan">
        <Icon name="info" size="sm" />
        <span>Aturan Izin</span>
      </button>
    </div>

    <!-- Toggle Mandiri / Kolektif (khusus Atasan/Leader ke atas) -->
    <div v-if="auth.bolehKolektif" class="tab-bar is-sliding" :class="{ 'is-second': tipe === 'kolektif' }">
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

    <div v-if="auth.profil?.peringatan_atasan && !modeEdit" class="notif notif-peringatan" role="alert">
      <strong>Perhatian:</strong> {{ auth.profil.peringatan_atasan }}
      Anda tetap dapat mengajukan izin, namun pengajuan tidak dapat diteruskan otomatis sebelum atasan diatur HRD.
    </div>

    <div v-if="modeEdit" class="notif notif-info">
      <strong>Ubah pengajuan {{ tiketEdit }}</strong> — perubahan hanya dapat dilakukan
      selama masih menunggu persetujuan Atasan.
      <button class="tautan-kecil" @click="batalEdit">Batal</button>
    </div>
    <div v-if="modeEdit && gagal && galat" class="notif notif-gagal" role="alert">
      {{ galat }}
      <button type="button" class="tautan-kecil" @click="muatEdit">Coba lagi</button>
    </div>
    <div v-else-if="modeEdit && !bisaEdit" class="notif notif-gagal">
      Pengajuan ini sudah diproses Atasan sehingga tidak dapat diedit.
    </div>

    <HasilPecahTiketCard
      jenis="ijin"
      :items="hasilPecah"
      @tutup="hasilPecah = []"
    />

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
        <div v-if="ringkasanJenisAktif" class="aturan-hint">
          <span>{{ ringkasanJenisAktif }}</span>{{ " " }}<button type="button" class="aturan-hint-link" @click="bukaPopupAturan">Lihat aturan lengkap</button>
        </div>
        <div v-else-if="spesifikasi" class="bantuan">{{ spesifikasi.catatan_jam }}</div>
      </div>

      <!-- Tanggal: mandiri = rentang, kolektif = satu tanggal -->
      <template v-if="tipe === 'mandiri'">
        <div class="baris-form">
          <div class="field" :class="{ 'is-error': Boolean(galatBatasTanggal || (cobaKirim && galatField.tanggal)) }">
            <label class="wajib">Tanggal Mulai</label>
            <AppDateTimeInput v-model="form.tanggal" type="date" show-day required />
            <div v-if="galatBatasTanggal || (cobaKirim && galatField.tanggal)" class="field-error">
              {{ galatBatasTanggal || galatField.tanggal }}
            </div>
          </div>
          <div class="field" :class="{ 'is-error': !!galatField.tanggal2 }">
            <label>Tanggal Selesai</label>
            <AppDateTimeInput v-model="form.tanggal2" type="date" show-day />
            <div v-if="galatField.tanggal2" class="field-error">{{ galatField.tanggal2 }}</div>
            <div v-else class="bantuan">Kosongkan bila hanya 1 hari</div>
          </div>
        </div>
      </template>
      <template v-else>
        <div class="field" :class="{ 'is-error': Boolean(galatBatasTanggal || (cobaKirim && galatField.tanggal)) }">
          <label class="wajib">Tanggal Izin</label>
          <AppDateTimeInput v-model="form.tanggal" type="date" show-day required />
          <div v-if="galatBatasTanggal || (cobaKirim && galatField.tanggal)" class="field-error">
            {{ galatBatasTanggal || galatField.tanggal }}
          </div>
          <div class="bantuan">Satu tanggal untuk seluruh karyawan yang dipilih.</div>
        </div>
      </template>

      <!-- Jam sesuai spesifikasi jenis izin -->
      <div
        v-if="spesifikasi?.pakai_jam"
        :class="spesifikasi.pakai_jam2 ? 'jam-sebaris' : ''"
        style="margin-bottom: 12px"
      >
        <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.jam }">
          <label :class="{ wajib: jamWajib }">{{ form.jenis_id === 1 ? "Jam Izin Terlambat" : "Jam Mulai Izin" }}</label>
          <AppDateTimeInput v-model="form.jam" type="time" />
          <div v-if="cobaKirim && galatField.jam" class="field-error">{{ galatField.jam }}</div>
        </div>
        <div
          v-if="spesifikasi.pakai_jam2"
          class="field"
          :class="{ 'is-error': Boolean(lebih2JamMeninggalkan || galatBatasJam2 || (form.jam && form.jam2 && form.jam2 <= form.jam) || (cobaKirim && galatField.jam2)) }"
        >
          <label :class="{ wajib: jam2Wajib }">Jam Selesai Izin</label>
          <AppDateTimeInput v-model="form.jam2" type="time" />
          <div v-if="lebih2JamMeninggalkan" class="field-error field-error-aksi">
            <span>{{ galatField.jam2 }}</span>
            <button type="button" class="btn-pindah-jenis" @click="gantiKeSetengahHari">
              Ganti ke 1/2 Hari
            </button>
          </div>
          <div v-else-if="galatBatasJam2 || (form.jam && form.jam2 && form.jam2 <= form.jam) || (cobaKirim && galatField.jam2)" class="field-error">
            {{ galatBatasJam2 || galatField.jam2 }}
          </div>
        </div>
      </div>

      <!-- Kolektif: filter + pilih karyawan -->
      <template v-if="tipe === 'kolektif'">
        <div class="cakupan-terkunci">
          <span class="cakupan-terkunci-ikon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </span>
          <div class="cakupan-terkunci-teks">
            <div class="cakupan-terkunci-nilai">Bawahan Anda (termasuk diri sendiri)</div>
            <div class="cakupan-terkunci-ket">Hanya dapat memilih bawahan aktif di bawah Anda atau diri sendiri</div>
          </div>
        </div>

        <div class="baris-form">
          <div class="field">
            <label>Jabatan</label>
            <AppSelect
              v-model="filter.jabatan"
              aria-label="Jabatan"
              :options="opsiJabatan"
              @change="gantiFilter"
            />
          </div>
          <div class="field">
            <label>Bagian</label>
            <AppSelect
              v-model="filter.bagian"
              aria-label="Bagian"
              :options="opsiBagian"
            />
          </div>
        </div>

        <div class="field" :class="{ 'is-error': cobaKirim && !!galatField.karyawan }">
          <label class="wajib">Pilih Karyawan</label>
          <KaryawanPickerModal
            cakupan="bawahan"
            :jabatan="filter.jabatan"
            :jabatan-label="labelJabatan"
            :bagian="filter.bagian"
            :selected-items="dipilih"
            @confirm="terapkanPilihanKaryawan"
          />
          <div class="bantuan">
            Klik untuk memilih bawahan Anda atau diri sendiri (dapat disaring menurut jabatan/bagian).
          </div>
          <div v-if="memilihDiriSendiri" class="notif notif-peringatan" style="margin-top: 8px; margin-bottom: 0">
            <strong>Perhatian:</strong> Anda ikut memilih <strong>diri sendiri</strong> dalam pengajuan kolektif ini. Pastikan memang ingin mengajukan untuk diri sendiri bersama bawahan.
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
              @click="hapusSemua($event)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18" />
                <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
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
              :aria-label="`Hapus ${formatNama(k.nama)} (${k.nik})`"
              @click="hapusNik(k.nik, $event)"
            >
              <span>{{ formatNama(k.nama) }} ({{ k.nik }})</span>
              <svg class="tag-nik-x" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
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

      <!-- Lampiran: opsional, bisa lebih dari 1 foto (maks 5) dengan kompresi otomatis -->
      <div class="field">
        <div class="lampiran-head">
          <label>Lampiran Foto <span class="lampiran-opsional">(opsional)</span></label>
          <div class="lampiran-head-kanan">
            <span class="lampiran-kuota" :class="{ penuh: lampiranList.length >= MAKS_LAMPIRAN }">
              {{ lampiranList.length }}/{{ MAKS_LAMPIRAN }}
            </span>
            <button
              v-if="lampiranList.length > 0"
              class="btn-hapus-semua lampiran-hapus-mini"
              type="button"
              @click="hapusLampiran($event)"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18" />
                <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              </svg>
              <span>Hapus semua</span>
            </button>
          </div>
        </div>

        <div class="lampiran-picker">
          <button
            class="lampiran-aksi"
            type="button"
            :disabled="mengunggahLampiran || lampiranList.length >= MAKS_LAMPIRAN"
            @click="bukaPilihanLampiran"
          >
            <span class="lampiran-aksi-ikon" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" ry="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </span>
            <strong>Unggah Foto / Pilih File</strong>
          </button>
        </div>

        <div v-if="mengunggahLampiran" class="lampiran-status" role="status">
          Mengompres &amp; mengunggah foto...
        </div>
        <input
          ref="cameraInput"
          type="file"
          accept="image/*"
          capture="environment"
          @change="handleFile"
          style="display:none"
        />
        <input
          ref="fileInput"
          type="file"
          multiple
          accept="image/*"
          @change="handleFile"
          style="display:none"
        />

        <!-- Popup 2 pilihan sumber foto khusus perangkat HP -->
        <Teleport to="body">
          <Transition name="sumber-foto">
            <div
              v-if="popupSumberFoto"
              class="sumber-foto-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label="Pilih sumber foto"
              @click.self="popupSumberFoto = false"
            >
              <div class="sumber-foto-sheet">
                <div class="sumber-foto-head">
                  <strong>Pilih Sumber Foto</strong>
                  <button
                    type="button"
                    class="sumber-foto-close"
                    aria-label="Tutup"
                    @click="popupSumberFoto = false"
                  >
                    &times;
                  </button>
                </div>
                <div class="sumber-foto-grid">
                  <button type="button" class="sumber-foto-opsi" @click="pilihDariKamera">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span>Kamera</span>
                  </button>
                  <button type="button" class="sumber-foto-opsi" @click="pilihDariGaleri">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="3" ry="3" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <span>Galeri</span>
                  </button>
                </div>
              </div>
            </div>
          </Transition>
        </Teleport>
        <TransitionGroup v-if="lampiranList.length > 0" name="list-item" tag="div" class="lampiran-grid">
          <div v-for="l in lampiranList" :key="l.id" class="lampiran-thumb">
            <img v-if="l.previewUrl" :src="l.previewUrl" :alt="l.nama" />
            <div class="lampiran-thumb-meta">
              <span class="lampiran-thumb-nama" :title="l.nama">{{ l.nama }}</span>
              <small v-if="l.ukuran">{{ formatUkuranRingkas(l.ukuran) }}</small>
            </div>
            <button
              type="button"
              class="lampiran-thumb-hapus"
              aria-label="Hapus foto"
              title="Hapus foto"
              @click="hapusSatuLampiran(l.id, $event)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </TransitionGroup>
        <div class="bantuan">
          Format JPG/PNG/WEBP, maks 5 MB/foto.
          <span class="lampiran-syarat"><b>Sakit</b> wajib surat keterangan dokter · <b>Lelayu</b> wajib surat keterangan/foto bukti.</span>
        </div>
      </div>

      <div v-if="terpecahKolektif && !modeEdit" class="notif notif-info" style="margin-bottom: 10px">
        Peserta memiliki <strong>{{ jalurKolektif.length }} jalur atasan berbeda</strong> dan akan
        otomatis dibuat menjadi <strong>{{ jalurKolektif.length }} tiket terpisah</strong>
        ({{ ringkasanJalurKolektif }}). Tombol WhatsApp tiap tiket tampil setelah dikirim.
      </div>
      <div v-else-if="infoAutoAcc && !modeEdit" class="notif notif-info" style="margin-bottom: 10px">
        {{ infoAutoAcc }}
      </div>

      <p v-if="pakaiWaSubmit && tujuanWa" class="wa-tujuan">
        Kirim ke: <strong>{{ tujuanWa }}</strong>
      </p>

      <button
        class="btn"
        :class="{ 'btn-wa': pakaiWaSubmit, 'is-belum-lengkap': !formLengkap && !memuat }"
        :aria-disabled="!formLengkap"
        type="submit"
        :disabled="memuat || mengunggahLampiran || (modeEdit && (!bisaEdit || !adaPerubahan))"
      >
        <Icon v-if="pakaiWaSubmit && !memuat" name="whatsapp" style="width: 18px; height: 18px" />
        {{
          memuat
            ? modeEdit
              ? "Menyimpan..."
              : "Mengirim..."
            : modeEdit
              ? "Perbarui Pengajuan"
              : terpecahKolektif
                ? `Kirim Pengajuan (${jalurKolektif.length} Tiket)`
                : pakaiWaSubmit
                  ? "Kirim & Bagikan ke WhatsApp"
                  : "Kirim Pengajuan"
        }}
      </button>
    </form>
    </Transition>

    <div class="catatan">
      Alur: Karyawan → Atasan (berjenjang hingga Manager) → HRD (pengajuan Manager langsung ke
      HRD; karyawan tanpa atasan aktif tetap tersimpan dan menunggu pengaturan/proses HRD). Nomor
      izin (IJN.xxx) terbit setelah HRD menyetujui.
    </div>

    <ConfirmDialog
      :open="dialogDuplikat"
      title="Konfirmasi Izin Ganda"
      :message="pesanDuplikat"
      confirm-text="Lanjut"
      cancel-text="Batal"
      :loading="memuat"
      @confirm="lanjutDuplikat"
      @cancel="batalDuplikat"
    />

    <!-- Popup Aturan Izin (Buku Saku Karyawan) -->
    <Teleport to="body">
      <div
        v-if="popupAturanOpen"
        class="aturan-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-popup-aturan"
        @click.self="tutupPopupAturan"
      >
        <div class="aturan-modal">
          <div class="aturan-modal-head">
            <div>
              <h2 id="judul-popup-aturan" class="aturan-modal-title">Aturan Pengajuan Izin</h2>
              <p class="aturan-modal-sub">Panduan Pengajuan Izin · SIP</p>
            </div>
            <button
              type="button"
              class="aturan-close-btn"
              aria-label="Tutup aturan izin"
              @click="tutupPopupAturan"
            >
              ✕
            </button>
          </div>
          <div class="aturan-modal-body">
            <section v-for="item in daftarAturan" :key="item.judul" class="aturan-section">
              <div class="aturan-section-head">
                <strong>{{ item.judul }}</strong>
                <span v-if="item.pasal" class="aturan-pasal-chip">{{ item.pasal }}</span>
              </div>
              <ul class="aturan-list">
                <li v-for="p in item.poin" :key="p">{{ p }}</li>
              </ul>
            </section>
          </div>
          <div class="aturan-modal-foot">
            <button type="button" class="btn btn-primer" @click="tutupPopupAturan">Mengerti</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { pesanError } from "@/api/axios";
import { useAuthStore } from "@/stores/auth";
import { useToast } from "@/composables/useToast";
import { useActionModal } from "@/composables/useActionModal";
import {
  buatUrlWhatsapp,
  labelTujuanWa,
} from "@/composables/useWhatsapp";
import { formatNama, tanggalHariIni } from "@/utils/periode";
import { serpihanHapus } from "@/utils/serpihan";
import {
  NO_REF_BUKU_SAKU,
  MAKS_MENIT_MENINGGALKAN,
  keMenitJam,
  isMarketingRetail,
  ringkasanAturanJenis,
  daftarAturanPopup,
  cekBatasWaktuIzinClient,
} from "@/utils/aturanIzin";
import AppSelect from "@/components/AppSelect.vue";
import AppDateTimeInput from "@/components/AppDateTimeInput.vue";
import KaryawanPickerModal, { type KaryawanPickerItem } from "@/components/KaryawanPickerModal.vue";
import HasilPecahTiketCard, { type ItemHasilPecah } from "@/components/HasilPecahTiketCard.vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import Icon from "@/components/Icons.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToast();
const actionModal = useActionModal();

const fileInput = ref<HTMLInputElement | null>(null);
const cameraInput = ref<HTMLInputElement | null>(null);
const popupSumberFoto = ref(false);
const formEl = ref<HTMLFormElement | null>(null);
const cobaKirim = ref(false);
const popupAturanOpen = ref(false);
let punyaHistoryAturan = false;
let prevBodyOverflow = "";
let prevHtmlOverflow = "";
let prevScrollOverflow = "";

function kunciScrollBelakang(kunci: boolean) {
  const scrollEl = document.querySelector<HTMLElement>(".content-scroll");
  if (kunci) {
    prevBodyOverflow = document.body.style.overflow;
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevScrollOverflow = scrollEl?.style.overflow || "";
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    if (scrollEl) scrollEl.style.overflow = "hidden";
  } else {
    document.body.style.overflow = prevBodyOverflow;
    document.documentElement.style.overflow = prevHtmlOverflow;
    if (scrollEl) scrollEl.style.overflow = prevScrollOverflow;
  }
}

function bukaPopupAturan() {
  if (popupAturanOpen.value) return;
  popupAturanOpen.value = true;
  kunciScrollBelakang(true);
  if (!punyaHistoryAturan) {
    window.history.pushState(
      { ...(window.history.state || {}), _aturanIzinModal: true },
      "",
      window.location.href
    );
    punyaHistoryAturan = true;
  }
}

function tutupPopupAturan() {
  if (!popupAturanOpen.value) return;
  popupAturanOpen.value = false;
  kunciScrollBelakang(false);
  if (punyaHistoryAturan) {
    punyaHistoryAturan = false;
    window.history.back();
  }
}

function onPopStateAturan() {
  if (!popupAturanOpen.value) return;
  punyaHistoryAturan = false;
  popupAturanOpen.value = false;
  kunciScrollBelakang(false);
}

function onKeydownAturan(e: KeyboardEvent) {
  if (e.key === "Escape" && popupAturanOpen.value) tutupPopupAturan();
}

interface JenisIzin {
  id: number;
  nama: string;
  form: {
    catatan_jam: string;
    pakai_jam: boolean;
    pakai_jam2: boolean;
    jam_wajib?: boolean;
    jam2_wajib?: boolean;
    maks_menit?: number | null;
  };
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

const daftarJenis = ref<JenisIzin[]>([]);
const daftarLibur = ref<string[]>([]);
const hariIniServer = ref(tanggalHariIni());
const selisihMenitServer = ref(0);
const tickWaktu = ref(Date.now());
let timerWaktu: number | undefined;

const menitSekarangLive = computed(() => {
  const d = new Date(tickWaktu.value + selisihMenitServer.value * 60000);
  return d.getHours() * 60 + d.getMinutes();
});

async function muatHariLibur() {
  try {
    const { data } = await api.get("/master/hari-libur");
    const d = data.data || {};
    if (d.hari_ini) hariIniServer.value = String(d.hari_ini).slice(0, 10);
    if (typeof d.menit_sekarang === "number") {
      const lokal = new Date();
      selisihMenitServer.value = d.menit_sekarang - (lokal.getHours() * 60 + lokal.getMinutes());
    }
    if (Array.isArray(d.libur)) daftarLibur.value = d.libur;
  } catch {
    /* fallback ke jam perangkat & skip Minggu */
  }
}
const daftarPabrik = ref<Opsi[]>([]);
const daftarDepartemen = ref<Opsi[]>([]);
const daftarJabatan = ref<Opsi[]>([]);
const daftarBagian = ref<string[]>([]);

const opsiJenis = computed(() => daftarJenis.value.map((j) => ({ value: j.id, label: j.nama })));
const opsiPabrik = computed(() => {
  const list = daftarPabrik.value.map((p) => ({ value: p.kode, label: p.nama }));
  if (filter.pabrik && !list.some((x) => x.value === filter.pabrik)) {
    list.unshift({ value: filter.pabrik, label: auth.profil?.pabrik_nama || filter.pabrik });
  }
  return list;
});
const opsiDepartemen = computed(() => {
  const list = daftarDepartemen.value.map((d) => ({ value: d.kode, label: d.nama }));
  if (filter.departemen && !list.some((x) => x.value === filter.departemen)) {
    list.unshift({
      value: filter.departemen,
      label: auth.profil?.departemen_nama || filter.departemen,
    });
  }
  return list;
});
const opsiJabatan = computed(() => [
  { value: "", label: "Semua Jabatan" },
  ...daftarJabatan.value.map((j) => ({ value: j.kode, label: j.nama })),
]);
const opsiBagian = computed(() => [
  { value: "", label: "Semua Bagian" },
  ...daftarBagian.value.map((b) => ({ value: b, label: b })),
]);
const labelPabrik = computed(
  () =>
    daftarPabrik.value.find((p) => p.kode === filter.pabrik)?.nama ||
    auth.profil?.pabrik_nama ||
    filter.pabrik
);
const labelDepartemen = computed(
  () =>
    daftarDepartemen.value.find((d) => d.kode === filter.departemen)?.nama ||
    auth.profil?.departemen_nama ||
    filter.departemen
);
const labelJabatan = computed(
  () => daftarJabatan.value.find((j) => j.kode === filter.jabatan)?.nama || ""
);
const dipilih = ref<Karyawan[]>([]);

const filter = reactive({
  pabrik: String(auth.profil?.pabrik || ""),
  departemen: String(auth.profil?.departemen || ""),
  jabatan: "",
  bagian: "",
});

const tipe = ref<"mandiri" | "kolektif">("mandiri");
const memuat = ref(false);
const sukses = ref("");
const tiketTerakhir = ref("");
const waUrl = ref("");
const gagal = ref(false);
const galat = ref("");
const dialogDuplikat = ref(false);
const pesanDuplikat = ref("");

const modeEdit = computed(() => !!route.query.edit);
const tiketEdit = computed(() => String(route.query.edit || ""));
const bisaEdit = ref(true);

const form = reactive({
  jenis_id: 0,
  tanggal: tanggalHariIni(),
  tanggal2: "",
  jam: "",
  jam2: "",
  alasan: "",
});

interface LampiranItem {
  id: number;
  nama: string;
  ukuran: number;
  previewUrl: string;
}
interface JalurKelompok {
  status: string;
  status_label: string;
  approver_nik: string | null;
  penerima: {
    nik: string;
    nama: string;
    jabatan: string | null;
    jenkel: number | null;
    is_manager: boolean;
  } | null;
  rantai_terputus: boolean;
  peringatan_atasan: string | null;
  jumlah_karyawan: number;
  niks: string[];
  auto_acc_count: number;
}

const MAKS_LAMPIRAN = 5;
const lampiranList = ref<LampiranItem[]>([]);
const mengunggahLampiran = ref(false);
const jalurKolektif = ref<JalurKelompok[]>([]);
const hasilPecah = ref<ItemHasilPecah[]>([]);

function formatUkuranRingkas(b: number) {
  if (!b) return "";
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function labelKelompok(g: JalurKelompok): string {
  if (g.status === "menunggu_hrd") return "HRD";
  if (g.penerima) {
    const peran = g.penerima.is_manager ? "Manager" : g.penerima.jabatan || "Atasan";
    return labelTujuanWa(peran, g.penerima.nama, g.penerima.jenkel) || formatNama(g.penerima.nama);
  }
  return "Tanpa Atasan";
}

const terpecahKolektif = computed(
  () => tipe.value === "kolektif" && !modeEdit.value && jalurKolektif.value.length > 1
);
const ringkasanJalurKolektif = computed(() =>
  jalurKolektif.value.map((g) => `${labelKelompok(g)} (${g.jumlah_karyawan} org)`).join(" · ")
);
const infoAutoAcc = computed(() => {
  if (tipe.value !== "kolektif" || jalurKolektif.value.length !== 1) return "";
  const g = jalurKolektif.value[0];
  if (!g.auto_acc_count) return "";
  const tujuan =
    g.status === "menunggu_hrd"
      ? "HRD"
      : g.penerima
        ? labelKelompok(g)
        : "HRD (menunggu pengaturan atasan)";
  return `Persetujuan Anda otomatis disetujui (${g.auto_acc_count} karyawan) — langsung diteruskan ke ${tujuan}.`;
});

const spesifikasi = computed(() => daftarJenis.value.find((j) => j.id === form.jenis_id)?.form);
const isMktr = computed(() => isMarketingRetail(auth.profil?.departemen));
const daftarAturan = computed(() => daftarAturanPopup(isMktr.value));
const ringkasanJenisAktif = computed(() => ringkasanAturanJenis(form.jenis_id, isMktr.value));
const jamWajib = computed(() => Boolean(spesifikasi.value?.jam_wajib ?? [1, 2, 4].includes(form.jenis_id)));
const jam2Wajib = computed(() => Boolean(spesifikasi.value?.jam2_wajib ?? [2, 4].includes(form.jenis_id)));
const lebih2JamMeninggalkan = computed(() => {
  if (form.jenis_id !== 4) return false;
  const m1 = keMenitJam(form.jam);
  const m2 = keMenitJam(form.jam2);
  return m1 !== null && m2 !== null && m2 - m1 > MAKS_MENIT_MENINGGALKAN;
});

const galatBatasWaktuObj = computed(() =>
  cekBatasWaktuIzinClient({
    jenisId: form.jenis_id,
    tanggal: form.tanggal,
    tanggal2: tipe.value === "kolektif" ? form.tanggal : form.tanggal2 || form.tanggal,
    jam2: form.jam2,
    isMktr: isMktr.value,
    hariIni: hariIniServer.value,
    menitSekarang: menitSekarangLive.value,
    libur: daftarLibur.value,
  })
);
const galatBatasTanggal = computed(() =>
  galatBatasWaktuObj.value?.field === "tanggal" ? galatBatasWaktuObj.value.pesan : ""
);
const galatBatasJam2 = computed(() =>
  galatBatasWaktuObj.value?.field === "jam2" ? galatBatasWaktuObj.value.pesan : ""
);

function gantiKeSetengahHari() {
  form.jenis_id = 2;
  toast.info("Jenis izin diubah ke 1/2 Hari.");
}

const memilihDiriSendiri = computed(() => {
  const nikSaya = String(auth.profil?.nik || "").trim();
  return Boolean(nikSaya) && dipilih.value.some((k) => String(k.nik).trim() === nikSaya);
});

const galatField = computed(() => {
  const m1 = keMenitJam(form.jam);
  const m2 = keMenitJam(form.jam2);
  let galatJam = "";
  if (spesifikasi.value?.pakai_jam && jamWajib.value && m1 === null) {
    galatJam = form.jenis_id === 1 ? "Jam izin terlambat wajib diisi." : "Jam mulai izin wajib diisi.";
  }
  let galatJam2 = "";
  if (spesifikasi.value?.pakai_jam2) {
    if (jam2Wajib.value && m2 === null) {
      galatJam2 = "Jam selesai izin wajib diisi.";
    } else if (m1 !== null && m2 !== null && m2 <= m1) {
      galatJam2 = "Jam selesai izin harus lebih besar dari jam mulai izin.";
    } else if (lebih2JamMeninggalkan.value) {
      galatJam2 = `Izin Meninggalkan Pekerjaan maksimal 2 jam (Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.b.2.a–b). Untuk durasi >2 jam, gunakan 1/2 Hari.`;
    } else if (galatBatasJam2.value) {
      galatJam2 = galatBatasJam2.value;
    }
  }
  return {
    jenis: !form.jenis_id ? "Jenis izin wajib dipilih." : "",
    tanggal: !form.tanggal ? "Tanggal wajib diisi." : galatBatasTanggal.value,
    tanggal2:
      tipe.value === "mandiri" && form.tanggal && form.tanggal2 && form.tanggal2 < form.tanggal
        ? "Tanggal selesai lebih awal dari tanggal mulai."
        : "",
    jam: galatJam,
    jam2: galatJam2,
    pabrik: "",
    karyawan:
      tipe.value === "kolektif" && dipilih.value.length === 0
        ? "Minimal satu karyawan wajib dipilih."
        : "",
    alasan: !form.alasan.trim() ? "Alasan wajib diisi." : "",
  };
});

const formLengkap = computed(() => Object.values(galatField.value).every((msg) => !msg));

const tujuanWa = computed(() => {
  if (tipe.value === "kolektif" && jalurKolektif.value.length === 1) {
    const g = jalurKolektif.value[0];
    return g.penerima && g.status !== "menunggu_hrd" ? labelKelompok(g) : "";
  }
  if (tipe.value === "kolektif" && jalurKolektif.value.length > 1) return "";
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

let cekJalurSeq = 0;
async function periksaJalurKolektif() {
  if (tipe.value !== "kolektif" || dipilih.value.length === 0) {
    jalurKolektif.value = [];
    return;
  }
  const seq = ++cekJalurSeq;
  try {
    const { data } = await api.post("/pengajuan/cek-jalur", {
      niks: dipilih.value.map((d) => d.nik),
    });
    if (seq !== cekJalurSeq) return;
    jalurKolektif.value = Array.isArray(data?.data?.kelompok) ? data.data.kelompok : [];
  } catch {
    if (seq === cekJalurSeq) jalurKolektif.value = [];
  }
}

watch(
  () => [tipe.value, dipilih.value.map((d) => d.nik).join(",")],
  () => void periksaJalurKolektif()
);

function terapkanFilterKunci() {
  filter.pabrik = String(auth.profil?.pabrik || "");
  filter.departemen = String(auth.profil?.departemen || "");
  filter.jabatan = "";
  filter.bagian = "";
}

function hapusSatuLampiran(id: number, ev?: Event) {
  serpihanHapus(ev, 8);
  const item = lampiranList.value.find((x) => x.id === id);
  if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
  lampiranList.value = lampiranList.value.filter((x) => x.id !== id);
  api.delete(`/upload/lampiran/${id}`).catch(() => {});
}

function hapusLampiran(ev?: Event) {
  if (ev) serpihanHapus(ev, 14);
  for (const item of lampiranList.value) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    if (ev) api.delete(`/upload/lampiran/${item.id}`).catch(() => {});
  }
  lampiranList.value = [];
}

function gantiTipe(t: "mandiri" | "kolektif") {
  if (modeEdit.value || tipe.value === t) return;
  if (t === "kolektif" && !auth.bolehKolektif) return;
  tipe.value = t;
  cobaKirim.value = false;
  sukses.value = "";
  gagal.value = false;
  galat.value = "";
  form.jenis_id = 0;
  form.tanggal = tanggalHariIni();
  form.tanggal2 = "";
  form.jam = "";
  form.jam2 = "";
  form.alasan = "";
  hapusLampiran();
  dipilih.value = [];
  terapkanFilterKunci();
  daftarDepartemen.value = [];
  daftarBagian.value = [];
  if (t === "kolektif") void muatBertingkat();
}

async function muatJenis() {
  try {
    const { data } = await api.get("/master/jenis-izin");
    daftarJenis.value = data.data || [];
  } catch {
    /* abaikan agar tidak memblokir muatEdit */
  }
}

async function muatMaster() {
  const reqs: Promise<any>[] = [
    api.get("/master/pabrik").catch(() => null),
    api.get("/master/jabatan").catch(() => null),
  ];
  if (filter.pabrik) {
    reqs.push(api.get("/master/departemen", { params: { pabrik: filter.pabrik } }).catch(() => null));
  }
  const [p, j, d] = await Promise.all(reqs);
  if (p?.data?.data) daftarPabrik.value = p.data.data;
  if (j?.data?.data) daftarJabatan.value = j.data.data;
  if (d?.data?.data) daftarDepartemen.value = d.data.data;
}

async function muatBertingkat() {
  const [j, b] = await Promise.all([
    api.get("/master/jabatan", { params: { cakupan: "bawahan" } }),
    api.get("/master/bagian", {
      params: {
        cakupan: "bawahan",
        jabatan: filter.jabatan,
      },
    }),
  ]);
  daftarJabatan.value = j.data.data;
  daftarBagian.value = b.data.data;
}

/** Ganti Jabatan → pilihan Bagian ikut tersaring. */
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

function hapusNik(nik: string, ev?: Event) {
  serpihanHapus(ev, 8);
  dipilih.value = dipilih.value.filter((d) => d.nik !== nik);
}

function hapusSemua(ev?: Event) {
  serpihanHapus(ev, 14);
  dipilih.value = [];
}

function isPerangkatMobile(): boolean {
  if (typeof window === "undefined") return false;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
  const coarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  return uaMobile || coarse;
}

function bukaPilihanLampiran() {
  if (isPerangkatMobile()) {
    popupSumberFoto.value = true;
    return;
  }
  fileInput.value?.click();
}

function pilihDariKamera() {
  popupSumberFoto.value = false;
  cameraInput.value?.click();
}

function pilihDariGaleri() {
  popupSumberFoto.value = false;
  fileInput.value?.click();
}

function deteksiMagicGambar(bytes: Uint8Array): { mime: string; validMagic: boolean; isHeic: boolean } {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", validMagic: true, isHeic: false };
  }
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { mime: "image/png", validMagic: true, isHeic: false };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mime: "image/webp", validMagic: true, isHeic: false };
  }
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    if (/^(heic|heix|hevc|hevx|mif1|msf1)$/.test(brand)) {
      return { mime: "image/heic", validMagic: false, isHeic: true };
    }
  }
  return { mime: "", validMagic: false, isHeic: false };
}

function tebakMimeDariMeta(file: File): string {
  if (/^image\/(jpeg|jpg|pjpeg)$/i.test(file.type)) return "image/jpeg";
  if (/^image\/(png|webp)$/i.test(file.type)) return file.type.toLowerCase();
  if (/\.jpe?g$/i.test(file.name)) return "image/jpeg";
  if (/\.png$/i.test(file.name)) return "image/png";
  if (/\.webp$/i.test(file.name)) return "image/webp";
  return "";
}

function bacaViaFileReader(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("Hasil FileReader kosong"));
    };
    reader.onerror = () => reject(reader.error || new Error("FileReader gagal membaca file"));
    reader.readAsArrayBuffer(file);
  });
}

interface HasilBacaFile {
  blob: Blob;
  mime: string;
  validMagic: boolean;
  isHeic: boolean;
}

/** Salin File ke Blob memori (retry 4x + fallback FileReader) agar URI content:// Android Chrome tidak gagal baca. */
async function bacaFileKeBlob(file: File): Promise<HasilBacaFile> {
  let terakhirErr: unknown = null;
  const jedaMs = [200, 400, 800];
  for (let i = 0; i < 4; i++) {
    let buf: ArrayBuffer | null = null;
    try {
      const ab = await file.arrayBuffer();
      if (ab.byteLength > 0) buf = ab;
    } catch (err) {
      terakhirErr = err;
    }
    if (!buf) {
      try {
        const ab = await bacaViaFileReader(file);
        if (ab.byteLength > 0) buf = ab;
      } catch (err) {
        terakhirErr = err;
      }
    }
    if (buf && buf.byteLength > 0) {
      const bytes = new Uint8Array(buf, 0, Math.min(12, buf.byteLength));
      const deteksi = deteksiMagicGambar(bytes);
      const mime = deteksi.mime || tebakMimeDariMeta(file) || file.type || "";
      return {
        blob: new Blob([buf], { type: mime || "application/octet-stream" }),
        mime,
        validMagic: deteksi.validMagic,
        isHeic: deteksi.isHeic,
      };
    }
    if (i < jedaMs.length) await new Promise((r) => setTimeout(r, jedaMs[i]));
  }
  throw terakhirErr || new Error("Gagal membaca file dari perangkat.");
}

/** Normalisasi & kompres foto kamera HP ke JPEG maks 1280px (kualitas 0.78) agar hemat ruang DB namun tetap tajam dibaca. */
async function siapkanGambarLampiran(file: File, hasilBacaAwal?: HasilBacaFile | null): Promise<File> {
  let sumber: CanvasImageSource | null = null;
  let lebar = 0;
  let tinggi = 0;
  let bitmap: ImageBitmap | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let url = "";
  let hasilBaca: HasilBacaFile | null = hasilBacaAwal ?? null;

  try {
    if (hasilBacaAwal === undefined) {
      hasilBaca = await bacaFileKeBlob(file);
    } else if (!hasilBaca) {
      throw new Error("Gagal membaca file dari perangkat.");
    }
    const { blob: blobSumber, mime, validMagic } = hasilBaca;
    const standar = /^image\/(jpeg|png|webp)$/i.test(mime);

    // Foto JPG/PNG/WEBP valid yang sudah kecil (<= 350 KB) langsung lolos tanpa decode/canvas agar bebas glitch memori HP.
    if (validMagic && blobSumber.size <= 350 * 1024) {
      return new File([blobSumber], file.name || "lampiran.jpg", { type: mime });
    }

    if (typeof createImageBitmap === "function") {
      // Foto > 1 MB (kamera 12MP–50MP HP) di-decode langsung dengan resizeWidth agar tidak OOM di browser mobile.
      if (blobSumber.size > 1024 * 1024) {
        try {
          bitmap = await createImageBitmap(blobSumber, { resizeWidth: 1280, resizeQuality: "medium" });
          sumber = bitmap;
          lebar = bitmap.width;
          tinggi = bitmap.height;
        } catch {
          bitmap = null;
        }
      }
      if (!sumber) {
        try {
          bitmap = await createImageBitmap(blobSumber);
          sumber = bitmap;
          lebar = bitmap.width;
          tinggi = bitmap.height;
        } catch {
          bitmap = null;
        }
      }
    }
    if (!sumber) {
      url = URL.createObjectURL(blobSumber);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("gagal decode"));
        el.src = url;
      });
      sumber = img;
      lebar = img.naturalWidth;
      tinggi = img.naturalHeight;
    }

    if (!lebar || !tinggi) {
      throw new Error("Gambar tidak valid atau rusak.");
    }

    const maxSisi = 1280;
    const skala = Math.min(1, maxSisi / Math.max(lebar, tinggi));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(lebar * skala));
    canvas.height = Math.max(1, Math.round(tinggi * skala));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser gagal memproses gambar.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sumber, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas!.toBlob(resolve, "image/jpeg", 0.78)
    );
    if (!blob) throw new Error("Gagal mengompres gambar.");
    if (standar && blob.size >= blobSumber.size) {
      return new File([blobSumber], file.name || "lampiran.jpg", { type: mime });
    }
    const namaDasar = file.name.replace(/\.[^.]+$/, "") || "lampiran";
    return new File([blob], `${namaDasar}.jpg`, { type: "image/jpeg" });
  } catch (err: any) {
    console.warn("[lampiran] gagal proses lokal:", file.name, file.type, file.size, err?.name, err?.message);
    // Fallback 1: bytes terbaca & terbukti JPG/PNG/WEBP asli (<= 5 MB) -> unggah langsung tanpa kompres.
    if (hasilBaca?.validMagic && hasilBaca.blob.size <= MAKS_LAMPIRAN_BYTE) {
      return new File([hasilBaca.blob], file.name || "lampiran.jpg", { type: hasilBaca.mime || "image/jpeg" });
    }
    // Fallback 2: pembacaan JS (arrayBuffer/FileReader) terblokir content:// Android, tapi meta valid & <= 5 MB -> coba unggah langsung (server tetap verifikasi magic bytes).
    if (!hasilBaca && file.size > 0 && file.size <= MAKS_LAMPIRAN_BYTE && tebakMimeDariMeta(file)) {
      return file;
    }
    if (hasilBaca?.isHeic) {
      throw new Error(
        `${file.name}: format foto HEIC/HEIF belum didukung browser. Silakan ubah ke JPG/PNG atau matikan opsi HEIF di pengaturan kamera.`
      );
    }
    if (hasilBaca?.validMagic && hasilBaca.blob.size > MAKS_LAMPIRAN_BYTE) {
      const mb = (hasilBaca.blob.size / (1024 * 1024)).toFixed(1).replace(".", ",");
      throw new Error(
        `${file.name} (${mb} MB): gagal mengompres karena memori browser penuh. Tutup tab lain atau gunakan foto di bawah 5 MB.`
      );
    }
    if (!hasilBaca) {
      throw new Error(
        `${file.name}: gagal membaca file dari perangkat (akses galeri belum siap/terputus). Silakan pilih ulang foto.`
      );
    }
    throw new Error(
      `${file.name}: format file tidak didukung atau rusak. Silakan gunakan foto JPG/PNG/WEBP.`
    );
  } finally {
    bitmap?.close();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (url) URL.revokeObjectURL(url);
  }
}

const MAKS_LAMPIRAN_MB = 5;
const MAKS_LAMPIRAN_BYTE = MAKS_LAMPIRAN_MB * 1024 * 1024;
const MAKS_MENTAH_BYTE = 15 * 1024 * 1024;

async function handleFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  if (files.length === 0) {
    input.value = "";
    return;
  }

  const sisaSlot = MAKS_LAMPIRAN - lampiranList.value.length;
  if (sisaSlot <= 0) {
    input.value = "";
    toast.warning(`Maksimal ${MAKS_LAMPIRAN} foto lampiran per pengajuan.`);
    return;
  }
  const daftarUpload = files.slice(0, sisaSlot);
  if (files.length > sisaSlot) {
    toast.warning(`Hanya ${sisaSlot} foto pertama yang diunggah (maksimal ${MAKS_LAMPIRAN} foto).`);
  }

  mengunggahLampiran.value = true;
  try {
    // Salin seluruh file terpilih ke memori sebelum mulai unggah jaringan agar URI content:// Android tidak kedaluwarsa di tengah antrean multi-foto.
    const antrean: Array<{ fileAsli: File; hasilBaca: HasilBacaFile | null }> = [];
    for (const fileAsli of daftarUpload) {
      if (/^image\/gif$/i.test(fileAsli.type) || /\.gif$/i.test(fileAsli.name)) {
        toast.error(`${fileAsli.name}: lampiran harus berupa gambar (JPG/PNG/WEBP).`);
        continue;
      }
      if (fileAsli.size > MAKS_MENTAH_BYTE) {
        const ukuranMb = (fileAsli.size / (1024 * 1024)).toFixed(1).replace(".", ",");
        toast.error(`${fileAsli.name} (${ukuranMb} MB) terlalu besar untuk diproses (maks 15 MB sebelum kompresi).`);
        continue;
      }
      let hasilBaca: HasilBacaFile | null = null;
      try {
        hasilBaca = await bacaFileKeBlob(fileAsli);
      } catch {
        hasilBaca = null;
      }
      antrean.push({ fileAsli, hasilBaca });
    }

    for (const { fileAsli, hasilBaca } of antrean) {
      let file: File;
      try {
        file = await siapkanGambarLampiran(fileAsli, hasilBaca);
      } catch (err: any) {
        toast.error(err?.message || `${fileAsli.name}: gagal memproses gambar.`);
        continue;
      }
      if (file.size > MAKS_LAMPIRAN_BYTE) {
        toast.error(`${fileAsli.name} tetap melebihi batas ${MAKS_LAMPIRAN_MB} MB setelah kompresi.`);
        continue;
      }
      const namaNorm = file.name.trim().toLowerCase();
      const namaGenerik = /^(image|photo|img|lampiran|capture)\.(jpe?g|png|webp)$/i.test(namaNorm);
      const duplikat = lampiranList.value.some((l) => {
        if (l.nama.trim().toLowerCase() !== namaNorm) return false;
        return namaGenerik ? l.ukuran === file.size : true;
      });
      if (duplikat) {
        toast.warning(`${file.name}: foto yang sama sudah dilampirkan.`);
        continue;
      }
      const fd = new FormData();
      fd.append("file", file);
      try {
        const { data } = await api.post("/upload/lampiran", fd);
        lampiranList.value.push({
          id: Number(data.data.id),
          nama: String(data.data.nama || file.name),
          ukuran: Number(data.data.ukuran || file.size),
          previewUrl: URL.createObjectURL(file),
        });
        gagal.value = false;
      } catch (err) {
        toast.error(pesanError(err));
      }
    }
  } finally {
    input.value = "";
    mengunggahLampiran.value = false;
  }
}

const snapshotAwal = ref("");
const snapshotSaatIni = computed(() =>
  JSON.stringify({
    tipe: tipe.value,
    jenis_id: form.jenis_id,
    tanggal: form.tanggal,
    tanggal2: form.tanggal2,
    jam: form.jam,
    jam2: form.jam2,
    alasan: form.alasan,
    niks: dipilih.value.map((k) => k.nik).sort(),
    lampiran: lampiranList.value.map((l) => l.id),
  })
);
const adaPerubahan = computed(
  () => !modeEdit.value || (Boolean(snapshotAwal.value) && snapshotSaatIni.value !== snapshotAwal.value)
);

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
    form.tanggal = String(d.tanggal_mulai || d.pj_ij_tanggal || "").slice(0, 10);
    const tgl2 = String(d.tanggal_akhir || d.pj_ij_tanggal2 || "").slice(0, 10);
    form.tanggal2 = tgl2 && tgl2 !== form.tanggal ? tgl2 : "";
    form.jam = String(d.pj_jam || "").slice(0, 5) === "00:00" ? "" : String(d.pj_jam || "").slice(0, 5);
    form.jam2 = String(d.pj_jam2 || "").slice(0, 5) === "00:00" ? "" : String(d.pj_jam2 || "").slice(0, 5);
    form.alasan = d.pj_alasan || "";
    hapusLampiran();
    dipilih.value = (d.daftar_karyawan || []).map((k: Karyawan) => ({
      nik: k.nik,
      nama: k.nama || k.nik,
      jabatan: k.jabatan || "",
      bagian: k.bagian || "",
    }));
    const listLamp = Array.isArray(d.lampiran_list) && d.lampiran_list.length > 0
      ? d.lampiran_list
      : d.lampiran?.id
        ? [d.lampiran]
        : [];
    for (const l of listLamp) {
      let previewUrl = "";
      try {
        const blob = await api.get(`/pengajuan/ijin/lampiran/${l.id}`, {
          responseType: "blob",
        });
        previewUrl = URL.createObjectURL(blob.data);
      } catch {
        /* pratinjau opsional */
      }
      lampiranList.value.push({
        id: Number(l.id),
        nama: String(l.nama || "lampiran tersimpan"),
        ukuran: Number(l.ukuran || 0),
        previewUrl,
      });
    }
    snapshotAwal.value = snapshotSaatIni.value;
  } catch (err) {
    gagal.value = true;
    galat.value = pesanError(err);
    bisaEdit.value = false;
    toast.error(galat.value);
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

const pakaiWaSubmit = computed(() => {
  if (modeEdit.value) return false;
  if (tipe.value === "kolektif" && jalurKolektif.value.length > 0) {
    if (jalurKolektif.value.length > 1) return false;
    const g = jalurKolektif.value[0];
    return Boolean(g.penerima && g.status !== "menunggu_hrd");
  }
  return !auth.profil?.atasan_bermasalah && !auth.profil?.langsung_hrd;
});

async function kirim(konfirmasiDuplikat: unknown = false) {
  const pakaiKonfirmasi = konfirmasiDuplikat === true;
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
  hasilPecah.value = [];
  try {
    const jenisNama = daftarJenis.value.find((j) => j.id === form.jenis_id)?.nama || "";
    const rentangTgl =
      tipe.value === "kolektif" || !form.tanggal2 || form.tanggal2 === form.tanggal
        ? form.tanggal
        : `${form.tanggal} s.d. ${form.tanggal2}`;
    const adaLampiran = lampiranList.value.length > 0;

    const body: Record<string, unknown> = {
      tipe: tipe.value,
      jenis_id: form.jenis_id,
      tanggal: form.tanggal,
      tanggal2: tipe.value === "kolektif" ? form.tanggal : form.tanggal2 || form.tanggal,
      jam: form.jam || "00:00:00",
      jam2: form.jam2 || "00:00:00",
      alasan: form.alasan,
      lampiran_ids: lampiranList.value.map((x) => x.id),
    };
    if (tipe.value === "kolektif") body.niks = dipilih.value.map((d) => d.nik);
    if (pakaiKonfirmasi) body.konfirmasi_duplikat = true;

    const { data } = modeEdit.value
      ? await api.put(`/pengajuan/ijin/${encodeURIComponent(tiketEdit.value)}`, body)
      : await api.post("/pengajuan/ijin", body);
    const tiket = String(data?.data?.tiket || "").trim();
    if (!data?.success || (!modeEdit.value && !tiket)) {
      throw new Error(data?.message || "Pengajuan izin gagal tersimpan.");
    }
    sukses.value = data.message;
    tiketTerakhir.value = tiket;

    if (modeEdit.value) {
      actionModal.tampilkan({
        variant: "success",
        judul: "Pengajuan Izin Diperbarui",
        tiket: tiketEdit.value,
        pesan: data.message || "Pengajuan izin berhasil diperbarui.",
        autoCloseMs: 2200,
      });
      router.push({ name: "tracking-detail", params: { jenis: "ijin", tiket: tiketEdit.value } });
      return;
    }

    const tiketList = Array.isArray(data.data?.tiket_list) ? data.data.tiket_list : [];
    if (tiketList.length > 1) {
      hasilPecah.value = tiketList.map((t: any) => {
        const st = String(t.status || "menunggu_atasan");
        const p = t.penerima || null;
        const tanpaApprover = st === "menunggu_atasan" && !t.approver_nik;
        const langsungHrd = st === "menunggu_hrd";
        const pLabel = p
          ? labelTujuanWa(p.is_manager ? "Manager" : p.jabatan || "Atasan", p.nama, p.jenkel) || formatNama(p.nama)
          : "";
        const url =
          !tanpaApprover && !langsungHrd && p
            ? buatUrlWhatsapp({
                jenis: "Izin",
                tiket: t.tiket,
                tipe: tipe.value,
                status: st,
                pengajuNama: auth.profil?.nama,
                pengajuNik: auth.profil?.nik,
                penerimaNama: p.nama,
                penerimaJenkel: p.jenkel ?? null,
                tanggal: rentangTgl,
                jenisIzin: jenisNama,
                alasan: form.alasan.trim(),
                jumlahKaryawan: Number(t.jumlah_karyawan || 1),
                adaLampiran,
              })
            : "";
        return {
          tiket: String(t.tiket),
          status: st,
          status_label: String(t.status_label || st),
          jumlah_karyawan: Number(t.jumlah_karyawan || 1),
          auto_acc_count: Number(t.auto_acc_count || 0),
          penerima_label: pLabel,
          tanpa_approver: tanpaApprover,
          peringatan_atasan: String(t.peringatan_atasan || ""),
          wa_url: url,
        };
      });
      waUrl.value = "";
      actionModal.tampilkan({
        variant: "success",
        judul: `${tiketList.length} Pengajuan Izin Berhasil Dibuat`,
        tiket: `${tiketList.length} tiket terpisah`,
        pesan: "Pengajuan dipecah sesuai jalur atasan. Silakan bagikan ke WhatsApp masing-masing di daftar tiket.",
        countdownDetik: 3,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      const statusAwal = String(data.data?.status || "menunggu_atasan");
      const penerima = data.data?.penerima || null;
      const tanpaApprover = statusAwal === "menunggu_atasan" && !data.data?.approver_nik;
      const langsungHrd = statusAwal === "menunggu_hrd";
      if (tanpaApprover) {
        waUrl.value = "";
        const ketAtasan =
          data.data?.peringatan_atasan ||
          "Atasan langsung belum diatur/tidak aktif. Mohon minta HRD mengatur atasan langsung Anda.";
        actionModal.tampilkan({
          variant: "info",
          judul: "Pengajuan Izin Tersimpan",
          tiket,
          pesan: `Pengajuan berhasil disimpan, namun belum diteruskan otomatis. ${ketAtasan}`,
          autoCloseMs: 4500,
        });
      } else if (langsungHrd) {
        waUrl.value = "";
        actionModal.tampilkan({
          variant: "success",
          judul: "Pengajuan Izin Berhasil Disimpan",
          tiket,
          pesan: "Pengajuan Anda telah tersimpan dan langsung menunggu persetujuan HRD.",
          autoCloseMs: 2200,
        });
      } else {
        const penerimaNama =
          penerima?.nama ||
          (statusAwal === "menunggu_manager" ? auth.profil?.manager_nama : auth.profil?.atasan_nama);
        const penerimaJenkel =
          penerima?.jenkel ??
          (statusAwal === "menunggu_manager" ? auth.profil?.manager_jenkel : auth.profil?.atasan_jenkel);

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
          alasan: form.alasan.trim(),
          jumlahKaryawan: Number(data.data?.jumlah_karyawan || (tipe.value === "kolektif" ? dipilih.value.length : 1)),
          adaLampiran,
        });
        actionModal.tampilkan({
          variant: "success",
          judul: "Pengajuan Izin Berhasil Disimpan",
          tiket,
          pesan: "Data pengajuan sudah tercatat dan siap diteruskan ke atasan.",
          waUrl: waUrl.value,
          countdownDetik: 3,
        });
      }
    }
    form.jenis_id = 0;
    form.tanggal = tanggalHariIni();
    form.tanggal2 = "";
    form.jam = "";
    form.jam2 = "";
    form.alasan = "";
    cobaKirim.value = false;
    hapusLampiran();
    dipilih.value = [];
    jalurKolektif.value = [];
    terapkanFilterKunci();
    if (tiketList.length <= 1 && tiket) {
      void router.push({ name: "tracking-detail", params: { jenis: "ijin", tiket } });
    } else if (tipe.value === "kolektif") {
      void muatBertingkat();
    }
  } catch (err: any) {
    waUrl.value = "";
    sukses.value = "";
    if (err?.response?.status === 409 && err?.response?.data?.perlu_konfirmasi) {
      gagal.value = false;
      galat.value = "";
      pesanDuplikat.value = pesanError(err);
      dialogDuplikat.value = true;
      return;
    }
    gagal.value = true;
    galat.value = pesanError(err);
    toast.error(galat.value);
  } finally {
    memuat.value = false;
  }
}

function lanjutDuplikat() {
  dialogDuplikat.value = false;
  void kirim(true);
}

function batalDuplikat() {
  dialogDuplikat.value = false;
}

onMounted(async () => {
  window.addEventListener("popstate", onPopStateAturan);
  document.addEventListener("keydown", onKeydownAturan);
  timerWaktu = window.setInterval(() => {
    tickWaktu.value = Date.now();
  }, 30000);
  terapkanFilterKunci();
  await Promise.all([muatJenis(), muatHariLibur(), muatMaster(), modeEdit.value ? muatEdit() : Promise.resolve()]);
  if (tipe.value === "kolektif") {
    try { await muatBertingkat(); } catch { /* abaikan */ }
  }
});

watch(tiketEdit, (v) => {
  if (v) void muatEdit();
});

onUnmounted(() => {
  window.removeEventListener("popstate", onPopStateAturan);
  document.removeEventListener("keydown", onKeydownAturan);
  if (popupAturanOpen.value) kunciScrollBelakang(false);
  if (timerWaktu) window.clearInterval(timerWaktu);
  hapusLampiran();
});
</script>

<style scoped>
.lampiran-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.lampiran-head label {
  margin-bottom: 0;
}
.lampiran-opsional {
  font-weight: 500;
  color: var(--text-secondary);
}
.lampiran-head-kanan {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.lampiran-kuota {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-subtle);
  color: var(--text-secondary);
  border: 1px solid var(--border-default);
}
.lampiran-kuota.penuh {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  border-color: rgba(22, 78, 135, 0.24);
}
.lampiran-hapus-mini {
  min-height: 28px;
  padding: 3px 9px;
  font-size: 12px;
}
.lampiran-picker {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}
.sumber-foto-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 12px 12px max(12px, env(safe-area-inset-bottom));
}
.sumber-foto-sheet {
  width: 100%;
  max-width: 420px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-primary, #0f172a);
  border-radius: 16px;
  padding: 16px;
  box-shadow: 0 18px 40px rgba(15, 23, 42, 0.25);
  will-change: transform, opacity;
}
.sumber-foto-enter-active,
.sumber-foto-leave-active {
  transition: opacity 200ms ease;
}
.sumber-foto-enter-active .sumber-foto-sheet,
.sumber-foto-leave-active .sumber-foto-sheet {
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
}
.sumber-foto-enter-from,
.sumber-foto-leave-to {
  opacity: 0;
}
.sumber-foto-enter-from .sumber-foto-sheet,
.sumber-foto-leave-to .sumber-foto-sheet {
  transform: translateY(32px) scale(0.98);
  opacity: 0;
}
.sumber-foto-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 15px;
}
.sumber-foto-close {
  border: none;
  background: transparent;
  color: var(--text-muted, #64748b);
  font-size: 22px;
  line-height: 1;
  padding: 2px 6px;
  cursor: pointer;
}
.sumber-foto-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
.sumber-foto-opsi {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px 12px;
  border-radius: 12px;
  border: 1px solid var(--border-default, #cbd5e1);
  background: var(--bg-subtle, #f8fafc);
  color: var(--brand-primary, #144c8a);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.sumber-foto-opsi:active {
  transform: scale(0.97);
}
.lampiran-aksi {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 46px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1.5px dashed var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease, transform 120ms ease;
}
.lampiran-aksi-kamera {
  border-style: solid;
  border-color: rgba(22, 78, 135, 0.28);
  background: var(--brand-soft);
  color: var(--brand-soft-text);
}
.lampiran-aksi-ikon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--bg-surface);
  color: var(--brand-soft-text);
  border: 1px solid var(--border-default);
}
.lampiran-aksi-kamera .lampiran-aksi-ikon {
  background: var(--brand-primary);
  color: #fff;
  border-color: transparent;
}
.lampiran-aksi:hover:not(:disabled) {
  border-color: var(--brand-primary);
  box-shadow: 0 4px 12px -6px rgba(15, 44, 82, 0.28);
  transform: translateY(-1px);
}
.lampiran-aksi:active:not(:disabled) {
  transform: scale(0.98);
  box-shadow: none;
}
.lampiran-aksi:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}
.lampiran-status {
  margin-top: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-soft-text);
}
.lampiran-syarat {
  display: block;
  margin-top: 3px;
}
.lampiran-syarat b {
  color: var(--text-primary);
  font-weight: 600;
}
.lampiran-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.lampiran-thumb {
  position: relative;
  border: 1px solid var(--border-default);
  border-radius: 10px;
  overflow: hidden;
  background: var(--bg-subtle);
}
.lampiran-thumb img {
  display: block;
  width: 100%;
  height: 86px;
  object-fit: cover;
}
.lampiran-thumb-meta {
  display: flex;
  flex-direction: column;
  padding: 5px 7px;
  font-size: 11px;
  line-height: 1.25;
}
.lampiran-thumb-nama {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.lampiran-thumb-meta small {
  color: var(--text-muted);
  font-size: 10px;
}
.lampiran-thumb-hapus {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 999px;
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color var(--transition-fast), transform 140ms var(--ease-spring);
}
.lampiran-thumb-hapus:hover {
  background: var(--danger, #dc2626);
  transform: scale(1.08);
}
.lampiran-thumb-hapus:active {
  transform: scale(0.92);
}
.izin-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 4px;
}
.btn-aturan-izin {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  color: var(--brand-primary);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}
.btn-aturan-izin:hover {
  background: var(--brand-soft);
  border-color: var(--brand-primary);
}
.aturan-hint {
  margin-top: 6px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: 12px;
  line-height: 1.45;
}
.aturan-hint-link {
  display: inline;
  margin-left: 0;
  border: none;
  background: transparent;
  padding: 0;
  color: var(--brand-primary);
  font-size: 12px;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}
.field-error-aksi {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.btn-pindah-jenis {
  border: 1px solid var(--brand-primary);
  background: var(--brand-soft);
  color: var(--brand-primary);
  border-radius: var(--radius-sm);
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.btn-pindah-jenis:hover {
  background: var(--brand-primary);
  color: #ffffff;
}
.aturan-backdrop {
  position: fixed;
  inset: 0;
  z-index: 300;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  overscroll-behavior: contain;
  touch-action: none;
}
.aturan-modal {
  width: 100%;
  max-width: 540px;
  max-height: min(84dvh, 660px);
  display: flex;
  flex-direction: column;
  background: var(--bg-surface);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}
.aturan-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--border-default);
}
.aturan-modal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}
.aturan-modal-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}
.aturan-close-btn {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  font-size: 16px;
  cursor: pointer;
}
.aturan-close-btn:hover {
  background: var(--bg-subtle);
  color: var(--text-primary);
}
.aturan-modal-body {
  padding: 14px 18px;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.aturan-section {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  border: 1px solid var(--border-default);
}
.aturan-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
  font-size: 13px;
}
.aturan-pasal-chip {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  white-space: nowrap;
}
.aturan-list {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-secondary);
}
.aturan-list li + li {
  margin-top: 3px;
}
.aturan-modal-foot {
  padding: 12px 18px;
  border-top: 1px solid var(--border-default);
  display: flex;
  justify-content: flex-end;
}
</style>
