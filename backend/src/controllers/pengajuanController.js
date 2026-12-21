import pool from '../config/database.js'
import { success, error, paginated } from '../helpers/response.js'
import { hariKerjaIjin, selisihHariTanpaLibur } from '../helpers/hariKerjaIjin.js'
import { cekAturanIzinDb, cekAturanLemburDb } from '../helpers/aturanIzin.js'
import { cekBentrokLembur } from '../helpers/lemburOverlap.js'
import { JENIS } from '../helpers/approvalConfig.js'
import {
    AUTO_ACC_PREFIX,
    daftarBawahanRantai,
    isCatatanAutoAcc,
    isJabatanManager,
    telusuriRantaiAtasan,
    telusuriRantaiTiket,
    rencanakanKelompokPengajuan,
    formatJabatan,
} from '../helpers/rantaiAtasan.js'

const MAX_LAMPIRAN = 5

function ekstrakLampiranIds(b) {
    if (Array.isArray(b?.lampiran_ids)) {
        const ids = [...new Set(b.lampiran_ids.map((x) => parseInt(x, 10)).filter((n) => n > 0))]
        return { provided: true, ids }
    }
    if (b?.lampiran_id !== undefined) {
        const id = parseInt(b.lampiran_id, 10) || 0
        return { provided: true, ids: id > 0 ? [id] : [] }
    }
    return { provided: false, ids: [] }
}

async function denganKunciTiket(conn, nama, fn) {
    let terkunci = false
    try {
        const [r] = await conn.query('SELECT GET_LOCK(?, 10) AS ok', [nama])
        terkunci = Number(r[0]?.ok) === 1
    } catch {
        // Fallback untuk lingkungan uji tanpa GET_LOCK.
    }
    try {
        return await fn()
    } finally {
        if (terkunci) {
            try { await conn.query('SELECT RELEASE_LOCK(?)', [nama]) } catch { /* abaikan */ }
        }
    }
}

async function validasiLampiranBaru(conn, lampiranIds, pengaju, tiketSaatIni = null) {
    if (lampiranIds.length > MAX_LAMPIRAN) {
        return { ok: false, pesan: `Maksimal ${MAX_LAMPIRAN} lampiran foto per pengajuan` }
    }
    for (const lid of lampiranIds) {
        const [rows] = await conn.query(
            'SELECT lamp_id, lamp_upload_nik FROM tpengajuan_ijin_lampiran WHERE lamp_id = ?',
            [lid]
        )
        if (rows.length === 0) {
            return { ok: false, pesan: 'Lampiran tidak ditemukan' }
        }
        const [links] = await conn.query(
            'SELECT pj_tiket FROM tpengajuan_ijin_lampiran_link WHERE lamp_id = ?',
            [lid]
        )
        const terikatTiketIni = tiketSaatIni && links.some((x) => String(x.pj_tiket) === String(tiketSaatIni))
        if (!terikatTiketIni) {
            if (links.length > 0 || String(rows[0].lamp_upload_nik) !== String(pengaju)) {
                return {
                    ok: false,
                    pesan: 'Lampiran tidak ditemukan atau sudah dipakai pengajuan lain',
                }
            }
        }
    }
    return { ok: true }
}

function ringkasPenerima(p) {
    if (!p) return null
    return {
        nik: p.nik,
        nama: p.nama,
        jabatan: p.jab_nama,
        jenkel: p.jenkel,
        is_manager: p.is_manager,
    }
}

/**
 * Pengajuan izin & lembur (mandiri maupun kolektif) — HANYA mencatat proses
 * pengajuan pada tabel tpengajuan_*. Baris izin/SPL di tijin / tlembur_hdr
 * baru DITULIS saat HRD menyetujui final (nomor IJN.xxx / LEM.xxx terbit saat itu).
 *
 * Alasan tidak langsung menulis tijin (lihat database/migrasi-hari1.sql):
 *   1. ij_nomor (PK) baru terbit setelah HRD acc;
 *   2. trigger tijin_before_insert mengubah tabsensi — baris belum acc
 *      akan merusak data absensi HRIS;
 *   3. status approval Atasan->Manager->HRD tidak muat di 8 kolom tijin.
 *
 * Aturan form diambil dari HRIS (ijinController.js / lemburController.js):
 *   - PAKAI_JAM2 = [2,4,5]; jenis 3 tanpa jam.
 *   - Duplikat NIK+tanggal: mengembalikan 409 dengan flag `perlu_konfirmasi: true`
 *     (cek `tijin` + `tpengajuan_ijin` aktif); lanjut bila `konfirmasi_duplikat: true`.
 *   - Lembur: jam wajib format HH:mm:ss (validasiJamLembur).
 *
 * Keputusan Hari 1: TANPA otorisasi kode ala Delphi. Persetujuan terjadi lewat
 * alur Atasan -> Manager -> HRD; aturan tanggal jadul hanya jadi peringatan
 * (kecuali izin kolektif >= 3 hari yang tetap ditolak — aturan modul HRIS V2).
 */

const PAKAI_JAM2 = [2, 4, 5]
const TANPA_JAM = [3]

function normJam(v) {
    if (v === null || v === undefined || v === '') return '00:00:00'
    const s = String(v).trim()
    if (/^\d{1,2}:\d{1,2}(:\d{1,2})?$/.test(s)) {
        const [h, m, d] = s.split(':')
        const p = (x) => String(x).padStart(2, '0')
        return `${p(h)}:${p(m)}:${p(d ?? 0)}`
    }
    return s
}

function jamValid(v) {
    const s = String(v || '')
    if (!/^\d{2}:\d{2}:\d{2}$/.test(s)) return false
    const [h, m, d] = s.split(':').map(Number)
    return h <= 23 && m <= 59 && d <= 59
}

/** Nomor tiket pengajuan: TIK.YYYYMM.NNNN (izin) / TIK.LMM.YYYYMM.NNNN (lembur). */
async function nomorTiket(tanggal, prefix, conn = pool) {
    const yyyymm = String(tanggal).slice(0, 7).replace('-', '')
    const pfx = `${prefix}${yyyymm}.`
    const kolom = prefix === 'TIK.' ? 'pj_tiket' : 'pl_tiket'
    const tabel = prefix === 'TIK.' ? 'tpengajuan_ijin' : 'tpengajuan_lembur'
    const [rows] = await conn.query(
        `SELECT MAX(RIGHT(\`${kolom}\`, 4)) AS m FROM \`${tabel}\` WHERE \`${kolom}\` LIKE ?`,
        [`${pfx}%`]
    )
    const m = rows[0]?.m ? parseInt(rows[0].m, 10) : 0
    return `${pfx}${String(10000 + m + 1).slice(-4)}`
}

/**
 * Cek duplikat izin untuk satu NIK pada rentang [tanggal, tanggal2]:
 * 1. Dokumen yang sudah terbit di `tijin`.
 * 2. Pengajuan aktif yang masih diproses di `tpengajuan_ijin` (selain `kecualiTiket` saat edit).
 */
async function cekDuplikatIjin(nik, tanggal, tanggal2, conn = pool, kecualiTiket = null) {
    const tglAkhir = tanggal2 || tanggal
    const [terbit] = await conn.query(
        `SELECT DATE_FORMAT(ij_tanggal, '%d/%m/%Y') AS tanggal, ij_nomor AS nomor
         FROM tijin
         WHERE ij_nik = ? AND ij_tanggal BETWEEN ? AND ?
         ORDER BY ij_tanggal ASC
         LIMIT 1`,
        [nik, tanggal, tglAkhir]
    )
    if (terbit.length > 0) {
        return { sumber: 'tijin', tanggal: terbit[0].tanggal, nomor: terbit[0].nomor }
    }

    const params = [nik, tglAkhir, tanggal]
    let sqlKecuali = ''
    if (kecualiTiket) {
        sqlKecuali = ' AND h.pj_tiket <> ?'
        params.push(kecualiTiket)
    }
    const [aktif] = await conn.query(
        `SELECT h.pj_tiket AS tiket,
                DATE_FORMAT(h.pj_ij_tanggal, '%d/%m/%Y') AS tanggal,
                DATE_FORMAT(COALESCE(h.pj_ij_tanggal2, h.pj_ij_tanggal), '%d/%m/%Y') AS tanggal2
         FROM tpengajuan_ijin h
         INNER JOIN tpengajuan_ijin_dtl d ON d.pj_tiket = h.pj_tiket
         WHERE d.pj_nik = ?
           AND h.pj_status IN ('menunggu_atasan', 'menunggu_manager', 'menunggu_hrd')
           AND h.pj_ij_tanggal <= ?
           AND COALESCE(h.pj_ij_tanggal2, h.pj_ij_tanggal) >= ?${sqlKecuali}
           AND NOT EXISTS (
               SELECT 1 FROM tpengajuan_approval a
               WHERE a.pa_jenis = 'ijin' AND a.pa_tiket = h.pj_tiket
                 AND a.pa_nik = d.pj_nik AND a.pa_status = 2
           )
         ORDER BY h.pj_ij_tanggal ASC
         LIMIT 1`,
        params
    )
    if (aktif.length > 0) {
        const a = aktif[0]
        const rentang = a.tanggal2 && a.tanggal2 !== a.tanggal ? `${a.tanggal} s.d. ${a.tanggal2}` : a.tanggal
        return { sumber: 'pengajuan', tanggal: rentang, tiket: a.tiket }
    }
    return null
}

function pesanDuplikatIjin(nik, dup) {
    if (dup.sumber === 'tijin') {
        const ref = dup.nomor ? ` (nomor ${dup.nomor})` : ''
        return `NIK ${nik} sudah memiliki izin pada tanggal ${dup.tanggal}${ref}. Apakah tetap ingin melanjutkan pengajuan?`
    }
    return `NIK ${nik} sudah memiliki pengajuan izin yang masih diproses pada tanggal ${dup.tanggal} (tiket ${dup.tiket}). Apakah tetap ingin melanjutkan pengajuan?`
}

/**
 * Tentukan tahap approval awal berdasarkan rantai `kar_nik_atasan` milik pengaju:
 * - Pengaju berjabatan MANAGER/DIREKTUR -> langsung menunggu_hrd
 * - Atasan langsung aktif & berjabatan MANAGER/DIREKTUR -> menunggu_manager (approver_nik = atasan tsb)
 * - Atasan langsung aktif & non-Manager -> menunggu_atasan (approver_nik = atasan tsb, level 1)
 * - Atasan langsung kosong/non-aktif -> menunggu_atasan (approver_nik = NULL; berhenti menunggu HRD)
 */
export async function tentukanTahapAwal(conn, { pengaju, niks }) {
    const daftar = Array.isArray(niks) && niks.length > 0 ? niks : [pengaju]
    const kelompok = await rencanakanKelompokPengajuan(conn, pengaju, daftar)
    return kelompok[0] || {
        status: 'menunggu_atasan',
        approverNik: null,
        approverLevel: 1,
        labelPesan: 'menunggu pengaturan atasan langsung oleh HRD',
        penerima: null,
        terputus: true,
        terputusAlasan: 'Data karyawan tidak ditemukan. Hubungi HRD.',
        niks: daftar,
        autoAccList: [],
    }
}

/**
 * POST /pengajuan/cek-jalur — pratinjau kelompok jalur persetujuan & auto-ACC
 * sebelum pengguna mengirim pengajuan kolektif.
 */
export const cekJalurPengajuan = async (req, res, next) => {
    try {
        const rawNiks = Array.isArray(req.body?.niks) ? req.body.niks : []
        const niks = [...new Set(rawNiks.map((n) => String(n || '').trim()).filter(Boolean))]
        if (niks.length === 0) return error(res, 'Minimal satu NIK wajib dipilih', 400)

        const kelompok = await rencanakanKelompokPengajuan(pool, req.user.nik, niks)
        success(res, {
            jumlah_tiket: kelompok.length,
            terpecah: kelompok.length > 1,
            kelompok: kelompok.map((g) => ({
                status: g.status,
                status_label: STATUS_LABEL[g.status] || g.status,
                approver_nik: g.approverNik,
                penerima: ringkasPenerima(g.penerima),
                rantai_terputus: g.terputus,
                peringatan_atasan: g.terputusAlasan,
                jumlah_karyawan: g.niks.length,
                niks: g.niks,
                auto_acc_count: g.autoAccList.length,
            })),
        })
    } catch (err) {
        next(err)
    }
}

/* ───────────── Aturan tanggal (keputusan: TANPA otorisasi) ─────────────
 * Keputusan user (Hari 1): app mobile TIDAK memakai kode otorisasi atasan
 * ala Delphi; persetujuan terjadi lewat alur Atasan -> Manager -> HRD.
 * Aturan tanggal jadul hanya menjadi PERINGATAN di frontend
 * (endpoint cek-otorisasi), bukan pengunci penyimpanan.
 */

/** Menit sejak tengah malam (menit() lemburController HRIS). */
function menit(jam) {
    const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(String(jam).trim())
    if (!m) return 0
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10)
}

/** "HH:MM:SS" dari nilai kolom time MySQL (toTime HRIS). */
function toTime(v) {
    if (v === null || v === undefined || v === '') return '00:00:00'
    if (typeof v === 'string') return v.slice(0, 8)
    const d = new Date(v)
    if (isNaN(d.getTime())) return '00:00:00'
    const p = (n) => String(n).padStart(2, '0')
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** Format tanggal Indonesia ringkas (formatTanggal HRIS). */
function formatTanggal(tgl) {
    const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    const [y, m, d] = String(tgl).slice(0, 10).split('-')
    return `${Number(d)} ${bulan[Number(m) - 1]} ${y}`
}

/**
 * Validasi jam lembur — pola `validasiJamLembur` HRIS: kosong dibiarkan
 * (default 00:00:00), selain itu wajib HH:mm:ss dengan rentang jam sah.
 */
function menitLemburValid(jam) {
    const m = /^\d{2}:(\d{2}):\d{2}$/.exec(String(jam || ''))
    return Boolean(m && (m[1] === '00' || m[1] === '30'))
}

function validasiJamLembur(detail) {
    for (const [index, row] of detail.entries()) {
        for (const [key, label] of [['jam_mulai', 'Jam Mulai'], ['jam_akhir', 'Jam Akhir']]) {
            const value = String(row?.[key] ?? '').trim()
            if (!value) continue
            if (!/^\d{2}:\d{2}:\d{2}$/.test(value)) {
                return `Baris ${index + 1} — ${label}: isi jam lengkap dalam format HH:mm:ss.`
            }
            const [jam, mnt, detik] = value.split(':').map(Number)
            if (jam > 23 || mnt > 59 || detik > 59) {
                return `Baris ${index + 1} — ${label}: jam harus 00–23, menit dan detik 00–59.`
            }
        }
    }
    return ''
}

/**
 * Validasi absensi lembur: jam akhir SPL maksimal 30 menit SETELAH scan
 * keluar (`tabsensi.scan2` lewat join `kar_kode_absensi`). Bila tidak ada
 * record absensi, baris dilewati (pola lemburController / lembur2Controller).
 * Mengembalikan daftar pesan masalah.
 */
async function validasiAbsensiLembur(conn, baris) {
    const masalah = []
    for (const d of baris) {
        const [rows] = await conn.query(
            `SELECT a.scan2, k.kar_nama FROM tabsensi a
             INNER JOIN tkaryawan k ON k.kar_kode_absensi = a.nik
             WHERE a.tanggal = ? AND k.kar_Nik = ? LIMIT 1`,
            [d.tanggal, d.nik]
        )
        if (rows.length === 0) continue
        const scan2 = toTime(rows[0].scan2)
        if (!scan2 || scan2 === '00:00:00') continue
        const selisih = menit(d.jam_akhir) - menit(scan2)
        if (selisih > 30) {
            masalah.push(
                `${formatTanggal(d.tanggal)}: ${rows[0].kar_nama || d.nik} kurang ${selisih} menit`
            )
        }
    }
    return masalah
}


/**
 * Validasi peserta pengajuan kolektif: wajib karyawan aktif yang merupakan
 * bawahan pengaju (langsung maupun tidak langsung) atau diri sendiri.
 */
async function validasiKaryawanKolektif(conn, pengajuNik, niks) {
    const [[pRows], bawahan] = await Promise.all([
        conn.query(
            `SELECT k.kar_pab_kode AS pabrik, k.kar_dep_kode AS departemen,
                    k.kar_jab_kode AS jab_kode, j.jab_nama AS jab_nama
             FROM tkaryawan k
             LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
             WHERE k.kar_Nik = ? LIMIT 1`,
            [pengajuNik]
        ),
        daftarBawahanRantai(conn, pengajuNik),
    ])
    const pengajuRow = pRows[0] || {}
    const bolehKolektif = bawahan.length > 0 || isJabatanManager(pengajuRow)
    if (!bolehKolektif) {
        return {
            ok: false,
            status: 403,
            pesan: 'Pengajuan kolektif hanya diperbolehkan untuk Atasan/Leader atau jabatan di atasnya.',
        }
    }

    const pabPengaju = String(pengajuRow.pabrik || '').trim()
    const depPengaju = String(pengajuRow.departemen || '').trim()
    const bolehSet = new Set([String(pengajuNik).trim(), ...bawahan.map((n) => String(n).trim())])

    const unik = [...new Set(niks.map((n) => String(n || '').trim()).filter(Boolean))]
    for (const nik of unik) {
        const [k] = await conn.query(
            `SELECT kar_Nik FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1 LIMIT 1`,
            [nik]
        )
        if (k.length === 0) {
            return { ok: false, status: 400, pesan: `NIK ${nik} tidak ada atau tidak aktif` }
        }
        if (!bolehSet.has(nik)) {
            return {
                ok: false,
                status: 403,
                pesan: `Pengajuan kolektif hanya boleh memilih bawahan Anda atau diri sendiri (${nik})`,
            }
        }
    }
    return { ok: true, pabrik: pabPengaju, departemen: depPengaju }
}

/* ─────────────────────────── IZIN ─────────────────────────── */

/**
 * POST /pengajuan/ijin
 * Body: { tipe: 'mandiri'|'kolektif', jenis_id, tanggal, tanggal2?, jam?, jam2?,
 *         alasan, niks: [...], konfirmasi_duplikat?, lampiran_id? }
 * lampiran_id = id baris di tpengajuan_ijin_lampiran (unggahan terpisah BLOB).
 */
export const buatPengajuanIjin = async (req, res, next) => {
    const conn = await pool.getConnection()
    try {
        const b = req.body || {}
        const tipe = b.tipe === 'kolektif' ? 'kolektif' : 'mandiri'
        const jenisId = parseInt(b.jenis_id, 10)
        const tanggal = String(b.tanggal || '').slice(0, 10)
        let tanggal2 = String(b.tanggal2 || b.tanggal || '').slice(0, 10)
        const alasan = String(b.alasan || '').slice(0, 100)
        const lampReq = ekstrakLampiranIds(b)
        const lampiranIds = lampReq.ids
        const pengaju = req.user.nik
        const rawNiks = Array.isArray(b.niks) ? b.niks : []

        // Validasi dasar — keterangan ditentukan HRD saat ACC final di HRIS.
        if (!jenisId) return error(res, 'Jenis izin wajib dipilih', 400)
        if (!tanggal) return error(res, 'Tanggal wajib diisi', 400)
        if (tanggal > tanggal2) {
            return error(res, 'Tanggal pertama tidak boleh lebih besar dari tanggal kedua', 400)
        }

        const [jrows] = await conn.query('SELECT ji_id FROM tjenisijin WHERE ji_id = ?', [jenisId])
        if (jrows.length === 0) return error(res, 'Jenis izin tidak dikenal', 400)

        // Kolektif memakai satu tanggal untuk seluruh batch (tanpa pembatasan mundur tanggal).
        if (tipe === 'kolektif') {
            tanggal2 = tanggal
        }

        // Lampiran bersifat opsional (bisa >1 foto); validasi kepemilikan & belum dipakai tiket lain.
        if (lampiranIds.length > 0) {
            const cekLamp = await validasiLampiranBaru(conn, lampiranIds, pengaju)
            if (!cekLamp.ok) return error(res, cekLamp.pesan, 400)
        }

        // Daftar NIK: mandiri = NIK login sendiri; kolektif = karyawan sepabrik & sejabatan.
        let niks = rawNiks.map((n) => String(n || '').trim()).filter(Boolean)
        if (tipe === 'mandiri') niks = [pengaju]
        if (niks.length === 0) return error(res, 'Minimal satu NIK harus diisi', 400)
        if (new Set(niks).size !== niks.length) {
            return error(res, 'Ada NIK yang dimasukkan dua kali dalam daftar', 400)
        }
        let depPengaju = ''
        if (tipe === 'kolektif') {
            const cekKol = await validasiKaryawanKolektif(conn, pengaju, niks)
            if (!cekKol.ok) return error(res, cekKol.pesan, cekKol.status)
            depPengaju = cekKol.departemen
        } else {
            const [k] = await conn.query(
                'SELECT kar_Nik, kar_dep_kode AS departemen FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [pengaju]
            )
            if (k.length === 0) return error(res, `NIK ${pengaju} tidak ada atau tidak aktif`, 400)
            depPengaju = String(k[0].departemen || '').trim()
        }

        // Duplikat NIK+tanggal: minta konfirmasi (Lanjut) jika belum dikonfirmasi.
        if (!b.konfirmasi_duplikat) {
            for (const nik of niks) {
                const dup = await cekDuplikatIjin(nik, tanggal, tanggal2, conn)
                if (dup) {
                    return res.status(409).json({
                        success: false,
                        message: pesanDuplikatIjin(nik, dup),
                        perlu_konfirmasi: true,
                    })
                }
            }
        }

        // Aturan jam mengikuti jenis (PAKAI_JAM2 / TANPA_JAM).
        const jam = TANPA_JAM.includes(jenisId) ? '00:00:00' : normJam(b.jam ?? '00:00:00')
        const jam2 = PAKAI_JAM2.includes(jenisId) ? normJam(b.jam2 ?? '00:00:00') : '00:00:00'
        if (!jamValid(jam)) return error(res, 'Format jam tidak valid (HH:MM:SS)', 400)
        if (PAKAI_JAM2.includes(jenisId) && !jamValid(jam2)) {
            return error(res, 'Format jam akhir tidak valid (HH:MM:SS)', 400)
        }

        // Validasi aturan jam wajib, batas maks 2 jam, dan batas waktu pengajuan (Buku Saku).
        const cekAturan = await cekAturanIzinDb(conn, {
            jenisId,
            tanggal,
            tanggal2,
            jam,
            jam2,
            departemen: depPengaju,
        })
        if (!cekAturan.ok) return error(res, cekAturan.pesan, 400)

        const kelompok = await rencanakanKelompokPengajuan(conn, pengaju, niks)
        const loginVerifikasiId =
            Number(req.user?.login_verifikasi_id) > 0 ? Number(req.user.login_verifikasi_id) : null

        const tiketList = await denganKunciTiket(conn, 'tiket_pengajuan_ijin', async () => {
            await conn.beginTransaction()
            const hasil = []
            for (const grp of kelompok) {
                const tiket = await nomorTiket(tanggal, 'TIK.', conn)
                await conn.query(
                    `INSERT INTO tpengajuan_ijin
                        (pj_tiket, pj_tipe, pj_pengaju_nik, pj_ji_id, pj_ij_tanggal, pj_ij_tanggal2,
                         pj_jam, pj_jam2, pj_alasan, pj_status, pj_approver_nik, pj_approver_level,
                         pj_login_verifikasi_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        tiket, tipe, pengaju, jenisId, tanggal, tanggal2, jam, jam2, alasan,
                        grp.status, grp.approverNik, grp.approverLevel, loginVerifikasiId,
                    ]
                )
                for (const nik of grp.niks) {
                    await conn.query(
                        'INSERT INTO tpengajuan_ijin_dtl (pj_tiket, pj_nik) VALUES (?, ?)',
                        [tiket, nik]
                    )
                }
                for (const auto of grp.autoAccList) {
                    await conn.query(
                        `INSERT INTO tpengajuan_approval
                            (pa_jenis, pa_tiket, pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by)
                         VALUES ('ijin', ?, ?, ?, 1, NULL, ?, ?)`,
                        [tiket, auto.nik, auto.tahap, auto.catatan, pengaju]
                    )
                }
                // Tautkan semua lampiran ke tiket ini lewat tabel link (0 duplikasi BLOB).
                for (const lid of lampiranIds) {
                    await conn.query(
                        'INSERT INTO tpengajuan_ijin_lampiran_link (pj_tiket, lamp_id) VALUES (?, ?)',
                        [tiket, lid]
                    )
                }
                hasil.push({
                    tiket,
                    tipe,
                    status: grp.status,
                    status_label: STATUS_LABEL[grp.status] || grp.status,
                    approver_nik: grp.approverNik,
                    penerima: ringkasPenerima(grp.penerima),
                    rantai_terputus: grp.terputus,
                    peringatan_atasan: grp.terputusAlasan,
                    jumlah_karyawan: grp.niks.length,
                    niks: grp.niks,
                    auto_acc_count: grp.autoAccList.length,
                    label_pesan: grp.labelPesan,
                })
            }
            await conn.commit()
            return hasil
        })

        const utama = tiketList[0]
        const pesanSukses =
            tiketList.length > 1
                ? `${tiketList.length} pengajuan izin berhasil dibuat sesuai jalur atasan masing-masing (${tiketList.map((x) => x.tiket).join(', ')})`
                : `Pengajuan izin ${utama.tiket} tercatat (${utama.label_pesan})`

        success(
            res,
            {
                ...utama,
                jumlah_tiket: tiketList.length,
                terpecah: tiketList.length > 1,
                tiket_list: tiketList,
                lampiran_ids: lampiranIds,
            },
            pesanSukses,
            201
        )
    } catch (err) {
        try { await conn.rollback() } catch { /* abaikan */ }
        next(err)
    } finally {
        conn.release()
    }
}

/* ─────────────────────────── LEMBUR ─────────────────────────── */

/**
 * POST /pengajuan/lembur
 * Body: { tipe: 'mandiri'|'kolektif', tanggal (kolektif), pabrik?, bagian?,
 *         jenis_kerja?, detail: [{nik, tanggal?, jam_mulai, jam_akhir, keterangan}] }
 * - kolektif: satu tanggal untuk banyak NIK (pola ufrmLembur).
 * - mandiri : satu NIK (login) untuk satu/tambah banyak tanggal (pola ufrmLembur2).
 */
export const buatPengajuanLembur = async (req, res, next) => {
    const conn = await pool.getConnection()
    try {
        const b = req.body || {}
        const tipe = b.tipe === 'kolektif' ? 'kolektif' : 'mandiri'
        const pengaju = req.user.nik
        const rawDetail = Array.isArray(b.detail) ? b.detail : []

        if (rawDetail.length === 0) return error(res, 'Minimal satu baris lembur harus diisi', 400)

        // Validasi format jam — pola validasiJamLembur HRIS (lembur V1 & V2).
        const jamError = validasiJamLembur(rawDetail)
        if (jamError) return error(res, jamError, 400)

        // Mode kolektif (ufrmLembur): wajib tanggal; pabrik terkunci mengikuti pabrik pengaju.
        let pabrikKolektif = String(b.pabrik || '').trim()
        if (tipe === 'kolektif') {
            if (!String(b.tanggal || '').trim()) return error(res, 'Tanggal wajib diisi', 400)
        }

        const detail = []
        const lihat = new Set()
        for (const r of rawDetail) {
            const nik = tipe === 'mandiri' ? pengaju : String(r?.nik || '').trim()
            const tanggal = String(r?.tanggal || b.tanggal || '').slice(0, 10)
            const jamMulai = normJam(r?.jam_mulai ?? '00:00:00')
            const jamAkhir = normJam(r?.jam_akhir ?? '00:00:00')
            const keterangan = String(r?.keterangan || '').slice(0, 200)
            if (!nik || !tanggal) continue
            if (!jamValid(jamMulai) || !jamValid(jamAkhir)) {
                return error(res, 'Format jam lembur tidak valid (HH:MM:SS)', 400)
            }
            if (!menitLemburValid(jamMulai) || !menitLemburValid(jamAkhir)) {
                return error(res, 'Menit jam lembur hanya boleh 00 atau 30', 400)
            }
            if (jamAkhir < jamMulai) {
                return error(res, `Jam akhir lebih awal dari jam mulai (${keterangan || nik})`, 400)
            }
            const kunci = `${nik}|${tanggal}`
            if (lihat.has(kunci)) {
                return error(res, `Karyawan ${nik} tanggal ${tanggal} dimasukkan dua kali`, 400)
            }
            lihat.add(kunci)
            detail.push({
                nik,
                tanggal,
                jam_mulai: jamMulai,
                jam_akhir: jamAkhir,
                keterangan,
                panggilan: parseInt(r?.panggilan ?? 0, 10) ? 1 : 0,
                hari_libur: parseInt(r?.hari_libur ?? 0, 10) ? 1 : 0,
            })
        }
        if (detail.length === 0) return error(res, 'Minimal satu baris lembur harus diisi', 400)

        let depPengaju = ''
        if (tipe === 'kolektif') {
            const cekKol = await validasiKaryawanKolektif(
                conn,
                pengaju,
                detail.map((d) => d.nik)
            )
            if (!cekKol.ok) return error(res, cekKol.pesan, cekKol.status)
            if (pabrikKolektif && pabrikKolektif !== cekKol.pabrik) {
                return error(
                    res,
                    'Pengajuan kolektif hanya boleh menggunakan pabrik yang sama dengan akun Anda',
                    403
                )
            }
            pabrikKolektif = cekKol.pabrik
            depPengaju = cekKol.departemen || ''
        } else {
            const [k] = await conn.query(
                'SELECT kar_Nik, kar_dep_kode FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [pengaju]
            )
            if (k.length === 0) return error(res, `NIK ${pengaju} tidak ada atau tidak aktif`, 400)
            depPengaju = String(k[0].kar_dep_kode || '')
        }

        const cekBatasLembur = await cekAturanLemburDb(conn, {
            tanggalList: detail.map((d) => d.tanggal),
            departemen: depPengaju,
        })
        if (!cekBatasLembur.ok) return error(res, cekBatasLembur.pesan, 400)

        // Validasi absensi: jam akhir SPL maksimal 30 menit setelah scan keluar
        // (tabsensi.scan2). Baris tanpa record absensi dilewati — sama seperti
        // lemburController (kolektif) dan lembur2Controller (mandiri) HRIS.
        if (!b.lewati_validasi) {
            const masalah = await validasiAbsensiLembur(conn, detail)
            if (masalah.length > 0) return error(res, masalah.join('; '), 422)
        }

        // Opsi A: tolak jika jam lembur bentrok pada NIK + tanggal yang sama.
        const bentrok = await cekBentrokLembur(conn, detail)
        if (bentrok) return error(res, bentrok.pesan, 409)

        // Tanggal jadul TIDAK memblokir lembur — persetujuan lewat alur
        // Atasan -> Manager -> HRD (keputusan: tanpa otorisasi).

        // Kelompokkan peserta per jalur persetujuan & auto-ACC.
        const kelompok = await rencanakanKelompokPengajuan(
            conn,
            pengaju,
            detail.map((d) => d.nik)
        )

        const loginVerifikasiId =
            Number(req.user?.login_verifikasi_id) > 0 ? Number(req.user.login_verifikasi_id) : null

        const tiketList = await denganKunciTiket(conn, 'tiket_pengajuan_lembur', async () => {
            await conn.beginTransaction()
            const hasil = []
            for (const grp of kelompok) {
                const nikSet = new Set(grp.niks)
                const subDetail = detail.filter((d) => nikSet.has(d.nik))
                const tiket = await nomorTiket(subDetail[0].tanggal, 'TIK.LMM.', conn)
                await conn.query(
                    `INSERT INTO tpengajuan_lembur
                        (pl_tiket, pl_tipe, pl_pengaju_nik, pl_tanggal, pl_pab_kode, pl_bagian, pl_jenis_kerja,
                         pl_status, pl_approver_nik, pl_approver_level, pl_login_verifikasi_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        tiket,
                        tipe,
                        pengaju,
                        tipe === 'kolektif' ? subDetail[0].tanggal : null,
                        (tipe === 'kolektif' ? pabrikKolektif : String(b.pabrik || '').trim()) || null,
                        String(b.bagian || '').trim() || null,
                        String(b.jenis_kerja || '').slice(0, 100) || null,
                        grp.status,
                        grp.approverNik,
                        grp.approverLevel,
                        loginVerifikasiId,
                    ]
                )
                for (const d of subDetail) {
                    await conn.query(
                        `INSERT INTO tpengajuan_lembur_dtl
                            (pl_tiket, pl_nik, pl_tanggal, pl_jammulai, pl_jamakhir, pl_keterangan, pl_panggilan, pl_hari_libur)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [tiket, d.nik, d.tanggal, d.jam_mulai, d.jam_akhir, d.keterangan, d.panggilan, d.hari_libur]
                    )
                }
                for (const auto of grp.autoAccList) {
                    await conn.query(
                        `INSERT INTO tpengajuan_approval
                            (pa_jenis, pa_tiket, pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by)
                         VALUES ('lembur', ?, ?, ?, 1, NULL, ?, ?)`,
                        [tiket, auto.nik, auto.tahap, auto.catatan, pengaju]
                    )
                }
                hasil.push({
                    tiket,
                    tipe,
                    status: grp.status,
                    status_label: STATUS_LABEL[grp.status] || grp.status,
                    approver_nik: grp.approverNik,
                    penerima: ringkasPenerima(grp.penerima),
                    rantai_terputus: grp.terputus,
                    peringatan_atasan: grp.terputusAlasan,
                    jumlah_karyawan: grp.niks.length,
                    jumlah_baris: subDetail.length,
                    niks: grp.niks,
                    auto_acc_count: grp.autoAccList.length,
                    label_pesan: grp.labelPesan,
                })
            }
            await conn.commit()
            return hasil
        })

        const utama = tiketList[0]
        const pesanSukses =
            tiketList.length > 1
                ? `${tiketList.length} pengajuan lembur berhasil dibuat sesuai jalur atasan masing-masing (${tiketList.map((x) => x.tiket).join(', ')})`
                : `Pengajuan lembur ${utama.tiket} tercatat (${utama.label_pesan})`

        success(
            res,
            {
                ...utama,
                jumlah_tiket: tiketList.length,
                terpecah: tiketList.length > 1,
                tiket_list: tiketList,
            },
            pesanSukses,
            201
        )
    } catch (err) {
        try { await conn.rollback() } catch { /* abaikan */ }
        next(err)
    } finally {
        conn.release()
    }
}

/* ───────────────────── CEK TANGGAL (PERINGATAN) ───────────────────── */

/**
 * GET /pengajuan/ijin/cek-otorisasi?tanggal=YYYY-MM-DD
 * Sekarang HANYA menghasilkan PERINGATAN (tidak memblokir — keputusan tanpa
 * otorisasi):
 *   - mode mandiri: hariKerja > 3 -> peringatan tanggal jadul
 *     (hitungan inklusif, Sabtu dihitung, Minggu + tharilibur tidak).
 *   - mode kolektif: selisih hari >= 3 -> `terlalu_lama: true`, dan ini MEMANG
 *     masih memblokir di create (aturan modul HRIS V2).
 */
export const cekOtorisasiIjin = async (req, res, next) => {
    try {
        const tanggal = String(req.query.tanggal || '').slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return error(res, 'Tanggal tidak valid', 400)

        let hariKerja = 0
        try {
            hariKerja = await hariKerjaIjin(pool, tanggal)
        } catch {
            return error(res, 'Tanggal tidak valid', 400)
        }
        const selisihHari = await selisihHariTanpaLibur(pool, tanggal)

        success(res, {
            tanggal,
            hari_kerja: hariKerja,
            perlu_otorisasi: hariKerja > 3,
            selisih_hari: selisihHari,
            terlalu_lama: selisihHari >= 3,
        })
    } catch (err) {
        next(err)
    }
}

/**
 * GET /pengajuan/lembur/cek-otorisasi?tanggal=YYYY-MM-DD
 * Peringatan tanggal jadul untuk mode kolektif (selisih hari > 2) — tidak
 * memblokir lagi (keputusan: tanpa otorisasi).
 */
export const cekOtorisasiLembur = async (req, res, next) => {
    try {
        const tanggal = String(req.query.tanggal || '').slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return error(res, 'Tanggal tidak valid', 400)
        const selisihHari = await selisihHariTanpaLibur(pool, tanggal)
        success(res, {
            tanggal,
            selisih_hari: selisihHari,
            perlu_otorisasi: selisihHari > 2,
        })
    } catch (err) {
        next(err)
    }
}

/* ─────────────────────── DAFTAR / DETAIL ─────────────────────── */

const STATUS_LABEL = {
    menunggu_atasan: 'Menunggu Atasan',
    menunggu_manager: 'Menunggu Manager',
    menunggu_hrd: 'Menunggu HRD',
    diterima: 'Diterima',
    ditolak: 'Ditolak',
    dibatalkan: 'Dibatalkan',
    sebagian: 'Diterima Sebagian',
}

/**
 * Hak lihat detail pengajuan: pengaju, NIK terdaftar, atasan pengaju/peserta, atau
 * manager pada rantai tiket. Dipakai juga oleh halaman edit/tracking.
 */
async function pastikanBolehLihatDetail(jenis, header, dtl, user) {
    const cfg = JENIS[jenis]
    const nik = String(user?.nik || '')
    const dtlNiks = dtl.map((d) => String(d[cfg.nik] ?? d.nik ?? '')).filter(Boolean)
    if (String(header[cfg.pengaju]) === nik) return true
    if (dtlNiks.includes(nik)) return true
    if (String(header[cfg.approverNik] || '') === nik) return true

    const [pernah] = await pool.query(
        'SELECT 1 FROM tpengajuan_approval WHERE pa_jenis = ? AND pa_tiket = ? AND pa_by = ? LIMIT 1',
        [cfg.key, header[cfg.tiket], nik]
    )
    if (pernah.length > 0) return true

    const info = await telusuriRantaiTiket(pool, header[cfg.pengaju], dtlNiks)
    if (info.rantai.some((n) => String(n.nik) === nik)) return true
    return false
}

/** GET /pengajuan/ijin — daftar pengajuan izin (filter status/tipe/search). */
export const daftarPengajuanIjin = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1)
        const perPage = Math.min(100, parseInt(req.query.per_page, 10) || 20)
        const { nik, semua } = req.query

        let where = ' WHERE 1=1'
        const params = []
        if (req.query.status) {
            where += ' AND h.pj_status = ?'
            params.push(req.query.status)
        }
        if (req.query.tipe) {
            where += ' AND h.pj_tipe = ?'
            params.push(req.query.tipe)
        }
        if (nik) {
            where += ' AND EXISTS (SELECT 1 FROM tpengajuan_ijin_dtl d WHERE d.pj_tiket = h.pj_tiket AND d.pj_nik = ?)'
            params.push(String(nik))
        }
        if (req.query.search) {
            where += ' AND (h.pj_tiket LIKE ? OR h.pj_alasan LIKE ? OR h.pj_pengaju_nik LIKE ?)'
            params.push(...Array(3).fill(`%${req.query.search}%`))
        }
        // Default: hanya milik sendiri (sebagai pengaju atau terdaftar).
        if (!semua && !nik) {
            where += ' AND (h.pj_pengaju_nik = ? OR EXISTS (SELECT 1 FROM tpengajuan_ijin_dtl d WHERE d.pj_tiket = h.pj_tiket AND d.pj_nik = ?))'
            params.push(req.user.nik, req.user.nik)
        }

        const [cnt] = await pool.query(`SELECT COUNT(*) AS c FROM tpengajuan_ijin h ${where}`, params)
        const [rows] = await pool.query(
            `SELECT h.*, k.kar_nama AS pengaju_nama,
                    ji.ji_keterangan AS jenis_nama,
                    (SELECT COUNT(*) FROM tpengajuan_ijin_dtl d WHERE d.pj_tiket = h.pj_tiket) AS jumlah_karyawan,
                    (SELECT lk.lamp_id FROM tpengajuan_ijin_lampiran_link lk
                     WHERE lk.pj_tiket = h.pj_tiket ORDER BY lk.lamp_id LIMIT 1) AS lampiran_id,
                    (SELECT l.lamp_nama FROM tpengajuan_ijin_lampiran_link lk
                     INNER JOIN tpengajuan_ijin_lampiran l ON l.lamp_id = lk.lamp_id
                     WHERE lk.pj_tiket = h.pj_tiket ORDER BY lk.lamp_id LIMIT 1) AS lampiran_nama,
                    (SELECT COUNT(*) FROM tpengajuan_ijin_lampiran_link lk
                     WHERE lk.pj_tiket = h.pj_tiket) AS jumlah_lampiran
             FROM tpengajuan_ijin h
             LEFT JOIN tkaryawan k ON k.kar_Nik = h.pj_pengaju_nik
             LEFT JOIN tjenisijin ji ON ji.ji_id = h.pj_ji_id
             ${where}
             ORDER BY h.pj_tanggal_buat DESC
             LIMIT ? OFFSET ?`,
            [...params, perPage, (page - 1) * perPage]
        )
        for (const r of rows) r.pj_status_label = STATUS_LABEL[r.pj_status] || r.pj_status
        paginated(res, rows, {
            page,
            per_page: perPage,
            total: cnt[0].c,
            last_page: Math.ceil(cnt[0].c / perPage),
        })
    } catch (err) {
        next(err)
    }
}

/** GET /pengajuan/ijin/detail?tiket= — header + daftar NIK. */
export const detailPengajuanIjin = async (req, res, next) => {
    try {
        const tiket = String(req.query.tiket || req.params.tiket || '')
        if (!tiket) return error(res, 'Nomor tiket wajib diisi', 400)
        const [h] = await pool.query(
            `SELECT h.*, k.kar_nama AS pengaju_nama, ji.ji_keterangan AS jenis_nama
             FROM tpengajuan_ijin h
             LEFT JOIN tkaryawan k ON k.kar_Nik = h.pj_pengaju_nik
             LEFT JOIN tjenisijin ji ON ji.ji_id = h.pj_ji_id
             WHERE h.pj_tiket = ?`,
            [tiket]
        )
        if (h.length === 0) return error(res, 'Pengajuan tidak ditemukan', 404)
        const [dtl] = await pool.query(
            `SELECT d.pj_nik AS nik, k.kar_nama AS nama, d.pj_ij_nomor AS ij_nomor
             FROM tpengajuan_ijin_dtl d
             LEFT JOIN tkaryawan k ON k.kar_Nik = d.pj_nik
             WHERE d.pj_tiket = ? ORDER BY k.kar_nama`,
            [tiket]
        )
        if (!(await pastikanBolehLihatDetail('ijin', h[0], dtl, req.user))) {
            return error(res, 'Anda tidak berhak melihat pengajuan ini', 403)
        }
        // Metadata lampiran BLOB (mendukung multi-foto via tpengajuan_ijin_lampiran_link).
        const [lamp] = await pool.query(
            `SELECT l.lamp_id AS id, l.lamp_nama AS nama, l.lamp_mime AS mime, l.lamp_ukuran AS ukuran
             FROM tpengajuan_ijin_lampiran_link lk
             INNER JOIN tpengajuan_ijin_lampiran l ON l.lamp_id = lk.lamp_id
             WHERE lk.pj_tiket = ?
             ORDER BY l.lamp_id`,
            [tiket]
        )
        const lampList = lamp.map((x) => ({ ...x, url: `/pengajuan/ijin/lampiran/${x.id}` }))
        const [ap] = await pool.query(
            `SELECT pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by, pa_pada
             FROM tpengajuan_approval WHERE pa_jenis = 'ijin' AND pa_tiket = ? AND pa_tahap <> 'batal'
             ORDER BY pa_tahap, pa_nik`,
            [tiket]
        )
        const adaApprovalManual = ap.some((a) => !isCatatanAutoAcc(a.pa_catatan))
        h[0].pj_status_label = STATUS_LABEL[h[0].pj_status] || h[0].pj_status
        h[0].lampiran = lampList[0] || null
        h[0].lampiran_url = lampList[0]?.url || null
        h[0].lampiran_list = lampList
        h[0].approval = ap
        h[0].bisa_edit =
            ['menunggu_atasan', 'menunggu_manager'].includes(String(h[0].pj_status)) &&
            String(h[0].pj_pengaju_nik) === String(req.user.nik) &&
            !adaApprovalManual
        success(res, { ...h[0], daftar_karyawan: dtl })
    } catch (err) {
        next(err)
    }
}

/**
 * GET /pengajuan/ijin/lampiran/:id — streaming isi lampiran (BLOB).
 * Boleh: pengunggah, atasan, manager, atau pihak yang terlibat pada
 * pengajuan terkait (pengaju / NIK pada daftar pengajuan).
 */
export const ambilLampiranIjin = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10)
        if (!id) return error(res, 'Id lampiran tidak valid', 400)

        const [rows] = await pool.query(
            `SELECT lamp_id, lamp_upload_nik, lamp_nama, lamp_mime, lamp_ukuran, lamp_data
             FROM tpengajuan_ijin_lampiran WHERE lamp_id = ?`,
            [id]
        )
        if (rows.length === 0) return error(res, 'Lampiran tidak ditemukan', 404)
        const l = rows[0]

        const roles = Array.isArray(req.user.roles) ? req.user.roles : []
        let boleh = l.lamp_upload_nik === req.user.nik || roles.includes('atasan') || roles.includes('manager')

        if (!boleh) {
            const [hubs] = await pool.query(
                `SELECT h.pj_tiket, h.pj_pengaju_nik, h.pj_approver_nik
                 FROM tpengajuan_ijin_lampiran_link lk
                 INNER JOIN tpengajuan_ijin h ON h.pj_tiket = lk.pj_tiket
                 WHERE lk.lamp_id = ?`,
                [id]
            )
            const nik = String(req.user.nik)
            for (const hub of hubs) {
                if (
                    String(hub.pj_pengaju_nik) === nik ||
                    String(hub.pj_approver_nik || '') === nik
                ) {
                    boleh = true
                    break
                }
                const [[dtlRows], [apHit]] = await Promise.all([
                    pool.query('SELECT pj_nik FROM tpengajuan_ijin_dtl WHERE pj_tiket = ?', [hub.pj_tiket]),
                    pool.query("SELECT 1 FROM tpengajuan_approval WHERE pa_jenis = 'ijin' AND pa_tiket = ? AND pa_by = ? LIMIT 1", [hub.pj_tiket, nik]),
                ])
                const dtlNiks = dtlRows.map((d) => String(d.pj_nik))
                if (dtlNiks.includes(nik) || apHit.length > 0) {
                    boleh = true
                    break
                }
                const info = await telusuriRantaiTiket(pool, hub.pj_pengaju_nik, dtlNiks)
                if (info.rantai.some((n) => String(n.nik) === nik)) {
                    boleh = true
                    break
                }
            }
        }
        if (!boleh) return error(res, 'Anda tidak berhak melihat lampiran ini', 403)

        const nama = String(l.lamp_nama || 'lampiran').replace(/["\\]/g, '')
        res.setHeader('Content-Type', l.lamp_mime || 'application/octet-stream')
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(nama)}"`)
        res.setHeader('Content-Length', String(l.lamp_data.length))
        return res.end(l.lamp_data)
    } catch (err) {
        next(err)
    }
}

/** GET /pengajuan/lembur — daftar pengajuan lembur. */
export const daftarPengajuanLembur = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1)
        const perPage = Math.min(100, parseInt(req.query.per_page, 10) || 20)
        const { nik, semua } = req.query

        let where = ' WHERE 1=1'
        const params = []
        if (req.query.status) {
            where += ' AND h.pl_status = ?'
            params.push(req.query.status)
        }
        if (req.query.tipe) {
            where += ' AND h.pl_tipe = ?'
            params.push(req.query.tipe)
        }
        if (nik) {
            where += ' AND EXISTS (SELECT 1 FROM tpengajuan_lembur_dtl d WHERE d.pl_tiket = h.pl_tiket AND d.pl_nik = ?)'
            params.push(String(nik))
        }
        if (req.query.search) {
            where += ' AND (h.pl_tiket LIKE ? OR h.pl_jenis_kerja LIKE ? OR h.pl_pengaju_nik LIKE ?)'
            params.push(...Array(3).fill(`%${req.query.search}%`))
        }
        if (!semua && !nik) {
            where += ' AND (h.pl_pengaju_nik = ? OR EXISTS (SELECT 1 FROM tpengajuan_lembur_dtl d WHERE d.pl_tiket = h.pl_tiket AND d.pl_nik = ?))'
            params.push(req.user.nik, req.user.nik)
        }

        const [cnt] = await pool.query(`SELECT COUNT(*) AS c FROM tpengajuan_lembur h ${where}`, params)
        const [rows] = await pool.query(
            `SELECT h.*, k.kar_nama AS pengaju_nama,
                    (SELECT COUNT(*) FROM tpengajuan_lembur_dtl d WHERE d.pl_tiket = h.pl_tiket) AS jumlah_baris
             FROM tpengajuan_lembur h
             LEFT JOIN tkaryawan k ON k.kar_Nik = h.pl_pengaju_nik
             ${where}
             ORDER BY h.pl_tanggal_buat DESC
             LIMIT ? OFFSET ?`,
            [...params, perPage, (page - 1) * perPage]
        )
        for (const r of rows) r.pl_status_label = STATUS_LABEL[r.pl_status] || r.pl_status
        paginated(res, rows, {
            page,
            per_page: perPage,
            total: cnt[0].c,
            last_page: Math.ceil(cnt[0].c / perPage),
        })
    } catch (err) {
        next(err)
    }
}

/** GET /pengajuan/lembur/detail?tiket= */
export const detailPengajuanLembur = async (req, res, next) => {
    try {
        const tiket = String(req.query.tiket || req.params.tiket || '')
        if (!tiket) return error(res, 'Nomor tiket wajib diisi', 400)
        const [h] = await pool.query(
            `SELECT h.*, k.kar_nama AS pengaju_nama
             FROM tpengajuan_lembur h
             LEFT JOIN tkaryawan k ON k.kar_Nik = h.pl_pengaju_nik
             WHERE h.pl_tiket = ?`,
            [tiket]
        )
        if (h.length === 0) return error(res, 'Pengajuan tidak ditemukan', 404)
        const [dtl] = await pool.query(
            `SELECT d.*, k.kar_nama AS nama
             FROM tpengajuan_lembur_dtl d
             LEFT JOIN tkaryawan k ON k.kar_Nik = d.pl_nik
             WHERE d.pl_tiket = ? ORDER BY d.pl_tanggal, k.kar_nama`,
            [tiket]
        )
        if (!(await pastikanBolehLihatDetail('lembur', h[0], dtl, req.user))) {
            return error(res, 'Anda tidak berhak melihat pengajuan ini', 403)
        }
        const [ap] = await pool.query(
            `SELECT pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by, pa_pada
             FROM tpengajuan_approval WHERE pa_jenis = 'lembur' AND pa_tiket = ? AND pa_tahap <> 'batal'
             ORDER BY pa_tahap, pa_nik`,
            [tiket]
        )
        const adaApprovalManual = ap.some((a) => !isCatatanAutoAcc(a.pa_catatan))
        h[0].pl_status_label = STATUS_LABEL[h[0].pl_status] || h[0].pl_status
        h[0].approval = ap
        h[0].bisa_edit =
            ['menunggu_atasan', 'menunggu_manager'].includes(String(h[0].pl_status)) &&
            String(h[0].pl_pengaju_nik) === String(req.user.nik) &&
            !adaApprovalManual
        success(res, { ...h[0], daftar_karyawan: dtl })
    } catch (err) {
        next(err)
    }
}

/* ───────────────────── EDIT (hanya sebelum Atasan) ───────────────────── */

/**
 * Aturan edit (divalidasi backend, bukan hanya UI):
 *   - hanya pengaju tiket yang boleh mengubah;
 *   - status header WAJIB `menunggu_atasan`;
 *   - belum ada satu pun baris `tpengajuan_approval` untuk tiket ini.
 *
 * Mengubah daftar NIK / detail dilakukan dengan DELETE + INSERT di dalam
 * transaksi yang sama, sehingga pengajuan kolektif tetap konsisten. Karena
 * syarat di atas, tidak ada riwayat approval yang bisa terhapus.
 */

/** PUT /pengajuan/ijin/:tiket */
export const editPengajuanIjin = async (req, res, next) => {
    const conn = await pool.getConnection()
    try {
        const tiket = String(req.params.tiket || '').trim()
        const b = req.body || {}
        const pengaju = req.user.nik
        if (!tiket) return error(res, 'Nomor tiket wajib diisi', 400)

        await conn.beginTransaction()
        const [hrows] = await conn.query(
            'SELECT * FROM tpengajuan_ijin WHERE pj_tiket = ? LIMIT 1 FOR UPDATE',
            [tiket]
        )
        if (hrows.length === 0) {
            await conn.rollback()
            return error(res, 'Pengajuan tidak ditemukan', 404)
        }
        const h = hrows[0]
        if (String(h.pj_pengaju_nik) !== String(pengaju)) {
            await conn.rollback()
            return error(res, 'Hanya pengaju yang boleh mengubah pengajuan ini', 403)
        }
        if (!['menunggu_atasan', 'menunggu_manager'].includes(String(h.pj_status))) {
            await conn.rollback()
            return error(
                res,
                `Pengajuan berstatus '${h.pj_status}' — edit hanya boleh sebelum ada persetujuan`,
                409
            )
        }
        const [ap] = await conn.query(
            `SELECT COUNT(*) AS c FROM tpengajuan_approval
             WHERE pa_jenis = 'ijin' AND pa_tiket = ?
               AND (pa_catatan IS NULL OR pa_catatan NOT LIKE ?)`,
            [tiket, `${AUTO_ACC_PREFIX}%`]
        )
        if (Number(ap[0].c) > 0) {
            await conn.rollback()
            return error(res, 'Pengajuan sudah diproses Atasan; edit tidak diizinkan', 409)
        }
        if (h.pj_hrd_ubah_pada) {
            await conn.rollback()
            return error(res, 'Pengajuan sudah diperbarui HRD; edit tidak diizinkan', 409)
        }

        const tipe = h.pj_tipe === 'kolektif' ? 'kolektif' : 'mandiri'
        const jenisId = b.jenis_id !== undefined ? parseInt(b.jenis_id, 10) : Number(h.pj_ji_id)
        const tanggal = String(b.tanggal ?? h.pj_ij_tanggal ?? '').slice(0, 10)
        let tanggal2 = String(b.tanggal2 ?? h.pj_ij_tanggal2 ?? tanggal ?? '').slice(0, 10)
        const alasan =
            b.alasan !== undefined ? String(b.alasan || '').slice(0, 100) : String(h.pj_alasan || '')
        const lampReq = ekstrakLampiranIds(b)

        if (!jenisId) {
            await conn.rollback()
            return error(res, 'Jenis izin wajib dipilih', 400)
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
            await conn.rollback()
            return error(res, 'Tanggal wajib diisi dengan benar', 400)
        }
        if (tanggal2 && tanggal > tanggal2) {
            await conn.rollback()
            return error(res, 'Tanggal pertama tidak boleh lebih besar dari tanggal kedua', 400)
        }

        const [jrows] = await conn.query('SELECT ji_id FROM tjenisijin WHERE ji_id = ?', [jenisId])
        if (jrows.length === 0) {
            await conn.rollback()
            return error(res, 'Jenis izin tidak dikenal', 400)
        }

        if (tipe === 'kolektif') {
            tanggal2 = tanggal
        }

        // Lampiran opsional (multi-foto): sinkronkan tautan bila field dikirim.
        if (lampReq.provided) {
            const cekLamp = await validasiLampiranBaru(conn, lampReq.ids, pengaju, tiket)
            if (!cekLamp.ok) {
                await conn.rollback()
                return error(res, cekLamp.pesan, 400)
            }
            const [lamaLinks] = await conn.query(
                'SELECT lamp_id FROM tpengajuan_ijin_lampiran_link WHERE pj_tiket = ?',
                [tiket]
            )
            const lamaIds = lamaLinks.map((x) => Number(x.lamp_id))
            await conn.query('DELETE FROM tpengajuan_ijin_lampiran_link WHERE pj_tiket = ?', [tiket])
            for (const lid of lampReq.ids) {
                await conn.query(
                    'INSERT INTO tpengajuan_ijin_lampiran_link (pj_tiket, lamp_id) VALUES (?, ?)',
                    [tiket, lid]
                )
            }
            // Bersihkan BLOB yang dilepas dan tidak lagi dirujuk tiket mana pun.
            const dilepas = lamaIds.filter((id) => !lampReq.ids.includes(id))
            for (const lid of dilepas) {
                await conn.query(
                    `DELETE FROM tpengajuan_ijin_lampiran
                     WHERE lamp_id = ?
                       AND NOT EXISTS (SELECT 1 FROM tpengajuan_ijin_lampiran_link WHERE lamp_id = ?)`,
                    [lid, lid]
                )
            }
        }

        let niks = Array.isArray(b.niks)
            ? b.niks.map((n) => String(n || '').trim()).filter(Boolean)
            : []
        if (tipe === 'mandiri') {
            niks = [pengaju]
        } else if (niks.length === 0) {
            const [d] = await conn.query(
                'SELECT pj_nik FROM tpengajuan_ijin_dtl WHERE pj_tiket = ? ORDER BY pj_nik',
                [tiket]
            )
            niks = d.map((x) => String(x.pj_nik))
        }
        if (niks.length === 0) {
            await conn.rollback()
            return error(res, 'Minimal satu NIK harus diisi', 400)
        }
        if (new Set(niks).size !== niks.length) {
            await conn.rollback()
            return error(res, 'Ada NIK yang dimasukkan dua kali dalam daftar', 400)
        }
        let depPengaju = ''
        if (tipe === 'kolektif') {
            const cekKol = await validasiKaryawanKolektif(conn, pengaju, niks)
            if (!cekKol.ok) {
                await conn.rollback()
                return error(res, cekKol.pesan, cekKol.status)
            }
            depPengaju = cekKol.departemen
        } else {
            const [k] = await conn.query(
                'SELECT kar_Nik, kar_dep_kode AS departemen FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [pengaju]
            )
            if (k.length === 0) {
                await conn.rollback()
                return error(res, `NIK ${pengaju} tidak ada atau tidak aktif`, 400)
            }
            depPengaju = String(k[0].departemen || '').trim()
        }

        if (!b.konfirmasi_duplikat) {
            for (const nik of niks) {
                const dup = await cekDuplikatIjin(nik, tanggal, tanggal2, conn, tiket)
                if (dup) {
                    await conn.rollback()
                    return res.status(409).json({
                        success: false,
                        message: pesanDuplikatIjin(nik, dup),
                        perlu_konfirmasi: true,
                    })
                }
            }
        }

        const jam = TANPA_JAM.includes(jenisId)
            ? '00:00:00'
            : normJam(b.jam ?? h.pj_jam ?? '00:00:00')
        const jam2 = PAKAI_JAM2.includes(jenisId)
            ? normJam(b.jam2 ?? h.pj_jam2 ?? '00:00:00')
            : '00:00:00'
        if (!jamValid(jam)) {
            await conn.rollback()
            return error(res, 'Format jam tidak valid (HH:MM:SS)', 400)
        }
        if (PAKAI_JAM2.includes(jenisId) && !jamValid(jam2)) {
            await conn.rollback()
            return error(res, 'Format jam akhir tidak valid (HH:MM:SS)', 400)
        }

        const cekAturan = await cekAturanIzinDb(conn, {
            jenisId,
            tanggal,
            tanggal2,
            jam,
            jam2,
            departemen: depPengaju,
        })
        if (!cekAturan.ok) {
            await conn.rollback()
            return error(res, cekAturan.pesan, 400)
        }

        const kelompok = await rencanakanKelompokPengajuan(conn, pengaju, niks)
        if (kelompok.length > 1) {
            await conn.rollback()
            return error(
                res,
                'Peserta yang diubah memiliki jalur atasan berbeda. Pertahankan peserta dengan jalur sama, lalu buat pengajuan terpisah untuk peserta jalur lain.',
                400
            )
        }
        const grp = kelompok[0]

        await conn.query(
            `UPDATE tpengajuan_ijin
             SET pj_ji_id = ?, pj_ij_tanggal = ?, pj_ij_tanggal2 = ?,
                 pj_jam = ?, pj_jam2 = ?, pj_alasan = ?,
                 pj_status = ?, pj_approver_nik = ?, pj_approver_level = ?,
                 pj_diedit_pada = NOW()
             WHERE pj_tiket = ?`,
            [jenisId, tanggal, tanggal2, jam, jam2, alasan, grp.status, grp.approverNik, grp.approverLevel, tiket]
        )
        await conn.query('DELETE FROM tpengajuan_ijin_dtl WHERE pj_tiket = ?', [tiket])
        for (const nik of niks) {
            await conn.query(
                'INSERT INTO tpengajuan_ijin_dtl (pj_tiket, pj_nik) VALUES (?, ?)',
                [tiket, nik]
            )
        }
        await conn.query(
            `DELETE FROM tpengajuan_approval
             WHERE pa_jenis = 'ijin' AND pa_tiket = ? AND pa_catatan LIKE ?`,
            [tiket, `${AUTO_ACC_PREFIX}%`]
        )
        for (const auto of grp.autoAccList) {
            await conn.query(
                `INSERT INTO tpengajuan_approval
                    (pa_jenis, pa_tiket, pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by)
                 VALUES ('ijin', ?, ?, ?, 1, NULL, ?, ?)`,
                [tiket, auto.nik, auto.tahap, auto.catatan, pengaju]
            )
        }
        await conn.commit()

        success(
            res,
            { tiket, tipe, status: grp.status, jumlah_karyawan: niks.length, niks },
            `Pengajuan izin ${tiket} diperbarui (${grp.labelPesan})`
        )
    } catch (err) {
        try { await conn.rollback() } catch { /* abaikan */ }
        next(err)
    } finally {
        conn.release()
    }
}

/** PUT /pengajuan/lembur/:tiket */
export const editPengajuanLembur = async (req, res, next) => {
    const conn = await pool.getConnection()
    try {
        const tiket = String(req.params.tiket || '').trim()
        const b = req.body || {}
        const pengaju = req.user.nik
        if (!tiket) return error(res, 'Nomor tiket wajib diisi', 400)

        await conn.beginTransaction()
        const [hrows] = await conn.query(
            'SELECT * FROM tpengajuan_lembur WHERE pl_tiket = ? LIMIT 1 FOR UPDATE',
            [tiket]
        )
        if (hrows.length === 0) {
            await conn.rollback()
            return error(res, 'Pengajuan tidak ditemukan', 404)
        }
        const h = hrows[0]
        if (String(h.pl_pengaju_nik) !== String(pengaju)) {
            await conn.rollback()
            return error(res, 'Hanya pengaju yang boleh mengubah pengajuan ini', 403)
        }
        if (!['menunggu_atasan', 'menunggu_manager'].includes(String(h.pl_status))) {
            await conn.rollback()
            return error(
                res,
                `Pengajuan berstatus '${h.pl_status}' — edit hanya boleh sebelum ada persetujuan`,
                409
            )
        }
        const [ap] = await conn.query(
            `SELECT COUNT(*) AS c FROM tpengajuan_approval
             WHERE pa_jenis = 'lembur' AND pa_tiket = ?
               AND (pa_catatan IS NULL OR pa_catatan NOT LIKE ?)`,
            [tiket, `${AUTO_ACC_PREFIX}%`]
        )
        if (Number(ap[0].c) > 0) {
            await conn.rollback()
            return error(res, 'Pengajuan sudah diproses Atasan; edit tidak diizinkan', 409)
        }
        if (h.pl_hrd_ubah_pada) {
            await conn.rollback()
            return error(res, 'Pengajuan sudah diperbarui HRD; edit tidak diizinkan', 409)
        }

        const tipe = h.pl_tipe === 'kolektif' ? 'kolektif' : 'mandiri'
        const rawDetail = Array.isArray(b.detail) ? b.detail : []
        if (rawDetail.length === 0) {
            await conn.rollback()
            return error(res, 'Minimal satu baris lembur harus diisi', 400)
        }
        const jamError = validasiJamLembur(rawDetail)
        if (jamError) {
            await conn.rollback()
            return error(res, jamError, 400)
        }

        let tanggalKolektif = ''
        let pabrik = ''
        if (tipe === 'kolektif') {
            tanggalKolektif = String(b.tanggal ?? h.pl_tanggal ?? '').slice(0, 10)
            pabrik = String(b.pabrik ?? h.pl_pab_kode ?? '').trim()
            if (!tanggalKolektif) {
                await conn.rollback()
                return error(res, 'Tanggal wajib diisi', 400)
            }
        }

        const detail = []
        const lihat = new Set()
        for (const r of rawDetail) {
            const nik = tipe === 'mandiri' ? pengaju : String(r?.nik || '').trim()
            const tanggal =
                tipe === 'kolektif'
                    ? tanggalKolektif
                    : String(r?.tanggal || '').slice(0, 10)
            const jamMulai = normJam(r?.jam_mulai ?? '00:00:00')
            const jamAkhir = normJam(r?.jam_akhir ?? '00:00:00')
            const keterangan = String(r?.keterangan || '').slice(0, 200)
            if (!nik || !tanggal) {
                await conn.rollback()
                return error(res, 'NIK dan tanggal setiap baris wajib diisi', 400)
            }
            if (!jamValid(jamMulai) || !jamValid(jamAkhir)) {
                await conn.rollback()
                return error(res, 'Format jam lembur tidak valid (HH:MM:SS)', 400)
            }
            if (!menitLemburValid(jamMulai) || !menitLemburValid(jamAkhir)) {
                await conn.rollback()
                return error(res, 'Menit jam lembur hanya boleh 00 atau 30', 400)
            }
            if (jamAkhir < jamMulai) {
                await conn.rollback()
                return error(
                    res,
                    `Jam akhir lebih awal dari jam mulai (${keterangan || nik})`,
                    400
                )
            }
            const kunci = `${nik}|${tanggal}`
            if (lihat.has(kunci)) {
                await conn.rollback()
                return error(res, `Karyawan ${nik} tanggal ${tanggal} dimasukkan dua kali`, 400)
            }
            lihat.add(kunci)
            detail.push({
                nik,
                tanggal,
                jam_mulai: jamMulai,
                jam_akhir: jamAkhir,
                keterangan,
                panggilan: parseInt(r?.panggilan ?? 0, 10) ? 1 : 0,
                hari_libur: parseInt(r?.hari_libur ?? 0, 10) ? 1 : 0,
            })
        }

        let depPengajuEdit = ''
        if (tipe === 'kolektif') {
            const cekKol = await validasiKaryawanKolektif(
                conn,
                pengaju,
                detail.map((d) => d.nik)
            )
            if (!cekKol.ok) {
                await conn.rollback()
                return error(res, cekKol.pesan, cekKol.status)
            }
            if (pabrik && pabrik !== cekKol.pabrik) {
                await conn.rollback()
                return error(
                    res,
                    'Pengajuan kolektif hanya boleh menggunakan pabrik yang sama dengan akun Anda',
                    403
                )
            }
            pabrik = cekKol.pabrik
            depPengajuEdit = cekKol.departemen || ''
        } else {
            const [k] = await conn.query(
                'SELECT kar_Nik, kar_dep_kode FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [pengaju]
            )
            if (k.length === 0) {
                await conn.rollback()
                return error(res, `NIK ${pengaju} tidak ada atau tidak aktif`, 400)
            }
            depPengajuEdit = String(k[0].kar_dep_kode || '')
        }

        const cekBatasLemburEdit = await cekAturanLemburDb(conn, {
            tanggalList: detail.map((d) => d.tanggal),
            departemen: depPengajuEdit,
        })
        if (!cekBatasLemburEdit.ok) {
            await conn.rollback()
            return error(res, cekBatasLemburEdit.pesan, 400)
        }

        if (!b.lewati_validasi) {
            const masalah = await validasiAbsensiLembur(conn, detail)
            if (masalah.length > 0) {
                await conn.rollback()
                return error(res, masalah.join('; '), 422)
            }
        }

        const bentrok = await cekBentrokLembur(conn, detail, { kecualiTiket: tiket })
        if (bentrok) {
            await conn.rollback()
            return error(res, bentrok.pesan, 409)
        }

        const pabrikHeader =
            tipe === 'kolektif'
                ? pabrik
                : String(b.pabrik ?? h.pl_pab_kode ?? '').trim() || null
        const bagian =
            b.bagian !== undefined ? String(b.bagian || '').trim() : String(h.pl_bagian || '')
        const jenisKerja =
            b.jenis_kerja !== undefined
                ? String(b.jenis_kerja || '').slice(0, 100)
                : String(h.pl_jenis_kerja || '')

        const kelompok = await rencanakanKelompokPengajuan(
            conn,
            pengaju,
            detail.map((d) => d.nik)
        )
        if (kelompok.length > 1) {
            await conn.rollback()
            return error(
                res,
                'Peserta yang diubah memiliki jalur atasan berbeda. Pertahankan peserta dengan jalur sama, lalu buat pengajuan terpisah untuk peserta jalur lain.',
                400
            )
        }
        const grp = kelompok[0]

        await conn.query(
            `UPDATE tpengajuan_lembur
             SET pl_tanggal = ?, pl_pab_kode = ?, pl_bagian = ?, pl_jenis_kerja = ?,
                 pl_status = ?, pl_approver_nik = ?, pl_approver_level = ?,
                 pl_diedit_pada = NOW()
             WHERE pl_tiket = ?`,
            [
                tipe === 'kolektif' ? tanggalKolektif : null,
                pabrikHeader,
                bagian,
                jenisKerja,
                grp.status,
                grp.approverNik,
                grp.approverLevel,
                tiket,
            ]
        )
        await conn.query('DELETE FROM tpengajuan_lembur_dtl WHERE pl_tiket = ?', [tiket])
        for (const d of detail) {
            await conn.query(
                `INSERT INTO tpengajuan_lembur_dtl
                    (pl_tiket, pl_nik, pl_tanggal, pl_jammulai, pl_jamakhir, pl_keterangan, pl_panggilan, pl_hari_libur)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [tiket, d.nik, d.tanggal, d.jam_mulai, d.jam_akhir, d.keterangan, d.panggilan, d.hari_libur]
            )
        }
        await conn.query(
            `DELETE FROM tpengajuan_approval
             WHERE pa_jenis = 'lembur' AND pa_tiket = ? AND pa_catatan LIKE ?`,
            [tiket, `${AUTO_ACC_PREFIX}%`]
        )
        for (const auto of grp.autoAccList) {
            await conn.query(
                `INSERT INTO tpengajuan_approval
                    (pa_jenis, pa_tiket, pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by)
                 VALUES ('lembur', ?, ?, ?, 1, NULL, ?, ?)`,
                [tiket, auto.nik, auto.tahap, auto.catatan, pengaju]
            )
        }
        await conn.commit()

        success(
            res,
            { tiket, tipe, status: grp.status, jumlah_baris: detail.length },
            `Pengajuan lembur ${tiket} diperbarui (${grp.labelPesan})`
        )
    } catch (err) {
        try { await conn.rollback() } catch { /* abaikan */ }
        next(err)
    } finally {
        conn.release()
    }
}

/**
 * DELETE /pengajuan/:jenis/:tiket
 * Membatalkan pengajuan (soft-cancel -> status 'dibatalkan') sebelum ada keputusan manual.
 */
function buatHandlerBatalkan(jenis) {
    const cfg = JENIS[jenis]
    return async (req, res, next) => {
        const tiket = String(req.params.tiket || '').trim()
        const pengaju = String(req.user.nik)
        const alasanBatal = String(req.body?.alasan || '').trim().slice(0, 150)
        if (!tiket) return error(res, 'Nomor tiket tidak valid', 400)
        if (!alasanBatal) return error(res, 'Alasan pembatalan wajib diisi', 400)

        const conn = await pool.getConnection()
        try {
            await conn.beginTransaction()
            const [rows] = await conn.query(
                `SELECT ${cfg.tiket} AS tiket, ${cfg.pengaju} AS pengaju, ${cfg.status} AS status,
                        ${cfg.hrdUbahPada} AS hrd_ubah_pada
                 FROM ${cfg.header} WHERE ${cfg.tiket} = ? FOR UPDATE`,
                [tiket]
            )
            if (rows.length === 0) {
                await conn.rollback()
                return error(res, `Pengajuan ${cfg.label.toLowerCase()} tidak ditemukan`, 404)
            }
            const row = rows[0]
            if (String(row.pengaju) !== pengaju) {
                await conn.rollback()
                return error(res, 'Hanya pengaju asli yang dapat membatalkan pengajuan ini', 403)
            }
            if (!['menunggu_atasan', 'menunggu_manager'].includes(row.status)) {
                await conn.rollback()
                return error(res, 'Pengajuan tidak dapat dibatalkan karena sudah diproses', 409)
            }
            const [sudah] = await conn.query(
                `SELECT 1 FROM tpengajuan_approval
                 WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap <> 'batal'
                   AND (pa_catatan IS NULL OR pa_catatan NOT LIKE ?)
                 LIMIT 1`,
                [cfg.key, tiket, `${AUTO_ACC_PREFIX}%`]
            )
            if (sudah.length > 0) {
                await conn.rollback()
                return error(res, 'Pengajuan sudah diproses atasan sehingga tidak dapat dibatalkan', 409)
            }
            if (row.hrd_ubah_pada) {
                await conn.rollback()
                return error(res, 'Pengajuan sudah diperbarui HRD sehingga tidak dapat dibatalkan', 409)
            }

            await conn.query(
                `UPDATE ${cfg.header}
                 SET ${cfg.status} = 'dibatalkan',
                     ${cfg.approverNik} = NULL,
                     ${cfg.approverLevel} = NULL
                 WHERE ${cfg.tiket} = ?`,
                [tiket]
            )
            // Simpan alasan & waktu pembatalan di tpengajuan_approval (pa_tahap='batal', pa_status=3) tanpa ubah skema DB.
            await conn.query(
                `INSERT INTO tpengajuan_approval
                    (pa_jenis, pa_tiket, pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by)
                 SELECT DISTINCT ?, ?, ${cfg.nik}, 'batal', 3, NULL, ?, ?
                 FROM ${cfg.dtl}
                 WHERE ${cfg.tiket} = ?
                 ON DUPLICATE KEY UPDATE pa_catatan = VALUES(pa_catatan), pa_pada = CURRENT_TIMESTAMP`,
                [cfg.key, tiket, alasanBatal, pengaju, tiket]
            )
            // Lepas lampiran izin & hapus BLOB fisik bila tidak lagi dirujuk tiket pecahan lain.
            if (jenis === 'ijin') {
                const [links] = await conn.query(
                    'SELECT lamp_id FROM tpengajuan_ijin_lampiran_link WHERE pj_tiket = ?',
                    [tiket]
                )
                if (links.length > 0) {
                    await conn.query(
                        'DELETE FROM tpengajuan_ijin_lampiran_link WHERE pj_tiket = ?',
                        [tiket]
                    )
                    for (const rowLamp of links) {
                        await conn.query(
                            `DELETE FROM tpengajuan_ijin_lampiran
                             WHERE lamp_id = ?
                               AND NOT EXISTS (SELECT 1 FROM tpengajuan_ijin_lampiran_link WHERE lamp_id = ?)`,
                            [rowLamp.lamp_id, rowLamp.lamp_id]
                        )
                    }
                }
            }
            await conn.commit()

            success(
                res,
                { tiket, status: 'dibatalkan' },
                `Pengajuan ${cfg.label.toLowerCase()} ${tiket} telah dibatalkan`
            )
        } catch (err) {
            try { await conn.rollback() } catch { /* abaikan */ }
            next(err)
        } finally {
            conn.release()
        }
    }
}

export const batalkanPengajuanIjin = buatHandlerBatalkan('ijin')
export const batalkanPengajuanLembur = buatHandlerBatalkan('lembur')
