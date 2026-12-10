import { JENIS, STATUS_LABEL } from '../helpers/approvalConfig.js'
import { daftarBawahanRantai, isJabatanManager, labelTahapDinamis } from '../helpers/rantaiAtasan.js'

/**
 * Notifikasi TURUNAN (derived) tanpa tabel baru.
 *
 * Sumber:
 *   1. Header pengajuan yang sedang menunggu giliran user (`approver_nik = nik`)
 *      -> notifikasi + badge untuk atasan (tingkat 1..N) atau manager.
 *   2. Baris `tpengajuan_approval`
 *      -> notifikasi untuk pengaju & semua NIK terdaftar, serta seluruh atasan/manager
 *         pada rantai saat HRD menyetujui/menolak langsung.
 *   3. Jejak ubah data HRD (`*_hrd_ubah_pada`)
 *      -> notifikasi untuk pengaju, peserta, dan seluruh atasan/manager pada rantai.
 */

const LABEL_TAHAP = { atasan: 'Atasan', manager: 'Manager', hrd: 'HRD' }
const TAHAP_URUT = { atasan: 1, manager: 50, hrd: 99 }

function labelTahap(t) {
    return LABEL_TAHAP[t] || labelTahapDinamis(t)
}

function inClause(values) {
    return values.map(() => '?').join(', ')
}

async function petaNama(conn, nilai) {
    const kandidat = [...new Set(nilai.map((x) => String(x || '').trim()).filter(Boolean))]
    if (kandidat.length === 0) return new Map()
    const [rows] = await conn.query(
        `SELECT kar_Nik AS nik, kar_nama AS nama FROM tkaryawan WHERE kar_Nik IN (${inClause(kandidat)})`,
        kandidat
    )
    return new Map(rows.map((r) => [String(r.nik), r.nama]))
}

/** Item pengajuan yang masih menunggu giliran user (atasan tingkat 1..N / manager). */
async function itemPending(conn, { peran, nik, cfg }) {
    const status = peran === 'atasan' ? cfg.statusAwal : cfg.statusSetelahAtasan
    const nikStr = String(nik)

    const [cnt] = await conn.query(
        `SELECT COUNT(*) AS c
         FROM \`${cfg.header}\` h
         WHERE h.\`${cfg.status}\` = ? AND h.\`${cfg.approverNik}\` = ?
           AND h.\`${cfg.tanggalBuat}\` >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,
        [status, nikStr]
    )

    const tanggalSelect =
        cfg.key === 'ijin'
            ? 'h.`pj_ij_tanggal` AS tanggal_mulai, h.`pj_ij_tanggal2` AS tanggal_akhir'
            : `(SELECT MIN(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_mulai,
               (SELECT MAX(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_akhir`

    const [rows] = await conn.query(
        `SELECT h.\`${cfg.tiket}\` AS tiket, h.\`${cfg.pengaju}\` AS pengaju_nik,
                h.\`${cfg.tanggalBuat}\` AS tanggal_buat, h.\`${cfg.status}\` AS status,
                h.\`${cfg.approverLevel}\` AS approver_level,
                ${tanggalSelect}, k.kar_nama AS pengaju_nama,
                (SELECT COUNT(DISTINCT d.\`${cfg.nik}\`) FROM \`${cfg.dtl}\` d WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS jumlah_karyawan
         FROM \`${cfg.header}\` h
         INNER JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
         WHERE h.\`${cfg.status}\` = ? AND h.\`${cfg.approverNik}\` = ?
           AND h.\`${cfg.tanggalBuat}\` >= DATE_SUB(NOW(), INTERVAL 30 DAY)
         ORDER BY h.\`${cfg.tanggalBuat}\` DESC
         LIMIT 30`,
        [status, nikStr]
    )

    const peranLabel = peran === 'manager' ? 'Manager' : 'Atasan'
    const items = rows.map((r) => ({
        id: `pending:${peran}:${cfg.key}:${r.tiket}:${r.approver_level || 1}`,
        kategori: 'pending',
        peran,
        peran_label: peranLabel,
        approver_level: Number(r.approver_level || 1),
        jenis: cfg.key,
        jenis_label: cfg.label,
        tiket: r.tiket,
        status: r.status,
        status_label: STATUS_LABEL[r.status] || r.status,
        judul: `Pengajuan ${cfg.label} menunggu persetujuan Anda sebagai ${peranLabel}`,
        pesan: `${r.pengaju_nama || r.pengaju_nik} · ${Number(r.jumlah_karyawan)} karyawan`,
        pengaju_nik: r.pengaju_nik,
        pengaju_nama: r.pengaju_nama,
        jumlah_karyawan: Number(r.jumlah_karyawan),
        tanggal_mulai: r.tanggal_mulai ? String(r.tanggal_mulai).slice(0, 10) : null,
        tanggal_akhir: r.tanggal_akhir ? String(r.tanggal_akhir).slice(0, 10) : null,
        pada: r.tanggal_buat,
        untuk: 'approver',
        tautan: `/approval/${peran}/${cfg.key}/${r.tiket}`,
    }))

    return { jumlah: Number(cnt[0].c || 0), items }
}

function peranPenerimaRantai(r, nik, isMgrUser) {
    const n = String(nik)
    if (String(r.pengaju_nik) === n) return 'pengaju'
    if (Number(r.adalah_peserta) === 1) return 'peserta'
    return isMgrUser ? 'manager' : 'atasan'
}

/** Item keputusan untuk pengaju, peserta terkait (`pa_nik`), serta rantai atasan/manager saat HRD bypass. */
async function itemKeputusan(conn, { nik, cfg, bawahanList, isMgrUser }) {
    const nikStr = String(nik)
    const bawahanCond = bawahanList.length
        ? `h.\`${cfg.pengaju}\` IN (${inClause(bawahanList)})`
        : '0 = 1'
    const pengajuMgrSql =
        "(UPPER(COALESCE(k.kar_jab_kode, '')) IN ('MGR', 'DIR') OR UPPER(COALESCE(jb.jab_nama, '')) LIKE '%MANAGER%' OR UPPER(COALESCE(jb.jab_nama, '')) LIKE '%DIREKTUR%')"
    const adaAtasanSql = `EXISTS (SELECT 1 FROM tpengajuan_approval pa0
        WHERE pa0.pa_jenis = ? AND pa0.pa_tiket = a.pa_tiket
          AND (pa0.pa_tahap = 'atasan' OR pa0.pa_tahap LIKE 'atasan_%')
          AND pa0.pa_status = 1)`
    const adaManagerSql = `EXISTS (SELECT 1 FROM tpengajuan_approval pm
        WHERE pm.pa_jenis = ? AND pm.pa_tiket = a.pa_tiket
          AND pm.pa_tahap = 'manager' AND pm.pa_status = 1)`
    const params = [
        cfg.key,
        cfg.key,
        nikStr,
        cfg.key,
        nikStr,
        nikStr,
        nikStr,
        cfg.key,
        ...bawahanList,
        cfg.key,
        nikStr,
    ]

    const [rows] = await conn.query(
        `SELECT a.pa_tiket AS tiket, a.pa_tahap AS tahap, a.pa_status AS status,
                MAX(a.pa_pada) AS pada,
                COUNT(*) AS jumlah_nik,
                MAX(a.pa_alasan) AS alasan,
                MAX(a.pa_catatan) AS catatan,
                GROUP_CONCAT(DISTINCT a.pa_by ORDER BY a.pa_by SEPARATOR ',') AS oleh,
                h.\`${cfg.pengaju}\` AS pengaju_nik,
                h.\`${cfg.status}\` AS status_header,
                k.kar_nama AS pengaju_nama,
                ${pengajuMgrSql} AS pengaju_manager,
                ${adaAtasanSql} AS ada_atasan,
                ${adaManagerSql} AS ada_manager,
                EXISTS (SELECT 1 FROM \`${cfg.dtl}\` d
                        WHERE d.\`${cfg.tiket}\` = a.pa_tiket AND d.\`${cfg.nik}\` = ?) AS adalah_peserta
         FROM tpengajuan_approval a
         INNER JOIN \`${cfg.header}\` h ON h.\`${cfg.tiket}\` = a.pa_tiket
         LEFT JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
         LEFT JOIN tjabatan jb ON jb.jab_kode = k.kar_jab_kode
         WHERE a.pa_jenis = ?
           AND a.pa_tahap <> 'batal'
           AND COALESCE(a.pa_by, '') <> ?
           AND a.pa_pada >= DATE_SUB(NOW(), INTERVAL 30 DAY)
           AND (h.\`${cfg.pengaju}\` = ?
                OR a.pa_nik = ?
                OR (a.pa_tahap = 'hrd'
                    AND NOT ${pengajuMgrSql}
                    AND NOT ${adaManagerSql}
                    AND (${bawahanCond}
                         OR EXISTS (SELECT 1 FROM tpengajuan_approval ap
                                    WHERE ap.pa_jenis = ? AND ap.pa_tiket = a.pa_tiket AND ap.pa_by = ?))))
         GROUP BY a.pa_jenis, a.pa_tiket, a.pa_tahap, a.pa_status,
                  h.\`${cfg.pengaju}\`, h.\`${cfg.status}\`,
                  k.kar_nama, k.kar_jab_kode, jb.jab_nama
         ORDER BY pada DESC
         LIMIT 40`,
        params
    )
    if (rows.length === 0) return []

    const nama = await petaNama(conn, rows.flatMap((r) => String(r.oleh || '').split(',')))

    const items = []
    for (const r of rows) {
        const setuju = Number(r.status) === 1
        const tahap = labelTahap(r.tahap)
        const olehList = String(r.oleh || '')
            .split(',')
            .filter(Boolean)
            .map((x) => nama.get(String(x)) || String(x))
        const oleh = olehList.join(', ') || 'HRD'
        const untuk = peranPenerimaRantai(r, nikStr, isMgrUser)
        const pengajuMgr = Number(r.pengaju_manager) === 1
        const lewatiAtasan = !pengajuMgr && Number(r.ada_atasan) !== 1
        const lewatiManager = !pengajuMgr && Number(r.ada_manager) !== 1
        const langsungHrd = String(r.tahap) === 'hrd' && lewatiManager
        const tanpaTahap = !langsungHrd
            ? null
            : lewatiAtasan
                ? 'Atasan/Manager'
                : 'Manager'

        let nomorDokumen = null
        if (Number(r.status_header) === 1 || String(r.tahap) === 'hrd') {
            if (setuju) {
                const dokCol = cfg.key === 'ijin' ? 'pj_ij_nomor' : 'pl_lem_nomor'
                const filterNik = untuk === 'peserta' ? `AND \`${cfg.nik}\` = ?` : ''
                const dokParams = untuk === 'peserta' ? [r.tiket, nikStr] : [r.tiket]
                const [dok] = await conn.query(
                    `SELECT \`${dokCol}\` AS nomor FROM \`${cfg.dtl}\`
                     WHERE \`${cfg.tiket}\` = ? ${filterNik} AND \`${dokCol}\` IS NOT NULL LIMIT 1`,
                    dokParams
                )
                nomorDokumen = dok[0]?.nomor || null
            }
        }

        const alasanBersih = String(r.alasan || '').replace(/^[12]\.\s*/, '').trim()
        const catatanBersih = String(r.catatan || '').replace(/^[12]\.\s*/, '').trim()

        let pesan = langsungHrd
            ? `${setuju ? 'Disetujui' : 'Ditolak'} langsung oleh ${oleh} (tanpa melalui ${tanpaTahap}).`
            : setuju
                ? `Disetujui oleh ${oleh}.`
                : `Ditolak oleh ${oleh}.`
        if (!setuju) {
            if (alasanBersih) pesan += ` Alasan: ${alasanBersih}.`
            if (catatanBersih) pesan += ` Catatan: ${catatanBersih}`
        } else if (nomorDokumen) {
            pesan += ` Dokumen ${nomorDokumen} terbit.`
        } else if (catatanBersih) {
            pesan += ` Catatan: ${catatanBersih}`
        }

        const judul = langsungHrd
            ? `HRD ${setuju ? 'menyetujui' : 'menolak'} langsung pengajuan ${cfg.label}`
            : setuju
                ? `${tahap} menyetujui pengajuan ${cfg.label}`
                : `${tahap} menolak pengajuan ${cfg.label}`

        items.push({
            id: `keputusan:${cfg.key}:${r.tiket}:${r.tahap}:${r.status}`,
            kategori: 'keputusan',
            peran: r.tahap,
            langsung_hrd: langsungHrd,
            tanpa_tahap: tanpaTahap,
            jenis: cfg.key,
            jenis_label: cfg.label,
            tiket: r.tiket,
            status: setuju ? 'disetujui' : 'ditolak',
            status_label: setuju ? 'Disetujui' : 'Ditolak',
            judul,
            pesan,
            oleh,
            alasan: alasanBersih || null,
            catatan: catatanBersih || null,
            nomor_dokumen: nomorDokumen,
            jumlah_nik: Number(r.jumlah_nik || 0),
            pengaju_nik: r.pengaju_nik,
            pengaju_nama: r.pengaju_nama,
            pada: r.pada,
            untuk,
            tautan: `/riwayat/pengajuan/${cfg.key}/${r.tiket}`,
        })
    }
    return items
}

/** Item perubahan/verifikasi data oleh HRD untuk pengaju, peserta, approver aktif, dan yang sudah memproses. */
async function itemUbahHrd(conn, { nik, cfg, isMgrUser }) {
    const nikStr = String(nik)
    let rows
    try {
        ;[rows] = await conn.query(
            `SELECT h.\`${cfg.tiket}\` AS tiket,
                    h.\`${cfg.pengaju}\` AS pengaju_nik,
                    h.\`${cfg.hrdUbahBy}\` AS oleh,
                    DATE_FORMAT(h.\`${cfg.hrdUbahPada}\`, '%Y-%m-%d %H:%i:%s') AS pada,
                    h.\`${cfg.hrdUbahRingkasan}\` AS ringkasan,
                    k.kar_nama AS pengaju_nama,
                    EXISTS (SELECT 1 FROM \`${cfg.dtl}\` d
                            WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\` AND d.\`${cfg.nik}\` = ?) AS adalah_peserta
             FROM \`${cfg.header}\` h
             LEFT JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
             WHERE h.\`${cfg.hrdUbahPada}\` IS NOT NULL
               AND h.\`${cfg.hrdUbahPada}\` >= DATE_SUB(NOW(), INTERVAL 30 DAY)
               AND (h.\`${cfg.pengaju}\` = ?
                    OR EXISTS (SELECT 1 FROM \`${cfg.dtl}\` d
                               WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\` AND d.\`${cfg.nik}\` = ?)
                    OR h.\`${cfg.approverNik}\` = ?
                    OR EXISTS (SELECT 1 FROM tpengajuan_approval ap
                               WHERE ap.pa_jenis = ? AND ap.pa_tiket = h.\`${cfg.tiket}\`
                                 AND ap.pa_by = ? AND ap.pa_tahap <> 'batal'))
             ORDER BY h.\`${cfg.hrdUbahPada}\` DESC
             LIMIT 30`,
            [nikStr, nikStr, nikStr, nikStr, cfg.key, nikStr]
        )
    } catch (err) {
        if (err?.code === 'ER_BAD_FIELD_ERROR') return []
        throw err
    }
    if (rows.length === 0) return []

    const nama = await petaNama(conn, rows.map((r) => r.oleh))

    return rows.map((r) => {
        const olehRaw = String(r.oleh || '').trim()
        const oleh = nama.get(olehRaw) || olehRaw || 'HRD'
        const ringkasan = String(r.ringkasan || '').trim()
        const untuk = peranPenerimaRantai(r, nikStr, isMgrUser)
        return {
            id: `hrd-ubah:${cfg.key}:${r.tiket}:${r.pada}`,
            kategori: 'verifikasi_hrd',
            peran: 'hrd',
            jenis: cfg.key,
            jenis_label: cfg.label,
            tiket: r.tiket,
            status: 'diubah_hrd',
            status_label: 'Diperbarui HRD',
            judul: `HRD memperbarui data pengajuan ${cfg.label}`,
            pesan: ringkasan
                ? `Diperbarui oleh ${oleh}. ${ringkasan}`
                : `Data pengajuan diverifikasi/diperbarui oleh ${oleh}.`,
            oleh,
            ringkasan: ringkasan || null,
            pengaju_nik: r.pengaju_nik,
            pengaju_nama: r.pengaju_nama,
            pada: r.pada,
            untuk,
            tautan: `/riwayat/pengajuan/${cfg.key}/${r.tiket}`,
        }
    })
}

/** Item penghapusan/pembatalan pengajuan oleh HRD untuk pengaju, peserta, approver aktif, dan yang sudah memproses. */
async function itemDihapusHrd(conn, { nik, cfg, isMgrUser }) {
    const nikStr = String(nik)
    const [rows] = await conn.query(
        `SELECT a.pa_tiket AS tiket,
                a.pa_by AS oleh,
                a.pa_catatan AS alasan,
                DATE_FORMAT(a.pa_pada, '%Y-%m-%d %H:%i:%s') AS pada,
                h.\`${cfg.pengaju}\` AS pengaju_nik,
                k.kar_nama AS pengaju_nama,
                EXISTS (SELECT 1 FROM \`${cfg.dtl}\` d
                        WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\` AND d.\`${cfg.nik}\` = ?) AS adalah_peserta
         FROM tpengajuan_approval a
         INNER JOIN \`${cfg.header}\` h ON h.\`${cfg.tiket}\` = a.pa_tiket
         LEFT JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
         WHERE a.pa_jenis = ?
           AND a.pa_tahap = 'batal'
           AND COALESCE(a.pa_by, '') <> COALESCE(h.\`${cfg.pengaju}\`, '')
           AND a.pa_pada >= DATE_SUB(NOW(), INTERVAL 30 DAY)
           AND (h.\`${cfg.pengaju}\` = ?
                OR EXISTS (SELECT 1 FROM \`${cfg.dtl}\` d
                           WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\` AND d.\`${cfg.nik}\` = ?)
                OR h.\`${cfg.approverNik}\` = ?
                OR EXISTS (SELECT 1 FROM tpengajuan_approval ap
                           WHERE ap.pa_jenis = ? AND ap.pa_tiket = h.\`${cfg.tiket}\`
                             AND ap.pa_by = ? AND ap.pa_tahap <> 'batal'))
         ORDER BY a.pa_pada DESC
         LIMIT 30`,
        [nikStr, cfg.key, nikStr, nikStr, nikStr, cfg.key, nikStr]
    )
    if (rows.length === 0) return []

    const nama = await petaNama(conn, rows.map((r) => r.oleh))

    return rows.map((r) => {
        const olehRaw = String(r.oleh || '').trim()
        const oleh = nama.get(olehRaw) || olehRaw || 'HRD'
        const alasan = String(r.alasan || '').trim()
        const untuk = peranPenerimaRantai(r, nikStr, isMgrUser)
        const tautan =
            untuk === 'pengaju' || untuk === 'peserta'
                ? `/riwayat/pengajuan/${cfg.key}/${r.tiket}`
                : `/persetujuan/${cfg.key}/${r.tiket}`
        return {
            id: `batal-hrd:${cfg.key}:${r.tiket}:${r.pada}`,
            kategori: 'batal_hrd',
            peran: 'hrd',
            jenis: cfg.key,
            jenis_label: cfg.label,
            tiket: r.tiket,
            status: 'dibatalkan',
            status_label: 'Dibatalkan oleh HRD',
            judul: `Pengajuan ${cfg.label} dibatalkan oleh HRD`,
            pesan: alasan
                ? `Dibatalkan oleh ${oleh}. Alasan: ${alasan}`
                : `Pengajuan ini dibatalkan oleh ${oleh}.`,
            oleh,
            alasan: alasan || null,
            pengaju_nik: r.pengaju_nik,
            pengaju_nama: r.pengaju_nama,
            pada: r.pada,
            untuk,
            tautan,
        }
    })
}

/** Item notifikasi bagi peserta yang namanya diajukan oleh orang lain (non-auto-ACC agar tidak duplikat). */
async function itemDiajukanOlehLain(conn, { nik, cfg }) {
    const nikStr = String(nik)
    const [rows] = await conn.query(
        `SELECT h.\`${cfg.tiket}\` AS tiket,
                h.\`${cfg.pengaju}\` AS pengaju_nik,
                k.kar_nama AS pengaju_nama,
                DATE_FORMAT(h.\`${cfg.tanggalBuat}\`, '%Y-%m-%d %H:%i:%s') AS pada
         FROM \`${cfg.header}\` h
         LEFT JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
         WHERE h.\`${cfg.pengaju}\` <> ?
           AND h.\`${cfg.status}\` <> 'dibatalkan'
           AND h.\`${cfg.tanggalBuat}\` >= DATE_SUB(NOW(), INTERVAL 30 DAY)
           AND EXISTS (SELECT 1 FROM \`${cfg.dtl}\` d
                       WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\` AND d.\`${cfg.nik}\` = ?)
           AND NOT EXISTS (SELECT 1 FROM tpengajuan_approval a
                           WHERE a.pa_jenis = ? AND a.pa_tiket = h.\`${cfg.tiket}\`
                             AND a.pa_nik = ? AND a.pa_by = h.\`${cfg.pengaju}\`
                             AND a.pa_status = 1 AND a.pa_catatan LIKE 'Disetujui otomatis (%')
         ORDER BY h.\`${cfg.tanggalBuat}\` DESC
         LIMIT 30`,
        [nikStr, nikStr, cfg.key, nikStr]
    )
    return rows.map((r) => ({
        id: `diajukan:${cfg.key}:${r.tiket}`,
        kategori: 'diajukan',
        peran: 'pengaju',
        jenis: cfg.key,
        jenis_label: cfg.label,
        tiket: r.tiket,
        status: 'diajukan',
        status_label: 'Diajukan',
        judul: `Pengajuan ${cfg.label} dibuatkan untuk Anda`,
        pesan: `Diajukan oleh ${r.pengaju_nama || r.pengaju_nik}.`,
        oleh: r.pengaju_nama || r.pengaju_nik,
        pengaju_nik: r.pengaju_nik,
        pengaju_nama: r.pengaju_nama,
        pada: r.pada,
        untuk: 'peserta',
        tautan: `/riwayat/pengajuan/${cfg.key}/${r.tiket}`,
    }))
}

export async function daftarNotifikasi(conn, { nik }) {
    const nikLogin = String(nik || '')
    const [[userRows], [subRows], bawahanList] = await Promise.all([
        conn.query(
            `SELECT k.kar_jab_kode AS jab_kode, j.jab_nama AS jab_nama
             FROM tkaryawan k
             LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
             WHERE k.kar_Nik = ? LIMIT 1`,
            [nikLogin]
        ),
        conn.query(
            'SELECT 1 FROM tkaryawan WHERE kar_nik_atasan = ? AND kar_status_aktif = 1 LIMIT 1',
            [nikLogin]
        ),
        daftarBawahanRantai(conn, nikLogin),
    ])

    const isMgrUser = isJabatanManager(userRows[0])
    const punyaBawahan = subRows.length > 0 || bawahanList.length > 0
    const punyaAtasan = punyaBawahan && !isMgrUser
    const punyaManager = punyaBawahan && isMgrUser

    const badge = { atasan: 0, manager: 0, total: 0 }
    const items = []

    if (punyaAtasan) {
        for (const key of ['ijin', 'lembur']) {
            const hasil = await itemPending(conn, { peran: 'atasan', nik: nikLogin, cfg: JENIS[key] })
            badge.atasan += hasil.jumlah
            items.push(...hasil.items)
        }
    }
    if (punyaManager) {
        for (const key of ['ijin', 'lembur']) {
            const hasil = await itemPending(conn, { peran: 'manager', nik: nikLogin, cfg: JENIS[key] })
            badge.manager += hasil.jumlah
            items.push(...hasil.items)
        }
    }
    badge.total = badge.atasan + badge.manager

    for (const key of ['ijin', 'lembur']) {
        items.push(...(await itemDiajukanOlehLain(conn, { nik: nikLogin, cfg: JENIS[key] })))
        items.push(...(await itemKeputusan(conn, { nik: nikLogin, cfg: JENIS[key], bawahanList, isMgrUser })))
        items.push(...(await itemUbahHrd(conn, { nik: nikLogin, cfg: JENIS[key], isMgrUser })))
        items.push(...(await itemDihapusHrd(conn, { nik: nikLogin, cfg: JENIS[key], isMgrUser })))
    }

    items.sort((a, b) => String(b.pada || '').localeCompare(String(a.pada || '')))

    return {
        roles: { atasan: punyaAtasan, manager: punyaManager },
        badge,
        items,
        batas_hari: 30,
        polling_detik: 30,
        catatan:
            'Notifikasi dihitung dari data pengajuan & jejak approval aktual, ' +
            'hanya 30 hari terakhir. Status sudah dibaca disimpan di perangkat. ' +
            'Pembaruan memakai polling 30 detik, bukan real-time.',
    }
}

export { TAHAP_URUT }
