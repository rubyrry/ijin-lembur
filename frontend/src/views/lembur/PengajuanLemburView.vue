<template>
  <div>
    <div class="lembur-head-row">
      <div>
        <h1 class="judul-halaman">Ajukan Lembur</h1>
        <p class="sub-halaman">Isi rincian waktu dan pekerjaan.</p>
      </div>
      <button type="button" class="btn-aturan-lembur" @click="bukaPopupAturan">
        <Icon name="info" size="sm" />
        <span>Aturan Lembur</span>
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
      Anda tetap dapat mengajukan lembur, namun pengajuan tidak dapat diteruskan otomatis sebelum atasan diatur HRD.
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
      jenis="lembur"
      :items="hasilPecah"
      @tutup="hasilPecah = []"
    />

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

        <div class="field">
          <label>Target Lembur</label>
          <input
            :value="jenisKerja"
            type="text"
            maxlength="100"
            placeholder="Uraian pekerjaan lembur"
            @input="jenisKerja = ($event.target as HTMLInputElement).value"
          />
        </div>
      </template>

      <!-- ── MODE KOLEKTIF: popup pemilih karyawan + jam/keterangan default + daftar karyawan ── -->
      <template v-if="tipe === 'kolektif'">
        <div class="field" :class="{ 'is-error': cobaKirim && baris.length === 0 }">
          <label class="wajib">Pilih Karyawan</label>
          <KaryawanPickerModal
            cakupan="bawahan"
            :jabatan="filter.jabatan"
            :jabatan-label="labelJabatan"
            :bagian="filter.bagian"
            :selected-items="selectedKaryawan"
            @confirm="terapkanPilihanKaryawan"
          />
          <div class="bantuan">
            Klik untuk memilih bawahan Anda atau diri sendiri (dapat disaring menurut jabatan/bagian).
          </div>
          <div v-if="memilihDiriSendiri" class="notif notif-peringatan" style="margin-top: 8px; margin-bottom: 0">
            <strong>Perhatian:</strong> Anda ikut memilih <strong>diri sendiri</strong> dalam pengajuan kolektif ini. Pastikan memang ingin mengajukan untuk diri sendiri bersama bawahan.
          </div>
          <div v-if="cobaKirim && baris.length === 0" class="field-error">
            Minimal satu karyawan wajib dipilih.
          </div>
        </div>

        <div class="lembur-bawaan">
          <div class="lembur-bawaan-head">
            <span class="lembur-bawaan-title">Pengisian Massal (Opsional)</span>
            <span class="lembur-bawaan-sub">Isi sekali lalu terapkan ke semua karyawan terpilih di bawah</span>
          </div>
          <div class="field" style="margin-bottom:0">
            <div class="jam-sebaris">
              <div class="field">
                <label>Jam Mulai Lembur</label>
                <AppDateTimeInput v-model="bawaan.jam_mulai" type="time" only-half-hour />
              </div>
              <div class="field" :class="{ 'is-error': jamSama(bawaan.jam_mulai, bawaan.jam_akhir) }">
                <label>Jam Selesai Lembur</label>
                <AppDateTimeInput v-model="bawaan.jam_akhir" type="time" only-half-hour />
                <div v-if="jamSama(bawaan.jam_mulai, bawaan.jam_akhir)" class="field-error">
                  Jam selesai tidak boleh sama dengan jam mulai.
                </div>
              </div>
            </div>
            <div v-if="infoLintasHari(tanggalKolektif, bawaan.jam_mulai, bawaan.jam_akhir)" class="lintas-hari-info">
              {{ infoLintasHari(tanggalKolektif, bawaan.jam_mulai, bawaan.jam_akhir) }}
            </div>
            <div class="field" style="margin-bottom:8px">
              <label>Keterangan</label>
              <input
                v-model="bawaan.keterangan"
                type="text"
                maxlength="200"
                placeholder="Opsional, bisa disesuaikan per orang di bawah"
              />
            </div>
            <div class="lembur-check-row">
              <label class="lembur-check">
                <input v-model="bawaan.panggilan" type="checkbox" />
                <span>Panggilan</span>
              </label>
              <label class="lembur-check">
                <input v-model="bawaan.hari_libur" type="checkbox" />
                <span>Lembur Hari Libur</span>
              </label>
            </div>
            <button
              v-if="baris.length > 0"
              type="button"
              class="btn-terapkan-semua"
              :class="{ 'is-done': !!terapkanInfo }"
              @click="terapkanDefaultKeSemua"
            >
              <svg v-if="terapkanInfo" class="btn-icon-lg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <svg v-else class="btn-icon-lg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="8" y="2" width="8" height="4" rx="1" />
                <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                <path d="M9 14l2 2 4-4" />
              </svg>
              <span>{{ terapkanInfo || `Terapkan ke semua (${baris.length} orang)` }}</span>
            </button>
          </div>
        </div>

        <div class="field lembur-daftar-wrap">
          <div class="lembur-daftar-head">
            <label class="wajib" style="margin:0">Daftar Karyawan Lembur ({{ baris.length }})</label>
            <button
              v-if="baris.length > 1"
              type="button"
              class="btn-hapus-semua"
              @click="hapusSemuaBaris($event)"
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

          <div v-if="baris.length === 0" class="lembur-kosong">
            Belum ada karyawan dipilih. Klik <strong>Cari &amp; pilih karyawan</strong> di atas.
          </div>

          <TransitionGroup
          name="list-item"
          tag="div"
          class="lembur-list"
          @before-leave="onBeforeLeave"
          @leave="onLeave"
        >
            <div v-for="(b, i) in baris" :key="b.nik || i" class="lembur-kartu">
              <div class="lembur-kartu-head">
                <div class="lembur-kartu-identitas">
                  <span class="lembur-kartu-no tabular-nums">{{ i + 1 }}</span>
                  <div class="lembur-kartu-nama-wrap">
                    <strong class="lembur-kartu-nama">{{ formatNama(b.nama) || b.nik }}</strong>
                    <span class="lembur-kartu-nik tabular-nums">{{ b.nik }}</span>
                  </div>
                </div>
                <button class="btn-hapus btn-hapus-kartu" type="button" @click="hapusBaris(i, $event)">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                  <span>Hapus</span>
                </button>
              </div>

              <div class="jam-sebaris">
                <div class="field" :class="{ 'is-error': cobaKirim && !b.jam_mulai }">
                  <label class="wajib">Jam Mulai Lembur</label>
                  <AppDateTimeInput v-model="b.jam_mulai" type="time" only-half-hour required />
                  <div v-if="cobaKirim && !b.jam_mulai" class="field-error">Jam mulai wajib diisi.</div>
                </div>
                <div class="field" :class="{ 'is-error': (cobaKirim && !b.jam_akhir) || jamSama(b.jam_mulai, b.jam_akhir) }">
                  <label class="wajib">Jam Selesai Lembur</label>
                  <AppDateTimeInput v-model="b.jam_akhir" type="time" only-half-hour required />
                  <div v-if="cobaKirim && !b.jam_akhir" class="field-error">Jam selesai wajib diisi.</div>
                  <div v-else-if="jamSama(b.jam_mulai, b.jam_akhir)" class="field-error">
                    Jam selesai tidak boleh sama dengan jam mulai.
                  </div>
                </div>
              </div>
              <div v-if="infoLintasHari(tanggalKolektif, b.jam_mulai, b.jam_akhir)" class="lintas-hari-info">
                {{ infoLintasHari(tanggalKolektif, b.jam_mulai, b.jam_akhir) }}
              </div>

              <div class="field" style="margin-bottom:8px">
                <label>Keterangan</label>
                <input
                  :value="b.keterangan"
                  type="text"
                  maxlength="200"
                  placeholder="Keterangan lembur (opsional)"
                  @input="b.keterangan = ($event.target as HTMLInputElement).value"
                />
              </div>

              <div class="lembur-check-row">
                <label class="lembur-check">
                  <input v-model="b.panggilan" type="checkbox" />
                  <span>Panggilan</span>
                </label>
                <label class="lembur-check">
                  <input v-model="b.hari_libur" type="checkbox" />
                  <span>Lembur Hari Libur</span>
                </label>
              </div>
            </div>
          </TransitionGroup>
        </div>
      </template>

      <!-- ── MODE MANDIRI: daftar tanggal lembur sendiri ── -->
      <div v-else class="field">
        <div class="lembur-daftar-head">
          <label class="wajib" style="margin:0">
            Daftar Lembur<template v-if="baris.length > 1"> ({{ baris.length }} tanggal)</template>
          </label>
          <button
            v-if="baris.length > 1"
            type="button"
            class="btn-samakan-jam"
            :class="{ 'is-done': !!samakanJamInfo }"
            @click="samakanJamMandiri"
          >
            <svg v-if="samakanJamInfo" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15.5 14" />
            </svg>
            <span>{{ samakanJamInfo || "Samakan jam" }}</span>
          </button>
        </div>

        <TransitionGroup
          name="list-item"
          tag="div"
          class="lembur-list"
          @before-leave="onBeforeLeave"
          @leave="onLeave"
        >
          <div v-for="(b, i) in baris" :key="b.uid" class="lembur-kartu">
            <div class="lembur-kartu-head">
              <div class="lembur-kartu-identitas">
                <span class="lembur-kartu-no tabular-nums">{{ i + 1 }}</span>
                <strong class="lembur-kartu-nama">Tanggal #{{ i + 1 }}</strong>
              </div>
              <Transition name="fade-fast">
                <button
                  v-if="baris.length > 1"
                  class="btn-hapus btn-hapus-kartu"
                  type="button"
                  @click="hapusBaris(i, $event)"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <line x1="10" y1="11" x2="10" y2="17" />
                    <line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                  <span>Hapus</span>
                </button>
              </Transition>
            </div>

            <div
              class="field"
              :class="{ 'is-error': (cobaKirim && !b.tanggal) || (!!b.tanggal && tanggalDuplikatSet.has(b.tanggal)) }"
              style="margin-bottom:8px"
            >
              <label class="wajib">Tanggal Lembur</label>
              <AppDateTimeInput v-model="b.tanggal" type="date" show-day required />
              <div v-if="cobaKirim && !b.tanggal" class="field-error">Tanggal wajib diisi.</div>
              <div v-else-if="b.tanggal && tanggalDuplikatSet.has(b.tanggal)" class="field-error">
                Tanggal ini dimasukkan lebih dari sekali.
              </div>
            </div>

            <div class="jam-sebaris">
              <div class="field" :class="{ 'is-error': cobaKirim && !b.jam_mulai }">
                <label class="wajib">Jam Mulai Lembur</label>
                <AppDateTimeInput v-model="b.jam_mulai" type="time" only-half-hour required />
                <div v-if="cobaKirim && !b.jam_mulai" class="field-error">Jam mulai wajib diisi.</div>
              </div>
              <div class="field" :class="{ 'is-error': (cobaKirim && !b.jam_akhir) || jamSama(b.jam_mulai, b.jam_akhir) }">
                <label class="wajib">Jam Selesai Lembur</label>
                <AppDateTimeInput v-model="b.jam_akhir" type="time" only-half-hour required />
                <div v-if="cobaKirim && !b.jam_akhir" class="field-error">Jam selesai wajib diisi.</div>
                <div v-else-if="jamSama(b.jam_mulai, b.jam_akhir)" class="field-error">
                  Jam selesai tidak boleh sama dengan jam mulai.
                </div>
              </div>
            </div>
            <div v-if="infoLintasHari(b.tanggal, b.jam_mulai, b.jam_akhir)" class="lintas-hari-info">
              {{ infoLintasHari(b.tanggal, b.jam_mulai, b.jam_akhir) }}
            </div>

            <div class="field" style="margin-bottom:8px">
              <label>Target Lembur</label>
              <input
                :value="b.keterangan"
                type="text"
                maxlength="200"
                placeholder="Uraian pekerjaan lembur"
                @input="b.keterangan = ($event.target as HTMLInputElement).value"
              />
            </div>

            <div class="lembur-check-row">
              <label class="lembur-check">
                <input v-model="b.panggilan" type="checkbox" />
                <span>Panggilan</span>
              </label>
              <label class="lembur-check">
                <input v-model="b.hari_libur" type="checkbox" />
                <span>Lembur Hari Libur</span>
              </label>
            </div>
          </div>
        </TransitionGroup>

        <div class="lembur-mandiri-aksi">
          <button class="btn-tambah" type="button" @click="tambahBaris">
            <Icon name="plus" size="sm" /> Tambah tanggal lembur
          </button>
        </div>
      </div>

      <div v-if="modeEdit && peringatanEdit" class="notif notif-info">
        {{ peringatanEdit }}
      </div>

      <div v-if="terpecahKolektif && !modeEdit" class="notif notif-info" style="margin-bottom: 10px">
        Peserta memiliki <strong>{{ jalurKolektif.length }} jalur atasan berbeda</strong> dan akan
        otomatis dibuat menjadi <strong>{{ jalurKolektif.length }} tiket terpisah</strong>
        ({{ ringkasanJalurKolektif }}). Tombol WhatsApp tiap tiket tampil setelah dikirim.
      </div>
      <div v-else-if="infoAutoAcc && !modeEdit" class="notif notif-info" style="margin-bottom: 10px">
        {{ infoAutoAcc }}
      </div>

      <div v-if="galatBatasLembur" class="notif notif-peringatan" role="alert" style="margin-bottom: 10px">
        <strong>Perhatian:</strong> {{ galatBatasLembur }}
      </div>

      <p v-if="pakaiWaSubmit && tujuanWa" class="wa-tujuan">
        Kirim ke: <strong>{{ tujuanWa }}</strong>
      </p>

      <button
        class="btn"
        :class="{ 'btn-wa': pakaiWaSubmit, 'is-belum-lengkap': !formLengkap && !memuat }"
        :aria-disabled="!formLengkap"
        type="submit"
        :disabled="memuat || (modeEdit && (!bisaEdit || !adaPerubahan))"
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
      SPL (LEM.xxx) terbit setelah HRD menyetujui.
    </div>

    <Transition name="fade-fast">
      <button
        v-if="tampilPanahScroll"
        type="button"
        class="fab-scroll"
        :aria-label="sudahDiBawah ? 'Ke atas' : 'Ke tombol kirim'"
        :title="sudahDiBawah ? 'Ke atas' : 'Ke tombol kirim'"
        @click="gulirCepat"
      >
        <svg v-if="sudahDiBawah" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="18 15 12 9 6 15" />
        </svg>
        <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
    </Transition>

    <Teleport to="body">
      <div
        v-if="popupAturanOpen"
        class="aturan-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Aturan Pengajuan Lembur"
        @click.self="tutupPopupAturan"
      >
        <div class="aturan-modal">
          <div class="aturan-modal-head">
            <div>
              <h2 class="aturan-modal-title">Aturan Pengajuan Lembur</h2>
              <p class="aturan-modal-sub">Panduan Pengajuan SPL · SIP</p>
            </div>
            <button type="button" class="aturan-close-btn" aria-label="Tutup aturan lembur" @click="tutupPopupAturan">
              ✕
            </button>
          </div>
          <div class="aturan-modal-body">
            <section v-for="item in daftarAturanLembur" :key="item.judul" class="aturan-section">
              <div class="aturan-section-head">
                <strong>{{ item.judul }}</strong>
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
import Icon from "@/components/Icons.vue";
import AppSelect from "@/components/AppSelect.vue";
import AppDateTimeInput from "@/components/AppDateTimeInput.vue";
import KaryawanPickerModal, { type KaryawanPickerItem } from "@/components/KaryawanPickerModal.vue";
import HasilPecahTiketCard, { type ItemHasilPecah } from "@/components/HasilPecahTiketCard.vue";
import { formatDaftarTanggalISO, formatNama, formatTanggalDMY, tanggalHariIni } from "@/utils/periode";
import { serpihanHapus } from "@/utils/serpihan";
import {
  daftarAturanLemburPopup,
  isMarketingRetail,
  validasiAturanLemburClient,
} from "@/utils/aturanIzin";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToast();
const actionModal = useActionModal();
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
      { ...(window.history.state || {}), _aturanLemburModal: true },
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
const daftarAturanLembur = daftarAturanLemburPopup();
const daftarLibur = ref<string[]>([]);
const waktuServer = reactive({ tanggal: tanggalHariIni(), menit: new Date().getHours() * 60 + new Date().getMinutes() });

const isMktrUser = computed(() => isMarketingRetail(auth.profil?.departemen || ""));

const galatBatasLembur = computed(() => {
  const tgls = tipe.value === "kolektif"
    ? [tanggalKolektif.value]
    : baris.value.map((b) => b.tanggal);
  return validasiAturanLemburClient({
    tanggalList: tgls,
    isMktr: isMktrUser.value,
    hariIni: waktuServer.tanggal,
    menitSekarang: waktuServer.menit,
    libur: daftarLibur.value,
  });
});

async function muatHariLibur() {
  try {
    const { data } = await api.get("/master/hari-libur");
    const d = data?.data || {};
    if (Array.isArray(d.libur)) daftarLibur.value = d.libur;
    if (d.sekarang_tanggal) waktuServer.tanggal = String(d.sekarang_tanggal).slice(0, 10);
    if (typeof d.sekarang_menit === "number") waktuServer.menit = d.sekarang_menit;
  } catch {
    /* abaikan */
  }
}
const formEl = ref<HTMLFormElement | null>(null);
const cobaKirim = ref(false);

let nextBarisUid = 1;
interface Baris {
  uid: number;
  nik: string;
  nama: string;
  tanggal: string;
  jam_mulai: string;
  jam_akhir: string;
  keterangan: string;
  panggilan: boolean;
  hari_libur: boolean;
}

const tipe = ref<"mandiri" | "kolektif">("mandiri");
const memuat = ref(false);
const sukses = ref("");
const tiketTerakhir = ref("");
const waUrl = ref("");
const gagal = ref(false);
const galat = ref("");

const tanggalKolektif = ref(tanggalHariIni());
const filter = reactive({
  pabrik: String(auth.profil?.pabrik || ""),
  departemen: String(auth.profil?.departemen || ""),
  jabatan: "",
  bagian: "",
});
const bawaan = reactive({ jam_mulai: "", jam_akhir: "", keterangan: "", panggilan: false, hari_libur: false });
const jenisKerja = ref("");

interface Opsi { kode: string; nama: string }
const daftarPabrik = ref<{ kode: string; nama: string; manager_nik: string | null; manager_nama: string | null }[]>([]);
const daftarDepartemen = ref<Opsi[]>([]);
const daftarJabatan = ref<Opsi[]>([]);
const daftarBagian = ref<string[]>([]);

const opsiPabrik = computed(() => {
  const list = daftarPabrik.value.map((p) => ({
    value: p.kode,
    label: p.nama,
    sub: p.manager_nik ? `Manager: ${formatNama(p.manager_nama)}` : undefined,
  }));
  if (filter.pabrik && !list.some((x) => x.value === filter.pabrik)) {
    list.unshift({
      value: filter.pabrik,
      label: auth.profil?.pabrik_nama || filter.pabrik,
      sub: undefined,
    });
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

const baris = ref<Baris[]>([barisKosong()]);
const selectedKaryawan = computed<KaryawanPickerItem[]>(() =>
  baris.value.filter((b) => b.nik).map((b) => ({ nik: b.nik, nama: b.nama }))
);

const modeEdit = computed(() => !!route.query.edit);
const tiketEdit = computed(() => String(route.query.edit || ""));
const bisaEdit = ref(true);
const peringatanEdit = ref("");

const cek = ref<{ tanggal: string; selisih_hari: number; perlu_otorisasi: boolean } | null>(null);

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
const jalurKolektif = ref<JalurKelompok[]>([]);
const hasilPecah = ref<ItemHasilPecah[]>([]);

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

const tanggalDuplikatSet = computed(() => {
  const duplikat = new Set<string>();
  if (tipe.value !== "mandiri") return duplikat;
  const sudah = new Set<string>();
  for (const b of baris.value) {
    const t = String(b.tanggal || "").trim();
    if (!t) continue;
    if (sudah.has(t)) duplikat.add(t);
    else sudah.add(t);
  }
  return duplikat;
});

const memilihDiriSendiri = computed(() => {
  const nikSaya = String(auth.profil?.nik || "").trim();
  return tipe.value === "kolektif" && Boolean(nikSaya) && baris.value.some((b) => String(b.nik).trim() === nikSaya);
});

const formLengkap = computed(() => {
  if (baris.value.length === 0) return false;
  if (tipe.value === "kolektif") {
    if (!tanggalKolektif.value) return false;
    return baris.value.every(
      (b) => !!b.nik && !!b.jam_mulai && !!b.jam_akhir && !jamSama(b.jam_mulai, b.jam_akhir)
    );
  }
  if (tanggalDuplikatSet.value.size > 0) return false;
  return baris.value.every(
    (b) => !!b.tanggal && !!b.jam_mulai && !!b.jam_akhir && !jamSama(b.jam_mulai, b.jam_akhir)
  );
});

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
  const niks = [...new Set(baris.value.map((b) => b.nik).filter(Boolean))];
  if (tipe.value !== "kolektif" || niks.length === 0) {
    jalurKolektif.value = [];
    return;
  }
  const seq = ++cekJalurSeq;
  try {
    const { data } = await api.post("/pengajuan/cek-jalur", { niks });
    if (seq !== cekJalurSeq) return;
    jalurKolektif.value = Array.isArray(data?.data?.kelompok) ? data.data.kelompok : [];
  } catch {
    if (seq === cekJalurSeq) jalurKolektif.value = [];
  }
}

watch(
  () => [tipe.value, baris.value.map((b) => b.nik).filter(Boolean).join(",")],
  () => void periksaJalurKolektif()
);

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

function terapkanFilterKunci() {
  filter.pabrik = String(auth.profil?.pabrik || "");
  filter.departemen = String(auth.profil?.departemen || "");
  filter.jabatan = "";
  filter.bagian = "";
}

function barisKosong(): Baris {
  return {
    uid: nextBarisUid++,
    nik: "",
    nama: "",
    tanggal: tanggalHariIni(),
    jam_mulai: "",
    jam_akhir: "",
    keterangan: "",
    panggilan: false,
    hari_libur: false,
  };
}

function gantiTipe(t: "mandiri" | "kolektif") {
  if (modeEdit.value) return;
  if (t === "kolektif" && !auth.bolehKolektif) return;
  tipe.value = t;
  cobaKirim.value = false;
  sukses.value = "";
  tiketTerakhir.value = "";
  waUrl.value = "";
  gagal.value = false;
  tanggalKolektif.value = tanggalHariIni();
  baris.value = t === "kolektif" ? [] : [barisKosong()];
  cek.value = null;
  jalurKolektif.value = [];
  terapkanFilterKunci();
  daftarDepartemen.value = [];
  daftarBagian.value = [];
  if (t === "kolektif") void muatBertingkat();
}

async function gantiFilter() {
  filter.bagian = "";
  await muatBertingkat();
}

function jamSama(mulai: string, akhir: string): boolean {
  return Boolean(mulai && akhir && akhir.slice(0, 5) === mulai.slice(0, 5));
}

function menitDariTeksJam(v: string): number | null {
  const m = /^(\d{2}):(\d{2})/.exec(String(v || "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function tanggalBesokDMY(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function infoLintasHari(tanggal: string, mulai: string, akhir: string): string {
  const m1 = menitDariTeksJam(mulai);
  const m2 = menitDariTeksJam(akhir);
  if (m1 === null || m2 === null || m2 >= m1) return "";
  const totalMenit = 24 * 60 - m1 + m2;
  const jam = Math.floor(totalMenit / 60);
  const sisa = totalMenit % 60;
  const durasi = sisa > 0 ? `${jam} jam ${sisa} menit` : `${jam} jam`;
  const ja = akhir.slice(0, 5);
  const besok = tanggalBesokDMY(tanggal);
  return besok
    ? `Lintas hari: selesai ${besok} pukul ${ja} (${durasi})`
    : `Lintas hari: selesai pukul ${ja} keesokan harinya (${durasi})`;
}

function jamInput(v: unknown): string {
  const s = String(v || "").slice(0, 8);
  return s && s !== "00:00:00" ? s.slice(0, 5) : "";
}

const snapshotAwal = ref("");
const snapshotSaatIni = computed(() =>
  JSON.stringify({
    tipe: tipe.value,
    jenisKerja: jenisKerja.value,
    tanggalKolektif: tanggalKolektif.value,
    bagian: filter.bagian,
    baris: baris.value.map((b) => ({
      nik: b.nik,
      tanggal: b.tanggal,
      jam_mulai: b.jam_mulai,
      jam_akhir: b.jam_akhir,
      keterangan: b.keterangan,
      panggilan: b.panggilan,
      hari_libur: b.hari_libur,
    })),
  })
);
const adaPerubahan = computed(
  () => !modeEdit.value || (Boolean(snapshotAwal.value) && snapshotSaatIni.value !== snapshotAwal.value)
);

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
    filter.pabrik = String(auth.profil?.pabrik || d.pl_pab_kode || "");
    filter.departemen = String(auth.profil?.departemen || "");
    filter.jabatan = "";
    filter.bagian = d.pl_bagian || "";
    tanggalKolektif.value = String(d.tanggal_mulai || d.pl_tanggal || "").slice(0, 10);

    const karyawan = Array.isArray(d.daftar_karyawan) ? d.daftar_karyawan : [];
    const barisBaru: Baris[] = [];
    const semuaTanggal = new Set<string>();

    for (const k of karyawan) {
      const rincian = Array.isArray(k.rincian) ? k.rincian : [];
      for (const r of rincian) {
        semuaTanggal.add(String(r.tanggal || "").slice(0, 10));
        barisBaru.push({
          uid: nextBarisUid++,
          nik: String(k.nik),
          nama: k.nama || String(k.nik),
          tanggal: String(r.tanggal || "").slice(0, 10),
          jam_mulai: jamInput(r.jam_mulai),
          jam_akhir: jamInput(r.jam_akhir),
          keterangan: r.keterangan || "",
          panggilan: !!r.panggilan,
          hari_libur: !!r.hari_libur,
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

function tambahBaris() {
  baris.value.push(barisKosong());
}

function hapusBaris(i: number, ev?: Event) {
  serpihanHapus(ev);
  baris.value.splice(i, 1);
}

function hapusSemuaBaris(ev?: Event) {
  serpihanHapus(ev, 14);
  baris.value = [];
}

function onBeforeLeave(el: Element) {
  const h = el as HTMLElement;
  h.style.maxHeight = `${h.scrollHeight}px`;
  h.style.overflow = "hidden";
}

function onLeave(el: Element) {
  const h = el as HTMLElement;
  void h.offsetHeight;
  h.style.maxHeight = "0px";
  h.style.paddingTop = "0px";
  h.style.paddingBottom = "0px";
  h.style.marginTop = "0px";
  h.style.marginBottom = "0px";
  h.style.borderWidth = "0px";
}

const sudahDiBawah = ref(false);
const tampilPanahScroll = computed(
  () => (tipe.value === "kolektif" && baris.value.length >= 3) || baris.value.length >= 4
);

function wadahScroll(): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(".content-scroll");
  return el && el.scrollHeight > el.clientHeight + 2 ? el : null;
}

function perbaruiPosisiScroll() {
  const el = wadahScroll();
  if (el) {
    const maxScroll = el.scrollHeight - el.clientHeight;
    sudahDiBawah.value = maxScroll > 120 && el.scrollTop > maxScroll * 0.5;
    return;
  }
  const doc = document.documentElement;
  const maxScroll = doc.scrollHeight - window.innerHeight;
  sudahDiBawah.value = maxScroll > 120 && window.scrollY > maxScroll * 0.5;
}

function gulirCepat() {
  const el = wadahScroll();
  if (el) {
    el.scrollTo({ top: sudahDiBawah.value ? 0 : el.scrollHeight, behavior: "smooth" });
    return;
  }
  if (sudahDiBawah.value) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
  }
}

const terapkanInfo = ref("");
let terapkanTimer: number | undefined;
const samakanJamInfo = ref("");
let samakanJamTimer: number | undefined;

function samakanJamMandiri() {
  const sumber = baris.value.find((b) => b.jam_mulai || b.jam_akhir);
  if (!sumber) {
    toast.warning("Isi Jam Mulai atau Jam Selesai pada baris pertama terlebih dahulu.");
    return;
  }
  for (const b of baris.value) {
    if (sumber.jam_mulai) b.jam_mulai = sumber.jam_mulai;
    if (sumber.jam_akhir) b.jam_akhir = sumber.jam_akhir;
  }
  samakanJamInfo.value = `Jam disamakan (${baris.value.length} tgl)`;
  window.clearTimeout(samakanJamTimer);
  samakanJamTimer = window.setTimeout(() => {
    samakanJamInfo.value = "";
  }, 1800);
}

function terapkanDefaultKeSemua() {
  for (const b of baris.value) {
    if (bawaan.jam_mulai) b.jam_mulai = bawaan.jam_mulai;
    if (bawaan.jam_akhir) b.jam_akhir = bawaan.jam_akhir;
    if (bawaan.keterangan) b.keterangan = bawaan.keterangan;
    b.panggilan = bawaan.panggilan;
    b.hari_libur = bawaan.hari_libur;
  }
  terapkanInfo.value = `Diterapkan ke ${baris.value.length} karyawan`;
  window.clearTimeout(terapkanTimer);
  terapkanTimer = window.setTimeout(() => {
    terapkanInfo.value = "";
  }, 1800);
}

function buatBarisKaryawan(k: { nik: string; nama: string }): Baris {
  return {
    uid: nextBarisUid++,
    nik: k.nik,
    nama: k.nama,
    tanggal: tanggalKolektif.value,
    jam_mulai: bawaan.jam_mulai,
    jam_akhir: bawaan.jam_akhir,
    keterangan: bawaan.keterangan,
    panggilan: bawaan.panggilan,
    hari_libur: bawaan.hari_libur,
  };
}

function terapkanPilihanKaryawan(items: KaryawanPickerItem[]) {
  const lama = new Map(baris.value.map((b) => [b.nik, b]));
  baris.value = items.map((k) => lama.get(k.nik) || buatBarisKaryawan(k));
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

/** Opsi Jabatan & Bagian mengikuti daftar bawahan aktif pengaju. */
async function muatBertingkat() {
  if (tipe.value !== "kolektif") {
    daftarJabatan.value = [];
    daftarBagian.value = [];
    return;
  }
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

const pakaiWaSubmit = computed(() => {
  if (modeEdit.value) return false;
  if (tipe.value === "kolektif" && jalurKolektif.value.length > 0) {
    if (jalurKolektif.value.length > 1) return false;
    const g = jalurKolektif.value[0];
    return Boolean(g.penerima && g.status !== "menunggu_hrd");
  }
  return !auth.profil?.atasan_bermasalah && !auth.profil?.langsung_hrd;
});

async function kirim() {
  if (!formLengkap.value) {
    cobaKirim.value = true;
    if (tanggalDuplikatSet.value.size > 0) {
      toast.error("Tanggal lembur tidak boleh dimasukkan lebih dari sekali.");
    } else if (baris.value.some((b) => jamSama(b.jam_mulai, b.jam_akhir))) {
      toast.error("Jam selesai tidak boleh sama dengan jam mulai.");
    }
    await arahkanKeErrorPertama();
    return;
  }
  if (galatBatasLembur.value) {
    toast.error(galatBatasLembur.value);
    return;
  }

  memuat.value = true;
  gagal.value = false;
  sukses.value = "";
  tiketTerakhir.value = "";
  waUrl.value = "";
  hasilPecah.value = [];
  try {
    const detail = baris.value.map((b) => ({
      nik: tipe.value === "mandiri" ? undefined : b.nik,
      tanggal: tipe.value === "mandiri" ? b.tanggal : tanggalKolektif.value,
      jam_mulai: jamLengkap(b.jam_mulai),
      jam_akhir: jamLengkap(b.jam_akhir),
      keterangan: b.keterangan,
      panggilan: b.panggilan ? 1 : 0,
      hari_libur: b.hari_libur ? 1 : 0,
    }));

    const body: Record<string, unknown> = {
      tipe: tipe.value,
      detail,
      jenis_kerja: tipe.value === "kolektif" ? jenisKerja.value : "",
    };
    const rincianWa =
      tipe.value === "kolektif"
        ? jenisKerja.value.trim()
        : detail.map((d) => String(d.keterangan || "").trim()).filter(Boolean).join(", ");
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
      actionModal.tampilkan({
        variant: "success",
        judul: "Pengajuan Lembur Diperbarui",
        tiket: tiketEdit.value,
        pesan: data.message || "Pengajuan lembur berhasil diperbarui.",
        autoCloseMs: 2200,
      });
      router.push({ name: "tracking-detail", params: { jenis: "lembur", tiket: tiketEdit.value } });
      return;
    }

    const semuaTgl = detail.map((d) => d.tanggal).filter(Boolean);
    const rentangTgl = formatDaftarTanggalISO(semuaTgl);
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
                jenis: "Lembur",
                tiket: t.tiket,
                tipe: tipe.value,
                status: st,
                pengajuNama: auth.profil?.nama,
                pengajuNik: auth.profil?.nik,
                penerimaNama: p.nama,
                penerimaJenkel: p.jenkel ?? null,
                tanggal: rentangTgl,
                rincian: rincianWa,
                jumlahKaryawan: Number(t.jumlah_karyawan || 1),
                panggilan: detail.some((d) => d.panggilan === 1),
                hariLibur: detail.some((d) => d.hari_libur === 1),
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
        judul: `${tiketList.length} Pengajuan Lembur Berhasil Dibuat`,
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
          judul: "Pengajuan Lembur Tersimpan",
          tiket,
          pesan: `Pengajuan berhasil disimpan, namun belum diteruskan otomatis. ${ketAtasan}`,
          autoCloseMs: 4500,
        });
      } else if (langsungHrd) {
        waUrl.value = "";
        actionModal.tampilkan({
          variant: "success",
          judul: "Pengajuan Lembur Berhasil Disimpan",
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
          jenis: "Lembur",
          tiket,
          tipe: tipe.value,
          status: statusAwal,
          pengajuNama: auth.profil?.nama,
          pengajuNik: auth.profil?.nik,
          penerimaNama,
          penerimaJenkel,
          tanggal: rentangTgl,
          rincian: rincianWa,
          jumlahKaryawan: Number(
            data.data?.jumlah_karyawan ||
              (tipe.value === "kolektif" ? new Set(detail.map((d) => d.nik)).size : 1)
          ),
          panggilan: detail.some((d) => d.panggilan === 1),
          hariLibur: detail.some((d) => d.hari_libur === 1),
        });
        actionModal.tampilkan({
          variant: "success",
          judul: "Pengajuan Lembur Berhasil Disimpan",
          tiket,
          pesan: "Data pengajuan sudah tercatat dan siap diteruskan ke atasan.",
          waUrl: waUrl.value,
          countdownDetik: 3,
        });
      }
    }
    tanggalKolektif.value = tanggalHariIni();
    baris.value = tipe.value === "kolektif" ? [] : [barisKosong()];
    jalurKolektif.value = [];
    cobaKirim.value = false;
    jenisKerja.value = "";
    bawaan.jam_mulai = "";
    bawaan.jam_akhir = "";
    bawaan.keterangan = "";
    bawaan.panggilan = false;
    bawaan.hari_libur = false;
    cek.value = null;
    terapkanFilterKunci();
    daftarDepartemen.value = [];
    daftarBagian.value = [];
    if (tiketList.length <= 1 && tiket) {
      void router.push({ name: "tracking-detail", params: { jenis: "lembur", tiket } });
    } else if (tipe.value === "kolektif") {
      void muatBertingkat();
    }
  } catch (err) {
    waUrl.value = "";
    sukses.value = "";
    tiketTerakhir.value = "";
    gagal.value = true;
    galat.value = pesanError(err);
    toast.error(galat.value);
  } finally {
    memuat.value = false;
  }
}

onMounted(async () => {
  window.addEventListener("popstate", onPopStateAturan);
  document.addEventListener("keydown", onKeydownAturan);
  window.addEventListener("scroll", perbaruiPosisiScroll, { passive: true });
  document.querySelector(".content-scroll")?.addEventListener("scroll", perbaruiPosisiScroll, { passive: true });
  perbaruiPosisiScroll();
  terapkanFilterKunci();
  await Promise.all([muatMaster(), muatHariLibur(), modeEdit.value ? muatEdit() : Promise.resolve()]);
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
  window.removeEventListener("scroll", perbaruiPosisiScroll);
  document.querySelector(".content-scroll")?.removeEventListener("scroll", perbaruiPosisiScroll);
});
</script>

<style scoped>
.lembur-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.btn-aturan-lembur {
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
  white-space: nowrap;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}
.btn-aturan-lembur:hover {
  background: var(--brand-soft);
  border-color: var(--brand-primary);
}
.aturan-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  overscroll-behavior: contain;
  touch-action: none;
}
.aturan-modal {
  width: 100%;
  max-width: 440px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: var(--bg-surface);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
  box-shadow: 0 20px 44px rgba(15, 23, 42, 0.28);
  overflow: hidden;
}
.aturan-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px 12px;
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
  color: var(--text-secondary);
}
.aturan-close-btn {
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 18px;
  cursor: pointer;
  padding: 2px 6px;
}
.aturan-modal-body {
  flex: 1;
  min-height: 0;
  padding: 14px 16px;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.aturan-section-head {
  font-size: 13.5px;
  margin-bottom: 4px;
}
.aturan-list {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-secondary);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.aturan-modal-foot {
  padding: 12px 16px;
  border-top: 1px solid var(--border-default);
}
.lembur-bawaan {
  background: var(--bg-subtle);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  margin: 4px 0 18px;
}

.lembur-bawaan-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 10px;
}

.lembur-bawaan-title {
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--brand-primary);
}

.lembur-bawaan-sub {
  font-size: 12px;
  color: var(--text-muted);
}

.lembur-daftar-wrap {
  padding-top: 16px;
  border-top: 1px solid var(--border-default);
}

.lembur-daftar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.lembur-kosong {
  font-size: 12.5px;
  color: var(--text-muted);
  background: var(--bg-subtle);
  border: 1px dashed var(--border-default);
  border-radius: var(--radius-md);
  padding: 12px;
  text-align: center;
}

.lembur-list {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lembur-list :deep(.list-item-leave-active) {
  transition:
    max-height 240ms ease-out,
    padding 240ms ease-out,
    margin 240ms ease-out,
    opacity 200ms ease-out,
    transform 220ms ease-out,
    filter 200ms ease-out;
  pointer-events: none;
}

.fab-scroll {
  position: fixed;
  right: 16px;
  bottom: calc(76px + env(safe-area-inset-bottom));
  z-index: 60;
  width: 42px;
  height: 42px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--bg-surface);
  color: var(--brand-primary);
  box-shadow: var(--shadow-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color var(--transition-fast), transform 140ms ease, color var(--transition-fast);
}

.fab-scroll:hover {
  background: var(--brand-primary);
  color: #ffffff;
  border-color: var(--brand-primary);
}

.fab-scroll:active {
  transform: scale(0.93);
}

@media (min-width: 768px) {
  .fab-scroll {
    right: 24px;
    bottom: 24px;
  }
}

.fade-fast-enter-active,
.fade-fast-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.fade-fast-enter-from,
.fade-fast-leave-to {
  opacity: 0;
  transform: scale(0.9);
}

.lembur-kartu {
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-left: 3.5px solid var(--brand-primary);
  border-radius: var(--radius-md);
  padding: 12px 13px;
  box-shadow: var(--shadow-sm);
}

.lembur-kartu + .lembur-kartu {
  margin-top: 10px;
}

.lembur-list .lembur-kartu + .lembur-kartu {
  margin-top: 0;
}

.lembur-kartu-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 9px;
  margin-bottom: 10px;
  border-bottom: 1px dashed var(--border-default);
}

.lembur-kartu-identitas {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  flex: 1;
}

.lembur-kartu-no {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: 12px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.lembur-kartu-nama-wrap {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.lembur-kartu-nama {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.25;
  word-break: break-word;
}

.lembur-kartu-nik {
  font-size: 11.5px;
  color: var(--text-muted);
  margin-top: 1px;
}

.btn-hapus-kartu {
  min-height: 30px;
  padding: 4px 10px;
  font-size: 12px;
  flex-shrink: 0;
}

.lembur-check-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  margin-top: 2px;
}

.lembur-check {
  display: inline-flex !important;
  align-items: center;
  gap: 8px;
  font-size: 13.5px !important;
  font-weight: 600 !important;
  line-height: 1.3;
  color: var(--text-primary);
  margin: 0 !important;
  cursor: pointer;
  padding: 3px 2px;
}

.lembur-check input[type="checkbox"] {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  accent-color: var(--brand-primary);
  cursor: pointer;
}

.lembur-mandiri-aksi {
  margin-top: 12px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-samakan-jam {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(22, 78, 135, 0.28);
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: 12px;
  font-weight: 700;
  font-family: inherit;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);
}

.btn-samakan-jam:hover {
  background: var(--brand-primary);
  border-color: var(--brand-primary);
  color: #ffffff;
}

.btn-samakan-jam.is-done {
  border-color: var(--status-ok-border);
  background: var(--status-ok-bg);
  color: var(--status-ok-text);
}

.btn-icon-lg {
  flex-shrink: 0;
}

.lintas-hari-info {
  margin: -4px 0 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--status-info-bg, rgba(27, 94, 158, 0.09));
  border: 1px solid var(--status-info-border, rgba(27, 94, 158, 0.25));
  color: var(--status-info-text, #1b5e9e);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.35;
}
</style>
