<template>
  <nav
    v-if="totalPages > 1"
    class="pg-wrap"
    aria-label="Navigasi halaman"
  >
    <div class="pg-info tabular-nums">
      Menampilkan {{ awal }}–{{ akhir }} dari {{ total }} · Hal {{ page }}/{{ totalPages }}
    </div>
    <div class="pg-controls">
      <button
        type="button"
        class="pg-btn pg-nav"
        aria-label="Halaman pertama"
        title="Halaman pertama"
        :disabled="loading || page <= 1"
        @click="pindah(1)"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="11 17 6 12 11 7" />
          <polyline points="18 17 13 12 18 7" />
        </svg>
      </button>

      <button
        type="button"
        class="pg-btn pg-nav"
        aria-label="Halaman sebelumnya"
        title="Halaman sebelumnya"
        :disabled="loading || page <= 1"
        @click="pindah(page - 1)"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      <template v-for="(item, idx) in daftarHalaman" :key="`${item}-${idx}`">
        <span v-if="item === '...'" class="pg-dots" aria-hidden="true">…</span>
        <button
          v-else
          type="button"
          class="pg-btn tabular-nums"
          :class="{ aktif: item === page }"
          :aria-current="item === page ? 'page' : undefined"
          :disabled="loading"
          @click="pindah(item)"
        >
          {{ item }}
        </button>
      </template>

      <button
        type="button"
        class="pg-btn pg-nav"
        aria-label="Halaman berikutnya"
        title="Halaman berikutnya"
        :disabled="loading || page >= totalPages"
        @click="pindah(page + 1)"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>

      <button
        type="button"
        class="pg-btn pg-nav"
        aria-label="Halaman terakhir"
        title="Halaman terakhir"
        :disabled="loading || page >= totalPages"
        @click="pindah(totalPages)"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="13 17 18 12 13 7" />
          <polyline points="6 17 11 12 6 7" />
        </svg>
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    page: number;
    totalPages: number;
    total: number;
    perPage: number;
    itemCount: number;
    loading?: boolean;
  }>(),
  { loading: false }
);

const emit = defineEmits<{
  (e: "change", nextPage: number): void;
}>();

const awal = computed(() =>
  props.itemCount === 0 ? 0 : (props.page - 1) * props.perPage + 1
);
const akhir = computed(() =>
  props.itemCount === 0 ? 0 : Math.min(props.total, awal.value + props.itemCount - 1)
);

const daftarHalaman = computed<(number | "...")[]>(() => {
  const tot = props.totalPages;
  const cur = props.page;
  if (tot <= 5) {
    return Array.from({ length: tot }, (_, i) => i + 1);
  }
  const start = Math.max(1, Math.min(cur - 1, tot - 2));
  const end = Math.min(tot, start + 2);
  const out: (number | "...")[] = [];
  if (start > 1) out.push("...");
  for (let p = start; p <= end; p += 1) out.push(p);
  if (end < tot) out.push("...");
  return out;
});

function pindah(target: number) {
  if (props.loading || target === props.page || target < 1 || target > props.totalPages) return;
  emit("change", target);
}
</script>

<style scoped>
.pg-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin: 14px 0 6px;
}

.pg-info {
  font-size: 12px;
  color: var(--text-muted);
}

.pg-controls {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: nowrap;
}

.pg-btn {
  min-width: 32px;
  height: 34px;
  padding: 0 7px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 700;
  font-family: inherit;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast);
}

.pg-btn:hover:not(:disabled):not(.aktif) {
  background: var(--bg-hover);
  border-color: var(--border-strong);
}

.pg-btn.aktif {
  background: var(--brand-primary);
  border-color: var(--brand-primary);
  color: #ffffff;
}

.pg-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.pg-dots {
  min-width: 22px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
  user-select: none;
}
</style>
