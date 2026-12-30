import crypto from 'crypto'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import pool from '../config/database.js'
import { success, error } from '../helpers/response.js'
import { daftarBawahanRantai, isJabatanManager, telusuriRantaiAtasan } from '../helpers/rantaiAtasan.js'
import { cekAkunAktif } from '../middleware/auth.js'
import {
    ambilIp,
    bacaRetensiHari,
    jadwalkanPembersihanRetensi,
    ringkasUserAgent,
    validasiVerifikasiPayload,
} from '../helpers/verifikasiLogin.js'
import {
    kirimEmailTesUntukNik,
    validasiEmail,
    validasiJamReminder,
} from '../services/emailReminderService.js'

/**
 * Autentikasi aplikasi mobile izin & lembur.
 *
 * Login: NIK (tkaryawan.kar_Nik) + password_mobile (hash bcrypt).
 * Password awal = tahun lahir (di-seed oleh scripts/seed-password-mobile.mjs).
 *
 * Pemetaan role (murni berbasis rantai `kar_nik_atasan` & jabatan):
 *   karyawan : semua karyawan aktif.
 *   atasan   : NIK non-Manager yang menjadi `kar_nik_atasan` karyawan aktif (atau punya antrean approval).
 *   manager  : NIK berjabatan MANAGER/DIREKTUR yang menjadi atasan karyawan aktif (atau punya antrean approval).
 *   (HRD tidak login di aplikasi ini — approval HRD dilakukan di HRIS.)
 */

/** Susun daftar role seorang karyawan aktif. */
export async function resolveRoles(nik, conn = pool) {
    const nikStr = String(nik || '').trim()
    const roles = new Set(['karyawan'])

    const [[userRow], [subRows], [pendingIjin], [pendingLembur]] = await Promise.all([
        conn.query(
            `SELECT k.kar_jab_kode AS jab_kode, j.jab_nama AS jab_nama
             FROM tkaryawan k
             LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
             WHERE k.kar_Nik = ? LIMIT 1`,
            [nikStr]
        ),
        conn.query(
            'SELECT 1 FROM tkaryawan WHERE kar_nik_atasan = ? AND kar_status_aktif = 1 LIMIT 1',
            [nikStr]
        ),
        conn.query(
            `SELECT 1 FROM tpengajuan_ijin
             WHERE pj_approver_nik = ? AND pj_status IN ('menunggu_atasan', 'menunggu_manager')
             LIMIT 1`,
            [nikStr]
        ),
        conn.query(
            `SELECT 1 FROM tpengajuan_lembur
             WHERE pl_approver_nik = ? AND pl_status IN ('menunggu_atasan', 'menunggu_manager')
             LIMIT 1`,
            [nikStr]
        ),
    ])

    const punyaBawahan =
        subRows.length > 0 || pendingIjin.length > 0 || pendingLembur.length > 0
    if (punyaBawahan) {
        if (isJabatanManager(userRow[0])) roles.add('manager')
        else roles.add('atasan')
    }

    return [...roles]
}

/** Profil dasar karyawan + informasi rantai atasan untuk token & respons. */
async function profilKaryawan(nik, conn = pool) {
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                k.kar_dep_kode AS departemen, d.dep_nama AS departemen_nama,
                k.kar_jab_kode AS jabatan, j.jab_nama AS jabatan_nama,
                k.kar_bagian AS bagian, k.kar_status_aktif AS aktif,
                k.kar_no_bpjs AS no_bpjs_kesehatan,
                k.kar_no_NAKER AS no_bpjs_ketenagakerjaan,
                k.kar_status_BPJS AS status_bpjs_kode,
                k.kar_email AS email,
                k.reminder_email AS reminder_email,
                COALESCE(k.reminder_email_jam, 0) AS reminder_email_jam,
                k.kar_nik_atasan AS atasan_nik, a.kar_nama AS atasan_nama,
                a.kar_notelp AS atasan_telp, a.kar_jenkel AS atasan_jenkel,
                a.kar_status_aktif AS atasan_aktif, ja.jab_nama AS atasan_jabatan,
                p.pab_nama AS pabrik_nama,
                YEAR(k.kar_tgllahir) AS tahun_lahir,
                k.password_mobile AS _pwd_hash
         FROM tkaryawan k
         LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
         LEFT JOIN tdepartemen d ON d.dep_kode = k.kar_dep_kode
         LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
         LEFT JOIN tkaryawan a ON a.kar_Nik = k.kar_nik_atasan
         LEFT JOIN tjabatan ja ON ja.jab_kode = a.kar_jab_kode
         WHERE k.kar_Nik = ?`,
        [nik]
    )
    const row = rows[0]
    if (!row) return null

    const [info, [subLangsung], semuaBawahan, spAktif] = await Promise.all([
        telusuriRantaiAtasan(conn, nik),
        conn.query(
            'SELECT COUNT(*) AS c FROM tkaryawan WHERE kar_nik_atasan = ? AND kar_status_aktif = 1',
            [nik]
        ),
        daftarBawahanRantai(conn, nik),
        conn
            .query(
                `SELECT sp_ke AS tingkatan,
                        DATE_FORMAT(sp_periode1, '%Y-%m-%d') AS periode_mulai,
                        DATE_FORMAT(sp_periode2, '%Y-%m-%d') AS periode_akhir
                 FROM tsp
                 WHERE sp_nik = ?
                   AND sp_periode1 IS NOT NULL AND sp_periode2 IS NOT NULL
                   AND CURDATE() BETWEEN sp_periode1 AND sp_periode2
                 ORDER BY sp_tanggal DESC, sp_periode2 DESC, sp_nomor DESC
                 LIMIT 1`,
                [nik]
            )
            .then(([r]) => (r[0] ? {
                tingkatan: String(r[0].tingkatan || '').trim(),
                periode_mulai: r[0].periode_mulai || null,
                periode_akhir: r[0].periode_akhir || null,
            } : null))
            .catch(() => null),
    ])
    const bawahanLangsung = Number(subLangsung[0]?.c || 0)
    const totalBawahan = Math.max(bawahanLangsung, semuaBawahan.length)
    const mgr = info.managerAkhir
    const atasanAktif = info.rantai[0] || null
    const awal = passwordAwalDariTahun(row.tahun_lahir)
    const masihPasswordAwal = row._pwd_hash
        ? await bcrypt.compare(awal, row._pwd_hash)
        : true
    const { _pwd_hash, tahun_lahir, ...rowBersih } = row

    return {
        ...rowBersih,
        masih_password_awal: masihPasswordAwal,
        bawahan_langsung: bawahanLangsung,
        total_bawahan: totalBawahan,
        atasan_nik: atasanAktif?.nik || row.atasan_nik || null,
        atasan_nama: atasanAktif?.nama || row.atasan_nama || null,
        atasan_jabatan: atasanAktif?.jab_nama || row.atasan_jabatan || null,
        atasan_telp: atasanAktif?.telp || row.atasan_telp || null,
        atasan_jenkel: atasanAktif?.jenkel ?? row.atasan_jenkel ?? null,
        atasan_aktif: Boolean(atasanAktif),
        manager_nik: mgr?.nik || null,
        manager_nama: mgr?.nama || null,
        manager_telp: mgr?.telp || null,
        manager_jenkel: mgr?.jenkel ?? null,
        langsung_hrd: info.langsungHrd,
        rantai_atasan: info.rantai.map((n) => ({
            level: n.level,
            tahap: n.tahap,
            nik: n.nik,
            nama: n.nama,
            jabatan: n.jab_nama,
            is_manager: n.is_manager,
        })),
        atasan_bermasalah: !info.langsungHrd && info.rantai.length === 0,
        rantai_terputus: info.terputus,
        peringatan_atasan: info.terputus ? info.terputusAlasan : null,
        sp_aktif: spAktif,
    }
}

function labelStatusBpjs(kode) {
    const n = Number(kode)
    if (n === 1) return 'Perusahaan'
    if (n === 2) return 'Mandiri'
    if (n === 3) return 'Jamkesmas'
    if (n === 4) return 'Perusahaan Lain'
    if (n === 5) return 'NonAktif Perusahaan'
    return 'Belum Ada'
}

function formatUserProfil(profil, roles) {
    return {
        nik: profil.nik,
        nama: profil.nama,
        pabrik: profil.pabrik,
        pabrik_nama: profil.pabrik_nama,
        departemen: profil.departemen,
        departemen_nama: profil.departemen_nama || null,
        jabatan: profil.jabatan,
        jabatan_nama: profil.jabatan_nama || null,
        bagian: profil.bagian,
        no_bpjs_kesehatan: String(profil.no_bpjs_kesehatan || '').trim() || null,
        no_bpjs_ketenagakerjaan: String(profil.no_bpjs_ketenagakerjaan || '').trim() || null,
        status_bpjs_kode: Number(profil.status_bpjs_kode || 0),
        status_bpjs: labelStatusBpjs(profil.status_bpjs_kode),
        sp_aktif: profil.sp_aktif || null,
        email: String(profil.email || '').trim() || null,
        reminder_email: String(profil.reminder_email || '').trim() || null,
        reminder_email_jam: Number(profil.reminder_email_jam ?? 0),
        atasan_nik: profil.atasan_nik || null,
        atasan_nama: profil.atasan_nama || null,
        atasan_jabatan: profil.atasan_jabatan || null,
        atasan_telp: profil.atasan_telp || null,
        atasan_jenkel: profil.atasan_jenkel ?? null,
        atasan_aktif: Boolean(profil.atasan_aktif),
        manager_nik: profil.manager_nik || null,
        manager_nama: profil.manager_nama || null,
        manager_telp: profil.manager_telp || null,
        manager_jenkel: profil.manager_jenkel ?? null,
        langsung_hrd: Boolean(profil.langsung_hrd),
        rantai_atasan: profil.rantai_atasan || [],
        atasan_bermasalah: Boolean(profil.atasan_bermasalah),
        rantai_terputus: Boolean(profil.rantai_terputus),
        peringatan_atasan: profil.peringatan_atasan || null,
        masih_password_awal: Boolean(profil.masih_password_awal),
        bawahan_langsung: Number(profil.bawahan_langsung || 0),
        total_bawahan: Number(profil.total_bawahan || 0),
        boleh_kolektif:
            roles.includes('atasan') ||
            roles.includes('manager') ||
            Boolean(profil.langsung_hrd),
        roles,
    }
}

const signToken = (user, roles, loginVerifikasiId = null) =>
    jwt.sign(
        {
            nik: user.nik,
            nama: user.nama,
            roles,
            pabrik: user.pabrik,
            ...(loginVerifikasiId ? { login_verifikasi_id: loginVerifikasiId } : {}),
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
    )

const sidikPassword = (hash) =>
    crypto.createHash('sha256').update(String(hash || '')).digest('hex').slice(0, 16)

const signLoginToken = (nik, ingatSaya = false) =>
    jwt.sign(
        { purpose: 'login_verifikasi', nik, ...(ingatSaya ? { ingat_saya: true } : {}) },
        process.env.JWT_SECRET,
        { expiresIn: '10m' }
    )

const signRememberToken = (nik, pwdHash) =>
    jwt.sign(
        { purpose: 'remember_device', nik, pf: sidikPassword(pwdHash) },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_REMEMBER_EXPIRES_IN || '30d' }
    )

/** Password awal akun mobile: tahun lahir, atau "123456" bila kar_tgllahir kosong. */
export function passwordAwalDariTahun(tahun) {
    const ada = tahun !== null && tahun !== undefined && Number(tahun) > 0 && String(tahun) !== '0000'
    return ada ? String(tahun) : '123456'
}

/** POST /auth/login — { nik, password } */
export const login = async (req, res, next) => {
    try {
        const nik = String(req.body?.nik ?? req.body?.username ?? '').trim()
        const password = String(req.body?.password ?? '')

        if (!nik || !password) return error(res, 'NIK dan password wajib diisi', 400)

        const [rows] = await pool.query(
            `SELECT kar_Nik, kar_nama, kar_status_aktif, YEAR(kar_tgllahir) AS tahun_lahir,
                    password_mobile, pwd_mobile_aktif
             FROM tkaryawan WHERE kar_Nik = ?`,
            [nik]
        )
        if (rows.length === 0) return error(res, 'NIK atau password salah', 401)

        const k = rows[0]
        if (Number(k.pwd_mobile_aktif) === 0) {
            return error(res, 'Akun mobile Anda dinonaktifkan, hubungi HRD', 403)
        }
        if (Number(k.kar_status_aktif) !== 1) {
            return error(res, 'Karyawan tidak aktif', 403)
        }

        if (!k.password_mobile) {
            // Auto-aktif saat login pertama (cukup migrasi SQL tanpa wajib run seed manual).
            const awal = passwordAwalDariTahun(k.tahun_lahir)
            if (password !== awal) {
                return error(res, 'NIK atau password salah', 401)
            }
            const hash = await bcrypt.hash(awal, 10)
            await pool.query(
                `UPDATE tkaryawan
                 SET password_mobile = ?, pwd_mobile_aktif = 1,
                     pwd_mobile_diubah_oleh = 'sistem', pwd_mobile_diubah_pada = NOW()
                 WHERE kar_Nik = ? AND password_mobile IS NULL`,
                [hash, nik]
            )
        } else {
            const cocok = await bcrypt.compare(password, k.password_mobile)
            if (!cocok) return error(res, 'NIK atau password salah', 401)
        }

        // Mode 2 tahap (UI web/mobile): verifikasi foto wajah / lewati sebelum sesi aktif.
        if (req.body?.step_verifikasi === true) {
            const retensiHari = await bacaRetensiHari(pool)
            const ingatSaya = Boolean(req.body?.ingat_saya)
            return success(
                res,
                {
                    perlu_verifikasi: true,
                    login_token: signLoginToken(nik, ingatSaya),
                    retensi_hari: retensiHari,
                    user: { nik, nama: k.kar_nama },
                },
                'Lanjutkan verifikasi wajah untuk masuk'
            )
        }

        const profil = await profilKaryawan(nik)
        const roles = await resolveRoles(nik)

        success(
            res,
            {
                token: signToken(profil, roles),
                roles,
                user: formatUserProfil(profil, roles),
            },
            'Login berhasil'
        )
    } catch (err) {
        next(err)
    }
}

/**
 * POST /auth/verifikasi-login
 * Tahap 2 login: simpan foto wajah terkompresi (multipart field "foto") atau
 * status lewati ke `tlogin_verifikasi`, lalu terbitkan JWT sesi yang memuat `login_verifikasi_id`.
 */
export const verifikasiLogin = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization
        const headerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null
        const loginToken = String(req.body?.login_token || headerToken || '').trim()
        if (!loginToken) {
            return error(res, 'Sesi verifikasi login tidak ditemukan, silakan login ulang', 401)
        }

        let payload
        try {
            payload = jwt.verify(loginToken, process.env.JWT_SECRET)
        } catch (err) {
            if (err.name === 'TokenExpiredError') {
                return error(res, 'Waktu verifikasi habis, silakan masukkan NIK dan password lagi', 401)
            }
            return error(res, 'Token verifikasi tidak valid, silakan login ulang', 401)
        }

        if (payload?.purpose !== 'login_verifikasi' || !payload?.nik) {
            return error(res, 'Token verifikasi tidak valid', 401)
        }

        const nik = String(payload.nik).trim()
        const statusAkun = await cekAkunAktif(nik)
        if (!statusAkun.ok) return error(res, statusAkun.message, 403)

        const cek = validasiVerifikasiPayload({
            mode: req.body?.mode,
            statusLewati: req.body?.status_lewati,
            alasan: req.body?.alasan_lewati,
            consent: req.body?.consent,
            fileBuffer: req.file?.buffer ?? null,
        })
        if (!cek.ok) return error(res, cek.pesan, 400)

        const [ins] = await pool.query(
            `INSERT INTO tlogin_verifikasi
                (lv_nik, lv_status, lv_alasan_lewati, lv_consent_pada,
                 lv_foto_blob, lv_foto_mime, lv_foto_ukuran, lv_user_agent, lv_ip)
             VALUES (?, ?, ?, ${cek.consent ? 'NOW()' : 'NULL'}, ?, ?, ?, ?, ?)`,
            [
                nik,
                cek.status,
                cek.alasan,
                cek.fotoBuffer,
                cek.fotoMime,
                cek.fotoUkuran,
                ringkasUserAgent(req.headers['user-agent']),
                ambilIp(req),
            ]
        )
        const lvId = Number(ins.insertId)
        jadwalkanPembersihanRetensi()

        const profil = await profilKaryawan(nik)
        if (!profil) return error(res, 'Karyawan tidak ditemukan', 404)
        const roles = await resolveRoles(nik)

        let rememberToken = null
        if (payload.ingat_saya === true) {
            const [pwdRows] = await pool.query(
                'SELECT password_mobile FROM tkaryawan WHERE kar_Nik = ? LIMIT 1',
                [nik]
            )
            if (pwdRows[0]?.password_mobile) {
                rememberToken = signRememberToken(nik, pwdRows[0].password_mobile)
            }
        }

        success(
            res,
            {
                token: signToken(profil, roles, lvId),
                roles,
                user: formatUserProfil(profil, roles),
                login_verifikasi_id: lvId,
                ...(rememberToken ? { remember_token: rememberToken } : {}),
            },
            'Login berhasil'
        )
    } catch (err) {
        next(err)
    }
}

/**
 * POST /auth/login-ingat — { remember_token }
 * Validasi token perangkat ("Ingat saya") lalu langsung lanjut ke Tahap 2 (Verifikasi Wajah).
 */
export const loginIngat = async (req, res, next) => {
    try {
        const rememberToken = String(req.body?.remember_token || '').trim()
        if (!rememberToken) {
            return error(res, 'Akun tersimpan tidak ditemukan, silakan login ulang', 401)
        }

        let payload
        try {
            payload = jwt.verify(rememberToken, process.env.JWT_SECRET)
        } catch (err) {
            if (err.name === 'TokenExpiredError') {
                return error(res, 'Sesi perangkat tersimpan sudah kedaluwarsa, silakan masukkan password lagi', 401)
            }
            return error(res, 'Token perangkat tidak valid, silakan login ulang', 401)
        }

        if (payload?.purpose !== 'remember_device' || !payload?.nik || !payload?.pf) {
            return error(res, 'Token perangkat tidak valid, silakan login ulang', 401)
        }

        const nik = String(payload.nik).trim()
        const [rows] = await pool.query(
            `SELECT kar_Nik, kar_nama, kar_status_aktif, password_mobile, pwd_mobile_aktif
             FROM tkaryawan WHERE kar_Nik = ? LIMIT 1`,
            [nik]
        )
        const k = rows[0]
        if (!k || Number(k.kar_status_aktif) !== 1 || Number(k.pwd_mobile_aktif) === 0) {
            return error(res, 'Akun tidak aktif atau dinonaktifkan, hubungi HRD', 403)
        }
        if (!k.password_mobile || sidikPassword(k.password_mobile) !== String(payload.pf)) {
            return error(res, 'Password akun telah berubah, silakan masuk ulang dengan password baru', 401)
        }

        const retensiHari = await bacaRetensiHari(pool)
        return success(
            res,
            {
                perlu_verifikasi: true,
                login_token: signLoginToken(nik, true),
                retensi_hari: retensiHari,
                user: { nik, nama: k.kar_nama },
            },
            'Lanjutkan verifikasi wajah untuk masuk'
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
        success(res, formatUserProfil(profil, roles))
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

/** PUT /auth/preferensi-reminder — { email, reminder_email_jam: 0 | 8 | 9 } */
export const updatePreferensiReminder = async (req, res, next) => {
    try {
        const nik = req.user.nik
        const cekEmail = validasiEmail(req.body?.email)
        if (!cekEmail.ok) return error(res, cekEmail.pesan, 400)
        const cekJam = validasiJamReminder(req.body?.reminder_email_jam ?? 0)
        if (!cekJam.ok) return error(res, cekJam.pesan, 400)

        await pool.query(
            'UPDATE tkaryawan SET reminder_email = ?, reminder_email_jam = ? WHERE kar_Nik = ?',
            [cekEmail.email || null, cekJam.jam, nik]
        )
        const pesan =
            cekJam.jam === 0 && cekEmail.email
                ? 'Email pengingat disimpan. Pilih jam pengiriman (08:00 atau 09:00 WIB) untuk mengaktifkan.'
                : `Pengaturan pengingat email disimpan (${cekJam.jam === 0 ? 'nonaktif' : `pukul 0${cekJam.jam}:00 WIB`})`
        success(
            res,
            { reminder_email: cekEmail.email || null, reminder_email_jam: cekJam.jam },
            pesan
        )
    } catch (err) {
        next(err)
    }
}

/** POST /auth/test-reminder-email — Kirim 1 email uji coba ke email milik user login. */
export const testReminderEmail = async (req, res, next) => {
    try {
        const hasil = await kirimEmailTesUntukNik(req.user.nik)
        success(res, hasil, `Email uji coba berhasil dikirim ke ${hasil.email}`)
    } catch (err) {
        if (err?.statusCode) return error(res, err.message, err.statusCode)
        return error(res, `Gagal mengirim email tes: ${err?.message || 'periksa konfigurasi SMTP di .env'}`, 500)
    }
}
