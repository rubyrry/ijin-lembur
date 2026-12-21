<template>
  <div>
    <div v-if="galat" class="notif notif-gagal">
      {{ galat }}
      <button class="tautan-kecil" @click="muat">Coba lagi</button>
    </div>

    <div v-if="memuat && !data" class="skeleton-stack" aria-busy="true" aria-label="Memuat detail pengajuan">
      <div class="skeleton-card">
        <div class="skeleton-row">
          <div class="skeleton" style="width: 60px; height: 22px" />
          <div class="skeleton" style="width: 120px; height: 24px" />
        </div>
        <div class="skeleton" style="width: 55%; height: 18px" />
        <div class="skeleton" style="width: 100%; height: 14px" />
        <div class="skeleton" style="width: 85%; height: 14px" />
        <div class="skeleton" style="width: 70%; height: 14px" />
      </div>
      <div class="skeleton-card">
        <div class="skeleton" style="width: 45%; height: 16px" />
        <div class="skeleton" style="width: 100%; height: 48px" />
      </div>
    </div>

    <template v-else-if="data">
      <div class="kartu">
        <div class="detail-head">
          <div class="detail-head-top">
            <span class="type-tag" :class="data.jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
              {{ data.jenis_label }}
            </span>
            <StatusBadge
              size="sm"
              :status="statusTiket"
              :label="statusTiket === 'dibatalkan' ? (data.dibatalkan_oleh_hrd ? 'Dibatalkan oleh HRD' : 'Dibatalkan oleh Pengaju') : data.status_label"
            />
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

      <div
        v-if="data.rantai_terputus && data.peringatan_atasan && !['diterima', 'ditolak', 'dibatalkan', 'sebagian', 'menunggu_hrd'].includes(statusTiket)"
        class="notif notif-peringatan"
        role="alert"
      >
        <strong>Atasan Belum Diatur / Tidak Aktif:</strong> {{ data.peringatan_atasan }}
        Tiket tetap tercatat dan dapat diproses langsung oleh HRD dari HRIS.
      </div>

      <div v-if="hrdUbahInfo" class="notif notif-info">
        Data pengajuan diperbarui oleh <strong>{{ hrdUbahInfo.oleh }}</strong>
        <template v-if="hrdUbahInfo.pada"> pada {{ hrdUbahInfo.pada }}</template>.
        <div v-if="hrdUbahInfo.ringkasan" style="margin-top: 2px">{{ hrdUbahInfo.ringkasan }}</div>
      </div>

      <div v-if="statusTiket === 'dibatalkan'" class="notif notif-info">
        <template v-if="data.dibatalkan_oleh_hrd">
          Pengajuan ini telah <strong>dibatalkan oleh HRD</strong>.
          <div v-if="data.batal_alasan" style="margin-top: 4px">
            Alasan pembatalan: <strong>{{ data.batal_alasan }}</strong>
          </div>
        </template>
        <template v-else>
          Pengajuan ini telah <strong>dibatalkan oleh pengaju</strong>.
          <div v-if="data.batal_alasan" style="margin-top: 4px">
            Alasan pembatalan: <strong>{{ data.batal_alasan }}</strong>
          </div>
          <div style="margin-top: 4px">
            Bila sebelumnya sudah mengirim pesan via WhatsApp, pastikan atasan juga sudah dikabari.
          </div>
        </template>
      </div>
      <div v-else-if="data.bisa_edit" class="notif notif-info">
        Pengajuan masih <strong>menunggu {{ statusTiket === "menunggu_manager" ? "Manager" : "Atasan" }}</strong> dan belum diproses. Anda dapat
        mengubah atau membatalkan pengajuan.
      </div>
      <div v-else-if="teksKunciEdit" class="notif notif-info">
        {{ teksKunciEdit }}
      </div>

      <div v-if="data.bisa_edit || bisaBagikanWa" class="aksi-baris" style="margin-bottom: 12px">
        <div v-if="data.bisa_edit" class="aksi-edit-batal">
          <button type="button" class="btn" @click="edit">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
            Edit Pengajuan
          </button>
          <button
            type="button"
            class="btn btn-batal-outline"
            :disabled="membatalkan"
            @click="toggleKonfirmasiBatal"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
            Batalkan
          </button>
        </div>
        <div v-if="konfirmasiBatal && data.bisa_edit" ref="konfirmasiBatalEl" class="kartu konfirmasi-batal-box">
          <div class="konfirmasi-batal-judul">Batalkan pengajuan ini?</div>
          <p class="konfirmasi-batal-ket">
            Pengajuan akan ditandai <strong>Dibatalkan oleh Anda</strong> dan hilang dari antrean atasan.
            <template v-if="daftarLampiran.length > 0"> Lampiran foto juga akan dihapus.</template>
            Bila sebelumnya sudah mengirim pesan via WhatsApp, jangan lupa kabari atasan bahwa pengajuan ini dibatalkan.
          </p>
          <div class="field" style="margin-bottom: 10px">
            <label class="wajib" for="alasan-batal-input">Alasan Pembatalan</label>
            <textarea
              id="alasan-batal-input"
              :value="alasanBatal"
              rows="2"
              maxlength="150"
              placeholder="Contoh: Salah tanggal / jadwal berubah"
              :disabled="membatalkan"
              @input="alasanBatal = ($event.target as HTMLTextAreaElement).value"
            ></textarea>
            <div class="bantuan">{{ alasanBatal.trim().length }}/150 karakter</div>
          </div>
          <div class="konfirmasi-batal-aksi">
            <button type="button" class="btn btn-sekunder" :disabled="membatalkan" @click="tutupKonfirmasiBatal">
              Tidak
            </button>
            <button
              type="button"
              class="btn btn-bahaya"
              :disabled="membatalkan || !alasanBatal.trim()"
              @click="batalkanPengajuan"
            >
              {{ membatalkan ? "Membatalkan..." : "Ya, Batalkan" }}
            </button>
          </div>
        </div>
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
      <!-- QR Tracking Publik (Satpam) untuk semua pengajuan izin -->
      <div v-if="data.jenis === 'ijin' && qrDataUrl" class="kartu qr-card">
        <div class="qr-card-body">
          <button
            type="button"
            class="qr-thumb-btn"
            aria-label="Perbesar QR Tracking Satpam"
            @click="bukaQrModal"
          >
            <img :src="qrDataUrl" :alt="`QR Tracking ${data.tiket}`" class="qr-thumb-img" />
          </button>
          <div class="qr-card-copy">
            <div class="qr-card-title">QR Tracking Satpam</div>
            <p class="qr-card-desc">
              Tunjukkan QR ini ke Satpam untuk dipindai lewat kamera HP. Status selalu mengikuti proses terbaru.
            </p>
            <div class="qr-card-actions">
              <button type="button" class="qr-act-btn qr-act-primary" @click="bukaQrModal">
                Perbesar QR
              </button>
              <button type="button" class="qr-act-btn" :class="{ 'is-copied': qrTersalin }" @click="salinLinkQr">
                <svg
                  v-if="qrTersalin"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <svg
                  v-else
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>{{ qrTersalin ? "Tersalin" : "Salin Link" }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal QR Besar -->
      <Teleport to="body">
        <div
          v-if="qrModalBuka && qrDataUrl"
          class="qr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="QR Tracking Satpam"
          @click.self="tutupQrModal"
        >
          <div class="qr-modal-card">
            <div class="qr-modal-title">QR Tracking Izin</div>
            <div class="qr-modal-tiket tabular-nums">{{ data.tiket }}</div>
            <div class="qr-modal-frame">
              <img :src="qrDataUrl" :alt="`QR Tracking ${data.tiket}`" class="qr-modal-img" />
            </div>
            <p class="qr-modal-hint">
              Arahkan kamera ke QR ini untuk melihat status izin.
            </p>
            <button type="button" class="btn" @click="tutupQrModal">Tutup</button>
          </div>
        </div>
      </Teleport>

      <!-- Tahapan & riwayat persetujuan -->
      <div class="judul-bagian">Tahapan Persetujuan</div>
      <div class="timeline">
        <div
          v-for="(item, idx) in tahapanTampil"
          :key="item.kunci"
          class="timeline-item"
          :class="`is-${item.visual}`"
        >
          <div class="timeline-rail">
            <span class="timeline-dot" aria-hidden="true">
              <svg v-if="item.visual === 'done'" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <svg v-else-if="item.visual === 'rejected'" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </span>
            <span
              v-if="idx < tahapanTampil.length - 1"
              class="timeline-line"
              :class="`fill-${item.lineFill}`"
              aria-hidden="true"
            >
              <span class="timeline-line-fill" />
            </span>
          </div>
          <div class="timeline-isi">
            <div class="atas">
              <span class="nomor">{{ item.label }}</span>
              <span class="badge" :class="item.badgeClass">{{ item.badgeText }}</span>
            </div>
            <div v-if="item.subBlok.length" class="timeline-sub-list">
              <div
                v-for="sub in item.subBlok"
                :key="sub.kunci"
                class="timeline-sub"
                :class="`is-${sub.tipe}`"
              >
                <div class="timeline-sub-head">
                  <span class="timeline-sub-title">{{ sub.judul }}</span>
                  <span v-if="sub.waktu" class="timeline-sub-time">{{ sub.waktu }}</span>
                </div>
                <div v-if="sub.grid" class="riwayat-grid">
                  <template v-if="sub.grid.oleh">
                    <span class="riwayat-lbl">Oleh</span>
                    <span class="riwayat-val">{{ sub.grid.oleh }}</span>
                  </template>
                  <template v-if="sub.grid.alasan">
                    <span class="riwayat-lbl">Alasan</span>
                    <span class="riwayat-val">{{ sub.grid.alasan }}</span>
                  </template>
                  <template v-if="sub.grid.alasan && dasarAturanTolak">
                    <span class="riwayat-lbl">Dasar Aturan</span>
                    <span class="riwayat-val">
                      <strong>{{ dasarAturanTolak.pasal }}</strong> — {{ dasarAturanTolak.ringkasan }}
                    </span>
                  </template>
                  <template v-if="sub.grid.catatan">
                    <span class="riwayat-lbl">Catatan</span>
                    <span class="riwayat-val">{{ sub.grid.catatan }}</span>
                  </template>
                  <template v-if="sub.grid.karyawan.length">
                    <span class="riwayat-lbl">Karyawan</span>
                    <div class="riwayat-val riwayat-kar-list">
                      <span v-for="(nama, j) in sub.grid.karyawan" :key="j">{{ nama }}</span>
                    </div>
                  </template>
                </div>
                <div v-else-if="sub.keterangan" class="meta">{{ sub.keterangan }}</div>
              </div>
            </div>
            <div v-else-if="item.grid" class="riwayat-grid">
              <template v-if="item.grid.oleh">
                <span class="riwayat-lbl">Oleh</span>
                <span class="riwayat-val">{{ item.grid.oleh }}</span>
              </template>
              <template v-if="item.grid.waktu">
                <span class="riwayat-lbl">Waktu</span>
                <span class="riwayat-val">{{ item.grid.waktu }}</span>
              </template>
              <template v-if="item.grid.alasan">
                <span class="riwayat-lbl">Alasan</span>
                <span class="riwayat-val">{{ item.grid.alasan }}</span>
              </template>
              <template v-if="item.grid.alasan && dasarAturanTolak">
                <span class="riwayat-lbl">Dasar Aturan</span>
                <span class="riwayat-val">
                  <strong>{{ dasarAturanTolak.pasal }}</strong> — {{ dasarAturanTolak.ringkasan }}
                </span>
              </template>
              <template v-if="item.grid.catatan">
                <span class="riwayat-lbl">Catatan</span>
                <span class="riwayat-val">{{ item.grid.catatan }}</span>
              </template>
              <template v-if="item.grid.karyawan.length">
                <span class="riwayat-lbl">Karyawan</span>
                <div class="riwayat-val riwayat-kar-list">
                  <span v-for="(nama, j) in item.grid.karyawan" :key="j">{{ nama }}</span>
                </div>
              </template>
            </div>
            <div v-else-if="item.keterangan" class="meta">{{ item.keterangan }}</div>
          </div>
        </div>
      </div>

      <!-- Karyawan -->
      <div class="judul-bagian">Karyawan ({{ daftar.length }})</div>
      <div v-for="k in daftar" :key="k.nik" class="daftar-item">
        <div class="atas">
          <span class="nomor">{{ formatNama(k.nama) || k.nik }}</span>
          <span class="badge badge-menunggu" v-if="k.nomor_dokumen">Dokumen</span>
        </div>
        <div class="meta">{{ k.nik }} · {{ k.jabatan || "-" }} · {{ k.bagian || "-" }}</div>
        <div v-for="(r, i) in k.rincian || []" :key="i" class="meta rincian-baris">
          <span>
            {{ formatTanggalDMY(r.tanggal) }}<template v-if="formatRentangJam(r.jam_mulai, r.jam_akhir)"> · {{ formatRentangJam(r.jam_mulai, r.jam_akhir) }}</template>
          </span>
          <span v-if="jenis === 'lembur'" class="badge-group">
            <span
              class="badge badge-rincian"
              :class="r.panggilan ? 'badge-menunggu' : 'badge-netral'"
            >
              {{ r.panggilan ? "Panggilan" : "Biasa" }}
            </span>
            <span
              v-if="r.hari_libur"
              class="badge badge-rincian badge-info"
            >
              Lembur Hari Libur
            </span>
          </span>
          <span v-if="r.keterangan">· {{ r.keterangan }}</span>
        </div>
        <div class="meta" v-if="k.nomor_dokumen">Dokumen: {{ k.nomor_dokumen }}</div>
      </div>

      <!-- Lampiran -->
      <template v-if="daftarLampiran.length > 0">
        <div class="judul-bagian">
          Lampiran{{ daftarLampiran.length > 1 ? ` (${daftarLampiran.length} Foto)` : "" }}
        </div>
        <div class="kartu">
          <div v-for="l in daftarLampiran" :key="l.id" class="lampiran-entry">
            <div class="lampiran-meta">
              <span>{{ l.nama }} · {{ ukuran(l.ukuran) }}</span>
            </div>
            <div v-if="lampiranGalat[l.id]" class="notif notif-gagal" style="margin-top: 8px">
              {{ lampiranGalat[l.id] }}
            </div>
            <div
              v-else-if="lampiranUrls[l.id] && String(l.mime || '').startsWith('image/')"
              class="lampiran-frame"
            >
              <img
                :src="lampiranUrls[l.id]"
                :alt="l.nama || 'Lampiran pengajuan'"
                class="gambar-lampiran"
                title="Klik untuk memperbesar"
                @click="bukaPratinjau(lampiranUrls[l.id], l.nama || 'Lampiran pengajuan')"
              />
            </div>
            <div v-if="lampiranUrls[l.id]" class="lampiran-actions">
              <button
                v-if="String(l.mime || '').startsWith('image/')"
                type="button"
                class="btn-lampiran btn-lampiran-primary"
                @click="bukaPratinjau(lampiranUrls[l.id], l.nama || 'Lampiran pengajuan')"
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
                :href="lampiranUrls[l.id]"
                :download="l.nama || 'lampiran'"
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
        </div>
        <div
          v-if="pratinjauAktif"
          class="lampiran-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau lampiran"
          @click.self="tutupPratinjau"
        >
          <img :src="pratinjauAktif.url" :alt="pratinjauAktif.nama" />
          <button type="button" class="lampiran-lightbox-tutup" @click="tutupPratinjau">
            Tutup
          </button>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import QRCode from "qrcode";
import api, { pesanError } from "@/api/axios";
import StatusBadge from "@/components/StatusBadge.vue";
import { useAuthStore } from "@/stores/auth";
import { buatUrlWhatsapp, labelTujuanWa } from "@/composables/useWhatsapp";
import { usePratinjauLampiran } from "@/composables/usePratinjauLampiran";
import {
  formatDaftarTanggalHariDMY,
  formatDaftarTanggalISO,
  formatNama,
  formatRentangHariDMY,
  formatTanggalDMY,
} from "@/utils/periode";
import { dasarAturanPenolakan } from "@/utils/aturanIzin";
import { useToast } from "@/composables/useToast";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToast();

const jenis = computed(() => String(route.params.jenis || ""));
const tiket = computed(() => String(route.params.tiket || ""));
const dasarAturanTolak = computed(() =>
  jenis.value === "ijin" ? dasarAturanPenolakan(data.value?.pj_ji_id, data.value?.jenis_ijin) : null
);

const data = ref<any>(null);
const qrDataUrl = ref("");
const qrModalBuka = ref(false);
let punyaHistoryQr = false;

function bukaQrModal() {
  if (qrModalBuka.value) return;
  qrModalBuka.value = true;
  if (!punyaHistoryQr) {
    window.history.pushState(
      { ...(window.history.state || {}), _qrTrackingModal: true },
      "",
      window.location.href
    );
    punyaHistoryQr = true;
  }
}

function tutupQrModal() {
  if (!qrModalBuka.value) return;
  qrModalBuka.value = false;
  if (punyaHistoryQr) {
    punyaHistoryQr = false;
    window.history.back();
  }
}

function onPopStateQr() {
  if (!qrModalBuka.value) return;
  punyaHistoryQr = false;
  qrModalBuka.value = false;
}

function onKeydownQr(e: KeyboardEvent) {
  if (e.key === "Escape" && qrModalBuka.value) tutupQrModal();
}
const qrTersalin = ref(false);
let qrSalinTimer: number | undefined;

const qrTrackingUrl = computed(() => {
  const token = String(data.value?.tracking_token || "").trim();
  if (!token || data.value?.jenis !== "ijin") return "";
  return `${window.location.origin}/cek/izin/${encodeURIComponent(token)}`;
});

watch(
  qrTrackingUrl,
  async (url) => {
    if (!url) {
      qrDataUrl.value = "";
      return;
    }
    try {
      qrDataUrl.value = await QRCode.toDataURL(url, {
        width: 300,
        margin: 2,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
    } catch {
      qrDataUrl.value = "";
    }
  },
  { immediate: true }
);

function salinDenganFallback(teks: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = teks;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, teks.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

async function salinLinkQr() {
  if (!qrTrackingUrl.value) return;
  let berhasil = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(qrTrackingUrl.value);
      berhasil = true;
    }
  } catch {
    berhasil = false;
  }
  if (!berhasil) {
    berhasil = salinDenganFallback(qrTrackingUrl.value);
  }
  if (berhasil) {
    qrTersalin.value = true;
    toast.success("Tautan QR berhasil disalin.", 2600);
    window.clearTimeout(qrSalinTimer);
    qrSalinTimer = window.setTimeout(() => {
      qrTersalin.value = false;
    }, 2000);
  } else {
    toast.error("Gagal menyalin tautan. Silakan coba lagi.");
  }
}
const memuat = ref(false);
const galat = ref("");
const lampiranUrls = ref<Record<number, string>>({});
const lampiranGalat = ref<Record<number, string>>({});
const { pratinjauAktif, bukaPratinjau, tutupPratinjau, resetPratinjau } = usePratinjauLampiran();

const daftar = computed<any[]>(() => data.value?.daftar_karyawan || []);
const daftarLampiran = computed<any[]>(() => {
  if (Array.isArray(data.value?.lampiran_list) && data.value.lampiran_list.length > 0) {
    return data.value.lampiran_list;
  }
  return data.value?.lampiran ? [data.value.lampiran] : [];
});
const statusTiket = computed(() =>
  String(data.value?.status || data.value?.pj_status || data.value?.pl_status || "")
);
const semuaTanggalLembur = computed<string[]>(() => {
  if (jenis.value !== "lembur") return [];
  const list: string[] = [];
  for (const k of daftar.value) {
    for (const r of k.rincian || []) {
      const t = String(r.tanggal || "").slice(0, 10);
      if (t) list.push(t);
    }
  }
  return list;
});
const rentangIso = computed(() => {
  if (jenis.value === "lembur" && semuaTanggalLembur.value.length > 0) {
    return formatDaftarTanggalISO(semuaTanggalLembur.value);
  }
  const a = String(data.value?.tanggal_mulai || "").slice(0, 10);
  const b = String(data.value?.tanggal_akhir || "").slice(0, 10);
  if (!a) return "-";
  return b && b !== a ? `${a} s.d. ${b}` : a;
});
const rentang = computed(() => {
  if (jenis.value === "lembur" && semuaTanggalLembur.value.length > 0) {
    return formatDaftarTanggalHariDMY(semuaTanggalLembur.value);
  }
  return formatRentangHariDMY(data.value?.tanggal_mulai, data.value?.tanggal_akhir);
});
const bisaBagikanWa = computed(() => {
  if (!data.value) return false;
  const st = String(data.value.status || data.value.pj_status || data.value.pl_status || "");
  const pengajuNik = String(
    data.value[data.value.jenis === "ijin" ? "pj_pengaju_nik" : "pl_pengaju_nik"] || ""
  );
  const sayaPengaju = pengajuNik === String(auth.profil?.nik || "");
  if (!sayaPengaju) return false;
  if (!["menunggu_atasan", "menunggu_manager"].includes(st)) return false;
  if (!data.value.approver_saat_ini) return false;
  const sudahDiputus = (data.value.keputusan || []).some(
    (k: any) =>
      String(k.tahap) !== "hrd" && !String(k.catatan || "").startsWith("Disetujui otomatis (")
  );
  return !sudahDiputus;
});
const tujuanWa = computed(() => {
  if (!bisaBagikanWa.value || !data.value) return "";
  const app = data.value.approver_saat_ini;
  if (!app) return "";
  const peran = app.is_manager ? "Manager" : app.jabatan || "Atasan";
  return labelTujuanWa(peran, app.nama, app.jenkel);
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
  if (unik.size > 1) {
    return data.value.pl_tipe === "kolektif"
      ? "Berbeda per karyawan"
      : "Berbeda per jadwal";
  }
  return [...unik][0] || "";
});
const KETERANGAN: Record<number, string> = { 0: "Sakit", 1: "Ijin", 2: "Alpha", 3: "Lain Lain" };
const keterangan = computed(() => {
  if (!data.value || data.value.jenis !== "ijin") return "";
  const raw = data.value.keterangan_hrd;
  if (raw === null || raw === undefined || raw === "") return "";
  return KETERANGAN[Number(raw)] || "";
});
const teksKunciEdit = computed(() => {
  if (!data.value || data.value.bisa_edit) return "";
  if (!["menunggu_atasan", "menunggu_manager"].includes(statusTiket.value)) return "";
  const adaAksiAtasan = (data.value.keputusan || []).some(
    (k: any) => String(k.tahap) !== "hrd" && !String(k.catatan || "").startsWith("Disetujui otomatis (")
  );
  if (adaAksiAtasan && hrdUbahInfo.value) {
    return "Pengajuan sudah diproses Atasan/HRD, sehingga edit dikunci.";
  }
  if (hrdUbahInfo.value) {
    return "Pengajuan sudah diperbarui HRD, sehingga edit dikunci.";
  }
  if (statusTiket.value === "menunggu_atasan" || adaAksiAtasan) {
    return "Pengajuan sudah diproses Atasan (sebagian/seluruhnya), sehingga edit dikunci.";
  }
  return "";
});

const hrdUbahInfo = computed(() => {
  const d = data.value;
  if (!d) return null;
  const pada = d.jenis === "ijin" ? d.pj_hrd_ubah_pada : d.pl_hrd_ubah_pada;
  if (!pada) return null;
  const ringkasan = String((d.jenis === "ijin" ? d.pj_hrd_ubah_ringkasan : d.pl_hrd_ubah_ringkasan) || "")
    .trim()
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");
  return {
    oleh: "HRD",
    pada: waktu(pada),
    ringkasan,
  };
});

function bersihAlasan(v: unknown) {
  return String(v || "").replace(/^[12]\.\s*/, "");
}

type VisualTahap = "done" | "rejected" | "active" | "stopped" | "idle";
type LineFill = "none" | "half" | "full";
interface TimelineGrid {
  oleh: string;
  waktu: string;
  alasan: string;
  catatan: string;
  karyawan: string[];
}
interface TimelineSubBlok {
  kunci: string;
  tipe: "ok" | "no" | "wait" | "neutral";
  judul: string;
  waktu: string;
  grid: TimelineGrid | null;
  keterangan: string;
}
interface TimelineItem {
  kunci: string;
  label: string;
  visual: VisualTahap;
  badgeText: string;
  badgeClass: string;
  grid: TimelineGrid | null;
  subBlok: TimelineSubBlok[];
  keterangan: string;
  lineFill: LineFill;
}

const tahapanTampil = computed<TimelineItem[]>(() => {
  const list: any[] = data.value?.tahapan || [];
  const keputusan: any[] = data.value?.keputusan || [];
  const kolektif = daftar.value.length > 1;
  const idxTolak = list.findIndex((x) => x.status === "ditolak");
  const hrdSudahProses =
    list.some((x) => x.tahap === "hrd" && x.status !== "menunggu") ||
    keputusan.some((k) => k.tahap === "hrd");
  const idxAktif =
    idxTolak >= 0
      ? -1
      : list.findIndex(
          (x) =>
            !(x.tahap !== "hrd" && hrdSudahProses) &&
            (x.status === "menunggu" || x.status === "sebagian")
        );

  const items: TimelineItem[] = [];
  const ditolakSebelumnya = new Set<string>();

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const aksiTahap = keputusan.filter((k) => k.tahap === t.tahap);

    if (aksiTahap.length > 0) {
      let sisaJumlah = 0;
      if ((idxTolak < 0 || idxTolak > i) && (t.status === "sebagian" || t.status === "menunggu")) {
        const sudahNik = new Set(aksiTahap.flatMap((k) => (k.niks || []).map(String)));
        sisaJumlah = daftar.value.filter(
          (d) => !ditolakSebelumnya.has(String(d.nik)) && !sudahNik.has(String(d.nik))
        ).length;
      }

      const urutAksi = [...aksiTahap].sort((a, b) => {
        if (a.status !== b.status) return a.status === "setuju" ? -1 : 1;
        return String(a.pada || "").localeCompare(String(b.pada || ""));
      });

      const subBlok: TimelineSubBlok[] = urutAksi.map((k, kIdx) => {
        const jml = k.niks?.length || k.jumlah_nik || 0;
        const setuju = k.status === "setuju";
        const akhiran = setuju ? (t.tahap === "hrd" ? "" : " · Lanjut") : " · Berhenti";
        return {
          kunci: `${t.tahap}-${kIdx}`,
          tipe: setuju ? "ok" : "no",
          judul: `${setuju ? "✓" : "✕"} ${k.status_label}${jml > 0 && (jml > 1 || kolektif) ? ` · ${jml} Orang` : ""}${akhiran}`,
          waktu: k.pada ? waktu(k.pada) : "",
          grid: {
            oleh: formatOleh(k.oleh_nama, k.oleh_nik),
            waktu: waktu(k.pada),
            alasan: k.alasan ? bersihAlasan(k.alasan) : "",
            catatan: k.catatan ? bersihAlasan(k.catatan) : "",
            karyawan: k.niks?.length ? daftarNamaNik(k.niks) : [],
          },
          keterangan: "",
        };
      });

      const sisaLangsungHrd = sisaJumlah > 0 && t.tahap !== "hrd" && hrdSudahProses;
      if (sisaJumlah > 0) {
        if (sisaLangsungHrd) {
          subBlok.push({
            kunci: `${t.tahap}-sisa`,
            tipe: "neutral",
            judul: "Langsung HRD",
            waktu: "",
            grid: null,
            keterangan: "Sisa tahap ini diproses langsung oleh HRD.",
          });
        } else {
          subBlok.push({
            kunci: `${t.tahap}-sisa`,
            tipe: "wait",
            judul: `Menunggu · ${sisaJumlah} Orang`,
            waktu: "",
            grid: null,
            keterangan: `${sisaJumlah} karyawan lainnya belum diproses.`,
          });
        }
      }

      if (subBlok.length === 1 && aksiTahap.length === 1) {
        const k = aksiTahap[0];
        const jml = k.niks?.length || k.jumlah_nik || 0;
        const tampilJumlah = jml > 0 && (jml > 1 || kolektif);
        items.push({
          kunci: `${t.tahap}-0`,
          label: k.tahap_label || t.label,
          visual: k.status === "setuju" ? "done" : "rejected",
          badgeText: `${k.status_label}${tampilJumlah ? ` · ${jml} Orang` : ""}`,
          badgeClass: k.status === "setuju" ? "badge-diterima" : "badge-ditolak",
          grid: subBlok[0].grid,
          subBlok: [],
          keterangan: "",
          lineFill: "none",
        });
      } else {
        const setujuNiks = new Set<string>();
        const tolakNiks = new Set<string>();
        for (const k of aksiTahap) {
          const listNik = k.niks?.length ? k.niks : [];
          if (k.status === "setuju") {
            if (listNik.length) listNik.forEach((n: any) => setujuNiks.add(String(n)));
            else setujuNiks.add(`#${setujuNiks.size + 1}`);
          } else {
            if (listNik.length) listNik.forEach((n: any) => tolakNiks.add(String(n)));
            else tolakNiks.add(`#${tolakNiks.size + 1}`);
          }
        }
        const nSetuju = setujuNiks.size;
        const nTolak = tolakNiks.size;
        const masihMenunggu = sisaJumlah > 0 && !sisaLangsungHrd;
        let badgeText = "";
        let badgeClass = "badge-campur";
        if (nSetuju > 0 && nTolak > 0) {
          badgeText = `${nSetuju} Setuju · ${nTolak} Tolak`;
          badgeClass = "badge-campur";
        } else if (masihMenunggu) {
          badgeText =
            nSetuju > 0
              ? `${nSetuju} Setuju · ${sisaJumlah} Menunggu`
              : `${nTolak} Tolak · ${sisaJumlah} Menunggu`;
          badgeClass = "badge-menunggu";
        } else if (nSetuju > 0) {
          badgeText = `Setuju · ${nSetuju} Orang`;
          badgeClass = "badge-diterima";
        } else {
          badgeText = `Tolak · ${nTolak} Orang`;
          badgeClass = "badge-ditolak";
        }
        const visual: VisualTahap = masihMenunggu ? "active" : nSetuju > 0 ? "done" : "rejected";
        items.push({
          kunci: `${t.tahap}-gabung`,
          label: aksiTahap[0]?.tahap_label || t.label,
          visual,
          badgeText,
          badgeClass,
          grid: null,
          subBlok,
          keterangan: "",
          lineFill: "none",
        });
      }

      for (const k of aksiTahap) {
        if (k.status === "tolak") {
          for (const n of k.niks || []) ditolakSebelumnya.add(String(n));
        }
      }
      continue;
    }

    if (t.status === "disetujui" || t.status === "ditolak") {
      const adaMeta = Boolean(t.oleh_nama || t.oleh_nik || t.pada);
      items.push({
        kunci: t.tahap,
        label: t.label,
        visual: t.status === "disetujui" ? "done" : "rejected",
        badgeText: t.status_label,
        badgeClass: t.status === "disetujui" ? "badge-diterima" : "badge-ditolak",
        grid: adaMeta
          ? {
              oleh: t.oleh_nama || t.oleh_nik ? formatOleh(t.oleh_nama, t.oleh_nik) : "",
              waktu: t.pada ? waktu(t.pada) : "",
              alasan: "",
              catatan: t.catatan ? bersihAlasan(t.catatan) : "",
              karyawan: [],
            }
          : null,
        subBlok: [],
        keterangan: !adaMeta && t.catatan ? bersihAlasan(t.catatan) : "",
        lineFill: "none",
      });
    } else if (t.status === "dilewati") {
      const myNik = String(auth.profil?.nik || "").trim();
      const base = formatNama(t.target_nama) || String(t.target_nik || "").trim();
      const target = base && myNik && String(t.target_nik || "").trim() === myNik ? `${base} (Anda)` : base;
      const ket = t.catatan || "Dilewati karena diajukan oleh atasan di atasnya.";
      items.push({
        kunci: t.tahap,
        label: t.label,
        visual: "stopped",
        badgeText: t.status_label || "Dilewati",
        badgeClass: "badge-netral",
        grid: null,
        subBlok: [],
        keterangan: target ? `${target} · ${ket}` : ket,
        lineFill: "none",
      });
    } else if (t.tahap !== "hrd" && hrdSudahProses) {
      const myNik = String(auth.profil?.nik || "").trim();
      const base = formatNama(t.target_nama) || String(t.target_nik || "").trim();
      const target = base && myNik && String(t.target_nik || "").trim() === myNik ? `${base} (Anda)` : base;
      const ket = "Diproses langsung oleh HRD tanpa melalui tahap ini.";
      items.push({
        kunci: t.tahap,
        label: t.label,
        visual: "stopped",
        badgeText: "Langsung HRD",
        badgeClass: "badge-netral",
        grid: null,
        subBlok: [],
        keterangan: target ? `${target} · ${ket}` : ket,
        lineFill: "none",
      });
    } else if (t.status === "terputus") {
      items.push({
        kunci: t.tahap,
        label: t.label,
        visual: "stopped",
        badgeText: "Belum Diatur",
        badgeClass: "badge-netral",
        grid: null,
        subBlok: [],
        keterangan:
          t.catatan || "Atasan langsung belum diatur atau tidak aktif. Mohon hubungi HRD.",
        lineFill: "none",
      });
    } else if (idxTolak >= 0 && i > idxTolak) {
      const myNik = String(auth.profil?.nik || "").trim();
      const base = formatNama(t.target_nama) || String(t.target_nik || "").trim();
      const target = base && myNik && String(t.target_nik || "").trim() === myNik ? `${base} (Anda)` : base;
      const ket = "Tidak diproses karena ditolak di tahap sebelumnya.";
      items.push({
        kunci: t.tahap,
        label: t.label,
        visual: "stopped",
        badgeText: "Dihentikan",
        badgeClass: "badge-netral",
        grid: null,
        subBlok: [],
        keterangan: target ? `${target} · ${ket}` : ket,
        lineFill: "none",
      });
    } else if (i === idxAktif) {
      const myNik = String(auth.profil?.nik || "").trim();
      const base = formatNama(t.target_nama) || "";
      const target = base && myNik && String(t.target_nik || "").trim() === myNik ? `${base} (Anda)` : base;
      items.push({
        kunci: t.tahap,
        label: t.label,
        visual: "active",
        badgeText: t.status_label || "Menunggu",
        badgeClass: "badge-menunggu",
        grid: null,
        subBlok: [],
        keterangan: target
          ? `Menunggu persetujuan ${target}.`
          : "Belum diproses.",
        lineFill: "none",
      });
    } else {
      const myNik = String(auth.profil?.nik || "").trim();
      const base = formatNama(t.target_nama) || "";
      const target = base && myNik && String(t.target_nik || "").trim() === myNik ? `${base} (Anda)` : base;
      items.push({
        kunci: t.tahap,
        label: t.label,
        visual: "idle",
        badgeText: t.status_label || "Menunggu",
        badgeClass: "badge-netral",
        grid: null,
        subBlok: [],
        keterangan: target
          ? `Menunggu giliran ${target}.`
          : "Belum diproses.",
        lineFill: "none",
      });
    }
  }

  for (let idx = 0; idx < items.length; idx++) {
    const cur = items[idx];
    const next = items[idx + 1];
    if (cur.visual === "done" && next && next.visual !== "stopped") {
      cur.lineFill = next.visual === "done" || next.visual === "rejected" ? "full" : "half";
    }
  }

  return items;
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

const konfirmasiBatal = ref(false);
const konfirmasiBatalEl = ref<HTMLElement | null>(null);
const alasanBatal = ref("");
const membatalkan = ref(false);

function tutupKonfirmasiBatal() {
  konfirmasiBatal.value = false;
  alasanBatal.value = "";
}

async function toggleKonfirmasiBatal() {
  konfirmasiBatal.value = !konfirmasiBatal.value;
  if (!konfirmasiBatal.value) {
    alasanBatal.value = "";
    return;
  }
  await nextTick();
  konfirmasiBatalEl.value?.scrollIntoView({ behavior: "smooth", block: "center" });
}
const sayaPengaju = computed(() => {
  if (!data.value) return false;
  const pengajuNik = String(
    data.value[data.value.jenis === "ijin" ? "pj_pengaju_nik" : "pl_pengaju_nik"] || ""
  );
  return Boolean(auth.profil?.nik && pengajuNik === String(auth.profil.nik));
});

async function batalkanPengajuan() {
  const alasan = alasanBatal.value.trim();
  if (membatalkan.value || !alasan) return;
  membatalkan.value = true;
  galat.value = "";
  try {
    await api.delete(`/pengajuan/${jenis.value}/${encodeURIComponent(tiket.value)}`, {
      data: { alasan },
    });
    tutupKonfirmasiBatal();
    await muat();
  } catch (e: any) {
    galat.value = e?.response?.data?.message || "Gagal membatalkan pengajuan.";
  } finally {
    membatalkan.value = false;
  }
}

function edit() {
  router.push({
    name: jenis.value === "lembur" ? "pengajuan-lembur" : "pengajuan-izin",
    query: { edit: tiket.value },
  });
}

function kosongkanLampiran() {
  for (const url of Object.values(lampiranUrls.value)) {
    if (url) URL.revokeObjectURL(url);
  }
  lampiranUrls.value = {};
  lampiranGalat.value = {};
  resetPratinjau();
}

async function muatLampiran() {
  kosongkanLampiran();
  const list = daftarLampiran.value;
  if (list.length === 0) return;
  await Promise.all(
    list.map(async (l: any) => {
      try {
        const res = await api.get(`/pengajuan/ijin/lampiran/${l.id}`, {
          responseType: "blob",
        });
        lampiranUrls.value = {
          ...lampiranUrls.value,
          [l.id]: URL.createObjectURL(res.data),
        };
      } catch (err) {
        lampiranGalat.value = {
          ...lampiranGalat.value,
          [l.id]: pesanError(err),
        };
      }
    })
  );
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
  const app = d.approver_saat_ini;
  const penerimaNama = app?.nama || (status === "menunggu_manager" ? auth.profil?.manager_nama : auth.profil?.atasan_nama);
  const penerimaJenkel = app?.jenkel ?? (status === "menunggu_manager" ? auth.profil?.manager_jenkel : auth.profil?.atasan_jenkel);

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
    adaLampiran: daftarLampiran.value.length > 0,
    panggilan:
      d.jenis === "lembur" &&
      daftar.value.some((k: any) => (k.rincian || []).some((r: any) => Boolean(r.panggilan))),
    hariLibur:
      d.jenis === "lembur" &&
      daftar.value.some((k: any) => (k.rincian || []).some((r: any) => Boolean(r.hari_libur))),
  });
  window.open(url, "_blank", "noopener");
}

onMounted(() => {
  window.addEventListener("popstate", onPopStateQr);
  document.addEventListener("keydown", onKeydownQr);
  void muat();
});
onUnmounted(() => {
  window.removeEventListener("popstate", onPopStateQr);
  document.removeEventListener("keydown", onKeydownQr);
  kosongkanLampiran();
});
</script>

<style scoped>
.aksi-edit-batal {
  display: flex;
  gap: 8px;
  width: 100%;
}
.aksi-edit-batal > .btn {
  flex: 1;
}
.btn-batal-outline {
  background: transparent;
  color: var(--danger-text, #b91c1c);
  border: 1px solid var(--danger-border, #fca5a5);
}
.btn-batal-outline:hover:not(:disabled) {
  background: var(--danger-bg, rgba(220, 38, 38, 0.08));
}
.konfirmasi-batal-box {
  width: 100%;
  margin: 0;
  border-color: var(--danger-border, #fca5a5);
  background: var(--danger-bg, rgba(220, 38, 38, 0.04));
}
.konfirmasi-batal-judul {
  font-weight: 700;
  font-size: 14px;
  color: var(--danger-text, #b91c1c);
  margin-bottom: 4px;
}
.konfirmasi-batal-ket {
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--text-muted);
  margin: 0 0 10px;
}
.konfirmasi-batal-aksi {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
.konfirmasi-batal-aksi .btn {
  width: auto;
  min-width: 96px;
}

.qr-card {
  margin-bottom: 12px;
}

.qr-card-body {
  display: flex;
  align-items: center;
  gap: 14px;
}

.qr-thumb-btn {
  flex-shrink: 0;
  padding: 6px;
  border: 1px solid var(--border-default);
  border-radius: 12px;
  background: #ffffff;
  cursor: pointer;
  line-height: 0;
}

.qr-thumb-img {
  width: 92px;
  height: 92px;
  display: block;
}

.qr-card-copy {
  flex: 1;
  min-width: 0;
}

.qr-card-title {
  font-size: 14px;
  font-weight: 800;
  color: var(--text-primary);
  margin-bottom: 3px;
}

.qr-card-desc {
  margin: 0 0 10px;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--text-muted);
}

.qr-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.qr-act-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  border: 1px solid var(--border-default);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 11px;
  border-radius: 8px;
  cursor: pointer;
}
.qr-act-btn.is-copied {
  border-color: #86efac;
  background: #f0fdf4;
  color: #15803d;
}

.qr-act-primary {
  background: var(--brand-primary);
  border-color: var(--brand-primary);
  color: #ffffff;
}

.qr-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(15, 23, 42, 0.68);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.qr-modal-card {
  width: 100%;
  max-width: 340px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 16px;
  padding: 20px;
  text-align: center;
  box-shadow: var(--shadow-lg);
}

.qr-modal-title {
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary);
}

.qr-modal-tiket {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-muted);
  margin-top: 2px;
  margin-bottom: 14px;
}

.qr-modal-frame {
  display: inline-block;
  padding: 10px;
  border-radius: 14px;
  background: #ffffff;
  border: 1px solid var(--border-default);
}

.qr-modal-img {
  width: 220px;
  height: 220px;
  display: block;
}

.qr-modal-hint {
  margin: 12px 0 14px;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--text-muted);
}

@media (max-width: 420px) {
  .qr-card-body {
    align-items: flex-start;
  }
  .qr-thumb-img {
    width: 80px;
    height: 80px;
  }
}
</style>
