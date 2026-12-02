<template>
  <!-- Mode ringkas: cocok untuk kartu di halaman riwayat -->
  <ol v-if="compact" class="stepper-compact" aria-label="Ringkasan alur persetujuan">
    <li
      v-for="(step, idx) in steps"
      :key="step.tahap || idx"
      class="compact-step"
      :class="`state-${step.state}`"
      :aria-current="step.state === 'current' ? 'step' : undefined"
    >
      <div class="compact-track">
        <span class="compact-dot" aria-hidden="true">
          <Icon v-if="step.state === 'done'" name="check" size="sm" />
          <Icon v-else-if="step.state === 'rejected'" name="x" size="sm" />
          <Icon v-else-if="step.state === 'cancelled'" name="ban" size="sm" />
          <span v-else-if="step.state === 'current'" class="compact-core" />
          <span v-else class="compact-num">{{ idx + 1 }}</span>
        </span>
        <span v-if="idx < steps.length - 1" class="compact-bar" aria-hidden="true" />
      </div>
      <span class="compact-label">{{ step.shortLabel }}</span>
    </li>
  </ol>

  <!-- Mode detail: timeline vertikal untuk halaman detail pengajuan -->
  <ol v-else class="stepper" aria-label="Alur persetujuan">
    <li
      v-for="(step, idx) in steps"
      :key="step.tahap || idx"
      class="step-item"
      :class="`step-${step.state}`"
      :aria-current="step.state === 'current' ? 'step' : undefined"
    >
      <div class="step-rail" aria-hidden="true">
        <span class="step-node">
          <Icon v-if="step.state === 'done'" name="check" size="sm" />
          <Icon v-else-if="step.state === 'rejected'" name="x" size="sm" />
          <Icon v-else-if="step.state === 'cancelled'" name="ban" size="sm" />
          <span v-else-if="step.state === 'current'" class="step-active-dot" />
          <span v-else class="step-num tabular-nums">{{ idx + 1 }}</span>
        </span>
        <span v-if="idx < steps.length - 1" class="step-line" />
      </div>

      <div class="step-card">
        <div class="step-top">
          <span class="step-label">{{ step.label }}</span>
          <StatusBadge
            size="sm"
            :status="step.badgeStatus"
            :label="step.displayStatusLabel"
            :ditolak-oleh="step.state === 'rejected' ? step.oleh_nama || step.oleh_nik || '' : ''"
          />
        </div>

        <div v-if="step.oleh_nama || step.oleh_nik" class="step-meta">
          <span>{{ step.tahap === "pengajuan" ? "Diajukan oleh" : "Diproses oleh" }}:</span>
          <strong>{{ formatNama(step.oleh_nama) || step.oleh_nik }}</strong>
          <span v-if="step.oleh_nama && step.oleh_nik" class="tabular-nums">({{ step.oleh_nik }})</span>
        </div>

        <div v-if="step.pada" class="step-meta tabular-nums">
          Waktu: {{ formatWaktu(step.pada) }}
        </div>

        <div v-if="step.catatan" class="step-note" :class="{ 'is-reject': step.state === 'rejected' }">
          <strong>{{ step.state === "rejected" ? "Alasan penolakan:" : "Catatan:" }}</strong>
          {{ step.catatan }}
        </div>

        <p v-else-if="step.state === 'current'" class="step-desc">
          {{
            step.tahap === "hrd"
              ? "Pengajuan telah disetujui Manager dan menunggu verifikasi di portal HRD."
              : `Menunggu tinjauan tahap ${step.label}.`
          }}
        </p>
        <p v-else-if="step.state === 'stopped'" class="step-desc">
          Alur dihentikan karena pengajuan ditolak pada tahap sebelumnya.
        </p>
        <p v-else-if="step.state === 'cancelled'" class="step-desc">
          Pengajuan telah dibatalkan.
        </p>
        <p v-else-if="step.state === 'upcoming'" class="step-desc">
          Akan diteruskan setelah tahap sebelumnya menyetujui.
        </p>
      </div>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icons.vue";
import StatusBadge from "@/components/StatusBadge.vue";
import { formatNama } from "@/utils/periode";

export interface TahapItem {
  tahap: string;
  label: string;
  status: string;
  status_label?: string;
  oleh_nama?: string | null;
  oleh_nik?: string | null;
  pada?: string | null;
  catatan?: string | null;
}

export interface PengajuInfo {
  nama?: string | null;
  nik?: string | null;
  pada?: string | null;
}

const props = withDefaults(
  defineProps<{
    tahapan?: TahapItem[];
    pengaju?: PengajuInfo | null;
    statusPengajuan?: string;
    compact?: boolean;
  }>(),
  {
    tahapan: () => [],
    pengaju: null,
    statusPengajuan: "",
    compact: false,
  }
);

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function formatWaktu(v: string): string {
  const s = String(v || "");
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (!m) return s.slice(0, 16) || "-";
  return `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}, ${m[4]}:${m[5]}`;
}

type StepState = "done" | "current" | "upcoming" | "rejected" | "stopped" | "cancelled";

const steps = computed(() => {
  const statusGlobal = String(props.statusPengajuan || "").toLowerCase();
  const isCancelled = statusGlobal === "dibatalkan" || statusGlobal === "batal";

  const approvalSource: TahapItem[] =
    props.tahapan && props.tahapan.length > 0
      ? props.tahapan
      : [
          { tahap: "atasan", label: "Atasan", status: statusFromGlobal("atasan", statusGlobal) },
          { tahap: "manager", label: "Manager", status: statusFromGlobal("manager", statusGlobal) },
          { tahap: "hrd", label: "HRD", status: statusFromGlobal("hrd", statusGlobal) },
        ];

  const list: Array<
    TahapItem & {
      shortLabel: string;
      state: StepState;
      badgeStatus: string;
      displayStatusLabel: string;
    }
  > = [];

  if (props.pengaju) {
    list.push({
      tahap: "pengajuan",
      label: "Pengajuan Karyawan",
      shortLabel: "Pengajuan",
      status: "disetujui",
      oleh_nama: props.pengaju.nama,
      oleh_nik: props.pengaju.nik,
      pada: props.pengaju.pada,
      state: "done",
      badgeStatus: "disetujui",
      displayStatusLabel: "Diajukan",
    });
  }

  let foundRejected = false;
  let foundCurrent = false;

  for (const t of approvalSource) {
    const st = String(t.status || "").toLowerCase();
    let state: StepState = "upcoming";
    let badgeStatus = "menunggu";
    let displayStatusLabel = "Belum diproses";

    if (isCancelled) {
      state = "cancelled";
      badgeStatus = "dibatalkan";
      displayStatusLabel = "Dibatalkan";
    } else if (foundRejected) {
      state = "stopped";
      badgeStatus = "dibatalkan";
      displayStatusLabel = "Dihentikan";
    } else if (st === "disetujui" || st === "diterima" || st === "setuju") {
      state = "done";
      badgeStatus = "disetujui";
      displayStatusLabel = t.status_label || "Disetujui";
    } else if (st === "ditolak" || st === "tolak") {
      state = "rejected";
      badgeStatus = "ditolak";
      displayStatusLabel = "Ditolak";
      foundRejected = true;
    } else if (!foundCurrent) {
      state = "current";
      foundCurrent = true;
      badgeStatus =
        t.tahap === "hrd"
          ? "menunggu_hrd"
          : t.tahap === "manager"
            ? "menunggu_manager"
            : "menunggu_atasan";
      displayStatusLabel = `Menunggu ${t.label}`;
    }

    list.push({
      ...t,
      shortLabel: t.label,
      state,
      badgeStatus,
      displayStatusLabel,
    });
  }

  return list;
});

function statusFromGlobal(tahap: "atasan" | "manager" | "hrd", statusGlobal: string): string {
  if (statusGlobal === "diterima" || statusGlobal === "disetujui") return "disetujui";
  if (statusGlobal === "menunggu_hrd") return tahap === "hrd" ? "menunggu" : "disetujui";
  if (statusGlobal === "menunggu_manager") return tahap === "atasan" ? "disetujui" : "menunggu";
  return "menunggu";
}
</script>

<style scoped>
/* Vertical detailed stepper */
.stepper {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.step-item {
  display: flex;
  gap: 12px;
}

.step-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 28px;
  flex-shrink: 0;
}

.step-node {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  border: 2px solid var(--border-strong);
  background: var(--bg-surface);
  color: var(--text-muted);
  flex-shrink: 0;
}

.step-done .step-node {
  background: var(--status-ok-border);
  border-color: var(--status-ok-border);
  color: #ffffff;
}

.step-rejected .step-node {
  background: var(--danger);
  border-color: var(--danger);
  color: #ffffff;
}

.step-current .step-node {
  border-color: var(--brand-primary);
  background: var(--brand-soft);
}

.step-active-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: var(--brand-primary);
}

.step-stopped .step-node,
.step-cancelled .step-node {
  border-color: var(--status-cancel-border);
  background: var(--status-cancel-bg);
  color: var(--status-cancel-text);
}

.step-line {
  width: 2px;
  flex: 1;
  min-height: 14px;
  background: var(--border-default);
  margin: 4px 0;
}

.step-done .step-line {
  background: var(--status-ok-border);
}

.step-card {
  flex: 1;
  min-width: 0;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 11px 13px;
  margin-bottom: 10px;
}

.step-item:last-child .step-card {
  margin-bottom: 0;
}

.step-current .step-card {
  border-color: var(--brand-primary);
  background: var(--bg-subtle);
}

.step-rejected .step-card {
  border-color: var(--danger-border);
  background: var(--danger-bg);
}

.step-upcoming .step-card,
.step-stopped .step-card,
.step-cancelled .step-card {
  background: var(--bg-hover);
}

.step-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.step-label {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}

.step-meta {
  margin-top: 5px;
  font-size: 12.5px;
  color: var(--text-muted);
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.step-meta strong {
  color: var(--text-primary);
}

.step-desc {
  margin: 5px 0 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.step-note {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  font-size: 12.5px;
  color: var(--text-primary);
  line-height: 1.45;
}

.step-note.is-reject {
  background: var(--status-err-bg);
  color: var(--status-err-text);
  border: 1px solid var(--danger-border);
}

/* Compact horizontal stepper for history cards */
.stepper-compact {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(64px, 1fr));
  gap: 6px;
}

.compact-step {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.compact-track {
  display: flex;
  align-items: center;
  gap: 4px;
}

.compact-dot {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1.5px solid var(--border-strong);
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.compact-dot :deep(.icon) {
  width: 12px;
  height: 12px;
}

.compact-bar {
  height: 2px;
  flex: 1;
  background: var(--border-default);
}

.compact-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state-done .compact-dot {
  background: var(--status-ok-border);
  border-color: var(--status-ok-border);
  color: #ffffff;
}

.state-done .compact-bar {
  background: var(--status-ok-border);
}

.state-done .compact-label {
  color: var(--text-primary);
}

.state-current .compact-dot {
  border-color: var(--brand-primary);
  background: var(--brand-soft);
}

.compact-core {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--brand-primary);
}

.state-current .compact-label {
  color: var(--brand-primary);
  font-weight: 700;
}

.state-rejected .compact-dot {
  background: var(--danger);
  border-color: var(--danger);
  color: #ffffff;
}

.state-rejected .compact-label {
  color: var(--danger);
  font-weight: 700;
}
</style>
