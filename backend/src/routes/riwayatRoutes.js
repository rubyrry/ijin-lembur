import { Router } from 'express'
import { success, paginated } from '../helpers/response.js'
import pool from '../config/database.js'

const r = Router()

/**
 * Riwayat izin & lembur karyawan login — membaca dokumen SUDAH TERBIT di
 * tijin / tlembur_hdr+dtl (milik HRIS, nomor IJN.xxx / LEM.xxx), plus status
 * pengajuan yang masih berjalan di aplikasi ini.
 *
 * Catatan: izin lama (buatan HRIS/Delphi) punya no_tiket NULL dan tetap
 * tampil di sini sebagai riwayat biasa.
 */

/** GET /riwayat/ijin — riwayat izin milik NIK login. */
r.get('/ijin', async (req, res, next) => {
    try {
        const nik = req.user.nik
        const page = Math.max(1, parseInt(req.query.page, 10) || 1)
        const perPage = Math.min(100, parseInt(req.query.per_page, 10) || 20)

        let where = ' WHERE i.ij_nik = ?'
        const params = [nik]
        if (req.query.start_date) {
            where += ' AND i.ij_tanggal >= ?'
            params.push(String(req.query.start_date).slice(0, 10))
        }
        if (req.query.end_date) {
            where += ' AND i.ij_tanggal <= ?'
            params.push(String(req.query.end_date).slice(0, 10))
        }
        if (req.query.jenis_id) {
            where += ' AND i.ij_ji_id = ?'
            params.push(parseInt(req.query.jenis_id, 10))
        }

        const [cnt] = await pool.query(`SELECT COUNT(*) AS c FROM tijin i ${where}`, params)
        const [rows] = await pool.query(
            `SELECT i.ij_nomor AS nomor, i.no_tiket, i.ij_tanggal AS tanggal,
                    i.ij_ji_id AS jenis_id, ji.ji_keterangan AS jenis_nama,
                    i.ij_jam AS jam, i.ij_jam2 AS jam2, i.ij_alasan AS alasan,
                    i.ij_keterangan AS keterangan
             FROM tijin i
             LEFT JOIN tjenisijin ji ON ji.ji_id = i.ij_ji_id
             ${where}
             ORDER BY i.ij_tanggal DESC, i.ij_nomor DESC
             LIMIT ? OFFSET ?`,
            [...params, perPage, (page - 1) * perPage]
        )
        for (const x of rows) {
            x.jam = String(x.jam || '').slice(0, 8)
            x.jam2 = String(x.jam2 || '').slice(0, 8)
            x.keterangan_label = ['Sakit', 'Ijin', 'Alpha', 'Lain Lain'][x.keterangan] ?? 'Lain Lain'
        }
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

/** GET /riwayat/lembur — riwayat SPL di mana NIK login tercatat. */
r.get('/lembur', async (req, res, next) => {
    try {
        const nik = req.user.nik
        const page = Math.max(1, parseInt(req.query.page, 10) || 1)
        const perPage = Math.min(100, parseInt(req.query.per_page, 10) || 20)

        let where = ' WHERE d.lemd_kar_nik = ?'
        const params = [nik]
        if (req.query.start_date) {
            where += ' AND h.lem_tanggal >= ?'
            params.push(String(req.query.start_date).slice(0, 10))
        }
        if (req.query.end_date) {
            where += ' AND h.lem_tanggal <= ?'
            params.push(String(req.query.end_date).slice(0, 10))
        }

        const [cnt] = await pool.query(
            `SELECT COUNT(*) AS c FROM tlembur_hdr h INNER JOIN tlembur_dtl d ON d.lemd_lem_nomor = h.lem_nomor ${where}`,
            params
        )
        const [rows] = await pool.query(
            `SELECT h.lem_nomor AS nomor, h.lem_tanggal AS tanggal, h.lem_bagian AS bagian,
                    h.lem_pab_kode AS pabrik, h.lem_jeniskerja AS jenis_kerja,
                    d.lemd_jammulai AS jam_mulai, d.lemd_jamakhir AS jam_akhir,
                    d.lemd_keterangan AS keterangan, d.lemd_panggilan AS panggilan
             FROM tlembur_hdr h
             INNER JOIN tlembur_dtl d ON d.lemd_lem_nomor = h.lem_nomor
             ${where}
             ORDER BY h.lem_tanggal DESC, h.lem_nomor DESC
             LIMIT ? OFFSET ?`,
            [...params, perPage, (page - 1) * perPage]
        )
        for (const x of rows) {
            x.jam_mulai = String(x.jam_mulai || '').slice(0, 8)
            x.jam_akhir = String(x.jam_akhir || '').slice(0, 8)
            x.panggilan = Number(x.panggilan) === 1
        }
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

/** GET /riwayat/pengajuan — pengajuan milik login (belum jadi dokumen). */
r.get('/pengajuan', async (req, res, next) => {
    try {
        const nik = req.user.nik
        const jenis = req.query.jenis === 'lembur' ? 'lembur' : 'ijin'
        const kolomTiket = jenis === 'lembur' ? 'pl_tiket' : 'pj_tiket'
        const kolomStatus = jenis === 'lembur' ? 'pl_status' : 'pj_status'
        const kolomPengaju = jenis === 'lembur' ? 'pl_pengaju_nik' : 'pj_pengaju_nik'
        const kolomBuat = jenis === 'lembur' ? 'pl_tanggal_buat' : 'pj_tanggal_buat'
        const namaTabel = jenis === 'lembur' ? 'tpengajuan_lembur' : 'tpengajuan_ijin'
        const namaDtl = jenis === 'lembur' ? 'tpengajuan_lembur_dtl' : 'tpengajuan_ijin_dtl'
        const kolomDtlTiket = jenis === 'lembur' ? 'pl_tiket' : 'pj_tiket'
        const kolomDtlNik = jenis === 'lembur' ? 'pl_nik' : 'pj_nik'

        const page = Math.max(1, parseInt(req.query.page, 10) || 1)
        const perPage = Math.min(100, parseInt(req.query.per_page, 10) || 20)

        const where = ` WHERE (h.${kolomPengaju} = ? OR EXISTS (
                          SELECT 1 FROM ${namaDtl} d WHERE d.${kolomDtlTiket} = h.${kolomTiket} AND d.${kolomDtlNik} = ?))`
        const params = [nik, nik]

        const [cnt] = await pool.query(`SELECT COUNT(*) AS c FROM ${namaTabel} h ${where}`, params)
        const [rows] = await pool.query(
            `SELECT h.* FROM ${namaTabel} h ${where} ORDER BY h.${kolomBuat} DESC LIMIT ? OFFSET ?`,
            [...params, perPage, (page - 1) * perPage]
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

export default r
