<template>
  <div>
    <div v-if="punyaKedua" class="tab-bar is-sliding" :class="{ 'is-second': peran === 'manager' }">
      <span class="tab-slider" aria-hidden="true" />
      <button type="button" :class="{ aktif: peran === 'atasan' }" @click="gantiPeran('atasan')">
        <span>Sebagai Atasan</span>
        <span v-if="ringkasanPeran.atasan > 0" class="tab-badge tabular-nums">
          {{ ringkasanPeran.atasan > 99 ? "99+" : ringkasanPeran.atasan }}
        </span>
      </button>
      <button type="button" :class="{ aktif: peran === 'manager' }" @click="gantiPeran('manager')">
        <span>Sebagai Manager</span>
        <span v-if="ringkasanPeran.manager > 0" class="tab-badge tabular-nums">
          {{ ringkasanPeran.manager > 99 ? "99+" : ringkasanPeran.manager }}
        </span>
      </button>
    </div>

    <div class="tab-bar is-sliding" :class="{ 'is-second': jenis === 'lembur', 'is-sub': punyaKedua }">
      <span class="tab-slider" aria-hidden="true" />
      <button type="button" :class="{ aktif: jenis === 'ijin' }" @click="gantiJenis('ijin')">
        <span>Izin</span>
        <span v-if="ringkasanJenis.ijin > 0" class="tab-badge tabular-nums">
          {{ ringkasanJenis.ijin > 99 ? "99+" : ringkasanJenis.ijin }}
        </span>
      </button>
      <button type="button" :class="{ aktif: jenis === 'lembur' }" @click="gantiJenis('lembur')">
        <span>Lembur</span>
        <span v-if="ringkasanJenis.lembur > 0" class="tab-badge tabular-nums">
          {{ ringkasanJenis.lembur > 99 ? "99+" : ringkasanJenis.lembur }}
        </span>
      </button>
    </div>

    <div v-if="galat" class="notif notif-gagal">
      {{ galat }}
      <button class="tautan-kecil" @click="muat">Coba lagi</button>
    </div>

    <div v-if="pesanBulk" class="notif" :class="bulkAdaGagal ? 'notif-peringatan' : 'notif-sukses'">
      {{ pesanBulk }}
      <button type="button" class="tautan-kecil" @click="pesanBulk = ''">Tutup</button>
    </div>

    <div class="kartu ringkas-approval">
      <div :class="{ 'is-multiline': ketMultiline }">
        <div class="angka">{{ ringkasan }}</div>
        <div ref="ketEl" class="ket">menunggu persetujuan Anda</div>
      </div>
      <FilterSheet
        v-model="filter"
        :status-options="opsiStatus"
        @change="muat"
      />
    </div>
    <div v-if="filterAktifLabel.length" class="filter-aktif-bar">
      <button
        v-for="item in filterAktifLabel"
        :key="item.kunci"
        type="button"
        class="filter-chip-aktif"
        :aria-label="`Hapus filter ${item.teks}`"
        @click="hapusFilter(item.kunci)"
      >
        <span>{{ item.teks }}</span>
        <svg class="filter-chip-x" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>

    <div class="list-meta-row">
      <div class="waktu tabular-nums">
        <template v-if="totalData > 0">
          Menampilkan {{ (halaman - 1) * PER_PAGE + 1 }}–{{ Math.min(totalData, (halaman - 1) * PER_PAGE + rows.length) }} dari {{ totalData }} pengajuan
        </template>
        <template v-else>Menampilkan 0 pengajuan</template>
      </div>

      <label v-if="barisBisaDipilih.length > 0" class="select-all-toggle">
        <input
          type="checkbox"
          :checked="semuaTerpilih"
          :indeterminate.prop="terpilih.length > 0 && !semuaTerpilih"
          :disabled="memprosesBulk"
          @change="togglePilihSemua"
        />
        <span>Pilih Semua ({{ barisBisaDipilih.length }})</span>
      </label>
    </div>

    <Transition name="tab-fade" mode="out-in">
      <div :key="`${peran}-${jenis}`">
        <Transition name="tab-fade" mode="out-in">
          <div v-if="memuat && rows.length === 0" key="loading" class="skeleton-stack" aria-busy="true" aria-label="Memuat pengajuan">
            <div v-for="n in 3" :key="n" class="skeleton-card">
              <div class="skeleton-row">
                <div class="skeleton" style="width: 56px; height: 20px" />
                <div class="skeleton" style="width: 118px; height: 22px" />
              </div>
              <div class="skeleton" style="width: 50%; height: 16px" />
              <div class="skeleton" style="width: 80%; height: 13px" />
            </div>
          </div>
          <div v-else key="content" class="list-stage" :class="{ 'is-refreshing': memuat }">
          <div
            v-for="row in rows"
            :key="tiket(row)"
            class="daftar-item item-klik tiket-card"
            :class="{ 'is-selected': terpilih.includes(tiket(row)) }"
            @click="buka(row)"
          >
            <div class="atas">
              <div class="atas-kiri">
                <label
                  v-if="terpilih.length > 0 && bisaDipilih(row)"
                  class="tiket-check"
                  :aria-label="`Pilih pengajuan ${tiket(row)}`"
                  @click.stop
                >
                  <input
                    type="checkbox"
                    :checked="terpilih.includes(tiket(row))"
                    :disabled="memprosesBulk"
                    @change="togglePilih(tiket(row))"
                  />
                </label>
                <span class="type-tag" :class="jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
                  {{ jenis === "lembur" ? "Lembur" : "Izin" }}
                </span>
              </div>
              <StatusBadge size="sm" :status="statusDari(row)" :label="statusLabel(row)" />
            </div>

            <div class="tiket-kode">{{ tiket(row) }}</div>

            <div class="tiket-judul">
              <span>{{ formatNama(row.pengaju_nama) || "-" }}</span>
              <span v-if="row.pengaju_pabrik" class="tiket-judul-sub">
                · {{ row.pengaju_pabrik_nama || row.pengaju_pabrik }}
              </span>
              <span v-if="jenis === 'lembur' && (row.ada_biasa || !row.ada_panggilan)" class="tag-biasa">Biasa</span>
              <span v-if="jenis === 'lembur' && row.ada_panggilan" class="tag-panggilan">Panggilan</span>
            </div>

            <div class="meta">
              {{ row.jenis_nama || (jenis === "ijin" ? "Izin" : "Lembur") }}
              · {{ rentangTanggal(row) }}
            </div>

            <div class="tiket-foot">
              <span class="waktu">
                {{ row[tipeKey] === "kolektif" ? `Kolektif (${row.jumlah_karyawan} orang)` : "Mandiri" }}
                <template v-if="row.atasan_sekaligus_manager"> · Sebagai Atasan / Manager</template>
                <template v-if="filter.status === ''">
                  · disetujui {{ row.jumlah_disetujui || 0 }}/{{ row.jumlah_karyawan || 0 }}
                </template>
              </span>
              <span class="tiket-aksi-detail">
                Tinjau
                <Icon name="chevron-right" size="sm" />
              </span>
            </div>
          </div>
          <div v-if="rows.length === 0" class="kosong">
            {{
              filter.status === ""
                ? `Tidak ada pengajuan ${jenis} yang menunggu persetujuan Anda.`
                : `Tidak ada pengajuan ${jenis} dengan status ${
                    labelStatus[filter.status] || filter.status
                  } untuk Anda.`
            }}
          </div>
          <AppPagination
            :page="halaman"
            :total-pages="totalHalaman"
            :total="totalData"
            :per-page="PER_PAGE"
            :item-count="rows.length"
            :loading="memuat"
            @change="pindahHalaman"
          />
          </div>
        </Transition>
      </div>
    </Transition>

    <Transition name="tab-fade">
      <div v-if="terpilih.length > 0" class="bulk-bar" role="region" aria-label="Aksi persetujuan massal">
        <div class="bulk-bar-info">
          <strong class="tabular-nums">{{ terpilih.length }}</strong>
          <span>{{ jenis === "lembur" ? "lembur" : "izin" }} dipilih</span>
        </div>
        <div class="bulk-bar-actions">
          <button type="button" class="bulk-btn-batal" :disabled="memprosesBulk" @click="terpilih = []">
            Batal
          </button>
          <button type="button" class="bulk-btn-setuju" :disabled="memprosesBulk" @click="bukaKonfirmasiBulk">
            Setujui Terpilih
          </button>
        </div>
      </div>
    </Transition>

    <div v-if="modalBulkOpen" class="bulk-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="bulk-modal-title" @click.self="!memprosesBulk && (modalBulkOpen = false)">
      <div class="bulk-modal">
        <h3 id="bulk-modal-title" class="bulk-modal-title">Konfirmasi Persetujuan</h3>
        <p class="bulk-modal-desc">
          Anda akan menyetujui <strong>{{ terpilih.length }} pengajuan {{ jenis === "lembur" ? "Lembur" : "Izin" }}</strong> sekaligus.
        </p>
        <p v-if="jumlahKolektifTerpilih > 0" class="bulk-modal-warn">
          Termasuk <strong>{{ jumlahKolektifTerpilih }} pengajuan kolektif</strong> — seluruh peserta di dalamnya akan disetujui.
        </p>
        <div class="bulk-modal-actions">
          <button type="button" class="bulk-btn-batal" :disabled="memprosesBulk" @click="modalBulkOpen = false">
            Batal
          </button>
          <button type="button" class="bulk-btn-setuju" :disabled="memprosesBulk" @click="eksekusiBulkSetuju">
            {{ memprosesBulk ? "Memproses..." : `Ya, Setujui (${terpilih.length})` }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import api, { pesanError } from "@/api/axios";
import AppPagination from "@/components/AppPagination.vue";
import FilterSheet, { type FilterState } from "@/components/FilterSheet.vue";
import Icon from "@/components/Icons.vue";
import StatusBadge from "@/components/StatusBadge.vue";
import {
  OPSI_PERIODE,
  formatDaftarTanggalDMY,
  formatNama,
  formatRentangDMY,
  formatTanggalDMY,
} from "@/utils/periode";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const peran = computed(() => String(route.params.peran || "atasan"));
const jenis = ref<"ijin" | "lembur">("ijin");
const filter = ref<FilterState>({ status: "", kode: "", dari: "", sampai: "" });
const rows = ref<any[]>([]);
const memuat = ref(false);
const galat = ref("");
const terpilih = ref<string[]>([]);
const modalBulkOpen = ref(false);
const memprosesBulk = ref(false);
const pesanBulk = ref("");
const bulkAdaGagal = ref(false);
const halaman = ref(1);
const totalHalaman = ref(1);
const totalData = ref(0);
const ringkasanJenis = ref({ ijin: 0, lembur: 0 });
const ringkasanPeran = ref({ atasan: 0, manager: 0 });
const ringkasan = computed(() => ringkasanJenis.value[jenis.value]);
const ketEl = ref<HTMLElement | null>(null);
const ketMultiline = ref(false);

watch(ketEl, (el, _prev, onCleanup) => {
  if (!el) return;
  const cek = () => {
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 17;
    ketMultiline.value = el.getBoundingClientRect().height > lh * 1.4;
  };
  cek();
  const ro = new ResizeObserver(cek);
  ro.observe(el);
  onCleanup(() => ro.disconnect());
});

const labelStatus: Record<string, string> = {
  menunggu_atasan: "Menunggu Atasan",
  menunggu_manager: "Menunggu Manager",
  menunggu_hrd: "Menunggu HRD",
  diterima: "Diterima",
  sebagian: "Diterima Sebagian",
  ditolak: "Ditolak",
};

const opsiStatus = computed(() => [
  { value: "", label: "Menunggu Anda" },
  ...(peran.value === "atasan" ? [{ value: "menunggu_manager", label: "Menunggu Manager" }] : []),
  { value: "menunggu_hrd", label: "Menunggu HRD" },
  { value: "diterima", label: "Diterima" },
  { value: "sebagian", label: "Diterima Sebagian" },
  { value: "ditolak", label: "Ditolak" },
  { value: "all", label: "Semua status" },
]);

const filterAktifLabel = computed(() => {
  const list: { kunci: "status" | "periode"; teks: string }[] = [];
  if (filter.value.status) {
    const lbl =
      opsiStatus.value.find((o) => o.value === filter.value.status)?.label || filter.value.status;
    list.push({ kunci: "status", teks: lbl });
  }
  if (filter.value.kode || filter.value.dari || filter.value.sampai) {
    let teks = OPSI_PERIODE.find((o) => o.value === filter.value.kode)?.label || "";
    if (!teks || filter.value.kode === "custom") {
      if (filter.value.dari && filter.value.sampai) {
        teks = formatRentangDMY(filter.value.dari, filter.value.sampai);
      } else if (filter.value.dari) {
        teks = `Mulai ${formatTanggalDMY(filter.value.dari)}`;
      } else {
        teks = `s.d. ${formatTanggalDMY(filter.value.sampai)}`;
      }
    }
    list.push({ kunci: "periode", teks });
  }
  return list;
});

function hapusFilter(kunci: "status" | "periode") {
  if (kunci === "status") {
    filter.value = { ...filter.value, status: "" };
  } else {
    filter.value = { ...filter.value, kode: "", dari: "", sampai: "" };
  }
  void muat();
}

const punyaKedua = computed(
  () => auth.punyaRole("atasan") && auth.punyaRole("manager")
);
const tipeKey = computed(() => (jenis.value === "ijin" ? "pj_tipe" : "pl_tipe"));

function bisaDipilih(row: any) {
  if (filter.value.status === "") return true;
  const st = statusDari(row);
  return peran.value === "manager" ? st === "menunggu_manager" : st === "menunggu_atasan";
}

const barisBisaDipilih = computed(() => rows.value.filter(bisaDipilih));
const semuaTerpilih = computed(
  () =>
    barisBisaDipilih.value.length > 0 &&
    barisBisaDipilih.value.every((r) => terpilih.value.includes(tiket(r)))
);
const jumlahKolektifTerpilih = computed(
  () =>
    rows.value.filter(
      (r) => terpilih.value.includes(tiket(r)) && r[tipeKey.value] === "kolektif"
    ).length
);

function togglePilih(kode: string) {
  if (!kode) return;
  if (terpilih.value.includes(kode)) {
    terpilih.value = terpilih.value.filter((t) => t !== kode);
  } else {
    terpilih.value = [...terpilih.value, kode];
  }
}

function togglePilihSemua() {
  if (semuaTerpilih.value) {
    terpilih.value = [];
  } else {
    terpilih.value = barisBisaDipilih.value.map(tiket).filter(Boolean);
  }
}

function bukaKonfirmasiBulk() {
  if (terpilih.value.length === 0) return;
  modalBulkOpen.value = true;
}

async function eksekusiBulkSetuju() {
  if (memprosesBulk.value || terpilih.value.length === 0) return;
  memprosesBulk.value = true;
  pesanBulk.value = "";
  bulkAdaGagal.value = false;
  try {
    const { data } = await api.post(`/approval/${peran.value}/${jenis.value}/bulk`, {
      tikets: terpilih.value,
    });
    const gagalCount = Array.isArray(data?.data?.gagal) ? data.data.gagal.length : 0;
    bulkAdaGagal.value = gagalCount > 0;
    pesanBulk.value = data?.message || "Persetujuan selesai diproses";
    modalBulkOpen.value = false;
    terpilih.value = [];
    await muat(halaman.value);
    void auth.muatNotifikasi();
  } catch (err) {
    galat.value = pesanError(err);
    modalBulkOpen.value = false;
  } finally {
    memprosesBulk.value = false;
  }
}

function tiket(row: any) {
  return String(row.pj_tiket || row.pl_tiket || "");
}
function statusDari(row: any) {
  return String(row.pj_status || row.pl_status || "");
}
function statusLabel(row: any) {
  return row.pj_status_label || row.pl_status_label || statusDari(row);
}
function rentangTanggal(row: any) {
  if (Array.isArray(row.tanggal_list) && row.tanggal_list.length > 0) {
    return formatDaftarTanggalDMY(row.tanggal_list);
  }
  return formatRentangDMY(row.tanggal_mulai, row.tanggal_akhir);
}

const PER_PAGE = 10;

async function muatRingkasan() {
  if (peran.value !== "atasan" && peran.value !== "manager") return;
  try {
    const daftarPeran = punyaKedua.value ? ["atasan", "manager"] : [peran.value];
    const hasil = await Promise.all(
      daftarPeran.map((p) => api.get(`/approval/${p}/ringkasan`).then((r) => [p, r.data.data?.[p]] as const))
    );
    const nextPeran = { ...ringkasanPeran.value };
    for (const [p, d] of hasil) {
      const ij = Number(d?.ijin || 0);
      const lm = Number(d?.lembur || 0);
      if (p === "atasan") nextPeran.atasan = ij + lm;
      if (p === "manager") nextPeran.manager = ij + lm;
      if (p === peran.value) {
        ringkasanJenis.value = { ijin: ij, lembur: lm };
      }
    }
    ringkasanPeran.value = nextPeran;
  } catch {
    /* abaikan gagal ringkasan */
  }
}

function sinkronQuery(targetPage: number) {
  const q: Record<string, string> = { jenis: jenis.value };
  if (filter.value.status) q.status = filter.value.status;
  if (filter.value.kode) q.kode = filter.value.kode;
  if (filter.value.dari) q.dari = filter.value.dari;
  if (filter.value.sampai) q.sampai = filter.value.sampai;
  if (targetPage > 1) q.page = String(targetPage);
  const sama =
    String(route.query.jenis || "") === q.jenis &&
    String(route.query.status || "") === (q.status || "") &&
    String(route.query.kode || "") === (q.kode || "") &&
    String(route.query.dari || "") === (q.dari || "") &&
    String(route.query.sampai || "") === (q.sampai || "") &&
    String(route.query.page || "") === (q.page || "");
  if (!sama) {
    void router.replace({ query: q });
  }
}

async function muat(hal?: unknown, lewatiRingkasan = false) {
  if (peran.value !== "atasan" && peran.value !== "manager") {
    galat.value = "Peran approval tidak valid";
    return;
  }
  const target = typeof hal === "number" && hal > 0 ? hal : 1;
  memuat.value = true;
  galat.value = "";
  terpilih.value = [];
  halaman.value = target;
  sinkronQuery(target);
  try {
    const params: Record<string, unknown> = {
      status: filter.value.status,
      page: target,
      per_page: PER_PAGE,
    };
    if (filter.value.dari) params.dari = filter.value.dari;
    if (filter.value.sampai) params.sampai = filter.value.sampai;
    const { data } = await api.get(`/approval/${peran.value}/${jenis.value}`, { params });
    rows.value = data.data.rows || [];
    totalHalaman.value = Math.max(1, Number(data.data.pagination?.last_page || 1));
    totalData.value = Number(data.data.pagination?.total ?? rows.value.length);

    if (target === 1 && !lewatiRingkasan) {
      await muatRingkasan();
    }
  } catch (err) {
    galat.value = pesanError(err);
    rows.value = [];
    totalData.value = 0;
    totalHalaman.value = 1;
  } finally {
    memuat.value = false;
  }
}

async function muatAwal() {
  const qJenis = String(route.query.jenis || "").toLowerCase();
  const qStatus = String(route.query.status || "");
  const qKode = String(route.query.kode || "");
  const qDari = String(route.query.dari || "");
  const qSampai = String(route.query.sampai || "");
  const qPage = Math.max(1, parseInt(String(route.query.page || "1"), 10) || 1);
  filter.value = { status: qStatus, kode: qKode, dari: qDari, sampai: qSampai };
  await muatRingkasan();
  if (qJenis === "ijin" || qJenis === "lembur") {
    jenis.value = qJenis;
  } else if (ringkasanJenis.value.ijin === 0 && ringkasanJenis.value.lembur > 0) {
    jenis.value = "lembur";
  } else {
    jenis.value = "ijin";
  }
  await muat(qPage, true);
}

function pindahHalaman(hal: number) {
  window.scrollTo({ top: 0, behavior: "smooth" });
  void muat(hal);
}

function gantiJenis(j: "ijin" | "lembur") {
  if (jenis.value === j) return;
  jenis.value = j;
  muat();
}

function gantiPeran(p: string) {
  if (peran.value === p) return;
  router.push({ name: "approval", params: { peran: p } });
}

function buka(row: any) {
  router.push({
    name: "approval-detail",
    params: { peran: peran.value, jenis: jenis.value, tiket: tiket(row) },
  });
}

watch(peran, () => {
  if (
    peran.value === "manager" &&
    (filter.value.status === "menunggu_atasan" || filter.value.status === "menunggu_manager")
  ) {
    filter.value = { ...filter.value, status: "" };
  }
  terpilih.value = [];
  pesanBulk.value = "";
  void muatAwal();
});
onMounted(muatAwal);
</script>

<style scoped>
.list-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.list-meta-row .waktu {
  font-size: 12.5px;
  line-height: 1.3;
  min-width: 0;
}

.select-all-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--brand-primary, #1b5e9e);
  cursor: pointer;
  user-select: none;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--bg-surface, #ffffff);
  border: 1px solid var(--border-default, #cbd5e1);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  white-space: nowrap;
  flex-shrink: 0;
}

.select-all-toggle input,
.tiket-check input {
  appearance: none;
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  min-width: 18px;
  min-height: 18px;
  padding: 0;
  margin: 0;
  border-radius: 2.5px;
  border: 1.5px solid var(--border-strong, #94a3b8);
  background-color: var(--bg-surface, #ffffff);
  background-position: center;
  background-repeat: no-repeat;
  background-size: 12px 12px;
  box-shadow: none;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}

.select-all-toggle input:checked,
.tiket-check input:checked {
  background-color: var(--brand-primary, #1b5e9e);
  border-color: var(--brand-primary, #1b5e9e);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23ffffff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 8.5l3 3 6-6.5'/%3E%3C/svg%3E");
}

.select-all-toggle input:indeterminate {
  background-color: var(--brand-primary, #1b5e9e);
  border-color: var(--brand-primary, #1b5e9e);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23ffffff' stroke-width='2.4' stroke-linecap='round'%3E%3Cpath d='M3.5 8h9'/%3E%3C/svg%3E");
}

.select-all-toggle input:focus-visible,
.tiket-check input:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px rgba(27, 94, 158, 0.22);
}

.atas-kiri {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.tiket-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  margin: -8px -4px -8px -8px;
  border-radius: 8px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.tiket-card.is-selected {
  border-color: var(--brand-primary, #1b5e9e);
  box-shadow: 0 0 0 1px var(--brand-primary, #1b5e9e);
}

.bulk-bar {
  position: sticky;
  bottom: calc(68px + env(safe-area-inset-bottom));
  z-index: 25;
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--bg-surface, #ffffff);
  border: 1px solid var(--brand-primary, #1b5e9e);
  box-shadow: 0 10px 26px -6px rgba(15, 23, 42, 0.25);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.bulk-bar-info {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font-size: 13.5px;
  color: var(--text-primary, #0f172a);
}

.bulk-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.bulk-btn-batal {
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-default, #cbd5e1);
  background: transparent;
  color: var(--text-secondary, #475569);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.bulk-btn-setuju {
  padding: 8px 14px;
  border-radius: 8px;
  border: none;
  background: var(--brand-primary, #1b5e9e);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.bulk-btn-setuju:disabled,
.bulk-btn-batal:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.bulk-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(15, 23, 42, 0.52);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.bulk-modal {
  width: 100%;
  max-width: 390px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-primary, #0f172a);
  border-radius: 14px;
  padding: 18px;
  box-shadow: 0 20px 44px -12px rgba(15, 23, 42, 0.35);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bulk-modal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.bulk-modal-desc {
  margin: 0;
  font-size: 13.5px;
  color: var(--text-secondary, #475569);
  line-height: 1.45;
}

.bulk-modal-warn {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
  font-size: 12.5px;
  line-height: 1.4;
}

.bulk-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}

.notif-sukses {
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.35);
  color: #047857;
}

.notif-peringatan {
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.4);
  color: #b45309;
}
</style>
