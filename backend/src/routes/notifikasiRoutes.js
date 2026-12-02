import { Router } from 'express'
import { success } from '../helpers/response.js'
import pool from '../config/database.js'
import { daftarNotifikasi } from '../services/notificationService.js'

const r = Router()

/**
 * GET /notifikasi — notifikasi turunan + badge pending.
 * Tidak membuat tabel baru; membaca header pengajuan & tpengajuan_approval.
 * Frontend melakukan polling 30 detik (bukan real-time).
 */
r.get('/', async (req, res, next) => {
    try {
        const data = await daftarNotifikasi(pool, { nik: req.user.nik })
        success(res, data, 'Notifikasi')
    } catch (err) {
        next(err)
    }
})

export default r
