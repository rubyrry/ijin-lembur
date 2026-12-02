import { ref } from "vue";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

const toasts = ref<ToastItem[]>([]);
const timers = new Map<number, number>();
let nextId = 1;

function remove(id: number) {
  const timer = timers.get(id);
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timers.delete(id);
  }
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

function show(type: ToastType, message: string, duration = 4000) {
  const id = nextId++;
  toasts.value.push({ id, type, message });
  if (duration > 0) {
    const timer = window.setTimeout(() => remove(id), duration);
    timers.set(id, timer);
  }
  return id;
}

export function useToast() {
  return {
    toasts,
    remove,
    success: (msg: string, ms = 3800) => show("success", msg, ms),
    error: (msg: string, ms = 5200) => show("error", msg, ms),
    warning: (msg: string, ms = 4400) => show("warning", msg, ms),
    info: (msg: string, ms = 3800) => show("info", msg, ms),
  };
}
