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
/** Verifikasi magic bytes gambar agar tidak hanya bergantung pada header MIME browser. */
export function deteksiMimeBuffer(buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 12) return null
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
    if (
        buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
        buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
    ) {
        return 'image/webp'
    }
    return null
}

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const mimeOk = /^image\/(jpeg|jpg|pjpeg|png|webp)$/i.test(file.mimetype || '')
        const extOk = /\.(jpe?g|png|webp)$/i.test(file.originalname || '')
        const generik = !file.mimetype || /^(application\/octet-stream|image\/\*)$/i.test(file.mimetype)
        if (mimeOk || (generik && extOk)) return cb(null, true)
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
        if (!req.file.size) return error(res, 'File lampiran kosong, silakan pilih ulang foto', 400)
        const mimeAsli = deteksiMimeBuffer(req.file.buffer)
        if (!mimeAsli) return error(res, 'Lampiran harus berupa gambar asli (JPG/PNG/WEBP)', 400)
        const nama = String(req.file.originalname || 'lampiran').slice(0, 255)
        const mime = mimeAsli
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
