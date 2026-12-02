<template>
  <Teleport to="body">
    <Transition name="dlg-fade">
      <div
        v-if="open"
        class="dlg-backdrop"
        @click.self="onCancel"
      >
        <div
          ref="dialogRef"
          class="dlg-box"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          :aria-describedby="message ? msgId : undefined"
        >
          <div class="dlg-head">
            <div class="dlg-icon" :class="`dlg-icon-${variant}`" aria-hidden="true">
              <Icon :name="variant === 'danger' ? 'alert-circle' : 'info'" size="md" />
            </div>
            <div class="dlg-titles">
              <h2 :id="titleId" class="dlg-title">{{ title }}</h2>
              <p v-if="message" :id="msgId" class="dlg-msg">{{ message }}</p>
            </div>
          </div>

          <div v-if="withNote" class="dlg-note" :class="{ 'has-error': !!noteError }">
            <div class="dlg-note-head">
              <label :for="noteId" class="dlg-note-label">
                {{ noteLabel }}
                <span v-if="noteRequired" class="dlg-req" aria-hidden="true">*</span>
                <span v-if="noteRequired" class="sr-only">(wajib diisi)</span>
              </label>
              <span class="dlg-counter tabular-nums">{{ noteValue.length }}/{{ maxNoteLength }}</span>
            </div>
            <textarea
              :id="noteId"
              ref="noteInputRef"
              v-model="noteValue"
              rows="3"
              :maxlength="maxNoteLength"
              :placeholder="notePlaceholder"
              :disabled="loading"
              :aria-invalid="!!noteError"
              :aria-describedby="noteError ? noteErrId : undefined"
              @input="noteError = ''"
            />
            <p v-if="noteError" :id="noteErrId" class="dlg-note-err" role="alert">
              <Icon name="alert-circle" size="sm" />
              <span>{{ noteError }}</span>
            </p>
          </div>

          <slot />

          <div class="dlg-actions">
            <button
              ref="cancelBtnRef"
              type="button"
              class="ds-btn ds-btn-secondary dlg-btn"
              :disabled="loading"
              @click="onCancel"
            >
              {{ cancelText }}
            </button>
            <button
              type="button"
              class="ds-btn dlg-btn"
              :class="variant === 'danger' ? 'ds-btn-danger' : 'ds-btn-primary'"
              :disabled="loading"
              @click="onConfirm"
            >
              <Icon v-if="loading" name="spinner" size="sm" />
              <span>{{ loading ? "Memproses..." : confirmText }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from "vue";
import Icon from "@/components/Icons.vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    variant?: "primary" | "danger";
    loading?: boolean;
    withNote?: boolean;
    noteLabel?: string;
    notePlaceholder?: string;
    noteRequired?: boolean;
    maxNoteLength?: number;
  }>(),
  {
    message: "",
    confirmText: "Ya, Lanjutkan",
    cancelText: "Batal",
    variant: "primary",
    loading: false,
    withNote: false,
    noteLabel: "Catatan",
    notePlaceholder: "Tulis catatan atau alasan...",
    noteRequired: false,
    maxNoteLength: 160,
  }
);

const emit = defineEmits<{
  confirm: [note: string];
  cancel: [];
}>();

const dialogRef = ref<HTMLElement | null>(null);
const noteInputRef = ref<HTMLTextAreaElement | null>(null);
const cancelBtnRef = ref<HTMLButtonElement | null>(null);

const noteValue = ref("");
const noteError = ref("");
let previousFocus: HTMLElement | null = null;

const uid = Math.random().toString(36).slice(2, 8);
const titleId = `dlg-title-${uid}`;
const msgId = `dlg-msg-${uid}`;
const noteId = `dlg-note-${uid}`;
const noteErrId = `dlg-note-err-${uid}`;

function getFocusable(): HTMLElement[] {
  if (!dialogRef.value) return [];
  return Array.from(
    dialogRef.value.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )
  );
}

function onKeydown(e: KeyboardEvent) {
  if (!props.open) return;
  if (e.key === "Escape") {
    e.preventDefault();
    onCancel();
    return;
  }
  if (e.key !== "Tab") return;
  const items = getFocusable();
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

watch(
  () => props.open,
  async (val) => {
    if (val) {
      previousFocus = document.activeElement as HTMLElement | null;
      noteValue.value = "";
      noteError.value = "";
      window.addEventListener("keydown", onKeydown);
      await nextTick();
      if (props.withNote && noteInputRef.value) {
        noteInputRef.value.focus();
      } else {
        cancelBtnRef.value?.focus();
      }
    } else {
      window.removeEventListener("keydown", onKeydown);
      previousFocus?.focus();
      previousFocus = null;
    }
  }
);

onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
});

function onConfirm() {
  if (props.loading) return;
  if (props.withNote && props.noteRequired && !noteValue.value.trim()) {
    noteError.value = `${props.noteLabel} wajib diisi sebelum melanjutkan.`;
    noteInputRef.value?.focus();
    return;
  }
  emit("confirm", noteValue.value.trim());
}

function onCancel() {
  if (props.loading) return;
  emit("cancel");
}
</script>

<style scoped>
.dlg-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(14, 37, 61, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.dlg-box {
  width: 100%;
  max-width: 440px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-lg);
  padding: 20px;
  box-shadow: var(--shadow-lg);
}

.dlg-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.dlg-icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dlg-icon-primary {
  background: var(--brand-soft);
  color: var(--brand-primary);
}

.dlg-icon-danger {
  background: var(--status-err-bg);
  color: var(--danger);
}

.dlg-titles {
  min-width: 0;
}

.dlg-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.3;
}

.dlg-msg {
  margin: 5px 0 0;
  font-size: 13.5px;
  color: var(--text-muted);
  line-height: 1.45;
}

.dlg-note {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dlg-note-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dlg-note-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.dlg-req {
  color: var(--danger);
  margin-left: 2px;
}

.dlg-counter {
  font-size: 12px;
  color: var(--text-muted);
}

.dlg-note textarea {
  width: 100%;
  min-height: 88px;
  padding: 10px 12px;
  border: 1.5px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14px;
  resize: vertical;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.dlg-note textarea::placeholder {
  color: var(--text-placeholder);
}

.dlg-note textarea:focus {
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.16);
  outline: 2px solid transparent;
}

.dlg-note.has-error textarea {
  border-color: var(--danger);
  background: var(--danger-bg);
}

.dlg-note-err {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--danger);
}

.dlg-actions {
  display: flex;
  gap: 10px;
  margin-top: 20px;
}

.dlg-btn {
  flex: 1;
}

.dlg-fade-enter-active,
.dlg-fade-leave-active {
  transition: opacity var(--transition-fast);
}

.dlg-fade-enter-from,
.dlg-fade-leave-to {
  opacity: 0;
}

@media (max-width: 480px) {
  .dlg-note textarea {
    font-size: 16px;
  }
}
</style>
