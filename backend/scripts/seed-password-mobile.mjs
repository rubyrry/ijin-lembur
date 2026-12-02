// Seed password_mobile untuk karyawan AKTIF: hash bcrypt dari TAHUN LAHIR.
// Pemakaian:  npm run seed-password   (atau: node scripts/seed-password-mobile.mjs)
//
// Aturan:
//   * password awal = tahun lahir (kar_tgllahir), contoh "1990".
//   * bila kar_tgllahir kosong  -> password awal = "123456".
//   * hanya karyawan AKTIF (kar_status_aktif = 1) yang di-seed.
//   * idempoten: baris yang SUDAH punya password_mobile tidak disentuh
//     (kecuali --force untuk menimpa ulang).
//   * TIDAK mengubah kolom lain; catatan perubahan ada di kolom
//     pwd_mobile_diubah_oleh / pwd_mobile_diubah_pada pada tkaryawan.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BACKEND = path.join(__dirname, '..')
const require = createRequire(path.join(BACKEND, 'package.json'))
const mysql = require('mysql2/promise')
const bcrypt = require('bcryptjs')

const envText = readFileSync(path.join(BACKEND, '.env'), 'utf8')
const env = {}
for (const line of envText.split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
    if (m) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
}

const force = process.argv.includes('--force')

const conn = await mysql.createConnection({
    host: env.DB_HOST, port: parseInt(env.DB_PORT || '3306', 10),
    user: env.DB_USER, password: env.DB_PASS, database: env.DB_NAME,
    dateStrings: true, charset: 'latin1',
})

try {
    const [rows] = await conn.query(
        `SELECT kar_Nik AS nik, YEAR(kar_tgllahir) AS tahun,
                password_mobile IS NULL AS belum_seed
         FROM tkaryawan
         WHERE kar_status_aktif = 1
         ${force ? '' : 'AND password_mobile IS NULL'}`
    )
    console.log(`Karyawan aktif yang akan di-seed: ${rows.length}${force ? ' (--force)' : ''}`)

    let tanpaTanggalLahir = 0
    let selesai = 0
    await conn.beginTransaction()
    for (const k of rows) {
        const adaTgl = k.tahun !== null && k.tahun !== undefined && String(k.tahun) !== '0000'
        const plain = adaTgl ? String(k.tahun) : '123456'
        if (!adaTgl) tanpaTanggalLahir += 1
        const hash = await bcrypt.hash(plain, 10)
        await conn.query(
            `UPDATE tkaryawan
             SET password_mobile = ?, pwd_mobile_diubah_oleh = 'sistem', pwd_mobile_diubah_pada = NOW()
             WHERE kar_Nik = ?`,
            [hash, k.nik]
        )
        selesai += 1
    }
    await conn.commit()
    console.log(`Selesai: ${selesai} akun di-seed.`)
    if (tanpaTanggalLahir > 0) {
        console.log(`⚠ ${tanpaTanggalLahir} karyawan TANPA tanggal lahir memakai password awal "123456".`)
    }
} catch (err) {
    try { await conn.rollback() } catch { /* abaikan */ }
    console.error('Gagal seed:', err.message)
    process.exitCode = 1
} finally {
    await conn.end()
}
