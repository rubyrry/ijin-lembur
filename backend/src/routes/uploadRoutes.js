import { Router } from 'express'
import multer from 'multer'
import pool from '../config/database.js'
import { success, error } from '../helpers/response.js'

/**
 * Upload lampiran izin (foto surat dokter / surat izin).
 *
 * Keputusan Hari 2: file disimpan sebagai BLOB di tabel TERPISAH
 * `tpengajuan_ijin_lampiran` (bukan file di folder uploads) supaya:
 *   - baris `tpengajuan_ijin` tetap ringan;
 *   - backup/restore database jadi satu paket (tidak ada file yatim);
 *   - HRIS bisa membaca lampiran lewat SELECT biasa bila diperlukan.
 *
 * Alur: unggah dulu (pj_tiket NULL = menunggu), lalu diklaim saat pengajuan
 * izin dibuat (UPDATE pj_tiket). Prasyarat: max_allowed_packet = 16M.
 * File lama di folder uploads/ tetap diserve statis oleh app.js (/lampiran/...).
 */
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const ok = /^image\/(jpeg|jpg|pjpeg|png|webp|gif)$/i.test(file.mimetype)
        cb(ok ? null : new Error('Lampiran harus berupa gambar (JPG/PNG/WEBP/GIF)'), ok)
    },
})

const r = Router()

/** POST /upload/lampiran — multipart field "file" -> { id, nama, ukuran }. */
r.post('/lampiran', upload.single('file'), async (req, res, next) => {
    try {
        if (!req.file) return error(res, 'File lampiran wajib diisi', 400)
        const nama = String(req.file.originalname || 'lampiran').slice(0, 255)
        const mime = /^image\/(jpg|pjpeg)$/i.test(req.file.mimetype)
            ? 'image/jpeg'
            : req.file.mimetype
        const [ins] = await pool.query(
            `INSERT INTO tpengajuan_ijin_lampiran
                (lamp_upload_nik, lamp_nama, lamp_mime, lamp_ukuran, lamp_data)
             VALUES (?, ?, ?, ?, ?)`,
            [req.user.nik, nama, mime, req.file.size, req.file.buffer]
        )
        success(
            res,
            { id: ins.insertId, nama, ukuran: req.file.size, mime },
            'Lampiran terunggah',
            201
        )
    } catch (err) {
        next(err)
    }
})

export default r
