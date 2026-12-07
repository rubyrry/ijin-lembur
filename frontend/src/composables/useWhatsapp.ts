/** Helper pembuat tautan WhatsApp untuk notifikasi pengajuan izin & lembur. */

import { formatNama } from "../utils/periode";

const BULAN_INDO = [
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

export function sapaanWaktu(date = new Date()): string {
  const jam = date.getHours();
  if (jam >= 4 && jam < 11) return "Selamat pagi";
  if (jam >= 11 && jam < 15) return "Selamat siang";
  if (jam >= 15 && jam < 18) return "Selamat sore";
  return "Selamat malam";
}

function sapaanGender(jenkel?: number | null): string {
  if (jenkel === 1) return "Bapak";
  if (jenkel === 0 || jenkel === 2) return "Ibu";
  return "Bapak/Ibu";
}

export function labelTujuanWa(
  peran: string,
  nama?: string | null,
  jenkel?: number | null
): string {
  const bersih = formatNama(nama);
  return bersih ? `${sapaanGender(jenkel)} ${bersih} (${peran})` : peran;
}

export function formatTanggalIndo(teks: string): string {
  return String(teks || "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, th, bl, tg) => {
    const idx = Number(bl) - 1;
    const bulan = BULAN_INDO[idx];
    return bulan ? `${Number(tg)} ${bulan} ${th}` : `${th}-${bl}-${tg}`;
  });
}

function formatKeteranganIzin(ket?: string): string {
  const bersih = String(ket || "").trim();
  if (!bersih) return "";
  if (/^lain\s+lain$/i.test(bersih)) return "Lain-Lain";
  return bersih;
}

export interface PesanWaInput {
  jenis: "Izin" | "Lembur";
  tiket: string;
  tipe: "mandiri" | "kolektif";
  status?: string;
  pengajuNama?: string;
  pengajuNik?: string;
  diteruskanOlehNama?: string;
  penerimaNama?: string | null;
  penerimaJenkel?: number | null;
  tanggal: string;
  jenisIzin?: string;
  keterangan?: string;
  rincian?: string;
  alasan?: string;
  jumlahKaryawan?: number;
  adaLampiran?: boolean;
}

export function buatTeksWhatsapp(input: PesanWaInput, date = new Date()): string {
  const sapaan = sapaanWaktu(date);
  const panggilan = sapaanGender(input.penerimaJenkel);
  const keHrd = input.status === "menunggu_hrd";
  const namaPenerima = formatNama(input.penerimaNama);

  const sapaanPenerima = keHrd
    ? "Tim HRD"
    : namaPenerima
      ? `${panggilan} ${namaPenerima}`
      : input.status === "menunggu_manager"
        ? `${panggilan} Manager`
        : panggilan;

  const panggilanPenutup = keHrd ? "Tim HRD" : panggilan;

  const namaPengaju = formatNama(input.pengajuNama);
  const pengaju = namaPengaju
    ? `${namaPengaju}${input.pengajuNik ? ` (${input.pengajuNik})` : ""}`
    : input.pengajuNik || "saya";

  const tanggalFormatted = formatTanggalIndo(input.tanggal);
  const bagianTipe =
    input.tipe === "kolektif"
      ? ` secara kolektif untuk ${input.jumlahKaryawan || 1} karyawan`
      : "";

  const jenisLower = input.jenis === "Lembur" ? "lembur" : "izin";
  const penerus = formatNama(input.diteruskanOlehNama);

  const blokTiket = input.adaLampiran
    ? `Nomor Tiket: ${input.tiket}.\nLampiran surat dokter sudah terunggah di aplikasi.`
    : `Nomor Tiket: ${input.tiket}.`;

  // Template khusus penerusan dari Atasan ke Manager setelah Atasan menyetujui.
  if (penerus) {
    let kalimatAtasan: string;
    if (input.jenis === "Izin") {
      const ji = String(input.jenisIzin || "").trim();
      const ket = formatKeteranganIzin(input.keterangan);
      const bagianJenis = !ji
        ? "izin"
        : /^1\/2\s*hari$/i.test(ji)
          ? "izin selama 1/2 hari"
          : `izin ${ji}`;
      const bagianKet = ket ? ` dengan jenis izin ${ket}` : "";
      const bagianAlasan = input.alasan ? ` dengan alasan "${input.alasan}"` : "";
      kalimatAtasan = `Sebagai atasan langsung, saya, ${penerus}, telah meninjau dan menyetujui pengajuan izin${bagianTipe} atas nama ${pengaju}, berupa ${bagianJenis}${bagianKet}, untuk tanggal ${tanggalFormatted}${bagianAlasan}.`;
    } else {
      const uraian = String(input.rincian || input.alasan || "").trim();
      const bagianUraian = uraian ? ` dengan uraian pekerjaan "${uraian}"` : "";
      kalimatAtasan = `Sebagai atasan langsung, saya, ${penerus}, telah meninjau dan menyetujui pengajuan lembur${bagianTipe} atas nama ${pengaju}, untuk tanggal ${tanggalFormatted}${bagianUraian}.`;
    }

    return [
      `${sapaan}, ${sapaanPenerima}.`,
      kalimatAtasan,
      `Selanjutnya, pengajuan ini saya teruskan kepada ${panggilanPenutup} untuk ditinjau dan mendapatkan persetujuan pada tahap berikutnya.`,
      blokTiket,
      `Mohon kesediaan ${panggilanPenutup} untuk meninjau dan menyetujui pengajuan ${jenisLower} tersebut melalui aplikasi Izin & Lembur.`,
      "Terima kasih.",
    ].join("\n\n");
  }

  let kalimatPengajuan: string;
  if (input.jenis === "Izin") {
    const ji = String(input.jenisIzin || "").trim();
    const ket = formatKeteranganIzin(input.keterangan);
    const bagianJenis = !ji
      ? "izin"
      : /^1\/2\s*hari$/i.test(ji)
        ? "izin selama 1/2 hari"
        : `izin ${ji}`;
    const bagianKet = ket ? ` dengan jenis izin ${ket}` : "";
    const bagianAlasan = input.alasan ? `, dengan alasan "${input.alasan}"` : "";
    kalimatPengajuan = `Dengan ini, saya, ${pengaju}, mengajukan ${bagianJenis}${bagianKet}${bagianTipe} untuk tanggal ${tanggalFormatted}${bagianAlasan}.`;
  } else {
    const uraian = String(input.rincian || input.alasan || "").trim();
    const bagianUraian = uraian ? `, dengan uraian pekerjaan "${uraian}"` : "";
    kalimatPengajuan = `Dengan ini, saya, ${pengaju}, mengajukan lembur${bagianTipe} untuk tanggal ${tanggalFormatted}${bagianUraian}.`;
  }

  return [
    `${sapaan}, ${sapaanPenerima}.`,
    kalimatPengajuan,
    blokTiket,
    `Mohon kesediaan ${panggilanPenutup} untuk meninjau dan menyetujui pengajuan ${jenisLower} ini melalui aplikasi Izin & Lembur.`,
    "Terima kasih.",
  ].join("\n\n");
}

export function buatUrlWhatsapp(input: PesanWaInput): string {
  // Tanpa nomor tujuan agar pengguna bisa memilih kontak langsung di WhatsApp.
  return `https://wa.me/?text=${encodeURIComponent(buatTeksWhatsapp(input))}`;
}

/**
 * Buka tab kosong secara sinkron saat tombol diklik (sebelum `await`) agar
 * redirect ke WhatsApp setelah API selesai tidak diblokir popup blocker.
 */
export function siapkanTabWhatsapp(): Window | null {
  try {
    return window.open("about:blank", "_blank");
  } catch {
    return null;
  }
}

export function arahkanTabWhatsapp(tab: Window | null, url: string): void {
  if (!url) {
    if (tab && !tab.closed) tab.close();
    return;
  }
  if (tab && !tab.closed) {
    tab.opener = null;
    tab.location.href = url;
  } else {
    window.open(url, "_blank", "noopener");
  }
}
