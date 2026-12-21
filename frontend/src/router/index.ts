import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "@/stores/auth";

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to, from, savedPosition) {
    if (to.path === from.path && (to.hash === "#pratinjau" || from.hash === "#pratinjau")) {
      return false;
    }
    if (savedPosition) return savedPosition;
    return { top: 0, behavior: "smooth" };
  },
  routes: [
    {
      path: "/login",
      name: "login",
      component: () => import("@/views/LoginView.vue"),
      meta: { publik: true },
    },
    {
      path: "/cek/izin/:token",
      name: "public-tracking-izin",
      component: () => import("@/views/public/PublicIzinTrackingView.vue"),
      meta: { publik: true },
    },
    {
      path: "/",
      component: () => import("@/layouts/MobileLayout.vue"),
      children: [
        { path: "", name: "dashboard", component: () => import("@/views/DashboardView.vue") },
        { path: "kategori/izin", redirect: { name: "pengajuan-izin" } },
        {
          path: "pengajuan/izin",
          name: "pengajuan-izin",
          component: () => import("@/views/izin/PengajuanIzinView.vue"),
        },
        {
          path: "riwayat/izin",
          redirect: { name: "riwayat-pengajuan", query: { tab: "dokumen", jenis: "ijin" } },
        },
        { path: "kategori/lembur", redirect: { name: "pengajuan-lembur" } },
        {
          path: "pengajuan/lembur",
          name: "pengajuan-lembur",
          component: () => import("@/views/lembur/PengajuanLemburView.vue"),
        },
        {
          path: "riwayat/lembur",
          redirect: { name: "riwayat-pengajuan", query: { tab: "dokumen", jenis: "lembur" } },
        },
        {
          path: "riwayat/pengajuan",
          name: "riwayat-pengajuan",
          component: () => import("@/views/riwayat/TrackingListView.vue"),
        },
        {
          path: "riwayat/pengajuan/:jenis(ijin|lembur)/:tiket",
          name: "tracking-detail",
          component: () => import("@/views/riwayat/TrackingDetailView.vue"),
        },
        {
          path: "notifikasi",
          name: "notifikasi",
          component: () => import("@/views/NotifikasiView.vue"),
        },
        {
          path: "approval/:peran(atasan|manager)",
          name: "approval",
          component: () => import("@/views/approval/ApprovalListView.vue"),
          meta: { peranApproval: true },
        },
        {
          path: "approval/:peran(atasan|manager)/:jenis(ijin|lembur)/:tiket",
          name: "approval-detail",
          component: () => import("@/views/approval/ApprovalDetailView.vue"),
          meta: { peranApproval: true },
        },
        {
          path: "profil",
          name: "profil",
          component: () => import("@/views/ProfilView.vue"),
        },
      ],
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});

function tujuanAman(raw: unknown): string | null {
  return typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
}

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (to.meta.publik) {
    if (auth.sudahLogin && to.name === "login") {
      return tujuanAman(to.query.redirect) || { name: "dashboard" };
    }
    return true;
  }
  const redirectQuery = to.fullPath && to.fullPath !== "/" ? { redirect: to.fullPath } : undefined;
  if (!auth.sudahLogin) return { name: "login", query: redirectQuery };
  if (!auth.profil) {
    try {
      await auth.muatProfil();
    } catch {
      auth.logout();
      return { name: "login", query: redirectQuery };
    }
  }
  // Halaman approval hanya untuk role yang sesuai (atasan/manager).
  if (to.meta.peranApproval) {
    const peran = String(to.params.peran || "");
    if (!(auth.profil?.roles || []).includes(peran)) return { name: "dashboard" };
  }
  return true;
});

export default router;
