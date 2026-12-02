import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

/**
 * Connection pool ke database `hrd2` — database YANG SAMA dengan HRIS.
 *
 * Aturan koeksistenya:
 *   - Aplikasi ini TIDAK membuat/mengubah tabel milik HRIS selain kolom baru
 *     hasil migrasi (lihat ../database/migrasi-hari1.sql).
 *   - Nomor dokumen HRIS (IJN.xxx / LEM.xxx) hanya dibuat saat HRD menyetujui,
 *     persis seperti perilaku Delphi/HRIS.
 *   - charset latin1 & dateStrings:true disamakan dengan HRIS supaya
 *     perbandingan string/janggal format tanggal tidak berbeda.
 */
const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'hrd2',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    connectTimeout: 15000,
    charset: 'latin1',
    dateStrings: true,
    multipleStatements: false,
})

pool.getConnection()
    .then((conn) => {
        console.log(`✅ Database terhubung: ${process.env.DB_NAME} @ ${process.env.DB_HOST} (bersama HRIS)`)
        conn.release()
    })
    .catch((err) => {
        console.error('❌ Koneksi database gagal:', err.message)
    })

export default pool
