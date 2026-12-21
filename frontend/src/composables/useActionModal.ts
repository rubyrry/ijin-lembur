import { reactive } from "vue";

export type ActionModalVariant = "success" | "danger" | "info";

export interface ActionModalOptions {
  variant?: ActionModalVariant;
  judul: string;
  pesan?: string;
  tiket?: string;
  waUrl?: string;
  /** Hitung mundur sebelum redirect ke WA (default 3 detik bila `waUrl` diisi). */
  countdownDetik?: number;
  /** Tutup otomatis bila tidak ada redirect WA (default 2200 ms). */
  autoCloseMs?: number;
}

const state = reactive({
  open: false,
  variant: "success" as ActionModalVariant,
  judul: "",
  pesan: "",
  tiket: "",
  waUrl: "",
  sisaDetik: 0,
});

let intervalId: number | undefined;
let timeoutId: number | undefined;

function bersihkanTimer() {
  if (intervalId !== undefined) {
    window.clearInterval(intervalId);
    intervalId = undefined;
  }
  if (timeoutId !== undefined) {
    window.clearTimeout(timeoutId);
    timeoutId = undefined;
  }
}

function tutup() {
  bersihkanTimer();
  state.open = false;
  state.sisaDetik = 0;
  state.waUrl = "";
}

function bukaWaSekarang() {
  const url = state.waUrl;
  tutup();
  if (url) {
    window.location.href = url;
  }
}

function tampilkan(opts: ActionModalOptions) {
  bersihkanTimer();
  state.variant = opts.variant || "success";
  state.judul = opts.judul;
  state.pesan = opts.pesan || "";
  state.tiket = opts.tiket || "";
  state.waUrl = opts.waUrl || "";
  state.open = true;

  if (state.waUrl) {
    const detik = Math.max(1, opts.countdownDetik ?? 3);
    state.sisaDetik = detik;
    intervalId = window.setInterval(() => {
      if (state.sisaDetik <= 1) {
        bukaWaSekarang();
      } else {
        state.sisaDetik -= 1;
      }
    }, 1000);
  } else if (opts.countdownDetik && opts.countdownDetik > 0) {
    state.sisaDetik = Math.max(1, Math.round(opts.countdownDetik));
    intervalId = window.setInterval(() => {
      if (state.sisaDetik <= 1) {
        tutup();
      } else {
        state.sisaDetik -= 1;
      }
    }, 1000);
  } else {
    state.sisaDetik = 0;
    const ms = opts.autoCloseMs ?? 2200;
    if (ms > 0) {
      timeoutId = window.setTimeout(() => {
        tutup();
      }, ms);
    }
  }
}

export function useActionModal() {
  return {
    state,
    tampilkan,
    tutup,
    bukaWaSekarang,
  };
}
