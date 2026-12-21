import {
    JENIS,
    STATUS_LABEL,
    normalisasiJenis,
    normalisasiAksi,
    normalisasiAlasanTolak,
    catatanPenolakan,
    potong,
    gagal,
    statusTahap,
} from '../helpers/approvalConfig.js'
import {
    telusuriRantaiTiket,
    cariAtasanBerikutnya,
    daftarBawahanRantai,
    labelTahapDinamis,
} from '../helpers/rantaiAtasan.js'

/**
 * Service approval berjenjang Atasan -> ... -> Manager (murni `kar_nik_atasan`).
 *
 * Setiap tingkat atasan menyimpan keputusan per NIK pada `tpengajuan_approval`
 * dengan `pa_tahap`:
 *   - `atasan_1`, `atasan_2`, `atasan_3`, ... untuk jenjang non-Manager
 *   - `manager` untuk jenjang terakhir berjabatan MANAGER/DIREKTUR
 *   - `hrd` untuk approval final HRD
 *
 * `approver_nik` & `approver_level` pada header selalu mencatat siapa yang
 * sedang mendapat giliran memproses saat ini (NULL bila sudah di HRD, final,
 * atau rantai terputus karena atasan berikutnya belum diatur/non-aktif).
 */

const STATUS_IZIN = ['menunggu_atasan', 'menunggu_manager', 'menunggu_hrd', 'diterima', 'ditolak', 'sebagian']

export function cfgJenis(jenis) {
    const key = normalisasiJenis(jenis)
    if (!key) throw gagal('Jenis harus ijin atau lembur', 400)
    return JENIS[key]
}

function inClause(values) {
    return values.map(() => '?').join(', ')
}

async function ambilHeader(conn, cfg, tiket, kunci = false) {
    const [rows] = await conn.query(
        `SELECT * FROM \`${cfg.header}\` WHERE \`${cfg.tiket}\` = ? LIMIT 1${kunci ? ' FOR UPDATE' : ''}`,
        [tiket]
    )
    if (rows.length === 0) throw gagal(`Pengajuan ${cfg.label} ${tiket} tidak ditemukan`, 404)
    return rows[0]
}

async function ambilDtl(conn, cfg, tiket, kunci = false) {
    const [rows] = await conn.query(
        `SELECT * FROM \`${cfg.dtl}\` WHERE \`${cfg.tiket}\` = ? ORDER BY \`${cfg.nik}\`${kunci ? ' FOR UPDATE' : ''}`,
        [tiket]
    )
    return rows
}

async function ambilKaryawan(conn, niks) {
    if (niks.length === 0) return []
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                k.kar_dep_kode AS departemen, k.kar_jab_kode AS jabatan_kode,
                j.jab_nama AS jabatan, k.kar_bagian AS bagian,
                k.kar_status_aktif AS aktif, k.kar_nik_atasan AS atasan_nik
         FROM tkaryawan k
         LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
         WHERE k.kar_Nik IN (${inClause(niks)})`,
        niks
    )
    return rows
}

/** Semua NIK unik pada tiket (dari detail; lembur bisa punya banyak tanggal per NIK). */
function nikTiket(dtl, cfg) {
    return [...new Set(dtl.map((d) => String(d[cfg.nik])))]
}

/** Riwayat keputusan per NIK untuk satu tiket. */
export async function ambilApproval(conn, jenis, tiket) {
    const [rows] = await conn.query(
        `SELECT a.pa_nik, k.kar_nama AS pa_nama, a.pa_tahap, a.pa_status,
                a.pa_alasan, a.pa_catatan, a.pa_by, b.kar_nama AS pa_by_nama, a.pa_pada
         FROM tpengajuan_approval a
         LEFT JOIN tkaryawan k ON k.kar_Nik = a.pa_nik
         LEFT JOIN tkaryawan b ON b.kar_Nik = a.pa_by
         WHERE a.pa_jenis = ? AND a.pa_tiket = ? AND a.pa_tahap <> 'batal'
         ORDER BY a.pa_pada ASC, a.pa_tahap, a.pa_nik`,
        [jenis, tiket]
    )
    return rows
}

/** Ambil info pengaju + manager akhir pada rantai untuk list/detail. */
async function infoPengaju(conn, cfg, header, rantaiInfo) {
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                p.pab_nama AS pabrik_nama, k.kar_nik_atasan AS atasan_nik
         FROM tkaryawan k
         LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
         WHERE k.kar_Nik = ?`,
        [header[cfg.pengaju]]
    )
    const dasar = rows[0] || null
    if (!dasar) return null
    const mgr = rantaiInfo?.managerAkhir || null
    return {
        ...dasar,
        manager_nik: mgr?.nik || null,
        manager_nama: mgr?.nama || null,
        manager_jenkel: mgr?.jenkel ?? null,
    }
}

/** Query daftar pengajuan untuk atasan/manager berbasis giliran (`approver_nik`) & riwayat aksi (`pa_by`). */
export async function daftarApproval(conn, { peran, jenis, nik, status, dari, sampai, page = 1, perPage = 20 }) {
    const cfg = cfgJenis(jenis)
    if (!['atasan', 'manager'].includes(peran)) throw gagal('Peran approval tidak valid', 400)

    const hal = Math.max(1, parseInt(page, 10) || 1)
    const per = Math.min(100, Math.max(1, parseInt(perPage, 10) || 20))
    const offset = (hal - 1) * per
    const nikStr = String(nik)

    const defaultStatus = peran === 'atasan' ? cfg.statusAwal : cfg.statusSetelahAtasan
    const statusFilter = String(status || '').trim()
    const pakaiStatus = statusFilter && statusFilter !== 'all' ? statusFilter : defaultStatus
    if (statusFilter !== 'all' && !STATUS_IZIN.includes(pakaiStatus)) {
        throw gagal('Status tidak valid', 400)
    }

    const modeMenunggu = statusFilter !== 'all' && pakaiStatus === defaultStatus
    const where = []
    const params = []

    if (modeMenunggu) {
        where.push(`h.\`${cfg.status}\` = ?`)
        where.push(`h.\`${cfg.approverNik}\` = ?`)
        params.push(pakaiStatus, nikStr)
    } else {
        if (statusFilter !== 'all') {
            where.push(`h.\`${cfg.status}\` = ?`)
            params.push(pakaiStatus)
        }
        const bawahanList = await daftarBawahanRantai(conn, nikStr)
        const bawahanSql = bawahanList.length
            ? ` OR EXISTS (SELECT 1 FROM \`${cfg.dtl}\` db WHERE db.\`${cfg.tiket}\` = h.\`${cfg.tiket}\` AND db.\`${cfg.nik}\` IN (${inClause(bawahanList)}))`
            : ''
        where.push(
            `(h.\`${cfg.approverNik}\` = ?
              OR EXISTS (SELECT 1 FROM tpengajuan_approval ap
                         WHERE ap.pa_jenis = ? AND ap.pa_tiket = h.\`${cfg.tiket}\` AND ap.pa_by = ? AND ap.pa_tahap <> 'batal')${bawahanSql})`
        )
        params.push(nikStr, cfg.key, nikStr, ...bawahanList)
    }

    const tglDari = /^\d{4}-\d{2}-\d{2}$/.test(String(dari || '')) ? String(dari) : ''
    const tglSampai = /^\d{4}-\d{2}-\d{2}$/.test(String(sampai || '')) ? String(sampai) : ''
    if (tglDari || tglSampai) {
        if (cfg.key === 'ijin') {
            if (tglDari) { where.push('h.`pj_ij_tanggal` >= ?'); params.push(tglDari) }
            if (tglSampai) { where.push('h.`pj_ij_tanggal` <= ?'); params.push(tglSampai) }
        } else {
            const sub = ['df.`pl_tiket` = h.`pl_tiket`']
            if (tglDari) { sub.push('df.`pl_tanggal` >= ?'); params.push(tglDari) }
            if (tglSampai) { sub.push('df.`pl_tanggal` <= ?'); params.push(tglSampai) }
            where.push(`EXISTS (SELECT 1 FROM \`${cfg.dtl}\` df WHERE ${sub.join(' AND ')})`)
        }
    }

    const joinPengaju = `INNER JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
        LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode`

    const tanggalSelect =
        cfg.key === 'ijin'
            ? 'h.`pj_ij_tanggal` AS tanggal_mulai, h.`pj_ij_tanggal2` AS tanggal_akhir, NULL AS tanggal_list'
            : `(SELECT MIN(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_mulai,
               (SELECT MAX(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_akhir,
               (SELECT GROUP_CONCAT(DISTINCT DATE_FORMAT(dt.\`pl_tanggal\`, '%Y-%m-%d') ORDER BY dt.\`pl_tanggal\` SEPARATOR ',') FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_list`

    const [cnt] = await conn.query(
        `SELECT COUNT(*) AS c FROM \`${cfg.header}\` h ${joinPengaju} WHERE ${where.join(' AND ')}`,
        params
    )

    const [rows] = await conn.query(
        `SELECT h.*, ${tanggalSelect},
                ${cfg.key === 'ijin'
                    ? '(SELECT tj.ji_keterangan FROM tjenisijin tj WHERE tj.ji_id = h.pj_ji_id)'
                    : 'h.pl_jenis_kerja'} AS jenis_nama,
                k.kar_nama AS pengaju_nama, k.kar_pab_kode AS pengaju_pabrik,
                p.pab_nama AS pengaju_pabrik_nama,
                (SELECT COUNT(DISTINCT d.\`${cfg.nik}\`) FROM \`${cfg.dtl}\` d WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS jumlah_karyawan,
                (SELECT COUNT(*) FROM tpengajuan_approval a
                  WHERE a.pa_jenis = ? AND a.pa_tiket = h.\`${cfg.tiket}\`
                    AND a.pa_by = ? AND a.pa_status = 1) AS jumlah_disetujui,
                (SELECT COUNT(*) FROM tpengajuan_approval a
                  WHERE a.pa_jenis = ? AND a.pa_tiket = h.\`${cfg.tiket}\`
                    AND a.pa_by = ? AND a.pa_status = 2) AS jumlah_ditolak,
                ${cfg.key === 'lembur'
                    ? `EXISTS(SELECT 1 FROM tpengajuan_lembur_dtl d
                        WHERE d.pl_tiket = h.pl_tiket AND d.pl_panggilan = 1)`
                    : '0'} AS ada_panggilan,
                ${cfg.key === 'lembur'
                    ? `EXISTS(SELECT 1 FROM tpengajuan_lembur_dtl d
                        WHERE d.pl_tiket = h.pl_tiket AND COALESCE(d.pl_panggilan, 0) = 0)`
                    : '0'} AS ada_biasa
         FROM \`${cfg.header}\` h ${joinPengaju}
         WHERE ${where.join(' AND ')}
         ORDER BY h.\`${cfg.tanggalBuat}\` DESC
         LIMIT ? OFFSET ?`,
        [cfg.key, nikStr, cfg.key, nikStr, ...params, per, offset]
    )

    for (const r of rows) {
        r[`${cfg.status}_label`] = STATUS_LABEL[r[cfg.status]] || r[cfg.status]
        r.ada_panggilan = cfg.key === 'lembur' ? Boolean(r.ada_panggilan) : false
        r.ada_biasa = cfg.key === 'lembur' ? Boolean(r.ada_biasa) : false
        r.tanggal_list = r.tanggal_list ? String(r.tanggal_list).split(',').filter(Boolean) : null
        r.approver_level = Number(r[cfg.approverLevel] || 1)
    }

    return {
        rows,
        pagination: {
            page: hal,
            per_page: per,
            total: Number(cnt[0].c),
            last_page: Math.ceil(Number(cnt[0].c) / per),
        },
    }
}

/** Detail pengajuan + daftar karyawan + jejak approval + penerima berikutnya. */
function tglYmd(v) {
    if (!v) return ''
    if (v instanceof Date) {
        const y = v.getFullYear()
        const m = String(v.getMonth() + 1).padStart(2, '0')
        const d = String(v.getDate()).padStart(2, '0')
        return `${y}-${m}-${d}`
    }
    return String(v).slice(0, 10)
}

/**
 * Ambil daftar izin lain pada rentang tanggal yang sama (baik yang sudah terbit
 * di `tijin` maupun pengajuan aktif di `tpengajuan_ijin`), selain tiket ini sendiri.
 */
async function ambilIzinLain(conn, { tiket, niks, tanggal, tanggal2, namaMap }) {
    if (!niks.length || !tanggal) return []
    const tglAwal = tglYmd(tanggal)
    const tglAkhir = tglYmd(tanggal2) || tglAwal
    if (!tglAwal) return []

    const [terbit] = await conn.query(
        `SELECT i.ij_nik AS nik,
                DATE_FORMAT(i.ij_tanggal, '%d/%m/%Y') AS tanggal,
                i.ij_nomor AS referensi,
                COALESCE(j.ji_keterangan, '') AS jenis_izin
         FROM tijin i
         LEFT JOIN tjenisijin j ON j.ji_id = i.ij_ji_id
         WHERE i.ij_nik IN (${inClause(niks)})
           AND i.ij_tanggal BETWEEN ? AND ?
           AND (i.no_tiket IS NULL OR i.no_tiket <> ?)
         ORDER BY i.ij_tanggal ASC, i.ij_nomor ASC`,
        [...niks, tglAwal, tglAkhir, tiket]
    )

    const [aktif] = await conn.query(
        `SELECT d.pj_nik AS nik,
                h.pj_tiket AS referensi,
                h.pj_status AS status,
                DATE_FORMAT(h.pj_ij_tanggal, '%d/%m/%Y') AS tanggal,
                DATE_FORMAT(COALESCE(h.pj_ij_tanggal2, h.pj_ij_tanggal), '%d/%m/%Y') AS tanggal2,
                COALESCE(j.ji_keterangan, '') AS jenis_izin
         FROM tpengajuan_ijin h
         INNER JOIN tpengajuan_ijin_dtl d ON d.pj_tiket = h.pj_tiket
         LEFT JOIN tjenisijin j ON j.ji_id = h.pj_ji_id
         WHERE d.pj_nik IN (${inClause(niks)})
           AND h.pj_tiket <> ?
           AND h.pj_status IN ('menunggu_atasan', 'menunggu_manager', 'menunggu_hrd')
           AND h.pj_ij_tanggal <= ?
           AND COALESCE(h.pj_ij_tanggal2, h.pj_ij_tanggal) >= ?
           AND NOT EXISTS (
               SELECT 1 FROM tpengajuan_approval a
               WHERE a.pa_jenis = 'ijin' AND a.pa_tiket = h.pj_tiket
                 AND a.pa_nik = d.pj_nik AND a.pa_status = 2
           )
         ORDER BY h.pj_ij_tanggal ASC, h.pj_tiket ASC`,
        [...niks, tiket, tglAkhir, tglAwal]
    )

    const hasil = []
    for (const r of terbit) {
        const nik = String(r.nik)
        hasil.push({
            nik,
            nama: namaMap.get(nik) || nik,
            sumber: 'terbit',
            tanggal: r.tanggal,
            jenis_izin: r.jenis_izin || 'Izin',
            referensi: r.referensi,
            status_label: 'Sudah Terbit',
        })
    }
    for (const r of aktif) {
        const nik = String(r.nik)
        const rentang = r.tanggal2 && r.tanggal2 !== r.tanggal ? `${r.tanggal} s.d. ${r.tanggal2}` : r.tanggal
        hasil.push({
            nik,
            nama: namaMap.get(nik) || nik,
            sumber: 'pengajuan',
            tanggal: rentang,
            jenis_izin: r.jenis_izin || 'Izin',
            referensi: r.referensi,
            status_label: STATUS_LABEL[r.status] || r.status,
        })
    }
    return hasil
}

export async function detailApproval(conn, { peran, jenis, tiket, nik }) {
    const cfg = cfgJenis(jenis)
    if (!['atasan', 'manager', 'hrd'].includes(peran)) throw gagal('Peran approval tidak valid', 400)

    const header = await ambilHeader(conn, cfg, tiket)
    const dtl = await ambilDtl(conn, cfg, tiket)
    const dtlNiks = nikTiket(dtl, cfg)
    const rantaiInfo = await telusuriRantaiTiket(conn, header[cfg.pengaju], dtlNiks)
    const approvalRaw = await ambilApproval(conn, cfg.key, tiket)

    const nikStr = String(nik || '')
    const adalahApproverSaatIni = String(header[cfg.approverNik] || '') === nikStr
    const pernahMemproses = approvalRaw.some((a) => String(a.pa_by || '') === nikStr)
    const diRantai = rantaiInfo.rantai.some((n) => String(n.nik) === nikStr)

    if (peran !== 'hrd' && !adalahApproverSaatIni && !pernahMemproses && !diRantai) {
        throw gagal('Pengajuan ini bukan tanggung jawab Anda', 403)
    }

    const pengaju = await infoPengaju(conn, cfg, header, rantaiInfo)
    const karyawan = await ambilKaryawan(conn, nikTiket(dtl, cfg))
    const peta = new Map(karyawan.map((k) => [String(k.nik), k]))

    let daftarKaryawan
    if (jenis === 'lembur') {
        const petaRincian = new Map()
        for (const d of dtl) {
            const kNik = String(d[cfg.nik])
            if (!petaRincian.has(kNik)) petaRincian.set(kNik, [])
            petaRincian.get(kNik).push({
                tanggal: d.pl_tanggal || null,
                jam_mulai: d.pl_jammulai || null,
                jam_akhir: d.pl_jamakhir || null,
                keterangan: d.pl_keterangan || '',
                panggilan: Number(d.pl_panggilan) === 1,
                hari_libur: Number(d.pl_hari_libur) === 1,
                nomor_dokumen: d.pl_lem_nomor || null,
            })
        }
        daftarKaryawan = [...petaRincian.entries()].map(([kNik, rincian]) => {
            const k = peta.get(kNik) || {}
            return {
                nik: kNik,
                nama: k.nama || null,
                pabrik: k.pabrik || null,
                departemen: k.departemen || null,
                jabatan: k.jabatan || null,
                bagian: k.bagian || null,
                nomor_dokumen: rincian.find((x) => x.nomor_dokumen)?.nomor_dokumen || null,
                rincian,
            }
        })
    } else {
        daftarKaryawan = dtl.map((d) => {
            const k = peta.get(String(d[cfg.nik])) || {}
            return {
                nik: String(d[cfg.nik]),
                nama: k.nama || null,
                pabrik: k.pabrik || null,
                departemen: k.departemen || null,
                jabatan: k.jabatan || null,
                bagian: k.bagian || null,
                nomor_dokumen: d[cfg.nomorDtl] || null,
                rincian: [
                    {
                        tanggal: header[cfg.tanggal] || null,
                        jam_mulai: cfg.jam ? header[cfg.jam] : null,
                        jam_akhir: cfg.jam2 ? header[cfg.jam2] : null,
                        keterangan: '',
                        panggilan: false,
                        nomor_dokumen: d[cfg.nomorDtl] || null,
                    },
                ],
            }
        })
    }

    let jenisNama = null
    if (jenis === 'ijin') {
        const [j] = await conn.query('SELECT ji_keterangan FROM tjenisijin WHERE ji_id = ?', [header.pj_ji_id])
        jenisNama = j[0]?.ji_keterangan || null
    } else {
        jenisNama = header.pl_jenis_kerja || null
    }

    let lampiran = null
    let lampiranList = []
    if (jenis === 'ijin') {
        const [lamp] = await conn.query(
            `SELECT l.lamp_id AS id, l.lamp_nama AS nama, l.lamp_mime AS mime, l.lamp_ukuran AS ukuran
             FROM tpengajuan_ijin_lampiran_link lk
             INNER JOIN tpengajuan_ijin_lampiran l ON l.lamp_id = lk.lamp_id
             WHERE lk.pj_tiket = ?
             ORDER BY l.lamp_id`,
            [tiket]
        )
        lampiranList = lamp.map((x) => ({
            ...x,
            url: `/pengajuan/ijin/lampiran/${x.id}`,
        }))
        lampiran = lampiranList[0] || null
    }

    const statusWajib = peran === 'hrd' ? null : statusTahap(cfg, peran)
    const bisaProses = Boolean(statusWajib && adalahApproverSaatIni && String(header[cfg.status]) === statusWajib)
    const levelAktif = Math.max(1, Number(header[cfg.approverLevel] || 1))
    const tahapAktif = bisaProses
        ? (peran === 'manager' ? 'manager' : `atasan_${levelAktif}`)
        : (approvalRaw.find((a) => String(a.pa_by || '') === nikStr)?.pa_tahap || peran)

    const hindari = new Set([...dtlNiks, nikStr, ...approvalRaw.map((a) => String(a.pa_by || '')).filter(Boolean)])
    const nextInfo =
        peran === 'atasan'
            ? await cariAtasanBerikutnya(conn, nikStr, hindari)
            : { node: null, terputus: false, alasan: null }

    const approval = approvalRaw.map((a) => ({
        ...a,
        pa_tahap_label: labelTahapDinamis(a.pa_tahap, rantaiInfo.rantai),
    }))

    const [batalRows] = await conn.query(
        `SELECT pa_catatan AS alasan, pa_by AS oleh
         FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap = 'batal'
         ORDER BY pa_pada DESC LIMIT 1`,
        [cfg.key, tiket]
    )

    const dibatalkanOlehHrd = Boolean(
        batalRows[0]?.oleh && String(batalRows[0].oleh) !== String(header[cfg.pengaju] || '')
    )
    const statusHeaderVal = String(header[cfg.status] || '')

    let izinLain = []
    if (jenis === 'ijin' && dtlNiks.length > 0) {
        const namaKarMap = new Map(daftarKaryawan.map((k) => [String(k.nik), k.nama || String(k.nik)]))
        izinLain = await ambilIzinLain(conn, {
            tiket,
            niks: dtlNiks,
            tanggal: header.pj_ij_tanggal,
            tanggal2: header.pj_ij_tanggal2,
            namaMap: namaKarMap,
        })
    }

    return {
        ...header,
        jenis_nama: jenisNama,
        status_label:
            statusHeaderVal === 'dibatalkan'
                ? (dibatalkanOlehHrd ? 'Dibatalkan oleh HRD' : 'Dibatalkan oleh Pengaju')
                : (STATUS_LABEL[statusHeaderVal] || statusHeaderVal),
        batal_alasan: batalRows[0]?.alasan || null,
        batal_oleh: batalRows[0]?.oleh || null,
        dibatalkan_oleh_hrd: dibatalkanOlehHrd,
        bisa_proses: bisaProses,
        tahap_aktif: tahapAktif,
        tahap_aktif_label: labelTahapDinamis(tahapAktif, rantaiInfo.rantai),
        approver_level: levelAktif,
        next_approver: nextInfo.node || null,
        next_terputus: Boolean(nextInfo.terputus),
        next_terputus_alasan: nextInfo.alasan || null,
        rantai_terputus: rantaiInfo.terputus,
        peringatan_atasan: rantaiInfo.terputusAlasan,
        rantai: rantaiInfo.rantai,
        pengaju,
        daftar_karyawan: daftarKaryawan,
        approval,
        lampiran,
        lampiran_list: lampiranList,
        izin_lain: izinLain,
    }
}

/** Ringkasan jumlah menunggu untuk atasan/manager berbasis `approver_nik`. */
export async function ringkasanApproval(conn, { peran, nik }) {
    const hasil = { atasan: { ijin: 0, lembur: 0, total: 0 }, manager: { ijin: 0, lembur: 0, total: 0 } }
    const nikStr = String(nik)
    if (peran === 'atasan' || !peran) {
        for (const key of ['ijin', 'lembur']) {
            const cfg = JENIS[key]
            const [r] = await conn.query(
                `SELECT COUNT(*) AS c FROM \`${cfg.header}\`
                 WHERE \`${cfg.status}\` = ? AND \`${cfg.approverNik}\` = ?`,
                [cfg.statusAwal, nikStr]
            )
            hasil.atasan[key] = Number(r[0].c)
        }
        hasil.atasan.total = hasil.atasan.ijin + hasil.atasan.lembur
    }
    if (peran === 'manager' || !peran) {
        for (const key of ['ijin', 'lembur']) {
            const cfg = JENIS[key]
            const [r] = await conn.query(
                `SELECT COUNT(*) AS c FROM \`${cfg.header}\`
                 WHERE \`${cfg.status}\` = ? AND \`${cfg.approverNik}\` = ?`,
                [cfg.statusSetelahAtasan, nikStr]
            )
            hasil.manager[key] = Number(r[0].c)
        }
        hasil.manager.total = hasil.manager.ijin + hasil.manager.lembur
    }
    return hasil
}

function normCapWaktu(v) {
    if (!v) return ''
    if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 19)
    return String(v).trim().replace(' ', 'T').slice(0, 19)
}

/**
 * Proses keputusan Atasan (tingkat 1..N) atau Manager. WAJIB dipanggil di dalam transaksi.
 */
export async function prosesKeputusan(
    conn,
    { peran, jenis, tiket, nik, aksi, alasan, catatan, niks, expected_diedit_pada, expected_hrd_ubah_pada }
) {
    const cfg = cfgJenis(jenis)
    if (!['atasan', 'manager'].includes(peran)) throw gagal('Peran approval tidak valid', 400)

    const aksiNorm = normalisasiAksi(aksi)
    if (!aksiNorm) throw gagal("Aksi harus 'setuju' atau 'tolak'", 400)

    let alasanNorm = null
    if (aksiNorm === 'tolak') {
        alasanNorm = normalisasiAlasanTolak(alasan)
        if (!alasanNorm) {
            throw gagal('Alasan penolakan wajib dipilih: Tidak Sesuai atau Melewati Jam', 400)
        }
    }

    const header = await ambilHeader(conn, cfg, tiket, true)
    const statusWajib = statusTahap(cfg, peran)
    if (String(header[cfg.status]) !== statusWajib) {
        throw gagal(
            `Pengajuan berstatus '${header[cfg.status]}' — tidak bisa diproses pada tahap ${peran}. ` +
                `Status yang diharapkan: '${statusWajib}'.`,
            409
        )
    }

    const nikStr = String(nik || '').trim()
    if (String(header[cfg.approverNik] || '') !== nikStr) {
        throw gagal('Pengajuan ini bukan giliran Anda untuk memproses', 403)
    }

    const dieditCol = cfg.key === 'ijin' ? 'pj_diedit_pada' : 'pl_diedit_pada'
    if (
        (expected_diedit_pada !== undefined &&
            normCapWaktu(expected_diedit_pada) !== normCapWaktu(header[dieditCol])) ||
        (expected_hrd_ubah_pada !== undefined &&
            normCapWaktu(expected_hrd_ubah_pada) !== normCapWaktu(header[cfg.hrdUbahPada]))
    ) {
        throw gagal(
            'Data pengajuan baru saja diperbarui. Salin catatan Anda bila perlu, lalu muat ulang data sebelum memproses.',
            409
        )
    }

    const dtl = await ambilDtl(conn, cfg, tiket, true)
    if (dtl.length === 0) throw gagal('Pengajuan tidak memiliki daftar karyawan', 400)
    const semuaNik = nikTiket(dtl, cfg)

    const levelAktif = Math.max(1, Number(header[cfg.approverLevel] || 1))
    const tahapSimpan = peran === 'manager' ? 'manager' : `atasan_${levelAktif}`
    const tahapCocok = tahapSimpan === 'atasan_1' ? ['atasan_1', 'atasan'] : [tahapSimpan]

    // NIK yang sudah ditolak pada jenjang sebelumnya tidak ikut diproses lagi.
    const [tolakSebelum] = await conn.query(
        `SELECT pa_nik FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ?
           AND pa_tahap NOT IN (${inClause(tahapCocok)}) AND pa_tahap <> 'hrd'
           AND pa_status = 2`,
        [cfg.key, tiket, ...tahapCocok]
    )
    const ditolakSebelumnya = new Set(tolakSebelum.map((r) => String(r.pa_nik)))
    const nikAktif = semuaNik.filter((n) => !ditolakSebelumnya.has(n))
    if (nikAktif.length === 0) {
        throw gagal(`Tidak ada karyawan aktif yang dapat diproses pada tahap ${tahapSimpan}`, 409)
    }

    const [sudah] = await conn.query(
        `SELECT pa_nik, pa_status FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap IN (${inClause(tahapCocok)})
         FOR UPDATE`,
        [cfg.key, tiket, ...tahapCocok]
    )
    const petaSudah = new Map(sudah.map((r) => [String(r.pa_nik), Number(r.pa_status)]))

    let dipilih
    if (Array.isArray(niks) && niks.length > 0) {
        dipilih = [...new Set(niks.map((n) => String(n || '').trim()).filter(Boolean))]
        if (dipilih.length === 0) throw gagal('Daftar NIK yang dipilih kosong', 400)
        const bukan = dipilih.filter((n) => !semuaNik.includes(n))
        if (bukan.length > 0) {
            throw gagal(`NIK tidak ada pada pengajuan ini: ${bukan.join(', ')}`, 400)
        }
        const sudahDitolakSebelum = dipilih.filter((n) => ditolakSebelumnya.has(n))
        if (sudahDitolakSebelum.length > 0) {
            throw gagal(
                `NIK ${sudahDitolakSebelum.join(', ')} sudah ditolak pada tahap sebelumnya`,
                409
            )
        }
    } else {
        dipilih = nikAktif.filter((n) => !petaSudah.has(n))
        if (dipilih.length === 0) {
            throw gagal(`Semua karyawan pada tahap ${tahapSimpan} sudah diputuskan`, 409)
        }
    }

    const statusBaru = aksiNorm === 'setuju' ? 1 : 2
    for (const n of dipilih) {
        const s = petaSudah.get(String(n))
        if (s && s !== statusBaru) {
            throw gagal(`NIK ${n} sudah diputuskan dengan hasil berbeda pada tahap ${tahapSimpan}`, 409)
        }
    }

    const catatanSimpan =
        aksiNorm === 'tolak'
            ? catatanPenolakan(alasanNorm, catatan)
            : potong(catatan, 200)

    for (const n of dipilih) {
        await conn.query(
            `INSERT INTO tpengajuan_approval
                (pa_jenis, pa_tiket, pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                pa_status = VALUES(pa_status),
                pa_alasan = VALUES(pa_alasan),
                pa_catatan = VALUES(pa_catatan),
                pa_by = VALUES(pa_by),
                pa_pada = CURRENT_TIMESTAMP`,
            [
                cfg.key,
                tiket,
                n,
                tahapSimpan,
                statusBaru,
                aksiNorm === 'tolak' ? alasanNorm.label : null,
                potong(catatan, 200) || null,
                potong(nikStr, 30),
            ]
        )
    }

    const [semuaKeputusanTahap] = await conn.query(
        `SELECT pa_nik, pa_status FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap IN (${inClause(tahapCocok)})`,
        [cfg.key, tiket, ...tahapCocok]
    )
    const petaAkhir = new Map(semuaKeputusanTahap.map((r) => [String(r.pa_nik), Number(r.pa_status)]))
    let setuju = 0
    let tolak = 0
    let sisa = 0
    for (const n of nikAktif) {
        const st = petaAkhir.get(n)
        if (st === 1) setuju++
        else if (st === 2) tolak++
        else sisa++
    }

    const total = nikAktif.length
    const lengkap = total > 0 && sisa === 0
    let statusHeader = header[cfg.status]
    let nextApprover = null
    let rantaiTerputus = false
    let terputusAlasan = null

    if (!lengkap) {
        // Keputusan parsial sudah tersimpan di tpengajuan_approval; header tetap pada approver saat ini.
    } else if (setuju === 0) {
        statusHeader = 'ditolak'
        await conn.query(
            `UPDATE \`${cfg.header}\`
             SET \`${cfg.status}\` = ?, \`${cfg.approverNik}\` = NULL
             WHERE \`${cfg.tiket}\` = ?`,
            [statusHeader, tiket]
        )
    } else if (peran === 'manager') {
        statusHeader = cfg.statusSetelahManager
        await conn.query(
            `UPDATE \`${cfg.header}\`
             SET \`${cfg.status}\` = ?, \`${cfg.approverNik}\` = NULL
             WHERE \`${cfg.tiket}\` = ?`,
            [statusHeader, tiket]
        )
    } else {
        const [prevBys] = await conn.query(
            `SELECT DISTINCT pa_by FROM tpengajuan_approval WHERE pa_jenis = ? AND pa_tiket = ?`,
            [cfg.key, tiket]
        )
        const hindari = new Set([
            ...semuaNik,
            nikStr,
            ...prevBys.map((r) => String(r.pa_by || '')).filter(Boolean),
        ])
        const next = await cariAtasanBerikutnya(conn, nikStr, hindari)

        if (next.node) {
            nextApprover = next.node
            statusHeader = next.node.is_manager ? cfg.statusSetelahAtasan : cfg.statusAwal
            await conn.query(
                `UPDATE \`${cfg.header}\`
                 SET \`${cfg.status}\` = ?, \`${cfg.approverNik}\` = ?, \`${cfg.approverLevel}\` = ?
                 WHERE \`${cfg.tiket}\` = ?`,
                [statusHeader, next.node.nik, levelAktif + 1, tiket]
            )
        } else {
            // Rantai terputus sebelum mencapai Manager: berhenti menunggu HRD mengatur atasan.
            rantaiTerputus = true
            terputusAlasan = next.alasan || 'Atasan tingkat berikutnya belum diatur/tidak aktif (hubungi HRD)'
            statusHeader = cfg.statusAwal
            await conn.query(
                `UPDATE \`${cfg.header}\`
                 SET \`${cfg.status}\` = ?, \`${cfg.approverNik}\` = NULL, \`${cfg.approverLevel}\` = ?
                 WHERE \`${cfg.tiket}\` = ?`,
                [statusHeader, levelAktif + 1, tiket]
            )
        }
    }

    const [batalRows] = await conn.query(
        `SELECT pa_catatan AS alasan FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap = 'batal'
         ORDER BY pa_pada DESC LIMIT 1`,
        [cfg.key, tiket]
    )

    return {
        batal_alasan: batalRows[0]?.alasan || null,
        jenis: cfg.key,
        tiket,
        tahap: tahapSimpan,
        aksi: aksiNorm,
        status: statusHeader,
        status_label: STATUS_LABEL[statusHeader] || statusHeader,
        lengkap,
        total_nik: total,
        disetujui: setuju,
        ditolak: tolak,
        sisa,
        diproses: dipilih,
        next_approver: nextApprover,
        rantai_terputus: rantaiTerputus,
        terputus_alasan: terputusAlasan,
        alasan: alasanNorm ? alasanNorm.label : null,
        catatan: catatanSimpan || null,
    }
}
