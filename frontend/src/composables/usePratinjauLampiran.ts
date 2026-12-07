import { onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

const HASH_PRATINJAU = "#pratinjau";

export interface PratinjauItem {
  url: string;
  nama: string;
}

/**
 * Kelola lightbox pratinjau lampiran agar tombol Back browser/HP menutup
 * gambar dan tetap di halaman saat ini, bukan berpindah ke halaman sebelumnya.
 */
export function usePratinjauLampiran() {
  const route = useRoute();
  const router = useRouter();
  const pratinjauAktif = ref<PratinjauItem | null>(null);

  function bukaPratinjau(url: string, nama: string) {
    pratinjauAktif.value = { url, nama };
    if (route.hash !== HASH_PRATINJAU) {
      router
        .push({ path: route.path, query: route.query, hash: HASH_PRATINJAU })
        .catch(() => {});
    }
  }

  function tutupPratinjau() {
    if (!pratinjauAktif.value) return;
    pratinjauAktif.value = null;
    if (route.hash === HASH_PRATINJAU) {
      router.back();
    }
  }

  function resetPratinjau() {
    pratinjauAktif.value = null;
  }

  function saatTombol(e: KeyboardEvent) {
    if (e.key === "Escape" && pratinjauAktif.value) {
      tutupPratinjau();
    }
  }

  watch(
    () => route.hash,
    (hash) => {
      if (hash !== HASH_PRATINJAU && pratinjauAktif.value) {
        pratinjauAktif.value = null;
      }
    }
  );

  onMounted(() => {
    window.addEventListener("keydown", saatTombol);
    if (route.hash === HASH_PRATINJAU) {
      router.replace({ path: route.path, query: route.query, hash: "" }).catch(() => {});
    }
  });

  onUnmounted(() => {
    window.removeEventListener("keydown", saatTombol);
  });

  return { pratinjauAktif, bukaPratinjau, tutupPratinjau, resetPratinjau };
}
