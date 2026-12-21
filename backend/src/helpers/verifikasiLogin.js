import pool from '../config/database.js'
import { deteksiMimeBuffer } from '../routes/uploadRoutes.js'

export const KUNCI_RETENSI_HARI = 'retensi_foto_login_hari'
export const DEFAULT_RETENSI_HARI = 7
export const MIN_RETENSI_HARI = 1
export const MAX_RETENSI_HARI = 365
export const MAX_FOTO_BYTES = 2 * 1024 * 1024

export const STATUS_LEWATI = new Set([
    'dilewati_tanpa_kamera',
    'dilewati_izin_ditolak',
    'dilewati_pengguna',
])

export function parseRetensiHari(raw) {
    const n = parseInt(String(raw ?? ''), 10)
    if (!Number.isFinite(n)) return DEFAULT_RETENSI_HARI
    if (n < MIN_RETENSI_HARI) return MIN_RETENSI_HARI
    if (n > MAX_RETENSI_HARI) return MAX_RETENSI_HARI
    return n
}

export async function bacaRetensiHari(conn = pool) {
    try {
        const [rows] = await conn.query(
            'SELECT sv_nilai FROM tsetting_verifikasi WHERE sv_kunci = ? LIMIT 1',
            [KUNCI_RETENSI_HARI]
        )
        return rows.length ? parseRetensiHari(rows[0].sv_nilai) : DEFAULT_RETENSI_HARI
    } catch {
        return DEFAULT_RETENSI_HARI
    }
}

export function validasiVerifikasiPayload({ mode, statusLewati, alasan, consent, fileBuffer }) {
    const m = String(mode || '').toLowerCase().trim()
    const setuju = consent === true || consent === 'true' || consent === '1' || consent === 1

    if (m === 'foto') {
        if (!setuju) {
            return { ok: false, pesan: 'Anda wajib menyetujui pemberitahuan pengambilan foto terlebih dahulu.' }
        }
        if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
            return { ok: false, pesan: 'Foto wajah wajib diambil sebelum melanjutkan.' }
        }
        if (fileBuffer.length > MAX_FOTO_BYTES) {
            return { ok: false, pesan: 'Ukuran foto terlalu besar (maksimal 2 MB).' }
        }
        const mime = deteksiMimeBuffer(fileBuffer)
        if (!mime) {
            return { ok: false, pesan: 'Format foto tidak valid (harus JPG, PNG, atau WEBP).' }
        }
        return {
            ok: true,
            status: 'ada_foto',
            alasan: null,
            consent: true,
            fotoBuffer: fileBuffer,
            fotoMime: mime,
            fotoUkuran: fileBuffer.length,
        }
    }

    if (m === 'lewati') {
        const st = STATUS_LEWATI.has(String(statusLewati || '').trim())
            ? String(statusLewati).trim()
            : 'dilewati_tanpa_kamera'
        const alasanBersih = String(alasan || '').trim().slice(0, 200) || null
        return {
            ok: true,
            status: st,
            alasan: alasanBersih,
            consent: setuju,
            fotoBuffer: null,
            fotoMime: null,
            fotoUkuran: null,
        }
    }

    return { ok: false, pesan: 'Mode verifikasi login tidak valid.' }
}

export function ringkasUserAgent(ua) {
    return String(ua || '').trim().slice(0, 255) || null
}

export function ambilIp(req) {
    const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim()
    const raw = fwd || req.ip || req.socket?.remoteAddress || ''
    return String(raw).replace(/^::ffff:/, '').slice(0, 45) || null
}

let terakhirBersihMs = 0

/** Bersihkan BLOB foto yang melewati masa retensi (non-blocking, dibatasi maks 1x/jam). */
export function jadwalkanPembersihanRetensi(paksa = false) {
    const sekarang = Date.now()
    if (!paksa && sekarang - terakhirBersihMs < 60 * 60 * 1000) return
    terakhirBersihMs = sekarang
    ;(async () => {
        const hari = await bacaRetensiHari(pool)
        await pool.query(
            `UPDATE tlogin_verifikasi
             SET lv_foto_blob = NULL,
                 lv_foto_mime = NULL,
                 lv_foto_ukuran = NULL,
                 lv_status = 'foto_dihapus',
                 lv_foto_dihapus_pada = NOW(),
                 lv_foto_dihapus_oleh = 'sistem_retensi'
             WHERE lv_foto_blob IS NOT NULL
               AND lv_waktu_login < DATE_SUB(NOW(), INTERVAL ? DAY)`,
            [hari]
        )
    })().catch((err) => console.warn('Gagal membersihkan foto login kedaluwarsa:', err.message))
}

setInterval(() => jadwalkanPembersihanRetensi(true), 6 * 60 * 60 * 1000).unref()
