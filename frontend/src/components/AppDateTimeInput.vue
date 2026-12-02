<template>
  <div
    class="dt-wrap"
    :class="{ 'is-empty': !modelValue, 'is-disabled': disabled }"
    @click="bukaPicker"
  >
    <!-- Layer visual khusus mobile/touch agar placeholder dd/mm/yyyy & --:-- + ikon rapi tanpa panah native -->
    <span class="dt-mobile-face" aria-hidden="true">
      <span class="dt-mobile-text tabular-nums">{{ teksTampil }}</span>
      <svg
        v-if="type === 'date'"
        class="dt-mobile-icon"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      <svg
        v-else
        class="dt-mobile-icon"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    </span>

    <input
      ref="inputEl"
      :type="type"
      :value="modelValue"
      :required="required"
      :disabled="disabled"
      class="dt-native"
      @input="onInput"
      @change="onChange"
    />
  </div>
  <div v-if="teksHari" class="dt-day-caption">{{ teksHari }}</div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { BULAN_PENUH, HARI_INDO } from "@/utils/periode";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    type: "date" | "time";
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    showDay?: boolean;
  }>(),
  { required: false, disabled: false, placeholder: "", showDay: false }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "change", value: string): void;
}>();

const inputEl = ref<HTMLInputElement | null>(null);

const teksTampil = computed(() => {
  const v = String(props.modelValue || "").trim();
  if (!v) {
    return props.placeholder || (props.type === "date" ? "dd/mm/yyyy" : "--:--");
  }
  if (props.type === "date") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  return v.slice(0, 5);
});

const teksHari = computed(() => {
  if (!props.showDay || props.type !== "date") return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(props.modelValue || "").trim());
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const hari = HARI_INDO[d.getDay()];
  const bulan = BULAN_PENUH[Number(m[2]) - 1];
  return hari && bulan ? `${hari}, ${Number(m[3])} ${bulan} ${m[1]}` : "";
});

function bukaPicker() {
  if (props.disabled) return;
  const el = inputEl.value as (HTMLInputElement & { showPicker?: () => void }) | null;
  if (!el) return;
  // Di mode layar sempit / desktop emulator, klik di mana saja langsung buka picker.
  if (window.matchMedia("(max-width: 768px), (hover: none), (pointer: coarse)").matches) {
    try {
      el.showPicker?.();
    } catch {
      /* Safari iOS membuka picker langsung dari tap native */
    }
  }
}

function onInput(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  emit("update:modelValue", val);
}

function onChange(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  emit("update:modelValue", val);
  emit("change", val);
}
</script>

<style scoped>
.dt-wrap {
  position: relative;
  width: 100%;
  min-width: 0;
}

.dt-mobile-face {
  display: none;
}

.dt-day-caption {
  margin-top: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-soft-text);
}

.dt-wrap input.dt-native {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 10px 12px;
  border: 1.5px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14px;
  font-family: inherit;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.dt-wrap input.dt-native:focus,
.dt-wrap input.dt-native:focus-visible {
  outline: none;
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.24);
}

:global(:root[data-theme="dark"]) .dt-wrap input.dt-native:focus,
:global(:root[data-theme="dark"]) .dt-wrap input.dt-native:focus-visible {
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.34);
}

/* Mobile / touch / viewport kecil: tampilkan dd/mm/yyyy & --:-- + ikon rapi tanpa panah native OS */
@media (hover: none), (pointer: coarse), (max-width: 768px) {
  .dt-wrap {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 12px;
    border: 1.5px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-surface);
    transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
  }

  .dt-wrap:focus-within {
    border-color: var(--brand-primary);
    box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.24);
  }

  :global(:root[data-theme="dark"]) .dt-wrap:focus-within {
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.34);
  }

  .dt-wrap.is-disabled {
    opacity: 0.6;
  }

  .dt-mobile-face {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    pointer-events: none;
  }

  .dt-mobile-text {
    font-size: 14px;
    color: var(--text-primary);
  }

  .dt-wrap.is-empty .dt-mobile-text {
    color: var(--text-placeholder);
  }

  .dt-mobile-icon {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .dt-wrap input.dt-native {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    min-height: 0;
    padding: 0;
    border: none;
    background: transparent;
    opacity: 0;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }

  .dt-wrap input.dt-native:focus,
  .dt-wrap input.dt-native:focus-visible {
    border: none;
    box-shadow: none;
  }
}
</style>
