import pool from '../config/database.js'
import { success, error, paginated } from '../helpers/response.js'
import { hariKerjaIjin, selisihHariTanpaLibur } from '../helpers/hariKerjaIjin.js'
import { JENIS } from '../helpers/approvalConfig.js'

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
 *   - Duplikat NIK+tanggal: mode mandiri minta konfirmasi; mode kolektif
 *     SATU duplikat membatalkan seluruh batch (ijin2Controller.saveIjin2).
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

/** Cek duplikat NIK+tanggal pada tijin (pola cekDuplikat HRIS). */
async function sudahAdaIjin(nik, tanggal, conn = pool) {
    const [rows] = await conn.query(
        'SELECT 1 FROM tijin WHERE ij_tanggal = ? AND ij_nik = ? LIMIT 1',
        [tanggal, nik]
    )
    return rows.length > 0
}

/**
 * Tentukan tahap approval awal saat pengajuan dibuat:
 * - Mandiri + Manager (jabatan MANAGER / tpabrik.manager) -> langsung menunggu_hrd
 * - Mandiri + tanpa atasan (kar_nik_atasan kosong) -> langsung menunggu_manager
 * - Kolektif -> mengikuti posisi karyawan yang diajukan
 */
export async function tentukanTahapAwal(conn, { tipe, pengaju, niks }) {
    const targetNiks = tipe === 'mandiri' ? [String(pengaju)] : [...new Set(niks.map(String))]
    const ph = targetNiks.map(() => '?').join(', ')
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nik_atasan AS atasan_nik, j.jab_nama AS jabatan,
                EXISTS(SELECT 1 FROM tpabrik p WHERE p.manager = k.kar_Nik) AS is_pabrik_mgr
         FROM tkaryawan k
         LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
         WHERE k.kar_Nik IN (${ph})`,
        targetNiks
    )

    const isMgr = (r) =>
        Number(r.is_pabrik_mgr) === 1 || String(r.jabatan || '').toUpperCase().includes('MANAGER')
    const punyaAtasan = (r) => String(r.atasan_nik || '').trim() !== ''

    if (rows.length > 0 && rows.every(isMgr)) {
        const ket = tipe === 'mandiri'
            ? 'Otomatis dilewati (pengaju Manager)'
            : 'Otomatis dilewati (seluruh karyawan Manager)'
        return {
            status: 'menunggu_hrd',
            statusAtasan: 1,
            catatanAtasan: ket,
            statusManager: 1,
            catatanManager: ket,
            labelPesan: 'menunggu persetujuan HRD',
        }
    }

    if (rows.length > 0 && rows.every((r) => !punyaAtasan(r))) {
        const ket = 'Otomatis dilewati (tanpa atasan langsung)'
        return {
            status: 'menunggu_manager',
            statusAtasan: 1,
            catatanAtasan: ket,
            statusManager: 0,
            catatanManager: null,
            labelPesan: 'menunggu persetujuan manager',
        }
    }

    return {
        status: 'menunggu_atasan',
        statusAtasan: 0,
        catatanAtasan: null,
        statusManager: 0,
        catatanManager: null,
        labelPesan: 'menunggu persetujuan atasan',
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
        const selisih = menit(d.jam_akhir) - menit(toTime(rows[0].scan2))
        if (selisih > 30) {
            masalah.push(
                `${formatTanggal(d.tanggal)}: ${rows[0].kar_nama || d.nik} kurang ${selisih} menit`
            )
        }
    }
    return masalah
}


/* ─────────────────────────── IZIN ─────────────────────────── */

/**
 * POST /pengajuan/ijin
 * Body: { tipe: 'mandiri'|'kolektif', jenis_id, tanggal, tanggal2?, jam?, jam2?,
 *         keterangan, alasan, niks: [...], konfirmasi_duplikat?, lampiran_id? }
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
        const keterangan = parseInt(b.keterangan ?? 3, 10)
        const alasan = String(b.alasan || '').slice(0, 100)
        const lampiranId = parseInt(b.lampiran_id, 10) || null // BLOB (baru)
        const lampiranLama = b.lampiran ? String(b.lampiran) : null // path lama (data uji)
        const pengaju = req.user.nik
        const rawNiks = Array.isArray(b.niks) ? b.niks : []

        // Validasi dasar — identik dengan saveIjin HRIS.
        if (!jenisId) return error(res, 'Jenis izin wajib dipilih', 400)
        if (!tanggal) return error(res, 'Tanggal wajib diisi', 400)
        if (tanggal > tanggal2) {
            return error(res, 'Tanggal pertama tidak boleh lebih besar dari tanggal kedua', 400)
        }
        if (![0, 1, 2, 3].includes(keterangan)) return error(res, 'Keterangan tidak valid', 400)

        const [jrows] = await conn.query('SELECT ji_id FROM tjenisijin WHERE ji_id = ?', [jenisId])
        if (jrows.length === 0) return error(res, 'Jenis izin tidak dikenal', 400)

        // ── Aturan tanggal per mode ──
        // Mandiri = ufrmIjin (V1): memakai rentang tanggal. Hari kerja > 3
        //   (Sabtu dihitung, Minggu + tharilibur tidak) HANYA jadi peringatan
        //   di frontend — tidak memblokir (keputusan: tanpa otorisasi).
        // Kolektif = ufrmIjin2 (V2): SATU tanggal saja untuk seluruh batch dan
        //   tanggal >= 3 hari DITOLAK — aturan modul HRIS yang tetap dipertahankan.
        if (tipe === 'kolektif') {
            tanggal2 = tanggal
            if ((await selisihHariTanpaLibur(conn, tanggal)) >= 3) {
                return error(res, 'Tanggal terlalu lama tidak bisa menggunakan modul ini', 403)
            }
        }

        // Lampiran wajib bila keterangan = Sakit (0) — boleh berupa unggahan
        // BLOB baru (lampiran_id) atau path lama (lampiran, data uji).
        if (keterangan === 0 && !lampiranId && !lampiranLama) {
            return error(res, 'Keterangan Sakit wajib melampirkan foto surat dokter', 400)
        }

        // Lampiran BLOB harus milik pengirim dan belum terkait pengajuan lain.
        if (lampiranId) {
            const [l] = await conn.query(
                `SELECT lamp_id FROM tpengajuan_ijin_lampiran
                 WHERE lamp_id = ? AND pj_tiket IS NULL AND lamp_upload_nik = ?`,
                [lampiranId, pengaju]
            )
            if (l.length === 0) {
                return error(res, 'Lampiran tidak ditemukan atau sudah dipakai pengajuan lain', 400)
            }
        }

        // Daftar NIK: mandiri = NIK login sendiri (boleh override utk atasan? tidak —
        // sesuai diagram, mandiri = diri sendiri), kolektif = daftar pilih.
        let niks = rawNiks.map((n) => String(n || '').trim()).filter(Boolean)
        if (tipe === 'mandiri') niks = [pengaju]
        if (niks.length === 0) return error(res, 'Minimal satu NIK harus diisi', 400)
        if (new Set(niks).size !== niks.length) {
            return error(res, 'Ada NIK yang dimasukkan dua kali dalam daftar', 400)
        }
        for (const nik of niks) {
            const [k] = await conn.query(
                'SELECT kar_Nik FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [nik]
            )
            if (k.length === 0) return error(res, `NIK ${nik} tidak ada atau tidak aktif`, 400)
        }

        // Duplikat: kolektif membatalkan seluruh batch; mandiri minta konfirmasi.
        for (const nik of niks) {
            if (await sudahAdaIjin(nik, tanggal, conn)) {
                if (tipe === 'kolektif') {
                    return error(
                        res,
                        `NIK ${nik} sudah punya izin pada tanggal tersebut — seluruh pengajuan dibatalkan`,
                        409
                    )
                }
                if (!b.konfirmasi_duplikat) {
                    return error(
                        res,
                        `NIK ${nik} sudah punya izin pada tanggal tersebut. Kirim konfirmasi_duplikat=true untuk melanjutkan.`,
                        409
                    )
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

        const tiket = await nomorTiket(tanggal, 'TIK.', conn)
        const awal = await tentukanTahapAwal(conn, { tipe, pengaju, niks })

        await conn.beginTransaction()
        await conn.query(
            `INSERT INTO tpengajuan_ijin
                (pj_tiket, pj_tipe, pj_pengaju_nik, pj_ji_id, pj_ij_tanggal, pj_ij_tanggal2,
                 pj_jam, pj_jam2, pj_keterangan, pj_alasan, pj_lampiran,
                 pj_status, pj_status_atasan, pj_catatan_atasan, pj_status_manager, pj_catatan_manager)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                tiket, tipe, pengaju, jenisId, tanggal, tanggal2, jam, jam2, keterangan, alasan, lampiranLama,
                awal.status, awal.statusAtasan, awal.catatanAtasan, awal.statusManager, awal.catatanManager,
            ]
        )
        for (const nik of niks) {
            await conn.query(
                'INSERT INTO tpengajuan_ijin_dtl (pj_tiket, pj_nik) VALUES (?, ?)',
                [tiket, nik]
            )
        }
        // Klaim lampiran BLOB: tautkan ke tiket ini (sekali pakai).
        if (lampiranId) {
            const [up] = await conn.query(
                `UPDATE tpengajuan_ijin_lampiran SET pj_tiket = ?
                 WHERE lamp_id = ? AND pj_tiket IS NULL AND lamp_upload_nik = ?`,
                [tiket, lampiranId, pengaju]
            )
            if (up.affectedRows !== 1) {
                await conn.rollback()
                return error(res, 'Lampiran tidak ditemukan atau sudah dipakai pengajuan lain', 400)
            }
        }
        await conn.commit()

        success(
            res,
            { tiket, tipe, status: awal.status, jumlah_karyawan: niks.length, niks },
            `Pengajuan izin ${tiket} tercatat (${awal.labelPesan})`,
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

        // Mode kolektif (ufrmLembur): wajib tanggal + pabrik, seperti HRIS.
        if (tipe === 'kolektif') {
            if (!String(b.tanggal || '').trim()) return error(res, 'Tanggal wajib diisi', 400)
            if (!String(b.pabrik || '').trim()) return error(res, 'Pabrik wajib dipilih', 400)
            const [prows] = await conn.query(
                'SELECT pab_kode FROM tpabrik WHERE pab_kode = ? LIMIT 1',
                [String(b.pabrik).trim()]
            )
            if (prows.length === 0) return error(res, `Pabrik ${String(b.pabrik).trim()} tidak dikenal`, 400)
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
            })
        }
        if (detail.length === 0) return error(res, 'Minimal satu baris lembur harus diisi', 400)

        for (const d of detail) {
            const [k] = await conn.query(
                'SELECT kar_Nik FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [d.nik]
            )
            if (k.length === 0) return error(res, `NIK ${d.nik} tidak ada atau tidak aktif`, 400)
        }

        // Validasi absensi: jam akhir SPL maksimal 30 menit setelah scan keluar
        // (tabsensi.scan2). Baris tanpa record absensi dilewati — sama seperti
        // lemburController (kolektif) dan lembur2Controller (mandiri) HRIS.
        if (!b.lewati_validasi) {
            const masalah = await validasiAbsensiLembur(conn, detail)
            if (masalah.length > 0) return error(res, masalah.join('; '), 422)
        }

        // Tanggal jadul TIDAK memblokir lembur — persetujuan lewat alur
        // Atasan -> Manager -> HRD (keputusan: tanpa otorisasi).

        // Nomor tiket mengikuti tanggal pengajuan (tanggal baris pertama).
        const tiket = await nomorTiket(detail[0].tanggal, 'TIK.LMM.', conn)
        const awal = await tentukanTahapAwal(conn, {
            tipe,
            pengaju,
            niks: detail.map((d) => d.nik),
        })

        await conn.beginTransaction()
        await conn.query(
            `INSERT INTO tpengajuan_lembur
                (pl_tiket, pl_tipe, pl_pengaju_nik, pl_tanggal, pl_pab_kode, pl_bagian, pl_jenis_kerja,
                 pl_status, pl_status_atasan, pl_catatan_atasan, pl_status_manager, pl_catatan_manager)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                tiket,
                tipe,
                pengaju,
                tipe === 'kolektif' ? detail[0].tanggal : null,
                String(b.pabrik || '').trim() || null,
                String(b.bagian || '').trim() || null,
                String(b.jenis_kerja || '').slice(0, 100) || null,
                awal.status,
                awal.statusAtasan,
                awal.catatanAtasan,
                awal.statusManager,
                awal.catatanManager,
            ]
        )
        for (const d of detail) {
            await conn.query(
                `INSERT INTO tpengajuan_lembur_dtl
                    (pl_tiket, pl_nik, pl_tanggal, pl_jammulai, pl_jamakhir, pl_keterangan, pl_panggilan)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [tiket, d.nik, d.tanggal, d.jam_mulai, d.jam_akhir, d.keterangan, d.panggilan]
            )
        }
        await conn.commit()

        success(
            res,
            { tiket, tipe, status: awal.status, jumlah_baris: detail.length },
            `Pengajuan lembur ${tiket} tercatat (${awal.labelPesan})`,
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
}

/**
 * Hak lihat detail pengajuan: pengaju, NIK terdaftar, atasan pengaju, atau
 * manager pabrik pengaju. Dipakai juga oleh halaman edit/tracking.
 */
async function pastikanBolehLihatDetail(jenis, header, dtl, user) {
    const cfg = JENIS[jenis]
    const nik = String(user?.nik || '')
    if (String(header[cfg.pengaju]) === nik) return true
    if (dtl.some((d) => String(d[cfg.nik]) === nik)) return true

    const [rows] = await pool.query(
        'SELECT kar_pab_kode AS pabrik, kar_nik_atasan AS atasan FROM tkaryawan WHERE kar_Nik = ? LIMIT 1',
        [header[cfg.pengaju]]
    )
    if (rows[0]) {
        if (String(rows[0].atasan || '') === nik) return true
        if (Number(header[cfg.statusAtasan]) === 1) {
            const [mgr] = await pool.query(
                'SELECT 1 FROM tpabrik WHERE pab_kode = ? AND manager = ? LIMIT 1',
                [rows[0].pabrik, nik]
            )
            if (mgr.length > 0) return true
        }
    }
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
                    (SELECT l.lamp_id FROM tpengajuan_ijin_lampiran l
                     WHERE l.pj_tiket = h.pj_tiket ORDER BY l.lamp_id LIMIT 1) AS lampiran_id,
                    (SELECT l.lamp_nama FROM tpengajuan_ijin_lampiran l
                     WHERE l.pj_tiket = h.pj_tiket ORDER BY l.lamp_id LIMIT 1) AS lampiran_nama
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
        // Metadata lampiran BLOB (isi file diambil lewat GET /ijin/lampiran/:id).
        const [lamp] = await pool.query(
            `SELECT lamp_id AS id, lamp_nama AS nama, lamp_mime AS mime, lamp_ukuran AS ukuran
             FROM tpengajuan_ijin_lampiran
             WHERE pj_tiket = ?
             ORDER BY lamp_id LIMIT 1`,
            [tiket]
        )
        const [ap] = await pool.query(
            `SELECT pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by, pa_pada
             FROM tpengajuan_approval WHERE pa_jenis = 'ijin' AND pa_tiket = ?
             ORDER BY pa_tahap, pa_nik`,
            [tiket]
        )
        h[0].pj_status_label = STATUS_LABEL[h[0].pj_status] || h[0].pj_status
        h[0].lampiran = lamp[0] || null
        h[0].lampiran_url = lamp[0] ? `/pengajuan/ijin/lampiran/${lamp[0].id}` : null
        h[0].approval = ap
        h[0].bisa_edit =
            h[0].pj_status === 'menunggu_atasan' &&
            String(h[0].pj_pengaju_nik) === String(req.user.nik) &&
            ap.length === 0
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
            `SELECT lamp_id, pj_tiket, lamp_upload_nik, lamp_nama, lamp_mime, lamp_ukuran, lamp_data
             FROM tpengajuan_ijin_lampiran WHERE lamp_id = ?`,
            [id]
        )
        if (rows.length === 0) return error(res, 'Lampiran tidak ditemukan', 404)
        const l = rows[0]

        const roles = Array.isArray(req.user.roles) ? req.user.roles : []
        let boleh = l.lamp_upload_nik === req.user.nik || roles.includes('atasan')

        if (!boleh && l.pj_tiket) {
            const [hub] = await pool.query(
                `SELECT 1 FROM tpengajuan_ijin h
                 LEFT JOIN tkaryawan k ON k.kar_Nik = h.pj_pengaju_nik
                 LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
                 WHERE h.pj_tiket = ?
                   AND (h.pj_pengaju_nik = ?
                        OR k.kar_nik_atasan = ?
                        OR EXISTS (SELECT 1 FROM tpengajuan_ijin_dtl d
                                   WHERE d.pj_tiket = h.pj_tiket AND d.pj_nik = ?)
                        OR ((h.pj_status_atasan = 1
                             OR h.pj_status IN ('menunggu_manager', 'menunggu_hrd', 'diterima', 'ditolak'))
                            AND (p.manager = ?
                                 OR EXISTS (SELECT 1 FROM tpengajuan_ijin_dtl d
                                            INNER JOIN tkaryawan kd ON kd.kar_Nik = d.pj_nik
                                            INNER JOIN tpabrik pd ON pd.pab_kode = kd.kar_pab_kode
                                            WHERE d.pj_tiket = h.pj_tiket AND pd.manager = ?))))
                 LIMIT 1`,
                [l.pj_tiket, req.user.nik, req.user.nik, req.user.nik, req.user.nik, req.user.nik]
            )
            boleh = hub.length > 0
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
             FROM tpengajuan_approval WHERE pa_jenis = 'lembur' AND pa_tiket = ?
             ORDER BY pa_tahap, pa_nik`,
            [tiket]
        )
        h[0].pl_status_label = STATUS_LABEL[h[0].pl_status] || h[0].pl_status
        h[0].approval = ap
        h[0].bisa_edit =
            h[0].pl_status === 'menunggu_atasan' &&
            String(h[0].pl_pengaju_nik) === String(req.user.nik) &&
            ap.length === 0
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
        if (String(h.pj_status) !== 'menunggu_atasan') {
            await conn.rollback()
            return error(
                res,
                `Pengajuan berstatus '${h.pj_status}' — edit hanya boleh saat menunggu_atasan`,
                409
            )
        }
        const [ap] = await conn.query(
            `SELECT COUNT(*) AS c FROM tpengajuan_approval
             WHERE pa_jenis = 'ijin' AND pa_tiket = ?`,
            [tiket]
        )
        if (Number(ap[0].c) > 0) {
            await conn.rollback()
            return error(res, 'Pengajuan sudah diproses Atasan; edit tidak diizinkan', 409)
        }

        const tipe = h.pj_tipe === 'kolektif' ? 'kolektif' : 'mandiri'
        const jenisId = b.jenis_id !== undefined ? parseInt(b.jenis_id, 10) : Number(h.pj_ji_id)
        const tanggal = String(b.tanggal ?? h.pj_ij_tanggal ?? '').slice(0, 10)
        let tanggal2 = String(b.tanggal2 ?? h.pj_ij_tanggal2 ?? tanggal ?? '').slice(0, 10)
        const keterangan =
            b.keterangan !== undefined ? parseInt(b.keterangan, 10) : Number(h.pj_keterangan)
        const alasan =
            b.alasan !== undefined ? String(b.alasan || '').slice(0, 100) : String(h.pj_alasan || '')
        const lampiranId = parseInt(b.lampiran_id, 10) || null
        const lampiranLama =
            b.lampiran !== undefined ? String(b.lampiran || '') || null : h.pj_lampiran || null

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
        if (![0, 1, 2, 3].includes(keterangan)) {
            await conn.rollback()
            return error(res, 'Keterangan tidak valid', 400)
        }

        const [jrows] = await conn.query('SELECT ji_id FROM tjenisijin WHERE ji_id = ?', [jenisId])
        if (jrows.length === 0) {
            await conn.rollback()
            return error(res, 'Jenis izin tidak dikenal', 400)
        }

        if (tipe === 'kolektif') {
            tanggal2 = tanggal
            if ((await selisihHariTanpaLibur(conn, tanggal)) >= 3) {
                await conn.rollback()
                return error(res, 'Tanggal terlalu lama tidak bisa menggunakan modul ini', 403)
            }
        }

        // Lampiran: boleh mempertahankan yang lama atau mengganti dengan
        // unggahan baru yang belum dipakai pengajuan lain.
        const [lampLamaRows] = await conn.query(
            'SELECT lamp_id FROM tpengajuan_ijin_lampiran WHERE pj_tiket = ? ORDER BY lamp_id LIMIT 1',
            [tiket]
        )
        const punyaLampiran = lampLamaRows.length > 0
        if (keterangan === 0 && !lampiranId && !punyaLampiran && !lampiranLama) {
            await conn.rollback()
            return error(res, 'Keterangan Sakit wajib melampirkan foto surat dokter', 400)
        }
        if (lampiranId) {
            const [l] = await conn.query(
                'SELECT lamp_id, pj_tiket FROM tpengajuan_ijin_lampiran WHERE lamp_id = ?',
                [lampiranId]
            )
            if (l.length === 0) {
                await conn.rollback()
                return error(res, 'Lampiran tidak ditemukan', 400)
            }
            if (String(l[0].pj_tiket || '') !== tiket) {
                const [ok] = await conn.query(
                    `SELECT 1 FROM tpengajuan_ijin_lampiran
                     WHERE lamp_id = ? AND pj_tiket IS NULL AND lamp_upload_nik = ?`,
                    [lampiranId, pengaju]
                )
                if (ok.length === 0) {
                    await conn.rollback()
                    return error(res, 'Lampiran tidak ditemukan atau sudah dipakai pengajuan lain', 400)
                }
                // Ganti lampiran lama milik tiket ini (dalam transaksi).
                await conn.query(
                    'DELETE FROM tpengajuan_ijin_lampiran WHERE pj_tiket = ? AND lamp_id <> ?',
                    [tiket, lampiranId]
                )
                await conn.query(
                    `UPDATE tpengajuan_ijin_lampiran SET pj_tiket = ?
                     WHERE lamp_id = ? AND pj_tiket IS NULL AND lamp_upload_nik = ?`,
                    [tiket, lampiranId, pengaju]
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
        for (const nik of niks) {
            const [k] = await conn.query(
                'SELECT kar_Nik FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [nik]
            )
            if (k.length === 0) {
                await conn.rollback()
                return error(res, `NIK ${nik} tidak ada atau tidak aktif`, 400)
            }
        }

        for (const nik of niks) {
            if (await sudahAdaIjin(nik, tanggal, conn)) {
                if (tipe === 'kolektif') {
                    await conn.rollback()
                    return error(
                        res,
                        `NIK ${nik} sudah punya izin pada tanggal tersebut — seluruh pengajuan dibatalkan`,
                        409
                    )
                }
                if (!b.konfirmasi_duplikat) {
                    await conn.rollback()
                    return error(
                        res,
                        `NIK ${nik} sudah punya izin pada tanggal tersebut. Kirim konfirmasi_duplikat=true untuk melanjutkan.`,
                        409
                    )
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

        await conn.query(
            `UPDATE tpengajuan_ijin
             SET pj_ji_id = ?, pj_ij_tanggal = ?, pj_ij_tanggal2 = ?,
                 pj_jam = ?, pj_jam2 = ?, pj_keterangan = ?, pj_alasan = ?, pj_lampiran = ?
             WHERE pj_tiket = ?`,
            [jenisId, tanggal, tanggal2, jam, jam2, keterangan, alasan, lampiranLama, tiket]
        )
        await conn.query('DELETE FROM tpengajuan_ijin_dtl WHERE pj_tiket = ?', [tiket])
        for (const nik of niks) {
            await conn.query(
                'INSERT INTO tpengajuan_ijin_dtl (pj_tiket, pj_nik) VALUES (?, ?)',
                [tiket, nik]
            )
        }
        await conn.commit()

        success(
            res,
            { tiket, tipe, jumlah_karyawan: niks.length, niks },
            `Pengajuan izin ${tiket} diperbarui (masih menunggu atasan)`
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
        if (String(h.pl_status) !== 'menunggu_atasan') {
            await conn.rollback()
            return error(
                res,
                `Pengajuan berstatus '${h.pl_status}' — edit hanya boleh saat menunggu_atasan`,
                409
            )
        }
        const [ap] = await conn.query(
            `SELECT COUNT(*) AS c FROM tpengajuan_approval
             WHERE pa_jenis = 'lembur' AND pa_tiket = ?`,
            [tiket]
        )
        if (Number(ap[0].c) > 0) {
            await conn.rollback()
            return error(res, 'Pengajuan sudah diproses Atasan; edit tidak diizinkan', 409)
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
            if (!pabrik) {
                await conn.rollback()
                return error(res, 'Pabrik wajib dipilih', 400)
            }
            const [prows] = await conn.query(
                'SELECT pab_kode FROM tpabrik WHERE pab_kode = ? LIMIT 1',
                [pabrik]
            )
            if (prows.length === 0) {
                await conn.rollback()
                return error(res, `Pabrik ${pabrik} tidak dikenal`, 400)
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
            })
        }

        for (const d of detail) {
            const [k] = await conn.query(
                'SELECT kar_Nik FROM tkaryawan WHERE kar_Nik = ? AND kar_status_aktif = 1',
                [d.nik]
            )
            if (k.length === 0) {
                await conn.rollback()
                return error(res, `NIK ${d.nik} tidak ada atau tidak aktif`, 400)
            }
        }

        if (!b.lewati_validasi) {
            const masalah = await validasiAbsensiLembur(conn, detail)
            if (masalah.length > 0) {
                await conn.rollback()
                return error(res, masalah.join('; '), 422)
            }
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

        await conn.query(
            `UPDATE tpengajuan_lembur
             SET pl_tanggal = ?, pl_pab_kode = ?, pl_bagian = ?, pl_jenis_kerja = ?
             WHERE pl_tiket = ?`,
            [tipe === 'kolektif' ? tanggalKolektif : null, pabrikHeader, bagian, jenisKerja, tiket]
        )
        await conn.query('DELETE FROM tpengajuan_lembur_dtl WHERE pl_tiket = ?', [tiket])
        for (const d of detail) {
            await conn.query(
                `INSERT INTO tpengajuan_lembur_dtl
                    (pl_tiket, pl_nik, pl_tanggal, pl_jammulai, pl_jamakhir, pl_keterangan, pl_panggilan)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [tiket, d.nik, d.tanggal, d.jam_mulai, d.jam_akhir, d.keterangan, d.panggilan]
            )
        }
        await conn.commit()

        success(
            res,
            { tiket, tipe, jumlah_baris: detail.length },
            `Pengajuan lembur ${tiket} diperbarui (masih menunggu atasan)`
        )
    } catch (err) {
        try { await conn.rollback() } catch { /* abaikan */ }
        next(err)
    } finally {
        conn.release()
    }
}
