<template>
  <div>
    <!-- Tab utama: Daftar Pengajuan (default) vs Dokumen Terbit -->
    <div class="tab-bar is-sliding" :class="{ 'is-second': tab === 'dokumen' }">
      <span class="tab-slider" aria-hidden="true" />
      <button type="button" :class="{ aktif: tab === 'pengajuan' }" @click="gantiTab('pengajuan')">
        Daftar Pengajuan
      </button>
      <button type="button" :class="{ aktif: tab === 'dokumen' }" @click="gantiTab('dokumen')">
        Dokumen Terbit
      </button>
    </div>

    <div v-if="galat" class="notif notif-gagal">
      {{ galat }}
      <button class="tautan-kecil" @click="muat">Coba lagi</button>
    </div>

    <!-- ── KONTEN TAB (dengan transisi geser horizontal) ── -->
    <div class="tab-slide-stage">
    <Transition :name="arahTab" mode="out-in">
      <div v-if="tab === 'pengajuan'" key="pengajuan">
        <div
          class="tab-bar is-sliding is-three is-sub"
          :class="{ 'is-second': jenis === 'ijin', 'is-third': jenis === 'lembur' }"
        >
          <span class="tab-slider" aria-hidden="true" />
          <button type="button" :class="{ aktif: jenis === 'semua' }" @click="gantiJenis('semua')">Semua</button>
          <button type="button" :class="{ aktif: jenis === 'ijin' }" @click="gantiJenis('ijin')">Izin</button>
          <button type="button" :class="{ aktif: jenis === 'lembur' }" @click="gantiJenis('lembur')">Lembur</button>
        </div>

        <div class="kartu ringkas-approval">
          <div :class="{ 'is-multiline': ketMultiline }">
            <div class="angka">{{ totalPengajuan }}</div>
            <div ref="ketEl" class="ket">pengajuan yang melibatkan Anda</div>
          </div>
          <FilterSheet
            v-model="filter"
            :status-options="opsiStatus"
            @change="muatPengajuan(1)"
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

        <div class="tab-slide-stage">
          <Transition :name="arahJenis" mode="out-in">
            <div :key="jenis">
              <Transition name="tab-fade" mode="out-in">
                <div v-if="memuat && rows.length === 0" key="loading" class="skeleton-stack" aria-busy="true" aria-label="Memuat pengajuan">
                  <div v-for="n in 3" :key="n" class="skeleton-card">
                    <div class="skeleton-row">
                      <div class="skeleton" style="width: 56px; height: 20px" />
                      <div class="skeleton" style="width: 112px; height: 22px" />
                    </div>
                    <div class="skeleton" style="width: 48%; height: 16px" />
                    <div class="skeleton" style="width: 78%; height: 13px" />
                  </div>
                </div>

                <div v-else key="content" class="list-stage" :class="{ 'is-refreshing': memuat }">
                <div
                  v-for="p in rows"
                  :key="`${p.jenis}-${p.tiket}`"
                  class="daftar-item item-klik tiket-card"
                  @click="buka(p)"
                >
                  <div class="atas">
                    <span class="type-tag" :class="p.jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
                      {{ p.jenis_label }}
                    </span>
                    <StatusBadge
                      size="sm"
                      :status="p.status"
                      :label="p.status === 'dibatalkan' ? (p.dibatalkan_oleh_hrd ? 'Dibatalkan oleh HRD' : 'Dibatalkan oleh Pengaju') : p.status_label"
                    />
                  </div>

                  <div class="tiket-kode">{{ p.tiket }}</div>

                  <div class="tiket-body-row">
                    <div class="tiket-body-main">
                      <div class="tiket-judul">
                        <span>{{ p.jenis_nama || p.jenis_label }}</span>
                        <span v-if="p.jenis === 'lembur' && (p.ada_biasa || !p.ada_panggilan)" class="tag-biasa">Biasa</span>
                        <span v-if="p.jenis === 'lembur' && p.ada_panggilan" class="tag-panggilan">Panggilan</span>
                      </div>

                      <div class="meta">
                        {{ rentang(p) }}
                        · {{ p.tipe === "kolektif" ? `Kolektif (${p.jumlah_karyawan} orang)` : "Mandiri" }}
                        <template v-if="!p.saya_pengaju">
                          · Pengaju: {{ formatNama(p.pengaju_nama) || p.pengaju_nik }}
                        </template>
                      </div>
                      <div class="meta" v-if="p.nomor_dokumen">Dokumen: {{ p.nomor_dokumen }}</div>
                    </div>

                    <button
                      v-if="p.bisa_edit"
                      type="button"
                      class="tiket-aksi-edit"
                      @click.stop="edit(p)"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                      <span>Edit</span>
                    </button>
                  </div>

                  <div class="tiket-foot">
                    <span class="waktu tabular-nums">Diajukan {{ waktu(p.tanggal_buat) }}</span>
                    <span class="tiket-aksi-detail">
                      Lihat detail
                      <Icon name="chevron-right" size="sm" />
                    </span>
                  </div>
                </div>

                <div v-if="rows.length === 0" class="kosong">
                  Belum ada pengajuan untuk NIK Anda. Pengajuan kolektif juga akan tampil di sini
                  bila NIK Anda didaftarkan.
                </div>

                <AppPagination
                  :page="halamanPengajuan"
                  :total-pages="totalHalamanPengajuan"
                  :total="totalPengajuan"
                  :per-page="PER_PAGE"
                  :item-count="rows.length"
                  :loading="memuat"
                  @change="pindahHalamanPengajuan"
                />
                </div>
              </Transition>
            </div>
          </Transition>
        </div>
      </div>

      <div v-else key="dokumen">
        <div class="tab-bar is-sliding is-sub" :class="{ 'is-second': jenisDokumen === 'lembur' }">
          <span class="tab-slider" aria-hidden="true" />
          <button type="button" :class="{ aktif: jenisDokumen === 'ijin' }" @click="gantiJenisDokumen('ijin')">
            Izin (IJN)
          </button>
          <button type="button" :class="{ aktif: jenisDokumen === 'lembur' }" @click="gantiJenisDokumen('lembur')">
            Lembur (SPL)
          </button>
        </div>

        <div class="kartu" style="padding: 10px 12px">
          <div class="rentang-compact">
            <div>
              <span class="rentang-compact-lbl">Dari</span>
              <AppDateTimeInput v-model="filterTanggal.dari" type="date" @change="muatDokumen(1)" />
            </div>
            <div>
              <span class="rentang-compact-lbl">Sampai</span>
              <AppDateTimeInput v-model="filterTanggal.sampai" type="date" @change="muatDokumen(1)" />
            </div>
          </div>
        </div>

        <div class="tab-slide-stage">
          <Transition :name="arahDokumen" mode="out-in">
            <div :key="jenisDokumen">
              <Transition name="tab-fade" mode="out-in">
                <div v-if="memuat && dokumen.length === 0" key="loading" class="skeleton-stack" aria-busy="true" aria-label="Memuat dokumen terbit">
                  <div v-for="n in 3" :key="n" class="skeleton-card">
                    <div class="skeleton-row">
                      <div class="skeleton" style="width: 56px; height: 20px" />
                      <div class="skeleton" style="width: 72px; height: 22px" />
                    </div>
                    <div class="skeleton" style="width: 52%; height: 16px" />
                    <div class="skeleton" style="width: 74%; height: 13px" />
                  </div>
                </div>

                <div v-else key="content" class="list-stage" :class="{ 'is-refreshing': memuat }">
                <template v-if="jenisDokumen === 'ijin'">
                  <div v-for="x in dokumen" :key="x.nomor" class="daftar-item tiket-card">
                    <div class="atas">
                      <span class="type-tag tag-izin">Izin</span>
                      <StatusBadge size="sm" status="terbit" label="Terbit" />
                    </div>
                    <div class="tiket-kode">{{ x.nomor }}</div>
                    <div v-if="x.jenis_nama" class="tiket-judul">{{ x.jenis_nama }}</div>
                    <div class="meta">
                      {{ formatTanggalDMY(x.tanggal) }}
                      <template v-if="x.keterangan_label"> · {{ x.keterangan_label }}</template>
                      <template v-if="x.jam && x.jam !== '00:00:00'"> · {{ x.jam }} - {{ x.jam2 }}</template>
                    </div>
                    <div class="meta" v-if="x.alasan">Alasan: {{ x.alasan }}</div>
                    <div class="meta" v-if="x.no_tiket">Tiket: {{ x.no_tiket }}</div>
                  </div>
                  <div v-if="dokumen.length === 0" class="kosong">Belum ada dokumen izin terbit.</div>
                </template>

                <template v-else>
                  <div v-for="(x, i) in dokumen" :key="`${x.nomor}-${i}`" class="daftar-item tiket-card">
                    <div class="atas">
                      <span class="type-tag tag-lembur">Lembur</span>
                      <StatusBadge size="sm" status="terbit" label="Terbit" />
                    </div>
                    <div class="tiket-kode">{{ x.nomor }}</div>
                    <div v-if="x.jenis_kerja || x.panggilan" class="tiket-judul">
                      <span>{{ x.jenis_kerja || "Lembur" }}</span>
                      <span v-if="x.panggilan" class="tag-panggilan">Panggilan</span>
                    </div>
                    <div class="meta">
                      {{ formatTanggalDMY(x.tanggal) }} · {{ x.jam_mulai }} - {{ x.jam_akhir }}
                      <template v-if="!x.panggilan"> · Biasa</template>
                    </div>
                    <div class="meta" v-if="x.keterangan">Keterangan: {{ x.keterangan }}</div>
                    <div class="meta">{{ x.bagian || "-" }} · {{ x.pabrik }}</div>
                  </div>
                  <div v-if="dokumen.length === 0" class="kosong">Belum ada dokumen lembur terbit.</div>
                </template>

                <AppPagination
                  :page="halaman"
                  :total-pages="totalHalaman"
                  :total="totalDokumen"
                  :per-page="PER_PAGE"
                  :item-count="dokumen.length"
                  :loading="memuat"
                  @change="pindahHalamanDokumen"
                />
                </div>
              </Transition>
            </div>
          </Transition>
        </div>
      </div>
    </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { pesanError } from "@/api/axios";
import AppDateTimeInput from "@/components/AppDateTimeInput.vue";
import AppPagination from "@/components/AppPagination.vue";
import FilterSheet, { type FilterState } from "@/components/FilterSheet.vue";
import Icon from "@/components/Icons.vue";
import StatusBadge from "@/components/StatusBadge.vue";
import {
  BULAN_PENUH,
  OPSI_PERIODE,
  formatDaftarTanggalDMY,
  formatNama,
  formatRentangDMY,
  formatTanggalDMY,
} from "@/utils/periode";

const opsiStatus = [
  { value: "", label: "Semua status" },
  { value: "menunggu_atasan", label: "Menunggu Atasan" },
  { value: "menunggu_manager", label: "Menunggu Manager" },
  { value: "menunggu_hrd", label: "Menunggu HRD" },
  { value: "diterima", label: "Diterima" },
  { value: "sebagian", label: "Diterima Sebagian" },
  { value: "ditolak", label: "Ditolak" },
  { value: "dibatalkan", label: "Dibatalkan" },
];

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

const route = useRoute();
const router = useRouter();

const tab = ref<"pengajuan" | "dokumen">("pengajuan");
const jenis = ref<"semua" | "ijin" | "lembur">("semua");
const jenisDokumen = ref<"ijin" | "lembur">("ijin");
type ArahSlide = "tab-slide-left" | "tab-slide-right";
const arahTab = ref<ArahSlide>("tab-slide-left");
const arahJenis = ref<ArahSlide>("tab-slide-left");
const arahDokumen = ref<ArahSlide>("tab-slide-left");
const URUTAN_JENIS: Record<"semua" | "ijin" | "lembur", number> = {
  semua: 0,
  ijin: 1,
  lembur: 2,
};
const filter = ref<FilterState>({ status: "", kode: "", dari: "", sampai: "" });
const filterTanggal = reactive({ dari: "", sampai: "" });

const filterAktifLabel = computed(() => {
  const list: { kunci: "status" | "periode"; teks: string }[] = [];
  if (filter.value.status) {
    const lbl = opsiStatus.find((o) => o.value === filter.value.status)?.label || filter.value.status;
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
  void muatPengajuan();
}

const PER_PAGE = 10;
const rows = ref<any[]>([]);
const dokumen = ref<any[]>([]);
const halamanPengajuan = ref(1);
const totalHalamanPengajuan = ref(1);
const totalPengajuan = ref(0);
const halaman = ref(1);
const totalHalaman = ref(1);
const totalDokumen = ref(0);
const memuat = ref(false);
const galat = ref("");

function waktu(v: any) {
  const s = String(v || "");
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (!m) return s.slice(0, 10) || "-";
  return `${Number(m[3])} ${BULAN_PENUH[Number(m[2]) - 1]} ${m[1]} ${m[4]}:${m[5]}`;
}
function rentang(p: any) {
  if (Array.isArray(p.tanggal_list) && p.tanggal_list.length > 0) {
    return formatDaftarTanggalDMY(p.tanggal_list);
  }
  return formatRentangDMY(p.tanggal_mulai, p.tanggal_akhir);
}

function buka(p: any) {
  router.push({ name: "tracking-detail", params: { jenis: p.jenis, tiket: p.tiket } });
}

function edit(p: any) {
  router.push({
    name: p.jenis === "lembur" ? "pengajuan-lembur" : "pengajuan-izin",
    query: { edit: p.tiket },
  });
}

let sedangSinkronQuery = false;

function sinkronQuery(targetPage: number) {
  const q: Record<string, string> = {};
  if (tab.value === "dokumen") {
    q.tab = "dokumen";
    q.jenis = jenisDokumen.value;
  } else {
    if (jenis.value !== "semua") q.jenis = jenis.value;
    if (filter.value.status) q.status = filter.value.status;
    if (filter.value.kode) q.kode = filter.value.kode;
    if (filter.value.dari) q.dari = filter.value.dari;
    if (filter.value.sampai) q.sampai = filter.value.sampai;
  }
  if (targetPage > 1) q.page = String(targetPage);
  const sama =
    String(route.query.tab || "") === (q.tab || "") &&
    String(route.query.jenis || "") === (q.jenis || "") &&
    String(route.query.status || "") === (q.status || "") &&
    String(route.query.kode || "") === (q.kode || "") &&
    String(route.query.dari || "") === (q.dari || "") &&
    String(route.query.sampai || "") === (q.sampai || "") &&
    String(route.query.page || "") === (q.page || "");
  if (!sama) {
    sedangSinkronQuery = true;
    void router.replace({ query: q }).finally(() => {
      sedangSinkronQuery = false;
    });
  }
}

async function muatPengajuan(hal?: unknown) {
  const target = typeof hal === "number" && hal > 0 ? hal : 1;
  memuat.value = true;
  galat.value = "";
  halamanPengajuan.value = target;
  sinkronQuery(target);
  try {
    const params: Record<string, unknown> = {
      jenis: jenis.value,
      status: filter.value.status,
      page: target,
      per_page: PER_PAGE,
    };
    if (filter.value.dari) params.dari = filter.value.dari;
    if (filter.value.sampai) params.sampai = filter.value.sampai;
    const { data } = await api.get("/tracking/pengajuan", { params });
    rows.value = data.data.rows || [];
    totalPengajuan.value = Number(data.data.pagination?.total ?? rows.value.length);
    totalHalamanPengajuan.value = Math.max(1, Number(data.data.pagination?.last_page || 1));
  } catch (err) {
    galat.value = pesanError(err);
    rows.value = [];
    totalPengajuan.value = 0;
    totalHalamanPengajuan.value = 1;
  } finally {
    memuat.value = false;
  }
}

async function muatDokumen(hal?: unknown) {
  const target = typeof hal === "number" && hal > 0 ? hal : 1;
  memuat.value = true;
  galat.value = "";
  halaman.value = target;
  try {
    const params: Record<string, unknown> = { page: target, per_page: PER_PAGE };
    if (filterTanggal.dari) params.start_date = filterTanggal.dari;
    if (filterTanggal.sampai) params.end_date = filterTanggal.sampai;
    const url = jenisDokumen.value === "lembur" ? "/riwayat/lembur" : "/riwayat/ijin";
    const { data } = await api.get(url, { params });
    dokumen.value = data.data || [];
    totalDokumen.value = Number(data.pagination?.total ?? dokumen.value.length);
    totalHalaman.value = Math.max(1, Number(data.pagination?.last_page || 1));
  } catch (err) {
    galat.value = pesanError(err);
    dokumen.value = [];
    totalDokumen.value = 0;
    totalHalaman.value = 1;
  } finally {
    memuat.value = false;
  }
}

function pindahHalamanPengajuan(hal: number) {
  window.scrollTo({ top: 0, behavior: "smooth" });
  void muatPengajuan(hal);
}

function pindahHalamanDokumen(hal: number) {
  window.scrollTo({ top: 0, behavior: "smooth" });
  void muatDokumen(hal);
}

function muat() {
  if (tab.value === "dokumen") void muatDokumen(1);
  else void muatPengajuan(1);
}

function gantiTab(t: "pengajuan" | "dokumen") {
  if (tab.value === t) return;
  arahTab.value = t === "dokumen" ? "tab-slide-left" : "tab-slide-right";
  tab.value = t;
  muat();
}

function gantiJenis(j: "semua" | "ijin" | "lembur") {
  if (jenis.value === j) return;
  arahJenis.value = URUTAN_JENIS[j] > URUTAN_JENIS[jenis.value] ? "tab-slide-left" : "tab-slide-right";
  jenis.value = j;
  void muatPengajuan(1);
}

function gantiJenisDokumen(j: "ijin" | "lembur") {
  if (jenisDokumen.value === j) return;
  arahDokumen.value = j === "lembur" ? "tab-slide-left" : "tab-slide-right";
  jenisDokumen.value = j;
  void muatDokumen(1);
}

function terapkanQuery() {
  const qTab = String(route.query.tab || "");
  const qJenis = String(route.query.jenis || "");
  tab.value = qTab === "dokumen" ? "dokumen" : "pengajuan";
  if (qJenis === "ijin" || qJenis === "lembur") {
    jenis.value = qJenis;
    jenisDokumen.value = qJenis;
  } else {
    jenis.value = "semua";
  }
  filter.value = {
    status: String(route.query.status || ""),
    kode: String(route.query.kode || "") as FilterState["kode"],
    dari: String(route.query.dari || ""),
    sampai: String(route.query.sampai || ""),
  };
  return Math.max(1, parseInt(String(route.query.page || "1"), 10) || 1);
}

onMounted(() => {
  const halAwal = terapkanQuery();
  if (tab.value === "dokumen") void muatDokumen(halAwal);
  else void muatPengajuan(halAwal);
});

watch(
  () => [route.query.tab, route.query.jenis],
  () => {
    if (sedangSinkronQuery) return;
    const halAwal = terapkanQuery();
    if (tab.value === "dokumen") void muatDokumen(halAwal);
    else void muatPengajuan(halAwal);
  }
);
</script>
