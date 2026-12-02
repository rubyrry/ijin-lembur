import { JENIS, STATUS_LABEL } from '../helpers/approvalConfig.js'

/**
 * Notifikasi TURUNAN (derived) tanpa tabel baru.
 *
 * Sumber:
 *   1. Header pengajuan berstatus menunggu_atasan / menunggu_manager
 *      → notifikasi + badge untuk atasan/manager yang bertanggung jawab.
 *   2. Baris `tpengajuan_approval` (jejak keputusan Hari 2)
 *      → notifikasi untuk pengaju dan SETIAP NIK yang terdaftar pada tiket.
 *
 * Deduplikasi: satu item per (jenis, tiket, tahap, hasil). Partial approval
 * berulang pada tahap yang sama digabung, sehingga tidak ada notifikasi ganda.
 * Batas umur: hanya notifikasi 30 hari terakhir yang dikirim (dan dihitung
 * dalam badge). Status "sudah dibaca" TIDAK disimpan di database; frontend
 * menyimpan daftar id notifikasi yang sudah dibuka di localStorage. Ini bukan
 * real-time — frontend melakukan polling 30 detik.
 */

const LABEL_TAHAP = { atasan: 'Atasan', manager: 'Manager', hrd: 'HRD' }
const TAHAP_URUT = { atasan: 1, manager: 2, hrd: 3 }

function labelTahap(t) {
    return LABEL_TAHAP[t] || t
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

/** Item pengajuan yang masih menunggu keputusan user (atasan/manager). */
async function itemPending(conn, { peran, nik, cfg }) {
    const status = peran === 'atasan' ? cfg.statusAwal : cfg.statusSetelahAtasan
    const syarat =
        peran === 'atasan'
            ? 'k.kar_nik_atasan = ?'
            : `p.manager = ? AND h.\`${cfg.statusAtasan}\` = 1`

    const [cnt] = await conn.query(
        `SELECT COUNT(*) AS c
         FROM \`${cfg.header}\` h
         INNER JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
         ${peran === 'manager' ? 'INNER JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode' : ''}
         WHERE h.\`${cfg.status}\` = ? AND ${syarat}
            AND ${cfg.tanggalBuat} >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,
        [status, String(nik)]
    )

    const tanggalSelect =
        cfg.key === 'ijin'
            ? 'h.`pj_ij_tanggal` AS tanggal_mulai, h.`pj_ij_tanggal2` AS tanggal_akhir'
            : `(SELECT MIN(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_mulai,
               (SELECT MAX(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_akhir`

    const [rows] = await conn.query(
        `SELECT h.\`${cfg.tiket}\` AS tiket, h.\`${cfg.pengaju}\` AS pengaju_nik,
                h.\`${cfg.tanggalBuat}\` AS tanggal_buat, h.\`${cfg.status}\` AS status,
                ${tanggalSelect}, k.kar_nama AS pengaju_nama,
                p.manager AS manager_nik,
                (SELECT COUNT(*) FROM \`${cfg.dtl}\` d WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS jumlah_karyawan
         FROM \`${cfg.header}\` h
         INNER JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
         ${peran === 'manager' ? 'INNER JOIN' : 'LEFT JOIN'} tpabrik p ON p.pab_kode = k.kar_pab_kode
         WHERE h.\`${cfg.status}\` = ? AND ${syarat}
         AND ${cfg.tanggalBuat} >= DATE_SUB(NOW(), INTERVAL 30 DAY)
          ORDER BY h.\`${cfg.tanggalBuat}\` DESC
         LIMIT 30`,
        [status, String(nik)]
    )

    const items = rows.map((r) => {
        const atasanSekaligusManager =
            peran === 'atasan' && String(r.manager_nik || '').trim() === String(nik)
        const peranLabel = atasanSekaligusManager ? 'Atasan / Manager' : labelTahap(peran)
        return {
            id: `pending:${peran}:${cfg.key}:${r.tiket}`,
            kategori: 'pending',
            peran,
            peran_label: peranLabel,
            atasan_sekaligus_manager: atasanSekaligusManager,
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
        }
    })

    return { jumlah: Number(cnt[0].c || 0), items }
}

/** Item keputusan untuk pengaju & semua NIK yang terdaftar. */
async function itemKeputusan(conn, { nik, cfg }) {
    const [rows] = await conn.query(
        `SELECT a.pa_tiket AS tiket, a.pa_tahap AS tahap, a.pa_status AS status,
                MAX(a.pa_pada) AS pada,
                COUNT(*) AS jumlah_nik,
                MAX(a.pa_alasan) AS alasan,
                MAX(a.pa_catatan) AS catatan,
                GROUP_CONCAT(DISTINCT a.pa_by ORDER BY a.pa_by SEPARATOR ',') AS oleh,
                h.\`${cfg.pengaju}\` AS pengaju_nik,
                h.\`${cfg.status}\` AS status_header,
                k.kar_nama AS pengaju_nama
         FROM tpengajuan_approval a
         INNER JOIN \`${cfg.header}\` h ON h.\`${cfg.tiket}\` = a.pa_tiket
         LEFT JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
         WHERE a.pa_jenis = ?
           AND a.pa_pada >= DATE_SUB(NOW(), INTERVAL 30 DAY)
           AND (h.\`${cfg.pengaju}\` = ?
                OR EXISTS (SELECT 1 FROM \`${cfg.dtl}\` d
                           WHERE d.\`${cfg.tiket}\` = a.pa_tiket AND d.\`${cfg.nik}\` = ?))
         GROUP BY a.pa_jenis, a.pa_tiket, a.pa_tahap, a.pa_status,
                  h.\`${cfg.pengaju}\`, h.\`${cfg.status}\`, k.kar_nama
         ORDER BY pada DESC
         LIMIT 40`,
        [cfg.key, String(nik), String(nik)]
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
        const untuk = String(r.pengaju_nik) === String(nik) ? 'pengaju' : 'peserta'

        let nomorDokumen = null
        if (Number(r.status_header) === 1 || String(r.tahap) === 'hrd') {
            if (setuju) {
                const [dok] = await conn.query(
                    cfg.key === 'ijin'
                        ? `SELECT pj_ij_nomor AS nomor FROM tpengajuan_ijin_dtl
                           WHERE pj_tiket = ? AND pj_ij_nomor IS NOT NULL LIMIT 1`
                        : `SELECT pl_lem_nomor AS nomor FROM tpengajuan_lembur_dtl
                           WHERE pl_tiket = ? AND pl_lem_nomor IS NOT NULL LIMIT 1`,
                    [r.tiket]
                )
                nomorDokumen = dok[0]?.nomor || null
            }
        }

        const alasanBersih = String(r.alasan || '').replace(/^[12]\.\s*/, '').trim()
        const catatanBersih = String(r.catatan || '').replace(/^[12]\.\s*/, '').trim()

        let pesan = setuju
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

        const judul = setuju
            ? `${tahap} menyetujui pengajuan ${cfg.label}`
            : `${tahap} menolak pengajuan ${cfg.label}`

        items.push({
            id: `keputusan:${cfg.key}:${r.tiket}:${r.tahap}:${r.status}`,
            kategori: 'keputusan',
            peran: r.tahap,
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

export async function daftarNotifikasi(conn, { nik }) {
    const nikLogin = String(nik || '')
    const [roleRows] = await conn.query(
        `SELECT
            EXISTS(SELECT 1 FROM tkaryawan WHERE kar_nik_atasan = ? AND kar_status_aktif = 1) AS atasan,
            EXISTS(SELECT 1 FROM tpabrik WHERE manager = ?) AS manager`,
        [nikLogin, nikLogin]
    )
    const punyaAtasan = Number(roleRows[0]?.atasan) === 1
    const punyaManager = Number(roleRows[0]?.manager) === 1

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
        items.push(...(await itemKeputusan(conn, { nik: nikLogin, cfg: JENIS[key] })))
    }

    // Urutkan terbaru dulu; pending memakai tanggal_buat sebagai `pada`.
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

/** Ekspor untuk pengujian/ekspektasi UI. */
export { TAHAP_URUT }
