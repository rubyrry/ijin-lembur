import { ref } from "vue";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  to?: Record<string, any>;
  href?: string;
}

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
  actions?: ToastAction[];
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

function show(type: ToastType, message: string, duration = 4500, actions?: ToastAction[]) {
  const id = nextId++;
  toasts.value.push({ id, type, message, actions: actions?.length ? actions : undefined });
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
    success: (msg: string, ms = 4500, actions?: ToastAction[]) => show("success", msg, ms, actions),
    error: (msg: string, ms = 5500, actions?: ToastAction[]) => show("error", msg, ms, actions),
    warning: (msg: string, ms = 4800, actions?: ToastAction[]) => show("warning", msg, ms, actions),
    info: (msg: string, ms = 4200, actions?: ToastAction[]) => show("info", msg, ms, actions),
  };
}
