import { Router } from 'express'
import { success } from '../helpers/response.js'
import pool from '../config/database.js'
import { resolveRoles } from '../controllers/authController.js'

const r = Router()

/**
 * Dashboard per role — ringkasan jumlah pengajuan (kerangka notifikasi).
 * Sesuai diagram: Atasan & Manager melihat jumlah pengajuan belum di-approve;
 * pengaju melihat status pengajuannya.
 */
r.get('/', async (req, res, next) => {
    try {
        const nik = req.user.nik
        const roles = await resolveRoles(nik)

        // Jumlah pengajuan menunggu persetujuan pada giliran user saat ini (berjenjang).
        const [menungguAtasan] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_ijin
             WHERE pj_status = 'menunggu_atasan' AND pj_approver_nik = ?`,
            [nik]
        )
        const [menungguAtasanLembur] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_lembur
             WHERE pl_status = 'menunggu_atasan' AND pl_approver_nik = ?`,
            [nik]
        )

        // Manager: pengajuan yang gilirannya telah sampai di Manager ini.
        const [menungguManager] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_ijin
             WHERE pj_status = 'menunggu_manager' AND pj_approver_nik = ?`,
            [nik]
        )
        const [menungguManagerLembur] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_lembur
             WHERE pl_status = 'menunggu_manager' AND pl_approver_nik = ?`,
            [nik]
        )

        // Pengajuan milik sendiri (pengaju atau terdaftar) per status.
        const [milikSendiri] = await pool.query(
            `SELECT h.pj_status, COUNT(*) AS c
             FROM tpengajuan_ijin h
             WHERE h.pj_pengaju_nik = ?
                OR EXISTS (SELECT 1 FROM tpengajuan_ijin_dtl d WHERE d.pj_tiket = h.pj_tiket AND d.pj_nik = ?)
             GROUP BY h.pj_status`,
            [nik, nik]
        )
        const [milikSendiriLembur] = await pool.query(
            `SELECT h.pl_status, COUNT(*) AS c
             FROM tpengajuan_lembur h
             WHERE h.pl_pengaju_nik = ?
                OR EXISTS (SELECT 1 FROM tpengajuan_lembur_dtl d WHERE d.pl_tiket = h.pl_tiket AND d.pl_nik = ?)
             GROUP BY h.pl_status`,
            [nik, nik]
        )

        const ringkas = (rows) => {
            const out = { menunggu_atasan: 0, menunggu_manager: 0, menunggu_hrd: 0, diterima: 0, ditolak: 0 }
            for (const row of rows) out[row.pj_status || row.pl_status] = Number(row.c)
            return out
        }

        success(res, {
            roles,
            perlu_persetujuan: {
                sebagai_atasan: Number(menungguAtasan[0].c) + Number(menungguAtasanLembur[0].c),
                sebagai_manager: Number(menungguManager[0].c) + Number(menungguManagerLembur[0].c),
            },
            pengajuan_saya: {
                izin: ringkas(milikSendiri),
                lembur: ringkas(milikSendiriLembur),
            },
        }, 'Ringkasan dashboard')
    } catch (err) {
        next(err)
    }
})

function toIsoLokal(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function normJamScan(v) {
    const s = String(v || '').trim().slice(0, 8)
    return s && s !== '00:00' && s !== '00:00:00' ? s : null
}

/**
 * Riwayat scan absensi karyawan sendiri (default 7 hari terakhir).
 * Membedakan data sudah diproses HRD (`tabsensi`), baru ditarik mesin (`tabsensi2`),
 * dan yang belum terdeteksi / belum ditarik HRD.
 */
r.get('/absensi', async (req, res, next) => {
    try {
        const nik = req.user.nik
        const hari = Math.min(30, Math.max(1, parseInt(req.query.hari, 10) || 7))

        const [[kar]] = await pool.query(
            'SELECT kar_kode_absensi FROM tkaryawan WHERE kar_Nik = ? LIMIT 1',
            [nik]
        )
        const kodeAbsensi = String(kar?.kar_kode_absensi || '').trim()

        const tanggalList = []
        const sekarang = new Date()
        for (let i = 0; i < hari; i += 1) {
            const d = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate() - i)
            tanggalList.push(toIsoLokal(d))
        }
        const mulai = tanggalList[tanggalList.length - 1]
        const sampai = tanggalList[0]

        const finalMap = new Map()
        if (kodeAbsensi) {
            const [rowsFinal] = await pool.query(
                `SELECT DATE_FORMAT(a.tanggal, '%Y-%m-%d') AS tgl,
                        TIME_FORMAT(a.scan1, '%H:%i:%s') AS scan1,
                        TIME_FORMAT(a.scan2, '%H:%i:%s') AS scan2,
                        CASE
                          WHEN a.status = 2
                            AND (SELECT COUNT(DISTINCT kj.karj_jd_id) FROM tkaryawanjadwal kj WHERE kj.karj_nik = ?) >= 2
                            AND EXISTS (
                              SELECT 1 FROM tlembur_hdr lh
                              INNER JOIN tlembur_dtl ld ON ld.lemd_lem_nomor = lh.lem_nomor
                              WHERE lh.lem_tanggal = a.tanggal
                                AND ld.lemd_kar_nik = ?
                                AND ld.lemd_jammulai < '12:00:00'
                            )
                          THEN 1
                          ELSE a.status
                        END AS status
                 FROM tabsensi a
                 WHERE a.nik = ? AND a.tanggal BETWEEN ? AND ?`,
                [nik, nik, kodeAbsensi, mulai, sampai]
            )
            for (const row of rowsFinal) finalMap.set(row.tgl, row)
        }

        const items = tanggalList.map((tgl) => {
            const fin = finalMap.get(tgl)
            if (fin) {
                const st = Number(fin.status)
                const statusKode = st === 0 ? 'tidak_masuk' : st === 2 ? 'terlambat' : 'masuk'
                const statusLabel = st === 0 ? 'Tidak Masuk' : st === 2 ? 'Terlambat' : 'Masuk'
                return {
                    tanggal: tgl,
                    scan_masuk: normJamScan(fin.scan1),
                    scan_keluar: normJamScan(fin.scan2),
                    status: statusKode,
                    status_label: statusLabel,
                    tervalidasi: true,
                    keterangan: null,
                }
            }

            return {
                tanggal: tgl,
                scan_masuk: null,
                scan_keluar: null,
                status: 'belum_terdeteksi',
                status_label: '',
                tervalidasi: false,
                keterangan: null,
            }
        })

        success(
            res,
            {
                kode_absensi: kodeAbsensi || null,
                mulai,
                sampai,
                items,
            },
            'Riwayat scan absensi'
        )
    } catch (err) {
        next(err)
    }
})

export default r
