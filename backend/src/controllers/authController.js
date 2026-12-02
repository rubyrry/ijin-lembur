import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import pool from '../config/database.js'
import { success, error } from '../helpers/response.js'

/**
 * Autentikasi aplikasi mobile izin & lembur.
 *
 * Login: NIK (tkaryawan.kar_Nik) + password_mobile (hash bcrypt).
 * Password awal = tahun lahir (di-seed oleh scripts/seed-password-mobile.mjs).
 *
 * Pemetaan role (dari struktur organisasi HRIS):
 *   karyawan : semua karyawan aktif.
 *   atasan   : NIK yang menjadi kar_nik_atasan bagi karyawan lain.
 *   manager  : NIK yang tercatat pada tpabrik.manager (acuan unit/bagian).
 *   (HRD tidak login di aplikasi ini — approval HRD dilakukan di HRIS.)
 * Satu orang boleh memegang lebih dari satu role (mis. atasan sekaligus manager).
 */

/** Susun daftar role seorang karyawan aktif. */
export async function resolveRoles(nik, conn = pool) {
    const roles = new Set(['karyawan'])

    const [atasan] = await conn.query(
        'SELECT 1 FROM tkaryawan WHERE kar_nik_atasan = ? AND kar_status_aktif = 1 LIMIT 1',
        [nik]
    )
    if (atasan.length) roles.add('atasan')

    const [manager] = await conn.query(
        'SELECT 1 FROM tpabrik WHERE manager = ? LIMIT 1',
        [nik]
    )
    if (manager.length) roles.add('manager')

    return [...roles]
}

/** Profil dasar karyawan untuk token & respons. */
async function profilKaryawan(nik, conn = pool) {
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                k.kar_dep_kode AS departemen, d.dep_nama AS departemen_nama,
                k.kar_jab_kode AS jabatan, j.jab_nama AS jabatan_nama,
                k.kar_bagian AS bagian, k.kar_status_aktif AS aktif,
                k.kar_nik_atasan AS atasan_nik, a.kar_nama AS atasan_nama, a.kar_notelp AS atasan_telp, a.kar_jenkel AS atasan_jenkel,
                p.pab_nama AS pabrik_nama,
                p.manager AS manager_nik, m.kar_nama AS manager_nama, m.kar_notelp AS manager_telp, m.kar_jenkel AS manager_jenkel
         FROM tkaryawan k
         LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
         LEFT JOIN tdepartemen d ON d.dep_kode = k.kar_dep_kode
         LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
         LEFT JOIN tkaryawan a ON a.kar_Nik = k.kar_nik_atasan
         LEFT JOIN tkaryawan m ON m.kar_Nik = p.manager
         WHERE k.kar_Nik = ?`,
        [nik]
    )
    return rows[0] || null
}

const signToken = (user, roles) =>
    jwt.sign(
        { nik: user.nik, nama: user.nama, roles, pabrik: user.pabrik },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    )

/** POST /auth/login — { nik, password } */
export const login = async (req, res, next) => {
    try {
        const nik = String(req.body?.nik ?? req.body?.username ?? '').trim()
        const password = String(req.body?.password ?? '')

        if (!nik || !password) return error(res, 'NIK dan password wajib diisi', 400)

        const [rows] = await pool.query(
            `SELECT kar_Nik, kar_nama, kar_status_aktif, password_mobile, pwd_mobile_aktif
             FROM tkaryawan WHERE kar_Nik = ?`,
            [nik]
        )
        if (rows.length === 0) return error(res, 'NIK atau password salah', 401)

        const k = rows[0]
        if (Number(k.pwd_mobile_aktif) === 0) {
            return error(res, 'Akun mobile Anda dinonaktifkan, hubungi HRD', 403)
        }
        if (!k.password_mobile) {
            return error(res, 'Akun mobile belum diaktifkan (password belum di-set), hubungi HRD', 403)
        }
        if (Number(k.kar_status_aktif) !== 1) {
            return error(res, 'Karyawan tidak aktif', 403)
        }

        const cocok = await bcrypt.compare(password, k.password_mobile)
        if (!cocok) return error(res, 'NIK atau password salah', 401)

        const profil = await profilKaryawan(nik)
        const roles = await resolveRoles(nik)

        success(
            res,
            {
                token: signToken(profil, roles),
                roles,
                user: {
                    nik: profil.nik,
                    nama: profil.nama,
                    pabrik: profil.pabrik,
                    pabrik_nama: profil.pabrik_nama,
                    departemen: profil.departemen,
                    departemen_nama: profil.departemen_nama || null,
                    jabatan: profil.jabatan,
                    jabatan_nama: profil.jabatan_nama || null,
                    bagian: profil.bagian,
                    atasan_nik: profil.atasan_nik || null,
                    atasan_nama: profil.atasan_nama || null,
                    atasan_telp: profil.atasan_telp || null,
                    atasan_jenkel: profil.atasan_jenkel ?? null,
                    manager_nik: profil.manager_nik || null,
                    manager_nama: profil.manager_nama || null,
                    manager_telp: profil.manager_telp || null,
                    manager_jenkel: profil.manager_jenkel ?? null,
                    roles,
                },
            },
            'Login berhasil'
        )
    } catch (err) {
        next(err)
    }
}

/** GET /auth/me — profil + role dari token (untuk refresh halaman). */
export const me = async (req, res, next) => {
    try {
        const nik = req.user.nik
        const profil = await profilKaryawan(nik)
        if (!profil) return error(res, 'Karyawan tidak ditemukan', 404)
        const roles = await resolveRoles(nik)
        success(res, {
            nik: profil.nik,
            nama: profil.nama,
            pabrik: profil.pabrik,
            pabrik_nama: profil.pabrik_nama,
            departemen: profil.departemen,
            departemen_nama: profil.departemen_nama || null,
            jabatan: profil.jabatan,
            jabatan_nama: profil.jabatan_nama || null,
            bagian: profil.bagian,
            atasan_nik: profil.atasan_nik || null,
            atasan_nama: profil.atasan_nama || null,
            atasan_telp: profil.atasan_telp || null,
            atasan_jenkel: profil.atasan_jenkel ?? null,
            manager_nik: profil.manager_nik || null,
            manager_nama: profil.manager_nama || null,
            manager_telp: profil.manager_telp || null,
            manager_jenkel: profil.manager_jenkel ?? null,
            roles,
        })
    } catch (err) {
        next(err)
    }
}

/** POST /auth/ganti-password — { password_lama, password_baru } */
export const gantiPassword = async (req, res, next) => {
    const conn = await pool.getConnection()
    try {
        const nik = req.user.nik
        const { password_lama, password_baru } = req.body || {}
        if (!password_lama || !password_baru) {
            return error(res, 'Password lama dan password baru wajib diisi', 400)
        }
        if (String(password_baru).length < 4) {
            return error(res, 'Password baru minimal 4 karakter', 400)
        }

        const [rows] = await conn.query(
            'SELECT password_mobile FROM tkaryawan WHERE kar_Nik = ?',
            [nik]
        )
        if (rows.length === 0) return error(res, 'Karyawan tidak ditemukan', 404)
        if (!rows[0].password_mobile) return error(res, 'Akun mobile belum diaktifkan', 403)

        const cocok = await bcrypt.compare(String(password_lama), rows[0].password_mobile)
        if (!cocok) return error(res, 'Password lama salah', 400)

        const hash = await bcrypt.hash(String(password_baru), 10)
        await conn.beginTransaction()
        await conn.query(
            `UPDATE tkaryawan
             SET password_mobile = ?, pwd_mobile_diubah_oleh = ?, pwd_mobile_diubah_pada = NOW()
             WHERE kar_Nik = ?`,
            [hash, nik, nik]
        )
        await conn.commit()
        success(res, null, 'Password berhasil diubah')
    } catch (err) {
        try { await conn.rollback() } catch { /* abaikan */ }
        next(err)
    } finally {
        conn.release()
    }
}
