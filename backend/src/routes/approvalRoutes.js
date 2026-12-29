import { Router } from 'express'
import { wajibRole } from '../middleware/auth.js'
import { ringkasan, daftar, detail, keputusan, keputusanBulk } from '../controllers/approvalController.js'

const r = Router()

/* Approval Atasan & Manager — semua route butuh JWT + role terkait.
 * Controller memvalidasi ulang peran pada URL dan service memvalidasi
 * kepemilikan data (bawahan langsung / pabrik yang di-manage). */
r.use(wajibRole('atasan', 'manager'))

r.get('/:peran/ringkasan', ringkasan)
r.get('/:peran/:jenis', daftar)
r.post('/:peran/:jenis/bulk', keputusanBulk)
r.get('/:peran/:jenis/:tiket', detail)
r.post('/:peran/:jenis/:tiket', keputusan)

export default r
