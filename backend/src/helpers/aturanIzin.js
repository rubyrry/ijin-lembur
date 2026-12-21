/**
 * Aturan validasi pengajuan izin & rujukan Buku Saku Karyawan
 * (Kencana Print — No. Ref: 016/EKS/HRD-KP/V/2024, 3 Mei 2024).
 */

export const NO_REF_BUKU_SAKU = '016/EKS/HRD-KP/V/2024'
export const DEP_MARKETING_RETAIL = 'MKTR'
export const JENIS_WAJIB_JAM = [1, 2, 4]
export const JENIS_WAJIB_JAM2 = [2, 4]
export const MAKS_MENIT_MENINGGALKAN = 120

/** Hitung tanggal H+1 hari kerja dari `tanggalAkhir` (Sabtu dihitung, Minggu & tharilibur dilewati). */
export function hitungTanggalH1Kerja(tanggalAkhir, libur = []) {
    const text = String(tanggalAkhir || '').slice(0, 10)
    const d = new Date(`${text}T00:00:00Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || isNaN(d.getTime())) {
        throw new Error('Tanggal tidak valid')
    }
    const liburSet = new Set((libur || []).map((x) => String(x).slice(0, 10)))
    d.setUTCDate(d.getUTCDate() + 1)
    for (let guard = 0; guard < 31; guard++) {
        const iso = d.toISOString().slice(0, 10)
        if (d.getUTCDay() !== 0 && !liburSet.has(iso)) return iso
        d.setUTCDate(d.getUTCDate() + 1)
    }
    return d.toISOString().slice(0, 10)
}

/** Parse "HH:MM" / "HH:MM:SS" menjadi menit dari 00:00. Kosong atau 00:00:00 dianggap null (belum diisi). */
export function keMenitJam(value) {
    const s = String(value || '').trim()
    if (!s || s === '00:00' || s === '00:00:00') return null
    const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s)
    if (!m) return null
    const h = Number(m[1])
    const min = Number(m[2])
    if (h < 0 || h > 23 || min < 0 || min > 59) return null
    return h * 60 + min
}

function fmtTanggalId(iso) {
    const [y, m, d] = String(iso || '').slice(0, 10).split('-')
    return y && m && d ? `${d}/${m}/${y}` : iso
}

function fmtJam(menit) {
    const h = String(Math.floor(menit / 60)).padStart(2, '0')
    const m = String(menit % 60).padStart(2, '0')
    return `${h}:${m}`
}

/**
 * Validasi murni (tanpa DB) untuk aturan jam, durasi maks 2 jam, dan batas waktu pengajuan izin.
 * `sekarangWib`: { tanggal: 'YYYY-MM-DD', menit: number }
 */
export function validasiAturanIzin({
    jenisId,
    tanggal,
    tanggal2,
    jam,
    jam2,
    departemen,
    sekarangWib,
    libur = [],
}) {
    const id = Number(jenisId)
    const tglAkhir = String(tanggal2 || tanggal || '').slice(0, 10)
    const nowTgl = String(sekarangWib?.tanggal || '').slice(0, 10)
    const nowMenit = Number(sekarangWib?.menit ?? 0)
    const isMktr = String(departemen || '').trim().toUpperCase() === DEP_MARKETING_RETAIL

    const mJam = keMenitJam(jam)
    const mJam2 = keMenitJam(jam2)

    // 1. Validasi jam wajib
    if (id === 1 && mJam === null) {
        return { ok: false, pesan: 'Jam masuk/terlambat wajib diisi untuk Izin Terlambat.' }
    }
    if (JENIS_WAJIB_JAM2.includes(id)) {
        if (mJam === null || mJam2 === null) {
            return { ok: false, pesan: 'Jam mulai dan jam selesai wajib diisi untuk jenis izin ini.' }
        }
        if (mJam2 <= mJam) {
            return { ok: false, pesan: 'Jam selesai harus lebih besar dari jam mulai.' }
        }
    }

    // 2. Maksimal 2 jam untuk Meninggalkan Pekerjaan (Buku Saku Bagian A.2.b.2.a-b)
    if (id === 4 && mJam2 - mJam > MAKS_MENIT_MENINGGALKAN) {
        return {
            ok: false,
            pesan: `Izin Meninggalkan Pekerjaan maksimal 2 jam (Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.b.2.a–b). Untuk durasi lebih dari 2 jam, silakan pilih jenis Izin 1/2 Hari.`,
        }
    }

    // 3. Validasi batas waktu pengajuan per jenis izin
    if (id === 1) {
        // Izin Terlambat: maksimal hari H telat (tidak bisa H+1)
        if (tglAkhir < nowTgl) {
            return {
                ok: false,
                pesan: 'Izin Terlambat hanya dapat diajukan maksimal pada hari H keterlambatan (tidak dapat diajukan H+1).',
            }
        }
        return { ok: true }
    }

    if (id === 2 || id === 4) {
        // Izin 1/2 Hari & Meninggalkan Pekerjaan: boleh hari H selama sebelum jam selesai (jam2)
        const lewat = tglAkhir < nowTgl || (tglAkhir === nowTgl && nowMenit >= mJam2)
        if (lewat) {
            const label = id === 2 ? '1/2 Hari' : 'Meninggalkan Pekerjaan'
            return {
                ok: false,
                pesan: `Pengajuan Izin ${label} hanya dapat dibuat maksimal pada hari H sebelum jam selesai izin (${fmtJam(mJam2)} WIB).`,
            }
        }
        return { ok: true }
    }

    // Tidak Masuk (3), Dinas Luar (5), dan jenis lain: maksimal H+1 hari kerja jam 10.00 WIB (14.00 WIB khusus MKTR, teks diseragamkan)
    const batasTgl = hitungTanggalH1Kerja(tglAkhir, libur)
    const batasMenit = isMktr ? 14 * 60 : 10 * 60
    const lewat = nowTgl > batasTgl || (nowTgl === batasTgl && nowMenit > batasMenit)
    if (lewat) {
        return {
            ok: false,
            pesan: `Batas maksimal pengajuan izin adalah H+1 hari kerja pukul 10.00 WIB (batas: ${fmtTanggalId(batasTgl)} pukul 10.00 WIB). Dasar: Buku Saku Karyawan No. ${NO_REF_BUKU_SAKU} Bagian A.2.a.2.`,
        }
    }

    return { ok: true }
}

/** Validasi batas waktu pengajuan SPL/lembur: maksimal H+1 hari kerja pukul 10.00 WIB (14.00 WIB khusus MKTR, teks diseragamkan). */
export function validasiAturanLembur({ tanggalList, departemen, sekarangWib, libur = [] }) {
    const isMktr = String(departemen || '').trim().toUpperCase() === DEP_MARKETING_RETAIL
    const batasMenit = isMktr ? 14 * 60 : 10 * 60
    const nowTgl = String(sekarangWib?.tanggal || '').slice(0, 10)
    const nowMenit = Number(sekarangWib?.menit ?? 0)
    const unik = [...new Set((tanggalList || []).map((t) => String(t || '').slice(0, 10)).filter(Boolean))]
    for (const tgl of unik) {
        const batasTgl = hitungTanggalH1Kerja(tgl, libur)
        if (nowTgl > batasTgl || (nowTgl === batasTgl && nowMenit > batasMenit)) {
            return {
                ok: false,
                pesan: `Batas maksimal pengajuan lembur untuk tanggal ${fmtTanggalId(tgl)} adalah H+1 hari kerja pukul 10.00 WIB (batas: ${fmtTanggalId(batasTgl)} pukul 10.00 WIB).`,
            }
        }
    }
    return { ok: true }
}

/** Wrapper DB: validasi batas H+1 pengajuan lembur terhadap waktu server & tharilibur. */
export async function cekAturanLemburDb(conn, { tanggalList, departemen }) {
    const unik = [...new Set((tanggalList || []).map((t) => String(t || '').slice(0, 10)).filter(Boolean))].sort()
    if (unik.length === 0) return { ok: true }
    const [[waktu]] = await conn.query(
        "SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS tanggal, HOUR(NOW()) * 60 + MINUTE(NOW()) AS menit"
    )
    const [liburRows] = await conn.query(
        `SELECT DISTINCT DATE_FORMAT(hl_tanggal, '%Y-%m-%d') AS tanggal
         FROM tharilibur
         WHERE hl_tanggal BETWEEN ? AND DATE_ADD(?, INTERVAL 14 DAY)`,
        [unik[0], unik[unik.length - 1]]
    )
    return validasiAturanLembur({
        tanggalList: unik,
        departemen,
        sekarangWib: { tanggal: waktu.tanggal, menit: Number(waktu.menit || 0) },
        libur: liburRows.map((r) => r.tanggal),
    })
}

/** Wrapper DB: ambil waktu server & daftar tharilibur lalu jalankan validasiAturanIzin. */
export async function cekAturanIzinDb(conn, { jenisId, tanggal, tanggal2, jam, jam2, departemen }) {
    const tglAkhir = String(tanggal2 || tanggal || '').slice(0, 10)
    const [[waktu]] = await conn.query(
        "SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS tanggal, HOUR(NOW()) * 60 + MINUTE(NOW()) AS menit"
    )
    const [liburRows] = await conn.query(
        `SELECT DISTINCT DATE_FORMAT(hl_tanggal, '%Y-%m-%d') AS tanggal
         FROM tharilibur
         WHERE hl_tanggal BETWEEN ? AND DATE_ADD(?, INTERVAL 14 DAY)`,
        [tglAkhir, tglAkhir]
    )
    return validasiAturanIzin({
        jenisId,
        tanggal,
        tanggal2: tglAkhir,
        jam,
        jam2,
        departemen,
        sekarangWib: { tanggal: waktu.tanggal, menit: Number(waktu.menit || 0) },
        libur: liburRows.map((r) => r.tanggal),
    })
}
