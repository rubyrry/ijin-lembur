import { Router } from 'express'
import { success } from '../helpers/response.js'
import pool from '../config/database.js'
import { daftarTracking, detailTracking } from '../services/trackingService.js'

const r = Router()

/**
 * Tracking / riwayat pengajuan untuk karyawan login.
 * Akses data dibatasi di service: pengaju, NIK terdaftar, atasan, atau
 * manager pabrik pengaju. Tidak memakai data dummy.
 */

/** GET /tracking/pengajuan?jenis=ijin|lembur|semua&status=&dari=&sampai=&page=&per_page= */
r.get('/pengajuan', async (req, res, next) => {
    try {
        const data = await daftarTracking(pool, {
            nik: req.user.nik,
            jenis: req.query.jenis,
            status: req.query.status,
            dari: req.query.dari,
            sampai: req.query.sampai,
            page: req.query.page,
            perPage: req.query.per_page,
        })
        success(res, data)
    } catch (err) {
        next(err)
    }
})

/** GET /tracking/pengajuan/:jenis/:tiket */
r.get('/pengajuan/:jenis/:tiket', async (req, res, next) => {
    try {
        const data = await detailTracking(pool, {
            nik: req.user.nik,
            jenis: req.params.jenis,
            tiket: req.params.tiket,
        })
        success(res, data)
    } catch (err) {
        next(err)
    }
})

export default r
