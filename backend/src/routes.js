import { Router } from 'express'
import multer from 'multer'
import { verifyToken } from './middleware/auth.js'
import {
    login,
    loginIngat,
    verifikasiLogin,
    me,
    gantiPassword,
    updatePreferensiReminder,
    testReminderEmail,
} from './controllers/authController.js'
import { MAX_FOTO_BYTES } from './helpers/verifikasiLogin.js'
import pool from './config/database.js'
import { success } from './helpers/response.js'
import { detailTrackingPublikIzin } from './services/trackingService.js'
import masterRoutes from './routes/masterRoutes.js'
import pengajuanRoutes from './routes/pengajuanRoutes.js'
import uploadRoutes from './routes/uploadRoutes.js'
import riwayatRoutes from './routes/riwayatRoutes.js'
import dashboardRoutes from './routes/dashboardRoutes.js'
import approvalRoutes from './routes/approvalRoutes.js'
import trackingRoutes from './routes/trackingRoutes.js'
import notifikasiRoutes from './routes/notifikasiRoutes.js'

const uploadFotoLogin = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FOTO_BYTES },
})

const r = Router()

/* Publik */
r.post('/auth/login', login)
r.post('/auth/login-ingat', loginIngat)
r.post('/auth/verifikasi-login', uploadFotoLogin.single('foto'), verifikasiLogin)
r.get('/public/tracking-izin/:token', async (req, res, next) => {
    try {
        const data = await detailTrackingPublikIzin(pool, req.params.token)
        success(res, data, 'Status pengajuan izin')
    } catch (err) {
        next(err)
    }
})
r.get('/public/panduan', async (_req, res, next) => {
    const kosong = (kunci, judul) => ({ kunci, judul, tersedia: false, tipe: 'link', url: null, file_nama: null })
    try {
        const [rows] = await pool.query(
            `SELECT pd_kunci, pd_judul, pd_tipe, pd_url, pd_file_nama,
                    (pd_file_blob IS NOT NULL) AS ada_blob
             FROM tpanduan_sip
             WHERE pd_kunci IN ('video_tutorial', 'user_manual')`
        )
        const peta = new Map(rows.map((row) => [String(row.pd_kunci), row]))
        const formatItem = (kunci, judulDef) => {
            const row = peta.get(kunci)
            if (!row) return kosong(kunci, judulDef)
            const tipe = row.pd_tipe === 'pdf' ? 'pdf' : 'link'
            const adaPdf = tipe === 'pdf' && Number(row.ada_blob) === 1
            const adaLink = tipe === 'link' && Boolean(String(row.pd_url || '').trim())
            return {
                kunci,
                judul: row.pd_judul || judulDef,
                tersedia: adaPdf || adaLink,
                tipe,
                url: adaPdf ? `/api/public/panduan/${kunci}/file` : adaLink ? row.pd_url : null,
                file_nama: adaPdf ? row.pd_file_nama || `${kunci}.pdf` : null,
            }
        }
        success(res, {
            video_tutorial: formatItem('video_tutorial', 'Video Tutorial SIP'),
            user_manual: formatItem('user_manual', 'User Manual SIP'),
        })
    } catch (err) {
        if (err?.code === 'ER_NO_SUCH_TABLE') {
            return success(res, {
                video_tutorial: kosong('video_tutorial', 'Video Tutorial SIP'),
                user_manual: kosong('user_manual', 'User Manual SIP'),
            })
        }
        next(err)
    }
})
r.get('/public/panduan/:kunci/file', async (req, res, next) => {
    try {
        const kunci = String(req.params.kunci || '').trim()
        if (!['video_tutorial', 'user_manual'].includes(kunci)) {
            return res.status(400).json({ success: false, message: 'Kunci panduan tidak valid' })
        }
        const [rows] = await pool.query(
            'SELECT pd_file_nama, pd_file_mime, pd_file_blob FROM tpanduan_sip WHERE pd_kunci = ? AND pd_tipe = ? LIMIT 1',
            [kunci, 'pdf']
        )
        if (!rows.length || !rows[0].pd_file_blob) {
            return res.status(404).json({ success: false, message: 'File panduan tidak ditemukan' })
        }
        const f = rows[0]
        const rawMode = String(req.query?.raw || '') === '1'
        if (rawMode) {
            // Mode viewer canvas (PDF.js): hindari header PDF agar tidak dibajak IDM/browser desktop menjadi download.
            res.setHeader('Content-Type', 'application/octet-stream')
        } else {
            const nama = String(f.pd_file_nama || 'user-manual-sip.pdf').replace(/["\\]/g, '')
            res.setHeader('Content-Type', f.pd_file_mime || 'application/pdf')
            res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(nama)}"`)
        }
        res.setHeader('Content-Length', String(f.pd_file_blob.length))
        res.setHeader('Cache-Control', 'public, max-age=300')
        return res.end(f.pd_file_blob)
    } catch (err) {
        next(err)
    }
})
r.get('/health', (_req, res) =>
    res.json({ success: true, message: 'API SIP (Sistem Izin Pegawai) aktif' })
)

/* Terlindungi (JWT) */
r.use(verifyToken)
r.get('/auth/me', me)
r.post('/auth/ganti-password', gantiPassword)
r.put('/auth/preferensi-reminder', updatePreferensiReminder)
r.post('/auth/test-reminder-email', testReminderEmail)

r.use('/master', masterRoutes)
r.use('/pengajuan', pengajuanRoutes)
r.use('/upload', uploadRoutes)
r.use('/riwayat', riwayatRoutes)
r.use('/dashboard', dashboardRoutes)
r.use('/approval', approvalRoutes)
r.use('/tracking', trackingRoutes)
r.use('/notifikasi', notifikasiRoutes)

export default r
