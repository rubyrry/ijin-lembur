import { defineStore } from "pinia";
import api from "@/api/axios";
import { formatNama } from "@/utils/periode";

function rapikanProfil(p: Profil | null): Profil | null {
  if (!p) return null;
  return {
    ...p,
    nama: formatNama(p.nama) || p.nama,
    atasan_nama: p.atasan_nama ? formatNama(p.atasan_nama) : p.atasan_nama,
    manager_nama: p.manager_nama ? formatNama(p.manager_nama) : p.manager_nama,
    rantai_atasan: Array.isArray(p.rantai_atasan)
      ? p.rantai_atasan.map((n) => ({ ...n, nama: formatNama(n.nama) || n.nama }))
      : [],
  };
}

export interface RantaiAtasanNode {
  level: number;
  tahap: string;
  nik: string;
  nama: string;
  jabatan?: string | null;
  is_manager: boolean;
}

export interface Profil {
  nik: string;
  nama: string;
  pabrik: string;
  pabrik_nama?: string;
  departemen?: string;
  departemen_nama?: string | null;
  jabatan?: string;
  jabatan_nama?: string | null;
  bagian?: string;
  atasan_nik?: string | null;
  atasan_nama?: string | null;
  atasan_jabatan?: string | null;
  atasan_telp?: string | null;
  atasan_jenkel?: number | null;
  atasan_aktif?: boolean;
  manager_nik?: string | null;
  manager_nama?: string | null;
  manager_telp?: string | null;
  manager_jenkel?: number | null;
  langsung_hrd?: boolean;
  rantai_atasan?: RantaiAtasanNode[];
  atasan_bermasalah?: boolean;
  rantai_terputus?: boolean;
  peringatan_atasan?: string | null;
  masih_password_awal?: boolean;
  bawahan_langsung?: number;
  total_bawahan?: number;
  roles: string[];
}

/** Status baca notifikasi disimpan per NIK agar tidak tercampur antar akun. */
function kunciNotifDibaca(nik?: string): string {
  return `notif_dibaca_${nik || "umum"}`;
}

function bacaNotifDibaca(nik?: string): string[] {
  try {
    const mentah = localStorage.getItem(kunciNotifDibaca(nik));
    const daftar = mentah ? JSON.parse(mentah) : [];
    return Array.isArray(daftar) ? daftar.map(String) : [];
  } catch {
    return [];
  }
}

export const useAuthStore = defineStore("auth", {
  state: () => ({
    token: localStorage.getItem("token") || "",
    profil: null as Profil | null,
    dashboard: null as Record<string, any> | null,
    notifikasi: null as Record<string, any> | null,
    notifDibaca: [] as string[],
  }),
  getters: {
    sudahLogin: (s) => !!s.token,
    punyaRole: (s) => (r: string) => (s.profil?.roles || []).includes(r),
    /** Jumlah pengajuan pending (untuk banner approval). */
    jumlahPending: (s) => Number(s.notifikasi?.badge?.total || 0),
    /** Jumlah notifikasi baru yang belum dibuka detailnya (badge lonceng). */
    jumlahNotifBaru: (s) =>
      ((s.notifikasi?.items || []) as any[]).filter(
        (n) => !s.notifDibaca.includes(String(n.id))
      ).length,
    /** Aturan akses menu izin/lembur: semua role boleh mengajukan untuk diri. */
    roleUtama: (s): string => s.profil?.roles?.[0] || "karyawan",
    labelRole(s): string {
      const jab = formatNama(s.profil?.jabatan_nama || s.profil?.jabatan || "");
      if (jab) return jab;
      const r = s.profil?.roles || [];
      if (r.includes("manager")) return "Manager";
      if (r.includes("atasan")) return "Atasan";
      return "Karyawan";
    },
  },
  actions: {
    async login(nik: string, password: string) {
      const { data } = await api.post("/auth/login", { nik, password });
      this.token = data.data.token;
      localStorage.setItem("token", this.token);
      this.profil = rapikanProfil(data.data.user);
    },
    async muatProfil() {
      if (!this.token) return;
      const { data } = await api.get("/auth/me");
      this.profil = rapikanProfil(data.data);
    },
    async muatDashboard() {
      if (!this.token) return;
      const { data } = await api.get("/dashboard");
      this.dashboard = data.data;
    },
    /** Notifikasi turunan 30 hari terakhir; dipanggil layout tiap 30 detik. */
    async muatNotifikasi() {
      if (!this.token) return;
      const { data } = await api.get("/notifikasi");
      this.notifikasi = data.data;
      this.notifDibaca = bacaNotifDibaca(this.profil?.nik);
    },
    /** Tandai satu notifikasi sudah dibuka saat detailnya diklik. */
    tandaiNotifDibaca(id: string) {
      const bersih = String(id || "");
      if (!bersih) return;
      if (!this.notifDibaca.includes(bersih)) this.notifDibaca.push(bersih);
      localStorage.setItem(
        kunciNotifDibaca(this.profil?.nik),
        JSON.stringify(this.notifDibaca)
      );
    },
    async gantiPassword(lama: string, baru: string) {
      await api.post("/auth/ganti-password", { password_lama: lama, password_baru: baru });
      await this.muatProfil();
    },
    logout() {
      this.token = "";
      this.profil = null;
      this.dashboard = null;
      this.notifikasi = null;
      this.notifDibaca = [];
      localStorage.removeItem("token");
    },
  },
});
