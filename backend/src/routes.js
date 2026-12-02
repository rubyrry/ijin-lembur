import { Router } from 'express'
import { verifyToken } from './middleware/auth.js'
import { login, me, gantiPassword } from './controllers/authController.js'
import masterRoutes from './routes/masterRoutes.js'
import pengajuanRoutes from './routes/pengajuanRoutes.js'
import uploadRoutes from './routes/uploadRoutes.js'
import riwayatRoutes from './routes/riwayatRoutes.js'
import dashboardRoutes from './routes/dashboardRoutes.js'
import approvalRoutes from './routes/approvalRoutes.js'
import trackingRoutes from './routes/trackingRoutes.js'
import notifikasiRoutes from './routes/notifikasiRoutes.js'

const r = Router()

/* Publik */
r.post('/auth/login', login)
r.get('/health', (_req, res) =>
    res.json({ success: true, message: 'API Ijin & Lembur aktif' })
)

/* Terlindungi (JWT) */
r.use(verifyToken)
r.get('/auth/me', me)
r.post('/auth/ganti-password', gantiPassword)

r.use('/master', masterRoutes)
r.use('/pengajuan', pengajuanRoutes)
r.use('/upload', uploadRoutes)
r.use('/riwayat', riwayatRoutes)
r.use('/dashboard', dashboardRoutes)
r.use('/approval', approvalRoutes)
r.use('/tracking', trackingRoutes)
r.use('/notifikasi', notifikasiRoutes)

export default r
