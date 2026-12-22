<template>
  <div class="shell" :class="{ 'sidebar-collapsed': collapsed }">
    <a href="#main-content" class="skip-link">Langsung ke konten utama</a>

    <aside
      id="primary-sidebar"
      class="sidebar"
      aria-label="Navigasi utama"
    >
      <div class="sb-top">
        <router-link to="/" class="sb-brand">
          <span class="sb-logo-frame">
            <img
              src="/img/sip.png"
              alt="Logo SIP"
              width="31"
              height="31"
              class="sb-logo-img"
            />
          </span>
          <span v-show="!collapsed" class="sb-brand-text">
            <strong>SIP</strong>
            <small>Sistem Izin Pegawai</small>
          </span>
        </router-link>

        <button
          type="button"
          class="sb-icon-btn sb-collapse-btn"
          :aria-label="collapsed ? 'Perluas navigasi samping' : 'Perkecil navigasi samping'"
          :aria-expanded="!collapsed"
          @click="collapsed = !collapsed"
        >
          <Icon :name="collapsed ? 'chevron-right' : 'chevron-left'" size="sm" />
        </button>
      </div>

      <nav class="sb-nav" aria-label="Menu aplikasi">
        <router-link
          to="/"
          class="sb-link"
          exact-active-class="is-active"
          :title="collapsed ? 'Beranda' : undefined"
        >
          <Icon name="home" size="md" />
          <span v-show="!collapsed" class="sb-link-text">Beranda</span>
        </router-link>

        <router-link
          to="/pengajuan/izin"
          class="sb-link"
          :class="{ 'is-active': isIzinActive }"
          :title="collapsed ? 'Ajukan Izin' : undefined"
        >
          <Icon name="file" size="md" />
          <span v-show="!collapsed" class="sb-link-text">Ajukan Izin</span>
        </router-link>

        <router-link
          to="/pengajuan/lembur"
          class="sb-link"
          :class="{ 'is-active': isLemburActive }"
          :title="collapsed ? 'Ajukan Lembur' : undefined"
        >
          <Icon name="clock" size="md" />
          <span v-show="!collapsed" class="sb-link-text">Ajukan Lembur</span>
        </router-link>

        <router-link
          to="/riwayat/pengajuan"
          class="sb-link"
          :class="{ 'is-active': isRiwayatActive }"
          :title="collapsed ? 'Riwayat' : undefined"
        >
          <Icon name="history" size="md" />
          <span v-show="!collapsed" class="sb-link-text">Riwayat</span>
        </router-link>

        <router-link
          v-if="punyaApproval"
          :to="tujuanPersetujuan"
          class="sb-link"
          :class="{ 'is-active': isApprovalActive, 'sb-link-approval-alert': perluPersetujuan > 0 && !isApprovalActive }"
          :title="collapsed ? (perluPersetujuan > 0 ? `Persetujuan (${perluPersetujuan})` : 'Persetujuan') : undefined"
        >
          <span class="sb-icon-wrap" :class="{ 'has-approval-alert': perluPersetujuan > 0 }">
            <Icon name="shield-check" size="md" />
            <span v-if="perluPersetujuan > 0" class="approval-icon-wave" aria-hidden="true" />
          </span>
          <span v-show="!collapsed" class="sb-link-text">Persetujuan</span>
          <span
            v-if="perluPersetujuan > 0"
            class="sb-count sb-count-approval tabular-nums"
            :class="{ 'sb-count-compact': collapsed }"
            :aria-label="`${perluPersetujuan} menunggu persetujuan`"
          >
            {{ perluPersetujuan > 99 ? "99+" : perluPersetujuan }}
          </span>
        </router-link>

        <div class="sb-divider" role="separator" />

        <router-link
          to="/notifikasi"
          class="sb-link"
          active-class="is-active"
          :title="collapsed ? 'Notifikasi' : undefined"
        >
          <Icon name="bell" size="md" />
          <span v-show="!collapsed" class="sb-link-text">Notifikasi</span>
          <span
            v-if="notifBaru > 0"
            class="sb-count sb-count-danger tabular-nums"
            :class="{ 'sb-count-compact': collapsed }"
          >
            {{ notifBaru > 99 ? "99+" : notifBaru }}
          </span>
        </router-link>

        <router-link
          to="/profil"
          class="sb-link"
          active-class="is-active"
          :title="collapsed ? 'Profil Saya' : undefined"
        >
          <Icon name="user" size="md" />
          <span v-show="!collapsed" class="sb-link-text">Profil Saya</span>
          <span
            v-if="auth.profil?.masih_password_awal"
            class="pwd-alert-dot"
            title="Segera ganti password awal Anda"
            aria-label="Perlu ganti password awal"
          />
        </router-link>
      </nav>

      <div class="sb-foot">
        <button
          type="button"
          class="sb-link sb-logout"
          :title="collapsed ? 'Keluar' : undefined"
          @click="confirmLogout = true"
        >
          <Icon name="logout" size="md" />
          <span v-show="!collapsed" class="sb-link-text">Keluar</span>
        </button>
      </div>
    </aside>

    <div class="main-wrap">
      <header class="topbar">
        <div class="topbar-left">
          <button
            v-if="isSubPage"
            type="button"
            class="topbar-icon-btn topbar-back-btn"
            aria-label="Kembali"
            title="Kembali"
            @click="kembali"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="M12 19l-7-7 7-7" />
            </svg>
          </button>
          <div class="topbar-context">
            <p class="topbar-heading">{{ judulHalaman }}</p>
            <p v-if="auth.profil?.pabrik_nama || auth.profil?.departemen_nama || auth.profil?.departemen" class="topbar-sub">
              {{ [auth.profil?.pabrik_nama || auth.profil?.pabrik, auth.profil?.departemen_nama || auth.profil?.departemen].filter(Boolean).join(" / ") }}
            </p>
          </div>
        </div>

        <div class="topbar-right">
          <button
            type="button"
            class="topbar-icon-btn theme-toggle-btn"
            :aria-label="isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'"
            :title="isDark ? 'Mode terang' : 'Mode gelap'"
            @click="toggleTheme"
          >
            <svg v-if="isDark" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
            <svg v-else width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          </button>

          <router-link
            to="/notifikasi"
            class="topbar-icon-btn"
            :aria-label="notifBaru > 0 ? `Notifikasi, ${notifBaru} belum dibaca` : 'Notifikasi'"
          >
            <Icon name="bell" size="md" />
            <span v-if="notifBaru > 0" class="topbar-badge tabular-nums">
              {{ notifBaru > 99 ? "99+" : notifBaru }}
            </span>
          </router-link>

          <router-link
            to="/profil"
            class="avatar-link"
            :aria-label="`Profil ${auth.profil?.nama || 'saya'}`"
          >
            <span class="avatar-circle" aria-hidden="true">
              {{ inisial }}
              <span
                v-if="auth.profil?.masih_password_awal"
                class="avatar-pwd-dot"
                title="Segera ganti password awal Anda"
              />
            </span>
            <span class="avatar-name">{{ namaDepan }}</span>
          </router-link>
        </div>
      </header>

      <div ref="contentScrollEl" class="content-scroll">
        <main id="main-content" class="page-container" tabindex="-1">
          <router-view v-slot="{ Component }">
            <Transition name="page-fade" mode="out-in">
              <component :is="Component" />
            </Transition>
          </router-view>
        </main>
      </div>
    </div>

    <nav class="mob-nav" aria-label="Navigasi cepat mobile">
      <div class="mob-nav-track" :style="{ '--mob-cols': punyaApproval ? 5 : 4 }">
        <span
          class="mob-indicator"
          :class="{ 'is-visible': mobActiveIndex >= 0 }"
          :style="mobIndicatorStyle"
          aria-hidden="true"
        />

        <router-link to="/" class="mob-link" exact-active-class="is-active">
          <span class="mob-icon-wrap"><Icon name="home" size="md" /></span>
          <span>Beranda</span>
        </router-link>

        <router-link to="/pengajuan/izin" class="mob-link" :class="{ 'is-active': isIzinActive }">
          <span class="mob-icon-wrap"><Icon name="file" size="md" /></span>
          <span>Izin</span>
        </router-link>

        <router-link to="/pengajuan/lembur" class="mob-link" :class="{ 'is-active': isLemburActive }">
          <span class="mob-icon-wrap"><Icon name="clock" size="md" /></span>
          <span>Lembur</span>
        </router-link>

        <router-link
          to="/riwayat/pengajuan"
          class="mob-link"
          :class="{ 'is-active': isRiwayatActive }"
        >
          <span class="mob-icon-wrap"><Icon name="history" size="md" /></span>
          <span>Riwayat</span>
        </router-link>

        <router-link
          v-if="punyaApproval"
          :to="tujuanPersetujuan"
          class="mob-link"
          :class="{ 'is-active': isApprovalActive, 'mob-link-approval-alert': perluPersetujuan > 0 && !isApprovalActive }"
        >
          <span class="mob-icon-wrap" :class="{ 'has-approval-alert': perluPersetujuan > 0 }">
            <Icon name="shield-check" size="md" />
            <span v-if="perluPersetujuan > 0" class="approval-icon-wave" aria-hidden="true" />
            <span v-if="perluPersetujuan > 0" class="mob-count mob-count-approval tabular-nums">
              {{ perluPersetujuan > 99 ? "99+" : perluPersetujuan }}
            </span>
          </span>
          <span>Persetujuan</span>
        </router-link>
      </div>
    </nav>

    <ConfirmDialog
      :open="confirmLogout"
      title="Keluar dari akun?"
      message="Sesi Anda akan diakhiri dan Anda perlu masuk kembali untuk mengakses pengajuan."
      confirm-text="Ya, Keluar"
      cancel-text="Batal"
      variant="danger"
      @confirm="keluar"
      @cancel="confirmLogout = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useToast } from "@/composables/useToast";
import { useTheme } from "@/composables/useTheme";
import Icon from "@/components/Icons.vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const { isDark, toggleTheme } = useTheme();

const collapsed = ref(false);
const confirmLogout = ref(false);
const contentScrollEl = ref<HTMLElement | null>(null);

watch(
  () => route.fullPath.split("#")[0],
  () => {
    contentScrollEl.value?.scrollTo({ top: 0 });
  }
);

const notifBaru = computed(() => auth.jumlahNotifBaru);
let timer: number | undefined;
let tabletQuery: MediaQueryList | null = null;

function syncTabletCollapse(e?: MediaQueryListEvent) {
  const isTablet = e ? e.matches : !!tabletQuery?.matches;
  collapsed.value = isTablet;
}

const inisial = computed(() => {
  const nama = String(auth.profil?.nama || "").trim();
  if (!nama) return "?";
  const kata = nama.split(/\s+/).filter(Boolean);
  if (kata.length >= 2) return (kata[0].charAt(0) + kata[1].charAt(0)).toUpperCase();
  return nama.slice(0, 2).toUpperCase();
});

const namaDepan = computed(() => {
  const nama = String(auth.profil?.nama || "Karyawan").trim();
  return nama.split(/\s+/)[0] || "Karyawan";
});

const judulHalaman = computed(() => {
  const t = route.name as string;
  const peta: Record<string, string> = {
    dashboard: "Beranda",
    "pengajuan-izin": "Pengajuan Izin",
    "pengajuan-lembur": "Pengajuan Lembur",
    "riwayat-pengajuan": "Riwayat Saya",
    "tracking-detail": "Detail Pengajuan",
    notifikasi: "Notifikasi",
    approval: String(route.params.peran) === "manager" ? "Persetujuan Manager" : "Persetujuan Atasan",
    "approval-detail": "Detail Persetujuan",
    profil: "Profil Saya",
  };
  return peta[t] || "SIP";
});

const isIzinActive = computed(() => route.name === "pengajuan-izin");
const isLemburActive = computed(() => route.name === "pengajuan-lembur");
const isRiwayatActive = computed(() => {
  const n = route.name as string;
  return n === "riwayat-pengajuan" || n === "tracking-detail";
});

const isApprovalActive = computed(() => {
  const n = route.name as string;
  return n === "approval" || n === "approval-detail";
});

const isSubPage = computed(() => {
  const n = String(route.name || "");
  return n === "tracking-detail" || n === "approval-detail" || n === "notifikasi" || n === "profil";
});

function kembali() {
  if (window.history.state?.back) {
    router.back();
    return;
  }
  const n = String(route.name || "");
  if (n === "tracking-detail") {
    router.push({ name: "riwayat-pengajuan" });
  } else if (n === "approval-detail") {
    router.push({ name: "approval", params: { peran: String(route.params.peran || "atasan") } });
  } else {
    router.push({ name: "dashboard" });
  }
}

const punyaAtasan = computed(() => auth.punyaRole("atasan"));
const punyaManager = computed(() => auth.punyaRole("manager"));
const punyaApproval = computed(() => punyaAtasan.value || punyaManager.value);

const mobActiveIndex = computed(() => {
  if (route.name === "dashboard") return 0;
  if (isIzinActive.value) return 1;
  if (isLemburActive.value) return 2;
  if (isRiwayatActive.value) return 3;
  if (punyaApproval.value && isApprovalActive.value) return 4;
  return -1;
});

const mobLastIndex = ref(0);
watch(mobActiveIndex, (idx) => {
  if (idx >= 0) mobLastIndex.value = idx;
}, { immediate: true });

const mobIndicatorStyle = computed(() => ({
  transform: `translateX(${mobLastIndex.value * 100}%)`,
}));

const jumlahAtasan = computed(() => auth.dashboard?.perlu_persetujuan?.sebagai_atasan || 0);
const jumlahManager = computed(() => auth.dashboard?.perlu_persetujuan?.sebagai_manager || 0);
const perluPersetujuan = computed(() => jumlahAtasan.value + jumlahManager.value);

const tujuanPersetujuan = computed(() => {
  if (punyaManager.value && jumlahManager.value > 0) {
    return { name: "approval", params: { peran: "manager" } };
  }
  if (punyaAtasan.value) return { name: "approval", params: { peran: "atasan" } };
  return { name: "approval", params: { peran: "manager" } };
});

function keluar() {
  confirmLogout.value = false;
  auth.logout();
  if (timer) window.clearInterval(timer);
  toast.info("Anda telah keluar dari akun.");
  router.push({ name: "login" });
}

function muatNotif() {
  auth.muatNotifikasi().catch(() => {});
  if (punyaApproval.value) auth.muatDashboard().catch(() => {});
}

onMounted(() => {
  tabletQuery = window.matchMedia("(min-width: 768px) and (max-width: 1023px)");
  syncTabletCollapse();
  tabletQuery.addEventListener("change", syncTabletCollapse);

  muatNotif();
  if (!auth.dashboard) auth.muatDashboard().catch(() => {});
  timer = window.setInterval(muatNotif, 30000);
});

onUnmounted(() => {
  if (timer) window.clearInterval(timer);
  tabletQuery?.removeEventListener("change", syncTabletCollapse);
});

watch(
  () => route.fullPath.split("#")[0],
  () => {
    muatNotif();
  }
);
</script>

<style scoped>
.shell {
  min-height: 100dvh;
  display: flex;
  background: var(--bg-canvas);
}

/* Sidebar */
.sidebar {
  width: 248px;
  flex-shrink: 0;
  background: var(--brand-ink);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100dvh;
  border-right: 1px solid rgba(255, 255, 255, 0.1);
  transition: width var(--transition-base), transform var(--transition-base);
  z-index: 45;
}

.sidebar-collapsed .sidebar {
  width: 76px;
}

.sb-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

.sidebar-collapsed .sb-top {
  flex-direction: column;
  gap: 8px;
  padding: 12px 8px;
}

.sb-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #ffffff;
  text-decoration: none;
  min-width: 0;
}

.sb-logo-frame {
  width: 38px;
  height: 38px;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 0;
}

.sb-logo-img {
  width: 36px;
  height: 36px;
  object-fit: contain;
  display: block;
  border-radius: 8px;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.28));
}

.sb-brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
  min-width: 0;
}

.sb-brand-text strong {
  font-size: 14.5px;
  font-weight: 800;
  color: #ffffff;
  white-space: nowrap;
}

.sb-brand-text small {
  font-size: 11px;
  color: #94a3b8;
  font-weight: 500;
}

.sb-icon-btn {
  width: 44px;
  height: 44px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.06);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color var(--transition-fast);
}

.sb-icon-btn:hover {
  background: rgba(255, 255, 255, 0.16);
}

.sb-icon-btn:focus-visible {
  outline-color: #ffffff;
}

.sb-nav {
  flex: 1;
  padding: 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
}

.sb-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.12);
  margin: 8px 4px;
}

.sb-link {
  position: relative;
  min-height: 44px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  color: #cbd5e1;
  text-decoration: none;
  font-size: 14px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 12px;
  border: none;
  background: transparent;
  width: 100%;
  text-align: left;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.sidebar-collapsed .sb-link {
  justify-content: center;
  padding: 10px;
}

.sb-link:hover {
  background: var(--brand-ink-soft);
  color: #ffffff;
}

.sb-link:focus-visible {
  outline-color: #ffffff;
}

.sb-link.is-active {
  background: var(--brand-primary);
  color: #ffffff;
}

.sb-link-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sb-count {
  margin-left: auto;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  background: var(--accent-amber);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.sb-count-danger {
  background: var(--danger);
}

.sb-icon-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.sb-link-approval-alert {
  background: rgba(239, 68, 68, 0.14);
  color: #ffffff;
}

.sb-link-approval-alert:hover {
  background: rgba(239, 68, 68, 0.24);
}

.sb-icon-wrap.has-approval-alert {
  color: #fca5a5;
}

.sb-link.is-active .sb-icon-wrap.has-approval-alert {
  color: #ffffff;
}

.approval-icon-wave {
  position: absolute;
  inset: -4px;
  border-radius: 999px;
  border: 2px solid rgba(239, 68, 68, 0.75);
  pointer-events: none;
  animation: approval-wave 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.sb-count-approval {
  position: relative;
  border-radius: 999px;
  background: #ef4444;
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.45);
}

.sb-count-approval::after {
  content: "";
  position: absolute;
  inset: -2px;
  border-radius: 999px;
  border: 2px solid rgba(239, 68, 68, 0.85);
  pointer-events: none;
  animation: approval-badge-wave 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  animation-delay: 0.35s;
}

@keyframes approval-wave {
  0% {
    transform: scale(0.85);
    opacity: 0.9;
  }
  75%,
  100% {
    transform: scale(1.65);
    opacity: 0;
  }
}

@keyframes approval-badge-wave {
  0% {
    transform: scale(0.95);
    opacity: 0.9;
  }
  75%,
  100% {
    transform: scale(1.55);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .approval-icon-wave,
  .sb-count-approval::after,
  .mob-count-approval::after {
    animation: none;
    opacity: 0;
  }
}

.sb-count-compact {
  position: absolute;
  top: 4px;
  right: 4px;
  margin-left: 0;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  font-size: 10px;
}

.sb-foot {
  padding: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.sb-logout {
  color: #f87171;
}

.sb-logout:hover {
  background: rgba(185, 28, 28, 0.28);
  color: #ffffff;
}

/* Main area & Topbar */
.main-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.content-scroll {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

@media (min-width: 769px) {
  .shell {
    height: 100dvh;
    overflow: hidden;
  }

  .main-wrap {
    height: 100dvh;
    overflow: hidden;
  }

  .content-scroll {
    overflow-y: auto;
    scrollbar-gutter: stable;
    scroll-behavior: smooth;
  }
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 25;
  min-height: 64px;
  padding: 8px 24px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-default);
  box-shadow: var(--shadow-sm);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.topbar-context {
  min-width: 0;
}

.topbar-heading {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary);
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar-sub {
  margin: 1px 0 0;
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.role-chip {
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: 12px;
  font-weight: 700;
}

.topbar-icon-btn {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  transition: background-color var(--transition-fast);
}

.topbar-icon-btn:hover {
  background: var(--bg-subtle);
}

.topbar-back-btn {
  width: 40px;
  height: 40px;
  margin-left: -6px;
  border: none;
  background: transparent;
  border-radius: 999px;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color var(--transition-fast), transform 140ms var(--ease-spring);
}

.topbar-back-btn:active {
  transform: scale(0.92);
}

.topbar-back-btn:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: 2px;
}

.theme-toggle-btn {
  border: none;
  background: transparent;
  border-radius: 999px;
  cursor: pointer;
}

.theme-toggle-btn:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: 2px;
  border-radius: 999px;
}

.topbar-badge {
  position: absolute;
  top: 5px;
  right: 5px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: var(--radius-full);
  background: var(--danger);
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  line-height: 18px;
  text-align: center;
}

.avatar-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 4px 10px 4px 4px;
  border-radius: 999px;
  color: var(--text-primary);
  text-decoration: none;
  transition: background-color var(--transition-fast), box-shadow var(--transition-fast);
}

.avatar-link:hover {
  background: var(--bg-subtle);
}

.avatar-link:focus-visible {
  outline: 2px solid var(--brand-primary);
  outline-offset: 2px;
  border-radius: 999px;
}

.avatar-circle {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 999px;
  background: var(--brand-primary);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pwd-alert-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #f59e0b;
  box-shadow: 0 0 0 2px var(--bg-surface);
  margin-left: auto;
  flex-shrink: 0;
}

.avatar-pwd-dot {
  position: absolute;
  top: -1px;
  right: -1px;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: #f59e0b;
  border: 2px solid var(--bg-surface);
}

.avatar-name {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.page-container {
  width: 100%;
  max-width: 1040px;
  margin: 0 auto;
  padding: 24px 24px 40px;
  flex: 1;
}

.page-container:focus {
  outline: 2px solid transparent;
}

/* Approval Priority Strip (non-Home pages) */
.approval-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
  padding: 12px 14px;
  border-radius: var(--radius-lg);
  background: var(--accent-amber-soft);
  border: 1px solid var(--accent-amber-border);
  border-left-width: 4px;
  color: var(--accent-amber-text);
  text-decoration: none;
  transition: background-color var(--transition-fast);
}

.approval-strip:hover {
  background: #fde68a;
}

.as-icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  background: rgba(180, 83, 9, 0.14);
  color: var(--accent-amber-text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.as-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.as-body strong {
  font-size: 14px;
  font-weight: 800;
  color: var(--accent-amber-text);
}

.as-body span {
  font-size: 12.5px;
  color: var(--accent-amber-text);
}

.as-cta {
  padding: 8px 14px;
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  border-radius: var(--radius-md);
  background: var(--accent-amber);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 700;
  flex-shrink: 0;
}

.mob-nav {
  display: none;
}

/* Tablet range */
@media (max-width: 1023px) {
  .topbar {
    padding: 8px 18px;
  }

  .page-container {
    padding: 20px 18px 36px;
  }
}

/* Mobile/narrow breakpoint: pakai fixed topbar agar tidak hilang saat View Transition di HP yang sudah di-scroll */
@media (max-width: 768px) {
  .topbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 30;
  }

  .content-scroll {
    padding-top: 64px;
  }
}

/* Phone breakpoint */
@media (max-width: 767px) {
  .sidebar {
    display: none;
  }

  .topbar {
    padding: 8px 12px;
    min-height: 58px;
  }

  .content-scroll {
    padding-top: 58px;
  }

  .topbar-sub,
  .role-chip,
  .avatar-name {
    display: none;
  }

  .avatar-link {
    width: 44px;
    height: 44px;
    padding: 0;
    justify-content: center;
    border-radius: 999px;
  }

  .page-container {
    padding: 16px 14px calc(84px + env(safe-area-inset-bottom));
  }

  .approval-strip {
    flex-wrap: wrap;
  }

  .mob-nav {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 30;
    display: block;
    background: var(--bg-surface);
    border-top: 1px solid var(--border-default);
    padding: 5px 6px calc(6px + env(safe-area-inset-bottom));
    box-shadow: 0 -2px 10px rgba(14, 37, 61, 0.08);
  }

  .mob-nav-track {
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--mob-cols, 4), minmax(0, 1fr));
    width: 100%;
  }

  .mob-indicator {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: calc(100% / var(--mob-cols, 4));
    border-radius: var(--radius-md);
    background: var(--brand-soft);
    opacity: 0;
    pointer-events: none;
    transition:
      transform 280ms var(--ease-spring),
      opacity 180ms ease;
    will-change: transform;
  }

  .mob-indicator.is-visible {
    opacity: 1;
  }

  .mob-link {
    position: relative;
    z-index: 1;
    min-height: 48px;
    padding: 5px 2px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    font-size: 11px;
    font-weight: 700;
    color: var(--text-muted);
    text-decoration: none;
    border-radius: var(--radius-md);
    white-space: nowrap;
    transition: color 200ms ease, transform 140ms var(--ease-spring);
  }

  .mob-link:active {
    transform: scale(0.94);
  }

  .mob-link.is-active {
    color: var(--brand-primary);
  }

  .mob-icon-wrap {
    position: relative;
    display: inline-flex;
    transition: transform 240ms var(--ease-spring);
  }

  .mob-link.is-active .mob-icon-wrap {
    transform: translateY(-1px);
  }

  .mob-link-approval-alert {
    color: #dc2626;
  }

  .mob-count {
    position: absolute;
    top: -6px;
    right: -12px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: var(--radius-full);
    background: var(--accent-amber);
    color: #ffffff;
    font-size: 9.5px;
    font-weight: 800;
    line-height: 16px;
    text-align: center;
  }

  .mob-count-approval {
    background: #ef4444;
    min-width: 18px;
    height: 18px;
    line-height: 18px;
    box-shadow: 0 2px 6px rgba(239, 68, 68, 0.45);
  }

  .mob-count-approval::after {
    content: "";
    position: absolute;
    inset: -2px;
    border-radius: 999px;
    border: 2px solid rgba(239, 68, 68, 0.85);
    pointer-events: none;
    animation: approval-badge-wave 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    animation-delay: 0.35s;
  }
}

@media (max-width: 380px) {
  .mob-link {
    font-size: 10px;
  }
}
</style>
