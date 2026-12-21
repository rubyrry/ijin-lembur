import { ref } from "vue";

export type FontSizeMode = "small" | "medium" | "big";

const STORAGE_KEY = "ijin_lembur_font_size";
const URUTAN: Record<FontSizeMode, number> = { small: 0, medium: 1, big: 2 };

export const FONT_SIZE_OPTIONS: { value: FontSizeMode; label: string; singkat: string }[] = [
  { value: "small", label: "Small", singkat: "S" },
  { value: "medium", label: "Medium", singkat: "M" },
  { value: "big", label: "Big", singkat: "B" },
];

function validSize(v: unknown): FontSizeMode {
  return v === "small" || v === "big" ? v : "medium";
}

function bacaAwal(): FontSizeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return validSize(saved);
  } catch {
    /* abaikan */
  }
  return validSize(document.documentElement.getAttribute("data-font-size"));
}

const fontSize = ref<FontSizeMode>(bacaAwal());
let fallbackTimer: number | undefined;

function simpanAtribut(bersih: FontSizeMode) {
  fontSize.value = bersih;
  document.documentElement.setAttribute("data-font-size", bersih);
  try {
    localStorage.setItem(STORAGE_KEY, bersih);
  } catch {
    /* abaikan */
  }
}

function terapkanFontSize(ukuran: FontSizeMode) {
  const bersih = validSize(ukuran);
  const lama = fontSize.value;
  if (bersih === lama) {
    simpanAtribut(bersih);
    return;
  }

  const root = document.documentElement;
  const kurangiGerak = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const startVT = (document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } })
    .startViewTransition;

  if (!kurangiGerak && typeof startVT === "function") {
    root.setAttribute("data-fs-anim", "1");
    try {
      const vt = startVT.call(document, () => simpanAtribut(bersih));
      vt.finished.finally(() => {
        root.removeAttribute("data-fs-anim");
      });
      return;
    } catch {
      root.removeAttribute("data-fs-anim");
    }
  }

  // Fallback halus untuk browser tanpa View Transitions API
  simpanAtribut(bersih);
  if (!kurangiGerak) {
    const arah = URUTAN[bersih] > URUTAN[lama] ? "up" : "down";
    root.removeAttribute("data-fs-fallback");
    void root.offsetWidth;
    root.setAttribute("data-fs-fallback", arah);
    window.clearTimeout(fallbackTimer);
    fallbackTimer = window.setTimeout(() => {
      root.removeAttribute("data-fs-fallback");
    }, 240);
  }
}

export function useFontSize() {
  return {
    fontSize,
    setFontSize: terapkanFontSize,
    options: FONT_SIZE_OPTIONS,
  };
}
