<template>
  <div class="ff-wrap" :class="{ 'has-error': !!error }">
    <div v-if="label" class="ff-label-row">
      <label :for="forId" class="ff-label">
        {{ label }}
        <span v-if="required" class="ff-req" aria-hidden="true">*</span>
        <span v-if="required" class="sr-only">(wajib diisi)</span>
      </label>
      <slot name="label-extra" />
    </div>

    <slot />

    <p v-if="error" :id="errorId || undefined" class="ff-error" role="alert">
      <Icon name="alert-circle" size="sm" class="ff-error-icon" />
      <span>{{ error }}</span>
    </p>
    <p v-else-if="hint" :id="hintId || undefined" class="ff-hint">{{ hint }}</p>
  </div>
</template>

<script setup lang="ts">
import Icon from "@/components/Icons.vue";

defineProps<{
  label?: string;
  forId?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  errorId?: string;
  hintId?: string;
}>();
</script>

<style scoped>
.ff-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
}

.ff-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ff-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  transition: color var(--transition-fast);
}

.ff-wrap:focus-within .ff-label {
  color: var(--brand-primary);
}

.ff-wrap.has-error .ff-label {
  color: var(--danger);
}

.ff-req {
  color: var(--danger);
  margin-left: 2px;
}

.ff-wrap :deep(input),
.ff-wrap :deep(select),
.ff-wrap :deep(textarea) {
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: 1.5px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  font-family: inherit;
  font-size: 14px;
  color: var(--text-primary);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast),
    background-color var(--transition-fast);
}

.ff-wrap :deep(input::placeholder),
.ff-wrap :deep(textarea::placeholder) {
  color: var(--text-placeholder);
}

.ff-wrap :deep(textarea) {
  min-height: 92px;
  resize: vertical;
}

.ff-wrap :deep(input:hover:not(:disabled):not(:focus)),
.ff-wrap :deep(select:hover:not(:disabled):not(:focus)),
.ff-wrap :deep(textarea:hover:not(:disabled):not(:focus)) {
  border-color: var(--text-primary);
}

.ff-wrap :deep(input:focus),
.ff-wrap :deep(select:focus),
.ff-wrap :deep(textarea:focus) {
  border-color: var(--brand-primary);
  box-shadow: 0 0 0 3px rgba(22, 78, 135, 0.16);
  outline: 2px solid transparent;
}

.ff-wrap :deep(input:disabled),
.ff-wrap :deep(select:disabled),
.ff-wrap :deep(textarea:disabled) {
  background: var(--bg-subtle);
  color: var(--text-muted);
}

.ff-wrap.has-error :deep(input),
.ff-wrap.has-error :deep(select),
.ff-wrap.has-error :deep(textarea) {
  border-color: var(--danger);
  background: var(--danger-bg);
}

.ff-wrap.has-error :deep(input:focus),
.ff-wrap.has-error :deep(select:focus),
.ff-wrap.has-error :deep(textarea:focus) {
  box-shadow: 0 0 0 3px rgba(185, 28, 28, 0.16);
}

.ff-error {
  margin: 0;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--danger);
  line-height: 1.35;
}

.ff-error-icon {
  margin-top: 1px;
  flex-shrink: 0;
}

.ff-hint {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
  line-height: 1.4;
}

@media (max-width: 640px) {
  .ff-wrap :deep(input),
  .ff-wrap :deep(select),
  .ff-wrap :deep(textarea) {
    font-size: 16px;
  }
}
</style>
