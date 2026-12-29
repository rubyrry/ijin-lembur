import pool from '../config/database.js'
import { success } from '../helpers/response.js'
import { gagal } from '../helpers/approvalConfig.js'
import {
    daftarApproval,
    detailApproval,
    ringkasanApproval,
    prosesKeputusan,
} from '../services/approvalService.js'

/**
 * Controller approval Atasan & Manager (mobile, JWT biasa).
 *
 * Semua endpoint memvalidasi:
 *   - peran pada URL harus atasan|manager DAN ada di role token;
 *   - kepemilikan data divalidasi ulang oleh service dari database
 *     (berbasis rantai `kar_nik_atasan` dan kolom `approver_nik` aktif).
 */

const PERAN_VALID = ['atasan', 'manager']

function peranDari(req) {
    const peran = String(req.params.peran || '').trim().toLowerCase()
    if (!PERAN_VALID.includes(peran)) throw gagal('Peran approval harus atasan atau manager', 400)
    const roles = Array.isArray(req.user?.roles) ? req.user.roles : []
    if (!roles.includes(peran)) {
        throw gagal(`Anda tidak memiliki role ${peran} pada aplikasi ini`, 403)
    }
    return peran
}

/** GET /approval/:peran/ringkasan */
export const ringkasan = async (req, res, next) => {
    try {
        const peran = peranDari(req)
        const data = await ringkasanApproval(pool, { peran, nik: req.user.nik })
        success(res, data)
    } catch (err) {
        next(err)
    }
}

/** GET /approval/:peran/:jenis?status=&dari=&sampai=&page=&per_page= */
export const daftar = async (req, res, next) => {
    try {
        const peran = peranDari(req)
        const { rows, pagination } = await daftarApproval(pool, {
            peran,
            jenis: req.params.jenis,
            nik: req.user.nik,
            status: req.query.status,
            dari: req.query.dari,
            sampai: req.query.sampai,
            page: req.query.page,
            perPage: req.query.per_page,
        })
        success(res, { rows, pagination })
    } catch (err) {
        next(err)
    }
}

/** GET /approval/:peran/:jenis/:tiket */
export const detail = async (req, res, next) => {
    try {
        const peran = peranDari(req)
        const data = await detailApproval(pool, {
            peran,
            jenis: req.params.jenis,
            tiket: String(req.params.tiket || '').trim(),
            nik: req.user.nik,
        })
        success(res, data)
    } catch (err) {
        next(err)
    }
}

/**
 * POST /approval/:peran/:jenis/:tiket
 * Body: { aksi: 'setuju'|'tolak', alasan?: '1'|'2', catatan?, niks?: [] }
 * `niks` opsional — default seluruh karyawan pada tiket. Untuk penolakan,
 * alasan wajib salah satu dari dua alasan yang disepakati.
 */
export const keputusan = async (req, res, next) => {
    const conn = await pool.getConnection()
    try {
        const peran = peranDari(req)
        const b = req.body || {}
        await conn.beginTransaction()
        const hasil = await prosesKeputusan(conn, {
            peran,
            jenis: req.params.jenis,
            tiket: String(req.params.tiket || '').trim(),
            nik: req.user.nik,
            aksi: b.aksi,
            alasan: b.alasan,
            catatan: b.catatan,
            niks: b.niks,
            expected_diedit_pada: b.expected_diedit_pada,
            expected_hrd_ubah_pada: b.expected_hrd_ubah_pada,
        })
        await conn.commit()
        const pesan =
            hasil.status === 'ditolak'
                ? `Pengajuan ${hasil.tiket} ditolak`
                : hasil.rantai_terputus
                    ? `Keputusan tersimpan, namun atasan tingkat berikutnya belum diatur/tidak aktif (hubungi HRD)`
                    : hasil.lengkap
                        ? `Pengajuan ${hasil.tiket} diteruskan`
                        : `Keputusan untuk ${hasil.diproses?.length || 0} karyawan tersimpan (${hasil.sisa} belum diproses)`
        success(res, hasil, pesan)
    } catch (err) {
        try { await conn.rollback() } catch { /* abaikan */ }
        next(err)
    } finally {
        conn.release()
    }
}

/**
 * POST /approval/:peran/:jenis/bulk
 * Body: { tikets: string[], catatan?: string }
 * Menyetujui beberapa tiket sekaligus secara aman per transaksi menggunakan `prosesKeputusan`.
 */
export const keputusanBulk = async (req, res, next) => {
    try {
        const peran = peranDari(req)
        const jenis = req.params.jenis
        const b = req.body || {}
        const mentah = Array.isArray(b.tikets) ? b.tikets : []
        const tikets = [...new Set(mentah.map((t) => String(t || '').trim()).filter(Boolean))]
        if (tikets.length === 0) {
            throw gagal('Pilih minimal satu pengajuan untuk disetujui', 400)
        }
        if (tikets.length > 50) {
            throw gagal('Maksimal 50 pengajuan dapat disetujui dalam sekali proses', 400)
        }

        const berhasil = []
        const daftarGagal = []

        for (const tiket of tikets) {
            const conn = await pool.getConnection()
            try {
                await conn.beginTransaction()
                const hasil = await prosesKeputusan(conn, {
                    peran,
                    jenis,
                    tiket,
                    nik: req.user.nik,
                    aksi: 'setuju',
                    catatan: b.catatan,
                })
                await conn.commit()
                berhasil.push({ tiket: hasil.tiket, status: hasil.status, rantai_terputus: Boolean(hasil.rantai_terputus) })
            } catch (err) {
                try { await conn.rollback() } catch { /* abaikan */ }
                daftarGagal.push({ tiket, pesan: err?.message || 'Gagal memproses pengajuan' })
            } finally {
                conn.release()
            }
        }

        const pesan =
            daftarGagal.length === 0
                ? `${berhasil.length} pengajuan berhasil disetujui`
                : berhasil.length === 0
                    ? `Gagal menyetujui pengajuan (${daftarGagal[0].pesan})`
                    : `${berhasil.length} pengajuan disetujui, ${daftarGagal.length} gagal diproses`

        success(res, { berhasil, gagal: daftarGagal }, pesan)
    } catch (err) {
        next(err)
    }
}
