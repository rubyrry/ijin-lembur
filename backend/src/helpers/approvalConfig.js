/**
 * Konfigurasi workflow approval izin & lembur.
 *
 * Semua nama tabel/kolom di sini adalah nama AKTUAL di database `hrd2`
 * (lihat database/migrasi-hari1.sql). Tidak ada nama kolom karangan.
 *
 * Status header:
 *   menunggu_atasan -> menunggu_manager -> menunggu_hrd -> diterima
 *                                     \-> ditolak
 *
 * Keputusan per NIK disimpan di tpengajuan_approval; status header hanya
 * agregat (dipakai dashboard/riwayat).
 */

export const JENIS = {
    ijin: {
        key: 'ijin',
        label: 'Izin',
        header: 'tpengajuan_ijin',
        dtl: 'tpengajuan_ijin_dtl',
        tiket: 'pj_tiket',
        nik: 'pj_nik',
        pengaju: 'pj_pengaju_nik',
        tanggalBuat: 'pj_tanggal_buat',
        status: 'pj_status',
        tanggal: 'pj_ij_tanggal',
        tanggal2: 'pj_ij_tanggal2',
        tipe: 'pj_tipe',
        jenisId: 'pj_ji_id',
        jam: 'pj_jam',
        jam2: 'pj_jam2',
        keterangan: 'pj_keterangan',
        alasan: 'pj_alasan',
        lampiran: 'pj_lampiran',
        nomorDtl: 'pj_ij_nomor',
        nomorDok: 'IJN.',
        dokTable: 'tijin',
        dokKolom: 'ij_nomor',
        statusAtasan: 'pj_status_atasan',
        byAtasan: 'pj_by_atasan',
        tglAtasan: 'pj_tgl_atasan',
        catatanAtasan: 'pj_catatan_atasan',
        statusManager: 'pj_status_manager',
        byManager: 'pj_by_manager',
        tglManager: 'pj_tgl_manager',
        catatanManager: 'pj_catatan_manager',
        statusHrd: 'pj_status_hrd',
        byHrd: 'pj_by_hrd',
        tglHrd: 'pj_tgl_hrd',
        catatanHrd: 'pj_catatan_hrd',
        statusAwal: 'menunggu_atasan',
        statusSetelahAtasan: 'menunggu_manager',
        statusSetelahManager: 'menunggu_hrd',
        statusFinal: 'diterima',
    },
    lembur: {
        key: 'lembur',
        label: 'Lembur',
        header: 'tpengajuan_lembur',
        dtl: 'tpengajuan_lembur_dtl',
        tiket: 'pl_tiket',
        nik: 'pl_nik',
        pengaju: 'pl_pengaju_nik',
        tanggalBuat: 'pl_tanggal_buat',
        status: 'pl_status',
        tanggal: 'pl_tanggal',
        tanggal2: null,
        tipe: 'pl_tipe',
        jenisId: null,
        jam: null,
        jam2: null,
        keterangan: null,
        alasan: null,
        lampiran: null,
        nomorDtl: 'pl_lem_nomor',
        nomorDok: 'LEM.',
        dokTable: 'tlembur_hdr',
        dokKolom: 'lem_nomor',
        statusAtasan: 'pl_status_atasan',
        byAtasan: 'pl_by_atasan',
        tglAtasan: 'pl_tgl_atasan',
        catatanAtasan: 'pl_catatan_atasan',
        statusManager: 'pl_status_manager',
        byManager: 'pl_by_manager',
        tglManager: 'pl_tgl_manager',
        catatanManager: 'pl_catatan_manager',
        statusHrd: 'pl_status_hrd',
        byHrd: 'pl_by_hrd',
        tglHrd: 'pl_tgl_hrd',
        catatanHrd: 'pl_catatan_hrd',
        statusAwal: 'menunggu_atasan',
        statusSetelahAtasan: 'menunggu_manager',
        statusSetelahManager: 'menunggu_hrd',
        statusFinal: 'diterima',
    },
}

export const STATUS_LABEL = {
    menunggu_atasan: 'Menunggu Atasan',
    menunggu_manager: 'Menunggu Manager',
    menunggu_hrd: 'Menunggu HRD',
    diterima: 'Diterima',
    ditolak: 'Ditolak',
}

/** Normalisasi `jenis` dari URL/body. */
export function normalisasiJenis(value) {
    const v = String(value || '').trim().toLowerCase()
    if (v === 'ijin' || v === 'izin') return 'ijin'
    if (v === 'lembur') return 'lembur'
    return null
}

/** Normalisasi aksi setuju/tolak (menerima beberapa sinonim UI). */
export function normalisasiAksi(value) {
    const v = String(value || '').trim().toLowerCase()
    if (['setuju', 'approve', 'terima', 'approved', 'disetujui'].includes(v)) return 'setuju'
    if (['tolak', 'reject', 'ditolak'].includes(v)) return 'tolak'
    return null
}

/**
 * Dua alasan penolakan sesuai diagram:
 *   1. Tidak Sesuai
 *   2. Melewati Jam
 * Menerima kode angka, snake_case, atau label persis.
 */
const ALASAN = {
    '1': { kode: '1', label: 'Tidak Sesuai' },
    '2': { kode: '2', label: 'Melewati Jam' },
    'tidak_sesuai': { kode: '1', label: 'Tidak Sesuai' },
    'melewati_jam': { kode: '2', label: 'Melewati Jam' },
    'tidak sesuai': { kode: '1', label: 'Tidak Sesuai' },
    'melewati jam': { kode: '2', label: 'Melewati Jam' },
    '1. tidak sesuai': { kode: '1', label: 'Tidak Sesuai' },
    '2. melewati jam': { kode: '2', label: 'Melewati Jam' },
}

export function normalisasiAlasanTolak(value) {
    const v = String(value || '').trim().toLowerCase()
    return ALASAN[v] || null
}

/** Potong teks agar aman terhadap panjang kolom. */
export function potong(value, maks) {
    const s = String(value ?? '').trim()
    return s.length > maks ? s.slice(0, maks) : s
}

/** Catatan penolakan: "Tidak Sesuai - <catatan opsional>" (ASCII, aman latin1). */
export function catatanPenolakan(alasan, catatan) {
    const dasar = alasan.label
    const tambahan = potong(catatan, 160)
    return potong(tambahan ? `${dasar} - ${tambahan}` : dasar, 200)
}

/** Error HTTP sederhana (dibaca errorHandler lewat statusCode). */
export function gagal(message, statusCode = 400) {
    const err = new Error(message)
    err.statusCode = statusCode
    return err
}

/** Status yang boleh diproses pada tahap tertentu. */
export function statusTahap(cfg, tahap) {
    if (tahap === 'atasan') return cfg.statusAwal
    if (tahap === 'manager') return cfg.statusSetelahAtasan
    if (tahap === 'hrd') return cfg.statusSetelahManager
    return null
}

/** Kolom status/by/tgl/catatan sesuai tahap. */
export function kolomTahap(cfg, tahap) {
    if (tahap === 'atasan') {
        return {
            status: cfg.statusAtasan,
            by: cfg.byAtasan,
            tgl: cfg.tglAtasan,
            catatan: cfg.catatanAtasan,
        }
    }
    if (tahap === 'manager') {
        return {
            status: cfg.statusManager,
            by: cfg.byManager,
            tgl: cfg.tglManager,
            catatan: cfg.catatanManager,
        }
    }
    if (tahap === 'hrd') {
        return {
            status: cfg.statusHrd,
            by: cfg.byHrd,
            tgl: cfg.tglHrd,
            catatan: cfg.catatanHrd,
        }
    }
    return null
}
