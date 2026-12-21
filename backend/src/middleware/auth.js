import jwt from 'jsonwebtoken'
import pool from '../config/database.js'

/** Terima token dari header Authorization maupun query `?token=`. */
const bacaToken = (req) => {
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) return authHeader.split(' ')[1]
    return req.query?.token || null
}

/** Cek apakah NIK masih aktif dan akun mobilenya tidak dinonaktifkan. */
export async function cekAkunAktif(nik, conn = pool) {
    const [rows] = await conn.query(
        'SELECT kar_status_aktif, pwd_mobile_aktif FROM tkaryawan WHERE kar_Nik = ? LIMIT 1',
        [String(nik || '').trim()]
    )
    if (rows.length === 0) {
        return { ok: false, message: 'Akun karyawan tidak ditemukan, silakan login ulang' }
    }
    if (Number(rows[0].kar_status_aktif) !== 1) {
        return { ok: false, message: 'Status karyawan sudah tidak aktif, akses dicabut' }
    }
    if (Number(rows[0].pwd_mobile_aktif) === 0) {
        return { ok: false, message: 'Akun mobile Anda dinonaktifkan, hubungi HRD' }
    }
    return { ok: true }
}

export const verifyToken = async (req, res, next) => {
    const token = bacaToken(req)
    if (!token) {
        return res.status(401).json({ success: false, message: 'Token tidak ditemukan' })
    }
    let payload
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET)
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ success: false, message: 'Sesi berakhir, silakan login ulang' })
        }
        return res.status(401).json({ success: false, message: 'Token tidak valid' })
    }

    if (payload?.purpose === 'login_verifikasi') {
        return res.status(401).json({ success: false, message: 'Selesaikan verifikasi login terlebih dahulu' })
    }

    try {
        // Karyawan yang dinonaktifkan di tengah sesi langsung ditolak 401 -> frontend auto-logout.
        const status = await cekAkunAktif(payload?.nik)
        if (!status.ok) {
            return res.status(401).json({ success: false, message: status.message })
        }
        req.user = payload
        next()
    } catch (err) {
        next(err)
    }
}

/**
 * Penjaga role: wajib salah satu dari `roles` yang diberikan.
 * Payload token memuat { nik, nama, roles: [...], ... }.
 */
export const wajibRole = (...roles) => (req, res, next) => {
    const milik = req.user?.roles || []
    if (!roles.some((r) => milik.includes(r))) {
        return res.status(403).json({ success: false, message: 'Anda tidak berhak mengakses fitur ini' })
    }
    next()
}
