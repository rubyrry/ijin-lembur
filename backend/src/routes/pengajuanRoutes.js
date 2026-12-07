import { Router } from 'express'
import { wajibRole } from '../middleware/auth.js'
import {
    buatPengajuanIjin,
    buatPengajuanLembur,
    editPengajuanIjin,
    editPengajuanLembur,
    batalkanPengajuanIjin,
    batalkanPengajuanLembur,
    daftarPengajuanIjin,
    detailPengajuanIjin,
    ambilLampiranIjin,
    daftarPengajuanLembur,
    detailPengajuanLembur,
    cekOtorisasiIjin,
    cekOtorisasiLembur,
    cekJalurPengajuan,
} from '../controllers/pengajuanController.js'

const r = Router()

/* Cek aturan tanggal & preview jalur approval kolektif. */
r.get('/ijin/cek-otorisasi', wajibRole('karyawan'), cekOtorisasiIjin)
r.get('/lembur/cek-otorisasi', wajibRole('karyawan'), cekOtorisasiLembur)
r.post('/cek-jalur', wajibRole('karyawan'), cekJalurPengajuan)

/* Pengajuan izin — semua role karyawan boleh mengajukan (atasan/manager
 * juga bisa mengajukan untuk dirinya; pengajuan untuk orang lain = kolektif). */
r.post('/ijin', wajibRole('karyawan'), buatPengajuanIjin)
r.get('/ijin', wajibRole('karyawan'), daftarPengajuanIjin)
r.get('/ijin/lampiran/:id', wajibRole('karyawan'), ambilLampiranIjin)
r.get('/ijin/detail', wajibRole('karyawan'), detailPengajuanIjin)
r.get('/ijin/:tiket', wajibRole('karyawan'), detailPengajuanIjin)
/** Edit hanya saat menunggu_atasan & belum ada approval (divalidasi backend). */
r.put('/ijin/:tiket', wajibRole('karyawan'), editPengajuanIjin)
r.delete('/ijin/:tiket', wajibRole('karyawan'), batalkanPengajuanIjin)

/* Pengajuan lembur */
r.post('/lembur', wajibRole('karyawan'), buatPengajuanLembur)
r.get('/lembur', wajibRole('karyawan'), daftarPengajuanLembur)
r.get('/lembur/detail', wajibRole('karyawan'), detailPengajuanLembur)
r.get('/lembur/:tiket', wajibRole('karyawan'), detailPengajuanLembur)
r.put('/lembur/:tiket', wajibRole('karyawan'), editPengajuanLembur)
r.delete('/lembur/:tiket', wajibRole('karyawan'), batalkanPengajuanLembur)

export default r
