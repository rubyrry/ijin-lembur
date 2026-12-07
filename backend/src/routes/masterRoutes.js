import { Router } from 'express'
import { success, error, paginated } from '../helpers/response.js'
import pool from '../config/database.js'

const r = Router()

/**
 * Daftar jenis izin dari tjenisijin + SPIESIFIKASI FORM per jenis.
 *
 * Spesifikasi ini diturunkan langsung dari implementasi HRIS:
 *   - frontend/src/views/transaksi/IjinForm.vue  (ufrmIjin)
 *   - backend/src/controllers/transaksi/ijinController.js
 * Aturan yang DIPELIHARA persis dari HRIS:
 *   PAKAI_JAM2 = [2,4,5]  -> jam akhir hanya untuk jenis 2, 4, 5.
 *   jenis 3 (Tidak Masuk) -> jam & jam2 dikirim 00:00:00 (kontrol disembunyikan).
 *   jenis 1 (Terlambat)   -> hanya jam awal, tanpa jam akhir.
 *   keterangan: 0 Sakit, 1 Ijin, 2 Alpha, 3 Lain Lain (default 3).
 *   alasan: bebas (HRIS tidak mewajibkan, tapi form menampilkannya).
 *   rentang tanggal: satu dokumen per hari, hari libur dilewati.
 */
const PAKAI_JAM2 = [2, 4, 5]
const TANPA_JAM = [3]

const KETERANGAN = [
    { nilai: 0, label: 'Sakit' },
    { nilai: 1, label: 'Ijin' },
    { nilai: 2, label: 'Alpha' },
    { nilai: 3, label: 'Lain Lain' },
]

/** Lampiran: HRIS TIDAK punya mekanisme lampiran izin (dicek: tidak ada
 *  kolom/endpoint lampiran). Fitur lampiran di aplikasi ini BARU, mengikuti
 *  kebutuhan diagram: wajib untuk keterangan Sakit (foto surat dokter). */
function spesifikasi(jenisId) {
    const pakaiJam = !TANPA_JAM.includes(jenisId)
    const pakaiJam2 = PAKAI_JAM2.includes(jenisId)
    return {
        pakai_jam: pakaiJam,
        pakai_jam2: pakaiJam2,
        catatan_jam: !pakaiJam
            ? 'Jenis ini tidak memakai jam (disimpan 00:00:00).'
            : !pakaiJam2
                ? 'Jenis ini hanya memakai jam awal (jam akhir disimpan 00:00:00).'
                : 'Jenis ini memakai jam awal dan jam akhir.',
        lampiran_wajib_sakit: false,
        lampiran_opsional: true,
        keterangan_options: KETERANGAN,
        alasan_wajib: false, // HRIS: alasan tidak divalidasi wajib
        boleh_rentang_tanggal: true,
    }
}

/** GET /master/jenis-izin — daftar jenis + spesifikasi form masing-masing. */
r.get('/jenis-izin', async (_req, res, next) => {
    try {
        const [rows] = await pool.query(
            'SELECT ji_id AS id, ji_keterangan AS nama FROM tjenisijin ORDER BY ji_id'
        )
        success(
            res,
            rows.map((x) => ({ ...x, form: spesifikasi(Number(x.id)) })),
            'Daftar jenis izin'
        )
    } catch (err) {
        next(err)
    }
})

/** GET /master/pabrik — daftar unit + manager (acuan approval manager). */
r.get('/pabrik', async (_req, res, next) => {
    try {
        const [rows] = await pool.query(
            `SELECT p.pab_kode AS kode, p.pab_nama AS nama, p.manager AS manager_nik,
                    m.kar_nama AS manager_nama
             FROM tpabrik p
             LEFT JOIN tkaryawan m ON m.kar_Nik = p.manager
             ORDER BY p.pab_nama`
        )
        success(res, rows)
    } catch (err) {
        next(err)
    }
})

/** GET /master/karyawan?search=&pabrik= — lookup karyawan aktif (untuk form kolektif). */
r.get('/karyawan', async (req, res, next) => {
    try {
        const q = String(req.query.search || '').trim()
        const pabrik = String(req.query.pabrik || '').trim()
        // Batas maksimal bisa diubah lewat env tanpa edit kode. Default 2000
        // agar "Pilih semua" pada form kolektif benar-benar memuat semua karyawan.
        const batasAtas = Math.max(1, parseInt(process.env.MASTER_KARYAWAN_MAX_PER_PAGE, 10) || 2000)
        const perPage = Math.min(batasAtas, Math.max(1, parseInt(req.query.per_page, 10) || 20))
        const page = Math.max(1, parseInt(req.query.page, 10) || 1)

        let where = ' WHERE k.kar_status_aktif = 1'
        const params = []
        if (q) {
            where += ' AND (k.kar_Nik LIKE ? OR k.kar_nama LIKE ? OR j.jab_nama LIKE ? OR k.kar_bagian LIKE ?)'
            params.push(...Array(4).fill(`%${q}%`))
        }
        if (pabrik) {
            where += ' AND k.kar_pab_kode = ?'
            params.push(pabrik)
        }
        // Filter form kolektif — pola filter ufrmIjin2 / ufrmLembur HRIS.
        if (String(req.query.departemen || '').trim()) {
            where += ' AND k.kar_dep_kode = ?'
            params.push(String(req.query.departemen).trim())
        }
        if (String(req.query.jabatan || '').trim()) {
            where += ' AND k.kar_jab_kode = ?'
            params.push(String(req.query.jabatan).trim())
        }
        if (String(req.query.bagian || '').trim()) {
            where += ' AND k.kar_bagian = ?'
            params.push(String(req.query.bagian).trim())
        }

        const [rows] = await pool.query(
            `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                    j.jab_nama AS jabatan, k.kar_bagian AS bagian, k.kar_dep_kode AS departemen
             FROM tkaryawan k LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
             ${where}
             ORDER BY k.kar_nama LIMIT ? OFFSET ?`,
            [...params, perPage, (page - 1) * perPage]
        )
        const [cnt] = await pool.query(
            `SELECT COUNT(*) AS c FROM tkaryawan k LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode ${where}`,
            params
        )
        paginated(res, rows, {
            page,
            per_page: perPage,
            total: cnt[0].c,
            last_page: Math.ceil(cnt[0].c / perPage),
        })
    } catch (err) {
        next(err)
    }
})

/** GET /master/karyawan-info?nik= — satu karyawan (untuk form mandiri). */
r.get('/karyawan-info', async (req, res, next) => {
    try {
        const nik = String(req.query.nik || '').trim()
        if (!nik) return error(res, 'NIK wajib diisi', 400)
        const [rows] = await pool.query(
            `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                    p.pab_nama AS pabrik_nama, k.kar_dep_kode AS departemen,
                    k.kar_jab_kode AS jabatan, k.kar_bagian AS bagian,
                    k.kar_nik_atasan AS atasan_nik, a.kar_nama AS atasan_nama,
                    p.manager AS manager_nik, m.kar_nama AS manager_nama
             FROM tkaryawan k
             LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
             LEFT JOIN tkaryawan a ON a.kar_Nik = k.kar_nik_atasan
             LEFT JOIN tkaryawan m ON m.kar_Nik = p.manager
             WHERE k.kar_Nik = ?`,
            [nik]
        )
        if (rows.length === 0) return error(res, `NIK ${nik} tidak ditemukan`, 404)
        success(res, rows[0])
    } catch (err) {
        next(err)
    }
})

/** GET /master/departemen?pabrik=&jabatan= — opsi filter departemen (pola getDepartemenOptions HRIS). */
r.get('/departemen', async (req, res, next) => {
    try {
        const pabrik = String(req.query.pabrik || '').trim()
        const jabatan = String(req.query.jabatan || '').trim()
        let where = 'WHERE k.kar_status_aktif = 1 AND k.kar_pab_kode = ?'
        const params = [pabrik]
        if (jabatan) {
            where += ' AND k.kar_jab_kode = ?'
            params.push(jabatan)
        }
        const [rows] = await pool.query(
            `SELECT DISTINCT d.dep_kode AS kode, d.dep_nama AS nama
             FROM tdepartemen d INNER JOIN tkaryawan k ON k.kar_dep_kode = d.dep_kode
             ${where} ORDER BY d.dep_nama`,
            params
        )
        success(res, rows)
    } catch (err) {
        next(err)
    }
})

/** GET /master/jabatan?pabrik=&departemen= — opsi filter jabatan. */
r.get('/jabatan', async (req, res, next) => {
    try {
        const pabrik = String(req.query.pabrik || '').trim()
        const departemen = String(req.query.departemen || '').trim()
        if (pabrik || departemen) {
            let where = 'WHERE k.kar_status_aktif = 1'
            const params = []
            if (pabrik) {
                where += ' AND k.kar_pab_kode = ?'
                params.push(pabrik)
            }
            if (departemen) {
                where += ' AND k.kar_dep_kode = ?'
                params.push(departemen)
            }
            const [rows] = await pool.query(
                `SELECT DISTINCT j.jab_kode AS kode, j.jab_nama AS nama
                 FROM tjabatan j INNER JOIN tkaryawan k ON k.kar_jab_kode = j.jab_kode
                 ${where} ORDER BY j.jab_nama`,
                params
            )
            return success(res, rows)
        }
        const [rows] = await pool.query(
            'SELECT jab_kode AS kode, jab_nama AS nama FROM tjabatan ORDER BY jab_nama'
        )
        success(res, rows)
    } catch (err) {
        next(err)
    }
})

/** GET /master/bagian?pabrik=&jabatan=&departemen= — opsi filter bagian. */
r.get('/bagian', async (req, res, next) => {
    try {
        const pabrik = String(req.query.pabrik || '').trim()
        const jabatan = String(req.query.jabatan || '').trim()
        const departemen = String(req.query.departemen || '').trim()
        let where = `WHERE k.kar_status_aktif = 1 AND k.kar_pab_kode = ?
                     AND k.kar_bagian IS NOT NULL AND k.kar_bagian <> ''`
        const params = [pabrik]
        if (jabatan) {
            where += ' AND k.kar_jab_kode = ?'
            params.push(jabatan)
        }
        if (departemen) {
            where += ' AND k.kar_dep_kode = ?'
            params.push(departemen)
        }
        const [rows] = await pool.query(
            `SELECT DISTINCT k.kar_bagian AS nama FROM tkaryawan k
             ${where} ORDER BY k.kar_bagian LIMIT 200`,
            params
        )
        success(res, rows.map((r) => r.nama))
    } catch (err) {
        next(err)
    }
})

/** GET /master/atasan — atasan langsung karyawan login (untuk notifikasi). */r.get('/atasan', async (req, res, next) => {
    try {
        const nik = req.user.nik
        const [rows] = await pool.query(
            `SELECT k.kar_nik_atasan AS nik, a.kar_nama AS nama, a.kar_notelp AS telp
             FROM tkaryawan k LEFT JOIN tkaryawan a ON a.kar_Nik = k.kar_nik_atasan
             WHERE k.kar_Nik = ?`,
            [nik]
        )
        success(res, rows[0] || null)
    } catch (err) {
        next(err)
    }
})

export default r
