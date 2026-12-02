/**
 * Hitungan hari kerja izin — SAMA PERSIS dengan HRIS
 * (webhrd-kencana/backend/src/helpers/hariKerjaIjin.js).
 *
 * Inklusif: Sabtu DIHITUNG bekerja; Minggu dan tanggal `tharilibur`
 * tidak dihitung. Dipakai untuk aturan "lebih dari 3 hari kerja wajib
 * otorisasi atasan" pada modul izin.
 *
 * Catatan: rentang dihitung dari `tanggal` izin sampai HARI INI
 * (bukan sampai tanggal2) — mengikuti `hariKerjaIjin()` HRIS, yang artinya
 * aturan ini menyangkut izin yang ditulis mundur (backdate).
 */
export function hitungHariKerjaIjin(tanggal, hariIni, libur = []) {
    const parse = (value) => {
        const text = String(value).slice(0, 10)
        const date = new Date(`${text}T00:00:00Z`)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
            throw new Error('Tanggal tidak valid')
        }
        return date
    }
    const awal = parse(tanggal)
    const akhir = parse(hariIni)
    const hariLibur = new Set(libur)
    let jumlah = 0
    for (const hari = new Date(awal); hari <= akhir; hari.setUTCDate(hari.getUTCDate() + 1)) {
        if (hari.getUTCDay() !== 0 && !hariLibur.has(hari.toISOString().slice(0, 10))) jumlah += 1
    }
    return jumlah
}

/**
 * Hitung hari kerja izin dari `tanggal` sampai hari ini, memakai data
 * `tharilibur` (pola `hariKerjaIjin()` di ijinController.js HRIS).
 */
export async function hariKerjaIjin(pool, tanggal) {
    const tgl = String(tanggal).slice(0, 10)
    const [[{ hariIni }]] = await pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS hariIni")
    const [libur] = await pool.query(
        "SELECT DISTINCT DATE_FORMAT(hl_tanggal, '%Y-%m-%d') AS tanggal FROM tharilibur WHERE hl_tanggal BETWEEN ? AND ?",
        [tgl, hariIni]
    )
    return hitungHariKerjaIjin(tgl, hariIni, libur.map((row) => row.tanggal))
}

/**
 * Selisih hari kalender dikurangi hari libur di antaranya — pola
 * `cekTanggal()` lemburController.js HRIS (dipakai aturan "> 2 hari
 * wajib otorisasi atasan" pada modul lembur).
 */
export async function selisihHariTanpaLibur(pool, tanggal) {
    const tgl = String(tanggal).slice(0, 10)
    const [rows] = await pool.query(
        `SELECT DATEDIFF(NOW(), ?) - (SELECT COUNT(*) FROM tharilibur WHERE hl_tanggal BETWEEN ? AND NOW()) AS selisih`,
        [tgl, tgl]
    )
    return parseInt(rows[0]?.selisih ?? 0, 10) || 0
}
