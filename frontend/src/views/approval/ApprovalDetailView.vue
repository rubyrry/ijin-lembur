<template>
  <div :style="memuat && data ? { opacity: 0.65, transition: 'opacity 180ms ease', pointerEvents: 'none' } : { transition: 'opacity 180ms ease' }">
    <div v-if="galat && !data" class="notif notif-gagal">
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
      </div>
      <div class="skeleton-card">
        <div class="skeleton" style="width: 45%; height: 16px" />
        <div class="skeleton" style="width: 100%; height: 52px" />
      </div>
    </div>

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
        <div v-if="diajukanPada" class="profil-baris">
          <span class="k">Diajukan</span>
          <span class="v">{{ formatWaktuPada(diajukanPada) }}</span>
        </div>
      </div>

      <div v-if="statusValue === 'dibatalkan'" class="notif notif-info" role="alert">
        <template v-if="data?.dibatalkan_oleh_hrd">
          <strong>Dibatalkan oleh HRD:</strong> Pengajuan ini telah dibatalkan oleh HRD sehingga tidak perlu diproses.
          <div v-if="data?.batal_alasan" style="margin-top: 4px">
            Alasan pembatalan: <strong>{{ data.batal_alasan }}</strong>
          </div>
        </template>
        <template v-else>
          <strong>Dibatalkan oleh Pengaju:</strong> Pengajuan ini telah dibatalkan oleh pengaju sehingga
          tidak perlu diproses.
          <div v-if="data?.batal_alasan" style="margin-top: 4px">
            Alasan pembatalan: <strong>{{ data.batal_alasan }}</strong>
          </div>
        </template>
      </div>
      <div v-else-if="dieditPada" class="notif notif-peringatan" role="alert">
        <strong>Diperbarui Pengaju:</strong> Data pengajuan ini sempat diedit oleh pengaju pada
        <strong>{{ formatWaktuPada(dieditPada) }}</strong>. Mohon periksa kembali detail di atas
        sebelum menyetujui (bisa berbeda dari pesan WhatsApp sebelumnya).
      </div>
      <div v-if="hrdUbah && statusValue !== 'dibatalkan'" class="notif notif-info" role="status">
        <strong>Diperbarui {{ hrdUbah.oleh }}:</strong> Data pengajuan ini diperbarui pada
        <strong>{{ hrdUbah.pada }}</strong>.<template v-if="hrdUbah.ringkasan"> {{ hrdUbah.ringkasan }}</template>
      </div>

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

      <div v-if="!bisaProses" class="notif notif-info">
        Pengajuan ini tidak sedang menunggu tindakan Anda (status:
        {{ statusLabel }}). Tidak ada aksi yang bisa dilakukan.
        <div v-if="statusValue === 'dibatalkan' && data.batal_alasan" style="margin-top: 4px">
          Alasan pembatalan: <strong>{{ data.batal_alasan }}</strong>
        </div>
      </div>
      <div v-if="bisaBagikanBerikutnya" style="margin-bottom: 12px">
        <p v-if="tujuanWaBerikutnya" class="wa-tujuan">
          Kirim ke: <strong>{{ tujuanWaBerikutnya }}</strong>
        </p>
        <button type="button" class="btn btn-wa" @click="bagikanBerikutnya">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.52 3.48A11.82 11.82 0 0 0 12.06 0C5.48 0 .12 5.36.12 11.94c0 2.1.55 4.16 1.6 5.97L0 24l6.26-1.64a11.9 11.9 0 0 0 5.8 1.48h.01c6.58 0 11.94-5.36 11.94-11.94 0-3.19-1.24-6.19-3.49-8.42zM12.07 21.82h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.71.97.99-3.62-.24-.37a9.87 9.87 0 0 1-1.52-5.27c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.91 9.88zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
          </svg>
          Bagikan ke {{ nextApprover?.is_manager ? "Manager" : "Atasan Berikutnya" }} via WhatsApp
        </button>
      </div>

      <div class="judul-bagian">Karyawan ({{ daftar.length }})</div>
      <div v-if="bisaPilihBanyak" style="display: flex; gap: 8px; margin-bottom: 10px">
        <button type="button" class="btn btn-kecil" @click="pilihSemua">Pilih semua</button>
        <button type="button" class="btn btn-kecil btn-netral" @click="dipilih = []">Kosongkan</button>
      </div>

      <component
        :is="bisaPilihBanyak && !sudahDiputuskan(k.nik) ? 'label' : 'div'"
        v-for="k in daftar"
        :key="k.nik"
        class="pilih-item"
        :class="{
          terpilih: bisaPilihBanyak && !sudahDiputuskan(k.nik) && dipilih.includes(k.nik),
          terkunci: !bisaPilihBanyak || sudahDiputuskan(k.nik),
        }"
      >
        <input
          v-if="bisaPilihBanyak && !sudahDiputuskan(k.nik)"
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
          <div v-for="(r, i) in k.rincian || []" :key="i" class="ket rincian-baris">
            <span>
              {{ teksTanggalRincian(r) }}<template v-if="teksJamRincian(r)"> · {{ teksJamRincian(r) }}</template>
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
          <div v-if="k.nomor_dokumen" class="ket">Dokumen: {{ k.nomor_dokumen }}</div>
          <div
            v-if="bisaProses && izinLainNik(k.nik).length > 0"
            class="ket"
            style="color: #92400e; font-weight: 600; margin-top: 2px"
          >
            Punya izin lain di tanggal sama ({{ izinLainNik(k.nik).map((x) => `${x.jenis_izin} · ${x.referensi}`).join("; ") }})
          </div>
          <span v-if="statusKaryawan(k.nik)" class="badge" :class="badgeKaryawan(k.nik)">
            {{ statusKaryawan(k.nik) }}
          </span>
        </span>
      </component>

      <template v-if="bisaProses">
        <div
          v-if="izinLain.length > 0"
          class="notif notif-peringatan"
          style="margin-top: 12px"
          role="alert"
        >
          <strong>Perhatian — Karyawan Sudah Memiliki Izin pada Tanggal Tersebut:</strong>
          <ul style="margin: 6px 0 0 18px; padding: 0; font-size: 13px">
            <li v-for="(item, idx) in izinLain" :key="`${item.nik}-${item.referensi}-${idx}`">
              <strong>{{ formatNama(item.nama) || item.nik }}</strong> ({{ item.nik }}) —
              {{ item.jenis_izin }} tanggal {{ item.tanggal }}
              (<code>{{ item.referensi }}</code> · {{ item.status_label }})
            </li>
          </ul>
        </div>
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

          <div
            v-if="pesanDataBerubah"
            ref="staleBannerEl"
            class="notif notif-peringatan"
            style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px"
            role="alert"
          >
            <span style="flex: 1 1 200px">{{ pesanDataBerubah }}</span>
            <button type="button" class="btn btn-arus btn-kecil" :disabled="memuat" @click="muatUlangStale">
              {{ memuat ? "Memuat..." : "Muat Ulang" }}
            </button>
          </div>
          <template v-if="modeTolak">
            <div class="judul-bagian" style="margin-top: 0">Alasan Penolakan</div>
            <div v-if="dasarAturanTolak" class="notif notif-info" style="margin-bottom: 10px; font-size: 12.5px; line-height: 1.45">
              <strong>{{ dasarAturanTolak.judul }}</strong> ({{ dasarAturanTolak.pasal }})<br />
              {{ dasarAturanTolak.ringkasan }}
            </div>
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
                class="btn btn-bahaya"
                :disabled="proses || !alasan || (bisaPilihBanyak && dipilih.length === 0)"
                @click="kirim('tolak')"
              >
                {{ proses ? "Memproses..." : labelTombolTolak }}
              </button>
            </div>
          </template>

          <template v-else>
            <div v-if="data.next_terputus && data.next_terputus_alasan" class="notif notif-peringatan" style="margin-bottom: 10px">
              {{ data.next_terputus_alasan }} Setelah Anda menyetujui, tiket akan menunggu pengaturan atasan oleh HRD (atau diproses langsung di HRIS).
            </div>
            <p v-if="perluTeruskanBerikutnya && tujuanWaBerikutnya" class="wa-tujuan">
              Kirim ke: <strong>{{ tujuanWaBerikutnya }}</strong>
            </p>
            <button
              class="btn"
              :class="{ 'btn-wa': perluTeruskanBerikutnya }"
              :disabled="proses || dipilih.length === 0"
              @click="kirim('setuju')"
            >
              <Icon v-if="perluTeruskanBerikutnya && !proses" name="whatsapp" style="width: 18px; height: 18px; flex-shrink: 0" />
              <span>{{ labelTombolSetuju }}</span>
            </button>
            <button
              class="btn btn-arus"
              style="margin-top: 8px; color: var(--merah); border-color: var(--merah)"
              :disabled="proses || (bisaPilihBanyak && dipilih.length === 0)"
              @click="modeTolak = true"
            >
              {{ labelTombolTolak }}
            </button>
          </template>
        </div>
      </template>

      <template v-if="riwayatKeputusan.length > 0">
        <div class="judul-bagian">Riwayat Keputusan</div>
        <div class="timeline">
          <div
            v-for="(t, idx) in riwayatKeputusan"
            :key="t.kunci"
            class="timeline-item"
            :class="t.visual === 'done' ? 'is-done' : t.visual === 'stopped' ? 'is-stopped' : 'is-rejected'"
          >
            <div class="timeline-rail">
              <span class="timeline-dot" aria-hidden="true">
                <svg v-if="t.visual === 'done'" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <svg v-else-if="t.visual === 'rejected'" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </span>
              <span
                v-if="idx < riwayatKeputusan.length - 1"
                class="timeline-line"
                :class="t.visual === 'done' ? 'fill-full' : ''"
                aria-hidden="true"
              >
                <span class="timeline-line-fill" />
              </span>
            </div>
            <div class="timeline-isi">
              <div class="atas">
                <span class="nomor">{{ t.tahapLabel }}</span>
                <span class="badge" :class="t.badgeClass">{{ t.badgeText }}</span>
              </div>
              <div v-if="t.subBlok.length > 1" class="timeline-sub-list">
                <div
                  v-for="sub in t.subBlok"
                  :key="sub.kunci"
                  class="timeline-sub"
                  :class="sub.status === 'setuju' ? 'is-ok' : 'is-no'"
                >
                  <div class="timeline-sub-head">
                    <span class="timeline-sub-title">
                      {{ sub.status === "setuju" ? "✓" : "✕" }} {{ sub.statusLabel }}<template v-if="sub.karyawan.length > 0"> · {{ sub.karyawan.length }} Orang</template>{{ sub.status === "setuju" ? (t.tahap === "hrd" ? "" : " · Lanjut") : " · Berhenti" }}
                    </span>
                    <span v-if="sub.pada" class="timeline-sub-time">{{ sub.pada }}</span>
                  </div>
                  <div class="riwayat-grid">
                    <span class="riwayat-lbl">Oleh</span>
                    <span class="riwayat-val">{{ sub.oleh }}</span>
                    <template v-if="sub.alasan">
                      <span class="riwayat-lbl">Alasan</span>
                      <span class="riwayat-val">{{ sub.alasan }}</span>
                    </template>
                    <template v-if="sub.catatan">
                      <span class="riwayat-lbl">Catatan</span>
                      <span class="riwayat-val">{{ sub.catatan }}</span>
                    </template>
                    <template v-if="sub.karyawan.length">
                      <span class="riwayat-lbl">Karyawan</span>
                      <div class="riwayat-val riwayat-kar-list">
                        <span v-for="(nama, j) in sub.karyawan" :key="j">{{ nama }}</span>
                      </div>
                    </template>
                  </div>
                </div>
              </div>
              <div v-else-if="t.subBlok[0]" class="riwayat-grid">
                <span class="riwayat-lbl">Oleh</span>
                <span class="riwayat-val">{{ t.subBlok[0].oleh }}</span>
                <span class="riwayat-lbl">Waktu</span>
                <span class="riwayat-val">{{ t.subBlok[0].pada }}</span>
                <template v-if="t.subBlok[0].alasan">
                  <span class="riwayat-lbl">Alasan</span>
                  <span class="riwayat-val">{{ t.subBlok[0].alasan }}</span>
                </template>
                <template v-if="t.subBlok[0].catatan">
                  <span class="riwayat-lbl">Catatan</span>
                  <span class="riwayat-val">{{ t.subBlok[0].catatan }}</span>
                </template>
                <template v-if="t.subBlok[0].karyawan.length">
                  <span class="riwayat-lbl">Karyawan</span>
                  <div class="riwayat-val riwayat-kar-list">
                    <span v-for="(nama, j) in t.subBlok[0].karyawan" :key="j">{{ nama }}</span>
                  </div>
                </template>
              </div>
              <div v-else-if="t.keterangan" class="meta">{{ t.keterangan }}</div>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import api, { pesanError } from "@/api/axios";
import StatusBadge from "@/components/StatusBadge.vue";
import Icon from "@/components/Icons.vue";
import { useToast } from "@/composables/useToast";
import { useActionModal } from "@/composables/useActionModal";
import { usePratinjauLampiran } from "@/composables/usePratinjauLampiran";
import {
  buatUrlWhatsapp,
  labelTujuanWa,
} from "@/composables/useWhatsapp";
import {
  BULAN_PENUH,
  formatDaftarTanggalHariDMY,
  formatDaftarTanggalISO,
  formatNama,
  formatRentangHariDMY,
  formatTanggalDMY,
  formatTanggalHariDMY,
} from "@/utils/periode";
import { dasarAturanPenolakan } from "@/utils/aturanIzin";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToast();
const actionModal = useActionModal();

const peran = computed(() => String(route.params.peran || "atasan"));
const jenis = computed(() => String(route.params.jenis || "ijin"));
const tiket = computed(() => String(route.params.tiket || ""));
const dasarAturanTolak = computed(() =>
  jenis.value === "ijin" ? dasarAturanPenolakan(data.value?.pj_ji_id, data.value?.jenis_ijin) : null
);

const data = ref<any>(null);
const memuat = ref(false);
const galat = ref("");
const lampiranUrls = ref<Record<number, string>>({});
const lampiranGalat = ref<Record<number, string>>({});
const { pratinjauAktif, bukaPratinjau, tutupPratinjau, resetPratinjau } = usePratinjauLampiran();
const daftarLampiran = computed<any[]>(() => {
  if (Array.isArray(data.value?.lampiran_list) && data.value.lampiran_list.length > 0) {
    return data.value.lampiran_list;
  }
  return data.value?.lampiran ? [data.value.lampiran] : [];
});

const dipilih = ref<string[]>([]);
const catatan = ref("");
const alasan = ref("1");
const modeTolak = ref(false);
const proses = ref(false);
const pesanDataBerubah = ref("");
const staleBannerEl = ref<HTMLElement | null>(null);

const statusKey = computed(() => (jenis.value === "ijin" ? "pj_status" : "pl_status"));
const diajukanPada = computed(() =>
  data.value ? (jenis.value === "ijin" ? data.value.pj_tanggal_buat : data.value.pl_tanggal_buat) : null
);
const dieditPada = computed(() =>
  data.value ? (jenis.value === "ijin" ? data.value.pj_diedit_pada : data.value.pl_diedit_pada) : null
);
const hrdUbah = computed(() => {
  const d = data.value;
  if (!d) return null;
  const pada = jenis.value === "ijin" ? d.pj_hrd_ubah_pada : d.pl_hrd_ubah_pada;
  if (!pada) return null;
  const ringkasan = String((jenis.value === "ijin" ? d.pj_hrd_ubah_ringkasan : d.pl_hrd_ubah_ringkasan) || "")
    .trim()
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");
  return {
    oleh: "HRD",
    pada: formatWaktuPada(pada),
    ringkasan,
  };
});
const statusValue = computed(() => String(data.value?.[statusKey.value] || ""));
const statusLabel = computed(
  () => data.value?.status_label || data.value?.[`${statusKey.value}_label`] || statusValue.value
);
const statusTahap = computed(() =>
  peran.value === "atasan" ? "menunggu_atasan" : "menunggu_manager"
);
const bisaProses = computed(() =>
  data.value?.bisa_proses !== undefined
    ? Boolean(data.value.bisa_proses)
    : !!data.value && statusValue.value === statusTahap.value
);
const tahapAktif = computed(() => String(data.value?.tahap_aktif || peran.value));
const labelPeran = computed(
  () =>
    String(data.value?.tahap_aktif_label || "").trim() ||
    (peran.value === "manager" ? "Manager" : "Atasan")
);
const nextApprover = computed<any>(() => data.value?.next_approver || null);
const perluTeruskanBerikutnya = computed(
  () => peran.value === "atasan" && Boolean(nextApprover.value)
);
const jumlahDisetujuiTahap = computed(() => {
  let c = 0;
  for (const a of petaApproval.value.values()) {
    if (Number(a.pa_status) === 1) c++;
  }
  return c;
});
const bisaBagikanBerikutnya = computed(
  () =>
    !!data.value &&
    perluTeruskanBerikutnya.value &&
    jumlahDisetujuiTahap.value > 0 &&
    ["menunggu_atasan", "menunggu_manager"].includes(statusValue.value)
);
const tujuanWaBerikutnya = computed(() => {
  const n = nextApprover.value;
  if (!n) return "";
  const peranLbl = n.is_manager ? "Manager" : n.jab_nama || "Atasan";
  return labelTujuanWa(peranLbl, n.nama, n.jenkel);
});
const labelTombolSetuju = computed(() => {
  if (proses.value) return "Memproses...";
  if (perluTeruskanBerikutnya.value) {
    return daftar.value.length <= 1
      ? "Setujui & Bagikan ke WhatsApp"
      : `Setujui (${dipilih.value.length}) & Bagikan ke WhatsApp`;
  }
  return daftar.value.length <= 1 ? "Setujui" : `Setujui ${dipilih.value.length} Karyawan`;
});
const labelTombolTolak = computed(() =>
  daftar.value.length <= 1 ? "Tolak Pengajuan" : `Tolak ${dipilih.value.length} Karyawan`
);
const daftar = computed<any[]>(() => data.value?.daftar_karyawan || []);
const izinLain = computed<any[]>(() =>
  Array.isArray(data.value?.izin_lain) ? data.value.izin_lain : []
);
function izinLainNik(nik: string): any[] {
  return izinLain.value.filter((x) => String(x.nik) === String(nik));
}
const bisaPilihBanyak = computed(() => bisaProses.value && daftar.value.length > 1);

function cocokTahapIni(paTahap: unknown): boolean {
  const t = String(paTahap || "");
  if (t === tahapAktif.value) return true;
  if (tahapAktif.value === "atasan_1" && t === "atasan") return true;
  return false;
}

const petaApproval = computed(() => {
  const m = new Map<string, any>();
  for (const a of data.value?.approval || []) {
    if (cocokTahapIni(a.pa_tahap)) m.set(String(a.pa_nik), a);
  }
  return m;
});
const petaTolakSebelum = computed(() => {
  const m = new Map<string, any>();
  for (const a of data.value?.approval || []) {
    const t = String(a.pa_tahap || "");
    if (!cocokTahapIni(t) && t !== "hrd" && Number(a.pa_status) === 2) {
      m.set(String(a.pa_nik), a);
    }
  }
  return m;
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
  if (jenis.value === "lembur") return formatDaftarTanggalISO(t);
  return t.length === 1 ? t[0] : `${t[0]} s.d. ${t[t.length - 1]}`;
});

const teksTanggal = computed(() => {
  const t = daftarTanggal.value;
  if (t.length === 0) return "-";
  if (jenis.value === "lembur") return formatDaftarTanggalHariDMY(t);
  return formatRentangHariDMY(t[0], t[t.length - 1]);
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
  if (unik.size > 1) {
    return data.value.pl_tipe === "kolektif"
      ? "Berbeda per karyawan"
      : "Berbeda per jadwal";
  }
  return [...unik][0] || "";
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

function labelTahap(t: string) {
  if (t === "atasan") return "Atasan";
  const m = /^atasan_(\d+)$/.exec(t);
  if (m) return `Atasan ${m[1]}`;
  if (t === "manager") return "Manager";
  if (t === "direktur") return "Direktur";
  if (t === "hrd") return "HRD";
  return t;
}
function urutanTahap(t: string) {
  if (t === "atasan") return 1;
  const m = /^atasan_(\d+)$/.exec(t);
  if (m) return Number(m[1]);
  if (t === "manager") return 50;
  if (t === "direktur") return 60;
  if (t === "hrd") return 99;
  return 40;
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
  const punyaAtasan1 = list.some((a) => String(a.pa_tahap || "") === "atasan_1");
  const normTahap = (t: string) => (t === "atasan" && punyaAtasan1 ? "atasan_1" : t);

  const sorted = [...list].sort((a, b) => {
    const u = urutanTahap(normTahap(String(a.pa_tahap || ""))) - urutanTahap(normTahap(String(b.pa_tahap || "")));
    if (u !== 0) return u;
    return String(a.pa_pada || "").localeCompare(String(b.pa_pada || ""));
  });

  const perTahap = new Map<string, { tahap: string; tahapLabel: string; subMap: Map<string, any> }>();
  for (const a of sorted) {
    const tahap = normTahap(String(a.pa_tahap || ""));
    let grpTahap = perTahap.get(tahap);
    if (!grpTahap) {
      grpTahap = {
        tahap,
        tahapLabel: a.pa_tahap_label || labelTahap(tahap),
        subMap: new Map(),
      };
      perTahap.set(tahap, grpTahap);
    }

    const status = Number(a.pa_status) === 1 ? "setuju" : "tolak";
    const alasanTeks = bersihAlasan(a.pa_alasan).trim();
    const catatanTeks = bersihAlasan(a.pa_catatan).trim();
    const by = String(a.pa_by || "").trim();
    const pada = String(a.pa_pada || "").trim();
    const kunci = [tahap, status, alasanTeks, catatanTeks, by, pada].join("|");

    let sub = grpTahap.subMap.get(kunci);
    if (!sub) {
      const autoAcc = status === "setuju" && catatanTeks.startsWith("Disetujui otomatis (");
      sub = {
        kunci,
        status,
        statusLabel: status === "setuju" ? (autoAcc ? "Disetujui otomatis" : "Setuju") : "Tolak",
        oleh: labelOlehApproval(a),
        pada: formatWaktuPada(a.pa_pada),
        padaRaw: pada,
        alasan: alasanTeks,
        catatan: catatanTeks,
        karyawan: [] as string[],
      };
      grpTahap.subMap.set(kunci, sub);
    }
    sub.karyawan.push(labelKaryawanApproval(a));
  }

  const hasil: any[] = [...perTahap.values()].map((t) => {
    const subBlok = [...t.subMap.values()].sort((a, b) => {
      if (a.status !== b.status) return a.status === "setuju" ? -1 : 1;
      return String(a.padaRaw || "").localeCompare(String(b.padaRaw || ""));
    });
    const nSetuju = subBlok
      .filter((s) => s.status === "setuju")
      .reduce((sum, s) => sum + s.karyawan.length, 0);
    const nTolak = subBlok
      .filter((s) => s.status === "tolak")
      .reduce((sum, s) => sum + s.karyawan.length, 0);

    let badgeText: string;
    let badgeClass: string;
    if (nSetuju > 0 && nTolak > 0) {
      badgeText = `${nSetuju} Setuju · ${nTolak} Tolak`;
      badgeClass = "badge-campur";
    } else if (subBlok.length === 1) {
      const s = subBlok[0];
      badgeText = `${s.statusLabel}${s.karyawan.length > 1 ? ` · ${s.karyawan.length} Orang` : ""}`;
      badgeClass = s.status === "setuju" ? "badge-diterima" : "badge-ditolak";
    } else if (nSetuju > 0) {
      badgeText = `Setuju · ${nSetuju} Orang`;
      badgeClass = "badge-diterima";
    } else {
      badgeText = `Tolak · ${nTolak} Orang`;
      badgeClass = "badge-ditolak";
    }

    return {
      kunci: t.tahap,
      tahap: t.tahap,
      tahapLabel: t.tahapLabel,
      visual: nSetuju > 0 ? "done" : "rejected",
      badgeText,
      badgeClass,
      subBlok,
      keterangan: "",
    };
  });

  // Sertakan tahap yang dilewati (di bawah auto-ACC atau dilompati HRD langsung) agar konsisten dengan HRIS & Riwayat.
  let maxAutoAccOrder = 0;
  for (const a of sorted) {
    if (Number(a.pa_status) === 1 && bersihAlasan(a.pa_catatan).trim().startsWith("Disetujui otomatis (")) {
      maxAutoAccOrder = Math.max(maxAutoAccOrder, urutanTahap(normTahap(String(a.pa_tahap || ""))));
    }
  }
  const hrdSudahProses = perTahap.has("hrd");
  const myNik = String(auth.profil?.nik || "").trim();
  if (maxAutoAccOrder > 0 || hrdSudahProses) {
    const rantai: any[] = data.value?.rantai || [];
    const nonMgrCount = rantai.filter((x) => !x.is_manager).length;
    for (const n of rantai) {
      const tahap = String(n.tahap || "");
      if (!tahap || perTahap.has(tahap)) continue;
      const isDilewatiAtasan = maxAutoAccOrder > 0 && urutanTahap(tahap) < maxAutoAccOrder;
      if (!isDilewatiAtasan && !hrdSudahProses) continue;
      const jab = formatNama(n.jab_nama) || "Atasan";
      const tahapLabel = n.is_manager
        ? "Manager"
        : nonMgrCount <= 1
          ? jab
          : `Atasan ${n.level || 1} (${jab})`;
      const base = formatNama(n.nama) || String(n.nik || "").trim();
      const target = base && myNik && String(n.nik || "").trim() === myNik ? `${base} (Anda)` : base;
      const ket = isDilewatiAtasan
        ? "Diajukan oleh atasan lebih tinggi"
        : "Diproses langsung oleh HRD tanpa melalui tahap ini";
      hasil.push({
        kunci: `${isDilewatiAtasan ? "dilewati" : "langsung_hrd"}:${tahap}`,
        tahap,
        tahapLabel,
        visual: "stopped",
        badgeText: isDilewatiAtasan ? "Dilewati" : "Langsung HRD",
        badgeClass: "badge-netral",
        subBlok: [],
        keterangan: target ? `${target} · ${ket}` : ket,
      });
    }
    hasil.sort((a, b) => urutanTahap(a.tahap) - urutanTahap(b.tahap));
  }

  return hasil;
});
function bersihAlasan(v: unknown) {
  return String(v || "").replace(/^[12]\.\s*/, "");
}

function sudahDiputuskan(nik: string) {
  const key = String(nik);
  return petaApproval.value.has(key) || petaTolakSebelum.value.has(key);
}
function statusKaryawan(nik: string) {
  const key = String(nik);
  const a = petaApproval.value.get(key);
  if (a) return Number(a.pa_status) === 1 ? "Disetujui" : "Ditolak";
  if (petaTolakSebelum.value.has(key)) return "Ditolak tahap sebelumnya";
  return "";
}
function badgeKaryawan(nik: string) {
  return statusKaryawan(nik) === "Disetujui" ? "badge-diterima" : "badge-ditolak";
}

function toggle(nik: string) {
  if (!bisaProses.value || sudahDiputuskan(nik)) return;
  const i = dipilih.value.indexOf(nik);
  if (i >= 0) dipilih.value = dipilih.value.filter((x) => x !== nik);
  else dipilih.value = [...dipilih.value, nik];
}
function pilihSemua() {
  dipilih.value = daftar.value
    .map((k) => String(k.nik))
    .filter((n) => !sudahDiputuskan(n));
}

async function muat() {
  memuat.value = true;
  galat.value = "";
  pesanDataBerubah.value = "";
  try {
    const { data: res } = await api.get(
      `/approval/${peran.value}/${jenis.value}/${encodeURIComponent(tiket.value)}`
    );
    data.value = res.data;
    dipilih.value = (data.value.daftar_karyawan || [])
      .map((k: any) => String(k.nik))
      .filter((n: string) => !sudahDiputuskan(n));
    await muatLampiran();
  } catch (err) {
    galat.value = pesanError(err);
    data.value = null;
  } finally {
    memuat.value = false;
  }
}

function buatTautanWaBerikutnya(jumlahKaryawan?: number): string {
  const d = data.value;
  const n = nextApprover.value;
  if (!d || !n) return "";
  return buatUrlWhatsapp({
    jenis: jenis.value === "lembur" ? "Lembur" : "Izin",
    tiket: tiket.value,
    tipe: (jenis.value === "ijin" ? d.pj_tipe : d.pl_tipe) === "kolektif" ? "kolektif" : "mandiri",
    status: n.is_manager ? "menunggu_manager" : "menunggu_atasan",
    pengajuNama: d.pengaju?.nama || "",
    pengajuNik: String(d.pengaju?.nik || ""),
    diteruskanOlehNama: auth.profil?.nama || "",
    penerimaNama: n.nama || null,
    penerimaJenkel: n.jenkel ?? null,
    tanggal: teksTanggalIso.value,
    jenisIzin: jenis.value === "ijin" ? String(d.jenis_nama || "") : undefined,
    rincian: jenis.value === "lembur" ? String(d.jenis_nama || "") : undefined,
    alasan: String(d.pj_alasan || "").trim(),
    jumlahKaryawan: jumlahKaryawan || jumlahDisetujuiTahap.value || daftar.value.length,
    adaLampiran: daftarLampiran.value.length > 0,
    panggilan:
      jenis.value === "lembur" &&
      daftar.value.some((k: any) => (k.rincian || []).some((r: any) => Boolean(r.panggilan))),
    hariLibur:
      jenis.value === "lembur" &&
      daftar.value.some((k: any) => (k.rincian || []).some((r: any) => Boolean(r.hari_libur))),
  });
}

function bagikanBerikutnya() {
  const url = buatTautanWaBerikutnya(jumlahDisetujuiTahap.value || daftar.value.length);
  if (!url) return;
  window.open(url, "_blank", "noopener");
}

async function kirim(aksi: "setuju" | "tolak") {
  if (proses.value || !bisaProses.value) return;
  if (dipilih.value.length === 0) {
    toast.error(
      aksi === "setuju"
        ? "Pilih minimal satu karyawan yang disetujui."
        : "Pilih minimal satu karyawan yang ditolak."
    );
    return;
  }
  if (aksi === "tolak" && !alasan.value) {
    toast.error("Alasan penolakan wajib dipilih.");
    return;
  }

  const akanBukaWa = aksi === "setuju" && perluTeruskanBerikutnya.value;
  const jumlahAksi = dipilih.value.length;
  const urlWaSiap = akanBukaWa ? buatTautanWaBerikutnya(jumlahAksi) : "";

  proses.value = true;
  galat.value = "";
  pesanDataBerubah.value = "";
  try {
    const body: Record<string, unknown> = {
      aksi,
      catatan: catatan.value.trim(),
      niks: dipilih.value,
      expected_diedit_pada: dieditPada.value || null,
      expected_hrd_ubah_pada:
        (jenis.value === "ijin" ? data.value?.pj_hrd_ubah_pada : data.value?.pl_hrd_ubah_pada) || null,
    };
    if (aksi === "tolak") body.alasan = alasan.value;

    const { data: res } = await api.post(
      `/approval/${peran.value}/${jenis.value}/${encodeURIComponent(tiket.value)}`,
      body
    );
    const teksSukses = res.message || "Keputusan tersimpan";
    modeTolak.value = false;
    catatan.value = "";
    if (akanBukaWa && urlWaSiap) {
      actionModal.tampilkan({
        variant: "success",
        judul: "Persetujuan Berhasil Disimpan",
        tiket: tiket.value,
        pesan: teksSukses,
        waUrl: urlWaSiap,
        countdownDetik: 3,
      });
    } else if (aksi === "tolak") {
      actionModal.tampilkan({
        variant: "danger",
        judul: "Pengajuan Ditolak",
        tiket: tiket.value,
        pesan: teksSukses,
        autoCloseMs: 2200,
      });
    } else {
      actionModal.tampilkan({
        variant: "success",
        judul: "Pengajuan Disetujui",
        tiket: tiket.value,
        pesan: teksSukses,
        autoCloseMs: 2200,
      });
    }
    await muat();
    await Promise.allSettled([auth.muatNotifikasi(), auth.muatDashboard()]);
  } catch (err: any) {
    const teks = pesanError(err);
    const adalahStale = err?.response?.status === 409 && /diperbarui/i.test(teks);
    if (adalahStale) {
      pesanDataBerubah.value = teks;
      await nextTick();
      staleBannerEl.value?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      toast.error(teks);
    }
  } finally {
    proses.value = false;
  }
}

async function muatUlangStale() {
  await muat();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function muatSaatKembaliAktif() {
  if (
    document.hidden ||
    memuat.value ||
    proses.value ||
    modeTolak.value ||
    catatan.value.trim() ||
    pesanDataBerubah.value
  ) {
    return;
  }
  void muat();
}

onMounted(() => {
  void muat();
  document.addEventListener("visibilitychange", muatSaatKembaliAktif);
});
onUnmounted(() => {
  document.removeEventListener("visibilitychange", muatSaatKembaliAktif);
  kosongkanLampiran();
});
</script>
