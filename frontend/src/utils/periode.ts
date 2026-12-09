export const HARI_INDO = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

export const BULAN_PENUH = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export type KodePeriode = "" | "bulan_ini" | "bulan_lalu" | "3_bulan" | "tahun_ini";

export const OPSI_PERIODE: { value: KodePeriode; label: string }[] = [
  { value: "", label: "Semua periode" },
  { value: "bulan_ini", label: "Bulan ini" },
  { value: "bulan_lalu", label: "Bulan lalu" },
  { value: "3_bulan", label: "3 bulan terakhir" },
  { value: "tahun_ini", label: "Tahun ini" },
];

function isoLokal(tahun: number, bulanIndex: number, hari: number): string {
  const d = new Date(tahun, bulanIndex, hari);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const t = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${t}`;
}

export function tanggalHariIni(now = new Date()): string {
  return isoLokal(now.getFullYear(), now.getMonth(), now.getDate());
}

const GELAR_AKRONIM = new Set([
  "SE", "SH", "ST", "SP", "SS", "SM", "SKM", "SIP", "SAG", "SPI", "SPT", "STP",
  "SPD", "SPSI", "SSOS", "SAK", "SMN", "SKOM", "SHUM", "SHUT", "SKEP", "SFARM", "SGZ", "STR", "STRT",
  "MM", "MT", "MH", "ME", "MP", "MS", "MSI", "MPD", "MBA", "MSC", "MKOM", "MAK", "MKN", "MKES", "MHUM", "MPSI", "MFARM", "MKEP",
  "AMD", "AMDK", "AMDT", "AMDAK", "AMDP", "AMDKOM", "AMDKEP", "AMDFARM", "AMKEP", "AMK", "AMKL", "AMKG",
  "DR", "DRG", "DRH", "DRS", "DRA", "IR", "PROF", "PHD", "APT", "NS", "BDN", "AK", "CA", "CPA", "BKP",
  "II", "III", "IV", "HRD", "GA", "IT", "HO",
]);

function titleCaseKata(teks: string): string {
  return teks
    .toLowerCase()
    .replace(/(^|[\s\-./(])([a-z\u00C0-\u024F])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

export function formatNama(v: unknown): string {
  const s = String(v || "").trim();
  if (!s) return "";

  const idxKoma = s.indexOf(",");
  const bagianNama = idxKoma >= 0 ? s.slice(0, idxKoma) : s;
  const bagianGelar = idxKoma >= 0 ? s.slice(idxKoma) : "";

  const namaRapi = bagianNama
    .split(/\s+/)
    .map((token) => {
      const bersih = token.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      if (bersih && GELAR_AKRONIM.has(bersih)) return token.toUpperCase();
      // Deteksi pola gelar bertitik seperti S.Tr.T., S.Pd.I., A.Md.T.
      if (/^(?:s|m|a|dr|ir|ph)\.[a-z]+(?:\.[a-z]+)*\.?$/i.test(token)) {
        return token.toUpperCase();
      }
      return titleCaseKata(token);
    })
    .join(" ");

  return bagianGelar ? `${namaRapi}${bagianGelar.toUpperCase()}` : namaRapi;
}

export function formatTanggalDMY(v: unknown): string {
  const s = String(v || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return s.slice(0, 10) || "-";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatRentangDMY(awal: unknown, akhir?: unknown): string {
  const a = String(awal || "").slice(0, 10);
  const b = String(akhir || "").slice(0, 10);
  if (!a) return "-";
  return b && b !== a ? `${formatTanggalDMY(a)} s.d. ${formatTanggalDMY(b)}` : formatTanggalDMY(a);
}

export function formatTanggalHariDMY(v: unknown): string {
  const s = String(v || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return s.slice(0, 10) || "-";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const hari = HARI_INDO[d.getDay()];
  return hari ? `${hari}, ${m[3]}/${m[2]}/${m[1]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatRentangHariDMY(awal: unknown, akhir?: unknown): string {
  const a = String(awal || "").slice(0, 10);
  const b = String(akhir || "").slice(0, 10);
  if (!a) return "-";
  return b && b !== a
    ? `${formatTanggalHariDMY(a)} s.d. ${formatTanggalHariDMY(b)}`
    : formatTanggalHariDMY(a);
}

/**
 * Kelompokkan daftar tanggal ISO (YYYY-MM-DD) menjadi rentang berurutan.
 * Contoh: [09, 10, 11, 27] -> [["2026-12-09", "2026-12-11"], ["2026-12-27", "2026-12-27"]].
 */
export function kelompokkanTanggalISO(tanggals: unknown[]): [string, string][] {
  const unik = [
    ...new Set(
      tanggals
        .map((v) => String(v || "").trim().slice(0, 10))
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))
    ),
  ].sort();
  if (unik.length === 0) return [];

  const keHari = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
  };

  const hasil: [string, string][] = [];
  let awal = unik[0];
  let akhir = unik[0];
  let hariAkhir = keHari(unik[0]);

  for (let i = 1; i < unik.length; i++) {
    const t = unik[i];
    const h = keHari(t);
    if (h === hariAkhir + 1) {
      akhir = t;
      hariAkhir = h;
    } else {
      hasil.push([awal, akhir]);
      awal = t;
      akhir = t;
      hariAkhir = h;
    }
  }
  hasil.push([awal, akhir]);
  return hasil;
}

export function formatDaftarTanggalISO(tanggals: unknown[]): string {
  const grup = kelompokkanTanggalISO(tanggals);
  if (grup.length === 0) return "-";
  return grup.map(([a, b]) => (a === b ? a : `${a} s.d. ${b}`)).join(", ");
}

export function formatDaftarTanggalDMY(tanggals: unknown[]): string {
  const grup = kelompokkanTanggalISO(tanggals);
  if (grup.length === 0) return "-";
  return grup
    .map(([a, b]) => (a === b ? formatTanggalDMY(a) : `${formatTanggalDMY(a)} s.d. ${formatTanggalDMY(b)}`))
    .join(", ");
}

export function formatDaftarTanggalHariDMY(tanggals: unknown[]): string {
  const grup = kelompokkanTanggalISO(tanggals);
  if (grup.length === 0) return "-";
  if (grup.length === 1) {
    const [a, b] = grup[0];
    return formatRentangHariDMY(a, b);
  }
  return grup
    .map(([a, b]) => (a === b ? formatTanggalDMY(a) : `${formatTanggalDMY(a)} s.d. ${formatTanggalDMY(b)}`))
    .join(", ");
}

export function rentangPeriode(
  kode: KodePeriode,
  now = new Date()
): { dari?: string; sampai?: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (kode === "bulan_ini") {
    return { dari: isoLokal(y, m, 1), sampai: isoLokal(y, m + 1, 0) };
  }
  if (kode === "bulan_lalu") {
    return { dari: isoLokal(y, m - 1, 1), sampai: isoLokal(y, m, 0) };
  }
  if (kode === "3_bulan") {
    return { dari: isoLokal(y, m - 2, 1), sampai: isoLokal(y, m + 1, 0) };
  }
  if (kode === "tahun_ini") {
    return { dari: isoLokal(y, 0, 1), sampai: isoLokal(y, 11, 31) };
  }
  return {};
}
