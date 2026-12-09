<template>
  <span class="status-badge" :class="[meta.tone, `size-${size}`]">
    <Icon :name="meta.icon" size="sm" class="status-icon" />
    <span>{{ teks }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icons.vue";

const props = withDefaults(
  defineProps<{
    status?: string;
    label?: string;
    ditolakOleh?: string;
    size?: "sm" | "md";
  }>(),
  {
    status: "",
    label: "",
    ditolakOleh: "",
    size: "md",
  }
);

const STATUS_MAP: Record<string, { label: string; icon: string; tone: string }> = {
  menunggu_atasan: { label: "Menunggu Atasan", icon: "clock", tone: "tone-wait" },
  menunggu_manager: { label: "Menunggu Manager", icon: "clock", tone: "tone-wait" },
  menunggu_hrd: { label: "Menunggu HRD", icon: "clock", tone: "tone-wait" },
  diterima: { label: "Disetujui", icon: "check-circle", tone: "tone-ok" },
  disetujui: { label: "Disetujui", icon: "check-circle", tone: "tone-ok" },
  terbit: { label: "Disetujui", icon: "check-circle", tone: "tone-ok" },
  setuju: { label: "Disetujui", icon: "check-circle", tone: "tone-ok" },
  ditolak: { label: "Ditolak", icon: "x-circle", tone: "tone-err" },
  tolak: { label: "Ditolak", icon: "x-circle", tone: "tone-err" },
  dibatalkan: { label: "Dibatalkan", icon: "ban", tone: "tone-cancel" },
  batal: { label: "Dibatalkan", icon: "ban", tone: "tone-cancel" },
  sebagian: { label: "Diterima Sebagian", icon: "info", tone: "tone-hrd" },
  menunggu: { label: "Menunggu", icon: "clock", tone: "tone-wait" },
};

const key = computed(() => String(props.status || "").trim().toLowerCase());

const meta = computed(
  () =>
    STATUS_MAP[key.value] || {
      label: props.label || props.status || "Tidak diketahui",
      icon: "info",
      tone: "tone-cancel",
    }
);

const teks = computed(() => {
  const base = props.label || meta.value.label;
  if ((key.value === "ditolak" || key.value === "tolak") && props.ditolakOleh) {
    return `${base} oleh ${props.ditolakOleh}`;
  }
  return base;
});
</script>

<style scoped>
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
  border: 1px solid transparent;
}

.size-sm {
  padding: 2px 7px;
  font-size: 11.5px;
}

.status-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.tone-wait {
  background: var(--status-wait-bg);
  color: var(--status-wait-text);
  border-color: var(--status-wait-border);
}

.tone-hrd {
  background: var(--status-hrd-bg);
  color: var(--status-hrd-text);
  border-color: var(--status-hrd-border);
}

.tone-ok {
  background: var(--status-ok-bg);
  color: var(--status-ok-text);
  border-color: var(--status-ok-border);
}

.tone-err {
  background: var(--status-err-bg);
  color: var(--status-err-text);
  border-color: var(--status-err-border);
}

.tone-cancel {
  background: var(--status-cancel-bg);
  color: var(--status-cancel-text);
  border-color: var(--status-cancel-border);
}
</style>
