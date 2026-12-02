import { ref } from "vue";

const STORAGE_KEY = "ijin_lembur_theme";

interface ViewTransitionHandle {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
}

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => ViewTransitionHandle;
};

function bacaTemaAwal(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch {
    /* abaikan jika storage diblokir */
  }
  return document.documentElement.getAttribute("data-theme") === "dark";
}

const isDark = ref(bacaTemaAwal());
let transisiSeq = 0;
let transisiAktif: ViewTransitionHandle | null = null;
let animasiAktif: Animation | null = null;

function terapkanTema(gelap: boolean) {
  isDark.value = gelap;
  const nilai = gelap ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", nilai);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", gelap ? "#0d1520" : "#0E253D");
  try {
    localStorage.setItem(STORAGE_KEY, nilai);
  } catch {
    /* abaikan */
  }
}

function titikAsal(event?: MouseEvent): { x: number; y: number } {
  const kandidat: (Element | null | undefined)[] = [
    event?.currentTarget instanceof Element ? event.currentTarget : null,
    event?.target instanceof Element ? event.target.closest("button") : null,
    document.querySelector(".theme-toggle-btn"),
  ];
  for (const el of kandidat) {
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + rect.height / 2),
      };
    }
  }
  if (event && (event.clientX > 0 || event.clientY > 0)) {
    return { x: Math.round(event.clientX), y: Math.round(event.clientY) };
  }
  return { x: Math.round(window.innerWidth / 2), y: 32 };
}

export function useTheme() {
  function toggleTheme(event?: MouseEvent) {
    const targetGelap = !isDark.value;
    const doc = document as ViewTransitionDoc;
    const kurangGerak = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (animasiAktif) {
      animasiAktif.cancel();
      animasiAktif = null;
    }
    if (transisiAktif) {
      transisiAktif.skipTransition?.();
      transisiAktif = null;
    }

    if (!doc.startViewTransition || kurangGerak) {
      terapkanTema(targetGelap);
      return;
    }

    const { x, y } = titikAsal(event);
    const radiusAkhir = Math.ceil(
      Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      )
    );

    const root = document.documentElement;
    const seq = ++transisiSeq;

    const transisi = doc.startViewTransition(() => {
      terapkanTema(targetGelap);
    });
    transisiAktif = transisi;

    transisi.ready
      .then(() => {
        if (seq !== transisiSeq) return;
        animasiAktif = root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radiusAkhir}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 480,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {
        /* fallback jika animasi dibatalkan */
      });

    transisi.finished
      .catch(() => {
        /* abaikan */
      })
      .finally(() => {
        if (seq === transisiSeq) {
          transisiAktif = null;
          animasiAktif = null;
        }
      });
  }

  return { isDark, toggleTheme, terapkanTema };
}
