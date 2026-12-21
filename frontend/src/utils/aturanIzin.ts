/**
 * Aturan pengajuan izin (SIP - Sistem Izin Pegawai) & rujukan Buku Saku Karyawan
 * (Kencana Print — No. Ref: 016/EKS/HRD-KP/V/2024) khusus untuk ketentuan yang tertulis di Buku Saku.
 */

export const NO_REF_BUKU_SAKU = "016/EKS/HRD-KP/V/2024";
export const DEP_MARKETING_RETAIL = "MKTR";
export const MAKS_MENIT_MENINGGALKAN = 120;

export function keMenitJam(value?: string | null): number | null {
  const s = String(value || "").trim();
  if (!s || s === "00:00" || s === "00:00:00") return null;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function isMarketingRetail(departemen?: string | null): boolean {
  return String(departemen || "").trim().toUpperCase() === DEP_MARKETING_RETAIL;
}

/** Hitung tanggal H+1 hari kerja (Sabtu dihitung, Minggu & daftar hari libur dilewati). */
export function hitungTanggalH1Kerja(tanggalAkhir: string, libur: string[] = []): string {
  const text = String(tanggalAkhir || "").slice(0, 10);
  const d = new Date(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || isNaN(d.getTime())) return text;
  const liburSet = new Set(libur.map((x) => String(x).slice(0, 10)));
  d.setUTCDate(d.getUTCDate() + 1);
  for (let guard = 0; guard < 31; guard++) {
    const iso = d.toISOString().slice(0, 10);
    if (d.getUTCDay() !== 0 && !liburSet.has(iso)) return iso;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}

function fmtTglId(iso: string): string {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

function fmtJamMenit(menit: number): string {
  return `${String(Math.floor(menit / 60)).padStart(2, "0")}:${String(menit % 60).padStart(2, "0")}`;
}

export interface GalatBatasWaktu {
  field: "tanggal" | "jam2";
  pesan: string;
}

/** Validasi live batas waktu pengajuan di form (cerminan validasi backend). */
export function cekBatasWaktuIzinClient(params: {
  jenisId: number;
  tanggal: string;
  tanggal2?: string;
  jam2?: string;
  isMktr: boolean;
  hariIni: string;
  menitSekarang: number;
  libur: string[];
}): GalatBatasWaktu | null {
  const { jenisId, tanggal, tanggal2, jam2, isMktr, hariIni, menitSekarang, libur } = params;
  if (!jenisId || !tanggal || !hariIni) return null;
  const tglAkhir = String(tanggal2 || tanggal).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tglAkhir)) return null;

  if (jenisId === 1) {
    if (tglAkhir < hariIni) {
      return {
        field: "tanggal",
        pesan: "Izin Terlambat hanya dapat diajukan maksimal pada hari H keterlambatan (tidak bisa H+1).",
      };
    }
    return null;
  }

  if (jenisId === 2 || jenisId === 4) {
    const label = jenisId === 2 ? "1/2 Hari" : "Meninggalkan Pekerjaan";
    if (tglAkhir < hariIni) {
      return {
        field: "tanggal",
        pesan: `Pengajuan Izin ${label} hanya dapat dibuat maksimal pada hari H sebelum jam selesai izin (tidak bisa H+1).`,
      };
    }
    const mJam2 = keMenitJam(jam2);
    if (tglAkhir === hariIni && mJam2 !== null && menitSekarang >= mJam2) {
      return {
        field: "jam2",
        pesan: `Pengajuan Izin ${label} hanya dapat dibuat sebelum jam selesai izin (${fmtJamMenit(mJam2)} WIB).`,
      };
    }
    return null;
  }

  // Tidak Masuk (3) & Dinas Luar (5): maksimal H+1 hari kerja 10.00 WIB (14.00 WIB khusus MKTR, teks diseragamkan)
  const batasTgl = hitungTanggalH1Kerja(tglAkhir, libur);
  const batasMenit = isMktr ? 14 * 60 : 10 * 60;
  if (hariIni > batasTgl || (hariIni === batasTgl && menitSekarang > batasMenit)) {
    return {
      field: "tanggal",
      pesan: `Batas maksimal pengajuan izin adalah H+1 hari kerja pukul 10.00 WIB (batas: ${fmtTglId(batasTgl)} pukul 10.00 WIB). Dasar: Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.a.2.`,
    };
  }
  return null;
}

/** Validasi batas H+1 pengajuan lembur di sisi klien (14.00 WIB khusus MKTR secara diam-diam, teks diseragamkan 10.00 WIB). */
export function validasiAturanLemburClient(params: {
  tanggalList: string[];
  isMktr: boolean;
  hariIni: string;
  menitSekarang: number;
  libur: string[];
}): string | null {
  const { tanggalList, isMktr, hariIni, menitSekarang, libur } = params;
  const batasMenit = isMktr ? 14 * 60 : 10 * 60;
  const unik = [...new Set(tanggalList.map((t) => String(t || "").slice(0, 10)).filter(Boolean))];
  for (const tgl of unik) {
    const batasTgl = hitungTanggalH1Kerja(tgl, libur);
    if (hariIni > batasTgl || (hariIni === batasTgl && menitSekarang > batasMenit)) {
      return `Batas maksimal pengajuan lembur untuk tanggal ${fmtTglId(tgl)} adalah H+1 hari kerja pukul 10.00 WIB (batas: ${fmtTglId(batasTgl)} pukul 10.00 WIB).`;
    }
  }
  return null;
}

/** 1 baris hint dinamis di bawah dropdown Jenis Izin. */
export function ringkasanAturanJenis(jenisId: number, _isMktr?: boolean): string {
  if (jenisId === 1) {
    return "Pengajuan maksimal hari H keterlambatan (tidak bisa H+1).";
  }
  if (jenisId === 2) {
    return "Pengajuan maksimal hari H sebelum jam selesai izin (tidak bisa H+1).";
  }
  if (jenisId === 4) {
    return "Maksimal 2 jam (>2 jam pilih 1/2 Hari) · Pengajuan maksimal hari H sebelum jam selesai izin (tidak bisa H+1).";
  }
  if (jenisId === 3 || jenisId === 5) {
    return "Pengajuan maksimal H+1 hari kerja pukul 10.00 WIB dari tanggal akhir izin (Minggu & hari libur dilewati).";
  }
  return "";
}

export interface DasarAturanPenolakan {
  pasal: string;
  judul: string;
  ringkasan: string;
}

/** Dasar ketentuan untuk ditampilkan pada alasan penolakan (pasal Buku Saku hanya dicantumkan bila memang ada di Buku Saku). */
export function dasarAturanPenolakan(
  jenisId?: number | null,
  namaJenis?: string | null
): DasarAturanPenolakan | null {
  const id = Number(jenisId || 0);
  const nama = String(namaJenis || "").toLowerCase();

  if (id === 1 || nama.includes("terlambat")) {
    return {
      pasal: `Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} — Bagian A.2.b.1 & D.2`,
      judul: "Ketentuan Izin Terlambat",
      ringkasan:
        "Karyawan wajib memberitahu atasan. Datang >15 menit tanpa pemberitahuan/izin atasan dipulangkan dan terhitung ALPHA.",
    };
  }
  if (id === 4 || nama.includes("meninggalkan")) {
    return {
      pasal: `Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} — Bagian A.2.b.2`,
      judul: "Ketentuan Izin Meninggalkan Pekerjaan",
      ringkasan:
        "Durasi maksimal 2 jam (lebih dari 2 jam gunakan jenis Izin 1/2 Hari) dan memerlukan persetujuan atasan.",
    };
  }
  if (id === 3 || nama.includes("tidak masuk")) {
    return {
      pasal: `Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} — Bagian A.2.b.4 & A.2.a.2`,
      judul: "Ketentuan Izin Tidak Masuk",
      ringkasan:
        "Terjadwal wajib mengajukan izin minimal H-3; batas pengajuan maksimal H+1 hari kerja pukul 10.00 WIB. Sakit wajib surat keterangan dokter, lelayu wajib surat keterangan/foto bukti; tanpa pengajuan terhitung ALPHA.",
    };
  }
  if (id === 2 || nama.includes("1/2") || nama.includes("setengah")) {
    return {
      pasal: "Ketentuan Pengajuan Izin",
      judul: "Ketentuan Izin 1/2 Hari",
      ringkasan:
        "Pengajuan maksimal pada hari H sebelum jam selesai izin (tidak bisa H+1) dan memerlukan persetujuan atasan.",
    };
  }
  if (id === 5 || nama.includes("dinas")) {
    return {
      pasal: `Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} — Bagian A.2.a.2`,
      judul: "Ketentuan Perijinan Dinas Luar",
      ringkasan:
        "Pengajuan maksimal H+1 hari kerja pukul 10.00 WIB dari tanggal akhir izin.",
    };
  }
  return null;
}

export interface ItemAturanPopup {
  judul: string;
  pasal?: string;
  poin: string[];
}

export function daftarAturanPopup(_isMktr?: boolean): ItemAturanPopup[] {
  const teksBatasH1 = `Batas pengajuan maksimal H+1 hari kerja pukul 10.00 WIB dari tanggal akhir izin (Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.a.2); Minggu & hari libur dilewati.`;

  return [
    {
      judul: "Izin Terlambat",
      poin: [
        "Ajukan di aplikasi maksimal pada hari H keterlambatan (tidak bisa H+1), lalu kirim notifikasi WhatsApp ke atasan.",
      ],
    },
    {
      judul: "Izin 1/2 Hari",
      poin: [
        "Dapat diajukan sebelum hari H atau pada hari H selama sebelum jam selesai izin (tidak bisa H+1), lalu kirim notifikasi WhatsApp ke atasan.",
      ],
    },
    {
      judul: "Izin Meninggalkan Pekerjaan",
      poin: [
        `Durasi maksimal 2 jam (Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.b.2.a–b). Jika lebih dari 2 jam, gunakan jenis Izin 1/2 Hari.`,
        "Dapat diajukan sebelum hari H atau pada hari H selama sebelum jam selesai izin (tidak bisa H+1), lalu kirim notifikasi WhatsApp ke atasan.",
      ],
    },
    {
      judul: "Izin Tidak Masuk",
      poin: [
        `Terjadwal: wajib mengajukan izin minimal H-3 (Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.b.4.a).`,
        "Mendadak/mendesak: ajukan di aplikasi lalu kirim notifikasi WhatsApp ke atasan.",
        teksBatasH1,
        `Sakit wajib melampirkan surat keterangan dokter; lelayu wajib melampirkan surat keterangan/foto bukti (Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.b.4.c–d).`,
        `Tidak masuk tanpa pengajuan terhitung ALPHA (Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.b.4.e).`,
      ],
    },
    {
      judul: "Izin Dinas Luar",
      poin: [teksBatasH1],
    },
  ];
}

export function daftarAturanLemburPopup(): ItemAturanPopup[] {
  return [
    {
      judul: "Batas Waktu Pengajuan SPL (Lembur)",
      poin: [
        "Batas maksimal pengajuan lembur adalah H+1 hari kerja pukul 10.00 WIB dari tanggal lembur (Minggu & hari libur dilewati).",
      ],
    },
    {
      judul: "Ketentuan Jam Lembur",
      poin: [
        "Pilihan menit jam mulai & selesai lembur menggunakan kelipatan 30 menit (:00 atau :30).",
        "Jam selesai lembur harus lebih akhir dari jam mulai.",
        "Jam mulai lembur pada hari kerja akan dicocokkan HRD dengan jam selesai shift karyawan.",
      ],
    },
  ];
}
