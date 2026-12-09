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

    <div class="waktu tabular-nums" style="margin-bottom: 10px">
      <template v-if="totalData > 0">
        Menampilkan {{ (halaman - 1) * PER_PAGE + 1 }}–{{ Math.min(totalData, (halaman - 1) * PER_PAGE + rows.length) }} dari {{ totalData }} pengajuan
      </template>
      <template v-else>Menampilkan 0 pengajuan</template>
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
            @click="buka(row)"
          >
            <div class="atas">
              <span class="type-tag" :class="jenis === 'lembur' ? 'tag-lembur' : 'tag-izin'">
                {{ jenis === "lembur" ? "Lembur" : "Izin" }}
              </span>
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
  void muatAwal();
});
onMounted(muatAwal);
</script>
