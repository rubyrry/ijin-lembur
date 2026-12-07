import { Router } from 'express'
import multer from 'multer'
import pool from '../config/database.js'
import { success, error } from '../helpers/response.js'

/**
 * Upload lampiran izin (foto surat dokter / surat izin).
 *
 * File disimpan sebagai BLOB fisik 1x di `tpengajuan_ijin_lampiran` (tanpa kolom
 * pj_tiket) dan ditautkan ke 1 atau banyak tiket lewat `tpengajuan_ijin_lampiran_link`
 * sehingga mendukung multi-foto per tiket maupun berbagi antar tiket pecahan
 * tanpa duplikasi BLOB. Prasyarat: max_allowed_packet = 16M.
 */
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const ok = /^image\/(jpeg|jpg|pjpeg|png|webp)$/i.test(file.mimetype)
        if (ok) return cb(null, true)
        const err = new Error('Lampiran harus berupa gambar (JPG/PNG/WEBP)')
        err.statusCode = 400
        cb(err, false)
    },
})

const BATAS_YATIM_JAM = 2

/** Hapus lampiran yatim (> 2 jam tanpa tautan tiket mana pun) secara non-blocking. */
function bersihkanLampiranYatim() {
    pool.query(
        `DELETE l FROM tpengajuan_ijin_lampiran l
         WHERE l.lamp_dibuat_pada < DATE_SUB(NOW(), INTERVAL ? HOUR)
           AND NOT EXISTS (SELECT 1 FROM tpengajuan_ijin_lampiran_link lk WHERE lk.lamp_id = l.lamp_id)`,
        [BATAS_YATIM_JAM]
    ).catch((err) => console.warn('Gagal membersihkan lampiran yatim:', err.message))
}

// Sapu otomatis setiap 1 jam (tidak bergantung pada unggahan user lain; .unref agar tidak menahan exit)
setInterval(bersihkanLampiranYatim, 60 * 60 * 1000).unref()

const r = Router()

/** POST /upload/lampiran — multipart field "file" -> { id, nama, ukuran, mime }. */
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
        bersihkanLampiranYatim()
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

/**
 * DELETE /upload/lampiran/:id
 * Hapus segera foto yang belum ditautkan ke tiket mana pun (saat user klik × sebelum kirim).
 * Aman di mode edit: foto yang sudah tertaut tiket tidak pernah terhapus di sini.
 */
r.delete('/lampiran/:id', async (req, res, next) => {
    try {
        const id = Number(req.params.id)
        if (!Number.isInteger(id) || id <= 0) return error(res, 'ID lampiran tidak valid', 400)
        const [del] = await pool.query(
            `DELETE FROM tpengajuan_ijin_lampiran
             WHERE lamp_id = ? AND lamp_upload_nik = ?
               AND NOT EXISTS (SELECT 1 FROM tpengajuan_ijin_lampiran_link WHERE lamp_id = ?)`,
            [id, req.user.nik, id]
        )
        success(res, { id, terhapus: del.affectedRows > 0 }, 'Lampiran dibersihkan')
    } catch (err) {
        next(err)
    }
})

export default r
