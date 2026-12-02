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

        // Jumlah pengajuan menunggu atasan: diajukan oleh bawahan langsung
        // (kar_nik_atasan = nik) dan masih status menunggu_atasan.
        const [menungguAtasan] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_ijin h
             INNER JOIN tkaryawan k ON k.kar_Nik = h.pj_pengaju_nik
             WHERE h.pj_status = 'menunggu_atasan' AND k.kar_nik_atasan = ?`,
            [nik]
        )
        const [menungguAtasanLembur] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_lembur h
             INNER JOIN tkaryawan k ON k.kar_Nik = h.pl_pengaju_nik
             WHERE h.pl_status = 'menunggu_atasan' AND k.kar_nik_atasan = ?`,
            [nik]
        )

        // Manager: pengajuan karyawan pada unit yang di-manage-nya.
        const [menungguManager] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_ijin h
             INNER JOIN tkaryawan k ON k.kar_Nik = h.pj_pengaju_nik
             INNER JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode AND p.manager = ?
             WHERE h.pj_status = 'menunggu_manager'`,
            [nik]
        )
        const [menungguManagerLembur] = await pool.query(
            `SELECT COUNT(*) AS c
             FROM tpengajuan_lembur h
             INNER JOIN tkaryawan k ON k.kar_Nik = h.pl_pengaju_nik
             INNER JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode AND p.manager = ?
             WHERE h.pl_status = 'menunggu_manager'`,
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

export default r
