import {
    JENIS,
    STATUS_LABEL,
    normalisasiJenis,
    gagal,
} from '../helpers/approvalConfig.js'
import {
    AUTO_ACC_PREFIX,
    isCatatanAutoAcc,
    telusuriRantaiTiket,
    susunTahapanDinamis,
    labelTahapDinamis,
    urutanTahap,
} from '../helpers/rantaiAtasan.js'
import { buatTokenTrackingIzin, verifikasiTokenTrackingIzin } from '../helpers/trackingToken.js'

/**
 * Tracking / riwayat pengajuan untuk karyawan.
 *
 * Sumber data 100% dari tabel pengajuan aktual + `tpengajuan_approval`:
 *   - daftar  : tiket di mana user adalah pengaju atau NIK terdaftar
 *   - detail  : header, daftar karyawan, tahapan Atasan/Manager/HRD,
 *               keputusan per aksi (nama approver, waktu, alasan/catatan),
 *               nomor dokumen, dan metadata lampiran.
 *
 * Tidak ada tabel baru. Tidak ada status dummy: semua label dihitung dari
 * kolom status/timestamp yang sudah dipakai approval Hari 2.
 */

function inClause(values) {
    return values.map(() => '?').join(', ')
}

function teksTanggal(v) {
    return v ? String(v).slice(0, 10) : null
}

async function ambilKaryawan(conn, niks) {
    if (niks.length === 0) return []
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                k.kar_dep_kode AS departemen, k.kar_jab_kode AS jabatan_kode,
                j.jab_nama AS jabatan, k.kar_bagian AS bagian, k.kar_status_aktif AS aktif
         FROM tkaryawan k
         LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
         WHERE k.kar_Nik IN (${inClause(niks)})`,
        niks
    )
    return rows
}

/** Nama approver: `pa_by` berisi NIK (atasan/manager) atau nama (HRD). */
async function petaNamaApprover(conn, nilai) {
    const kandidat = [...new Set(nilai.map((x) => String(x || '').trim()).filter(Boolean))]
    if (kandidat.length === 0) return new Map()
    const [rows] = await conn.query(
        `SELECT kar_Nik AS nik, kar_nama AS nama FROM tkaryawan WHERE kar_Nik IN (${inClause(kandidat)})`,
        kandidat
    )
    return new Map(rows.map((r) => [String(r.nik), r.nama]))
}

/**
 * Pastikan user berhak melihat tiket: pengaju, NIK terdaftar, atasan pengaju,
 * atau manager pabrik pengaju. Backend tetap sumber kebenaran; UI tidak
 * dipercaya.
 */
async function pastikanBolehLihat(conn, cfg, header, dtl, nik, rantaiInfo) {
    const nikLogin = String(nik || '')
    if (String(header[cfg.pengaju]) === nikLogin) return
    if (dtl.some((d) => String(d[cfg.nik]) === nikLogin)) return
    if (String(header[cfg.approverNik] || '') === nikLogin) return

    const [pernah] = await conn.query(
        'SELECT 1 FROM tpengajuan_approval WHERE pa_jenis = ? AND pa_tiket = ? AND pa_by = ? LIMIT 1',
        [cfg.key, header[cfg.tiket], nikLogin]
    )
    if (pernah.length > 0) return

    const nodeRantai = (rantaiInfo?.rantai || []).find((n) => String(n.nik) === nikLogin)
    if (nodeRantai) {
        const [hrdRows] = await conn.query(
            "SELECT 1 FROM tpengajuan_approval WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap = 'hrd' LIMIT 1",
            [cfg.key, header[cfg.tiket]]
        )
        const hrdSudahSentuh =
            hrdRows.length > 0 ||
            Boolean(header[cfg.hrdUbahPada]) ||
            ['menunggu_hrd', 'diterima', 'ditolak', 'sebagian'].includes(String(header[cfg.status]))
        const levelHeader = Number(header[cfg.approverLevel] || 1)
        if (hrdSudahSentuh || nodeRantai.level <= levelHeader) return
    }

    throw gagal('Anda tidak berhak melihat pengajuan ini', 403)
}

/** Daftar pengajuan yang melibatkan user (pengaju atau NIK terdaftar). */
export async function daftarTracking(conn, { nik, jenis, status, dari, sampai, page = 1, perPage = 30 }) {
    const key = jenis && String(jenis).toLowerCase() !== 'semua' ? normalisasiJenis(jenis) : null
    if (jenis && String(jenis).toLowerCase() !== 'semua' && !key) {
        throw gagal('Jenis harus ijin, lembur, atau semua', 400)
    }
    const hal = Math.max(1, parseInt(page, 10) || 1)
    const per = Math.min(100, Math.max(1, parseInt(perPage, 10) || 30))
    const daftar = key ? [JENIS[key]] : [JENIS.ijin, JENIS.lembur]
    const tglDari = /^\d{4}-\d{2}-\d{2}$/.test(String(dari || '')) ? String(dari) : ''
    const tglSampai = /^\d{4}-\d{2}-\d{2}$/.test(String(sampai || '')) ? String(sampai) : ''

    let total = 0
    const batasAmbil = hal * per
    const hasil = []
    for (const cfg of daftar) {
        const where = [
            `(h.\`${cfg.pengaju}\` = ? OR EXISTS (
                SELECT 1 FROM \`${cfg.dtl}\` d
                WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\` AND d.\`${cfg.nik}\` = ?
            ))`,
        ]
        const params = [String(nik), String(nik)]
        if (status && String(status).trim() !== '' && String(status).trim() !== 'all') {
            where.push(`h.\`${cfg.status}\` = ?`)
            params.push(String(status).trim())
        }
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

        const [cnt] = await conn.query(
            `SELECT COUNT(*) AS c FROM \`${cfg.header}\` h WHERE ${where.join(' AND ')}`,
            params
        )
        total += Number(cnt[0]?.c || 0)

        const tanggalSelect =
            cfg.key === 'ijin'
                ? 'h.`pj_ij_tanggal` AS tanggal_mulai, h.`pj_ij_tanggal2` AS tanggal_akhir, NULL AS tanggal_list'
                : `(SELECT MIN(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_mulai,
                   (SELECT MAX(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_akhir,
                   (SELECT GROUP_CONCAT(DISTINCT DATE_FORMAT(dt.\`pl_tanggal\`, '%Y-%m-%d') ORDER BY dt.\`pl_tanggal\` SEPARATOR ',') FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_list`

        const [rows] = await conn.query(
            `SELECT h.*, ${tanggalSelect},
                    ${cfg.key === 'ijin'
                        ? '(SELECT tj.ji_keterangan FROM tjenisijin tj WHERE tj.ji_id = h.pj_ji_id)'
                        : 'h.pl_jenis_kerja'} AS jenis_nama,
                    k.kar_nama AS pengaju_nama,
                    (SELECT COUNT(DISTINCT d.\`${cfg.nik}\`) FROM \`${cfg.dtl}\` d WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS jumlah_karyawan,
                    (SELECT COUNT(*) FROM tpengajuan_approval a
                      WHERE a.pa_jenis = ? AND a.pa_tiket = h.\`${cfg.tiket}\` AND a.pa_tahap <> 'batal'
                        AND (a.pa_catatan IS NULL OR a.pa_catatan NOT LIKE ?)) AS jumlah_approval,
                    ${cfg.key === 'ijin'
                        ? `(SELECT d.pj_ij_nomor FROM tpengajuan_ijin_dtl d
                            WHERE d.pj_tiket = h.pj_tiket AND d.pj_ij_nomor IS NOT NULL LIMIT 1)`
                        : `(SELECT d.pl_lem_nomor FROM tpengajuan_lembur_dtl d
                            WHERE d.pl_tiket = h.pl_tiket AND d.pl_lem_nomor IS NOT NULL LIMIT 1)`} AS nomor_dokumen,
                    ${cfg.key === 'lembur'
                        ? `EXISTS(SELECT 1 FROM tpengajuan_lembur_dtl d
                            WHERE d.pl_tiket = h.pl_tiket AND d.pl_panggilan = 1)`
                        : '0'} AS ada_panggilan,
                    ${cfg.key === 'lembur'
                        ? `EXISTS(SELECT 1 FROM tpengajuan_lembur_dtl d
                            WHERE d.pl_tiket = h.pl_tiket AND COALESCE(d.pl_panggilan, 0) = 0)`
                        : '0'} AS ada_biasa,
                    EXISTS(SELECT 1 FROM tpengajuan_approval pb
                            WHERE pb.pa_jenis = ? AND pb.pa_tiket = h.\`${cfg.tiket}\`
                              AND pb.pa_tahap = 'batal'
                              AND COALESCE(pb.pa_by, '') <> COALESCE(h.\`${cfg.pengaju}\`, '')) AS dibatalkan_oleh_hrd
             FROM \`${cfg.header}\` h
             LEFT JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
             WHERE ${where.join(' AND ')}
             ORDER BY h.\`${cfg.tanggalBuat}\` DESC
             LIMIT ?`,
            [cfg.key, `${AUTO_ACC_PREFIX}%`, cfg.key, ...params, batasAmbil]
        )

        for (const r of rows) {
            const statusHeader = String(r[cfg.status])
            const batalHrd = statusHeader === 'dibatalkan' && Boolean(r.dibatalkan_oleh_hrd)
            const statusLabel =
                statusHeader === 'dibatalkan'
                    ? (batalHrd ? 'Dibatalkan oleh HRD' : 'Dibatalkan oleh Pengaju')
                    : (STATUS_LABEL[statusHeader] || statusHeader)
            hasil.push({
                jenis: cfg.key,
                jenis_label: cfg.label,
                tiket: r[cfg.tiket],
                tipe: r[cfg.tipe],
                status: statusHeader,
                status_label: statusLabel,
                dibatalkan_oleh_hrd: batalHrd,
                tanggal_buat: r[cfg.tanggalBuat],
                tanggal_mulai: teksTanggal(r.tanggal_mulai),
                tanggal_akhir: teksTanggal(r.tanggal_akhir),
                tanggal_list: r.tanggal_list ? String(r.tanggal_list).split(',').filter(Boolean) : null,
                tanggal_pengajuan: teksTanggal(r[cfg.tanggal] || r.tanggal_mulai),
                pengaju_nik: r[cfg.pengaju],
                pengaju_nama: r.pengaju_nama,
                saya_pengaju: String(r[cfg.pengaju]) === String(nik),
                jumlah_karyawan: Number(r.jumlah_karyawan || 0),
                jenis_nama: r.jenis_nama || null,
                nomor_dokumen: r.nomor_dokumen || null,
                ada_panggilan: cfg.key === 'lembur' ? Boolean(r.ada_panggilan) : false,
                ada_biasa: cfg.key === 'lembur' ? Boolean(r.ada_biasa) : false,
                bisa_edit:
                    ['menunggu_atasan', 'menunggu_manager'].includes(statusHeader) &&
                    String(r[cfg.pengaju]) === String(nik) &&
                    Number(r.jumlah_approval || 0) === 0 &&
                    !r[cfg.hrdUbahPada],
            })
        }
    }

    hasil.sort((a, b) => String(b.tanggal_buat || '').localeCompare(String(a.tanggal_buat || '')))
    const mulai = (hal - 1) * per
    return {
        rows: hasil.slice(mulai, mulai + per),
        pagination: { page: hal, per_page: per, total, last_page: Math.max(1, Math.ceil(total / per)) },
    }
}

/** Detail tracking satu tiket + timeline keputusan aktual. */
export async function detailTracking(conn, { nik, jenis, tiket }) {
    const key = normalisasiJenis(jenis)
    if (!key) throw gagal('Jenis harus ijin atau lembur', 400)
    const cfg = JENIS[key]
    const nomorTiket = String(tiket || '').trim()
    if (!nomorTiket) throw gagal('Nomor tiket wajib diisi', 400)

    const [hrows] = await conn.query(
        `SELECT * FROM \`${cfg.header}\` WHERE \`${cfg.tiket}\` = ? LIMIT 1`,
        [nomorTiket]
    )
    if (hrows.length === 0) throw gagal(`Pengajuan ${cfg.label} ${nomorTiket} tidak ditemukan`, 404)
    const header = hrows[0]

    const [dtl] = await conn.query(
        `SELECT * FROM \`${cfg.dtl}\` WHERE \`${cfg.tiket}\` = ? ORDER BY \`${cfg.nik}\``,
        [nomorTiket]
    )
    if (dtl.length === 0) throw gagal('Pengajuan tidak memiliki daftar karyawan', 400)

    const niks = [...new Set(dtl.map((d) => String(d[cfg.nik])))]
    const rantaiInfo = await telusuriRantaiTiket(conn, header[cfg.pengaju], niks)
    await pastikanBolehLihat(conn, cfg, header, dtl, nik, rantaiInfo)

    const karyawan = await ambilKaryawan(conn, niks)
    const peta = new Map(karyawan.map((k) => [String(k.nik), k]))

    /* ── Daftar karyawan + rincian + nomor dokumen ── */
    let daftarKaryawan
    if (key === 'lembur') {
        const petaRincian = new Map()
        for (const d of dtl) {
            const n = String(d[cfg.nik])
            if (!petaRincian.has(n)) petaRincian.set(n, [])
            petaRincian.get(n).push({
                tanggal: teksTanggal(d.pl_tanggal),
                jam_mulai: d.pl_jammulai,
                jam_akhir: d.pl_jamakhir,
                keterangan: d.pl_keterangan || '',
                panggilan: Number(d.pl_panggilan) === 1,
                hari_libur: Number(d.pl_hari_libur) === 1,
                nomor_dokumen: d.pl_lem_nomor || null,
            })
        }
        daftarKaryawan = [...petaRincian.entries()].map(([n, rincian]) => {
            const k = peta.get(n) || {}
            return {
                nik: n,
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
            const n = String(d[cfg.nik])
            const k = peta.get(n) || {}
            return {
                nik: n,
                nama: k.nama || null,
                pabrik: k.pabrik || null,
                departemen: k.departemen || null,
                jabatan: k.jabatan || null,
                bagian: k.bagian || null,
                nomor_dokumen: d.pj_ij_nomor || null,
                rincian: [
                    {
                        tanggal: teksTanggal(header.pj_ij_tanggal),
                        jam_mulai: header.pj_jam,
                        jam_akhir: header.pj_jam2,
                        keterangan: '',
                        panggilan: false,
                        nomor_dokumen: d.pj_ij_nomor || null,
                    },
                ],
            }
        })
    }

    /* ── Keputusan aktual per aksi (group per detik + tahap + hasil) ── */
    const [keputusanRows] = await conn.query(
        `SELECT pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by,
                DATE_FORMAT(pa_pada, '%Y-%m-%d %H:%i:%s') AS pada,
                COUNT(*) AS jumlah_nik,
                GROUP_CONCAT(pa_nik ORDER BY pa_nik SEPARATOR ',') AS niks
         FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap <> 'batal'
         GROUP BY pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by, pa_pada
         ORDER BY pa_pada ASC`,
        [cfg.key, nomorTiket]
    )
    const [batalRows] = await conn.query(
        `SELECT pa_catatan AS alasan, pa_by AS oleh, DATE_FORMAT(pa_pada, '%Y-%m-%d %H:%i:%s') AS pada
         FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap = 'batal'
         ORDER BY pa_pada DESC LIMIT 1`,
        [cfg.key, nomorTiket]
    )
    keputusanRows.sort(
        (a, b) =>
            String(a.pada || '').localeCompare(String(b.pada || '')) ||
            urutanTahap(a.pa_tahap) - urutanTahap(b.pa_tahap)
    )
    const namaApprover = await petaNamaApprover(
        conn,
        keputusanRows.map((r) => r.pa_by)
    )
    const keputusan = keputusanRows.map((r) => {
        const olehNik = String(r.pa_by || '')
        const autoAcc = Number(r.pa_status) === 1 && isCatatanAutoAcc(r.pa_catatan)
        return {
            tahap: r.pa_tahap,
            tahap_label: labelTahapDinamis(r.pa_tahap, rantaiInfo.rantai),
            status: Number(r.pa_status) === 1 ? 'setuju' : 'tolak',
            status_label: Number(r.pa_status) === 1 ? (autoAcc ? 'Disetujui otomatis' : 'Setuju') : 'Tolak',
            oleh_nik: olehNik || null,
            oleh_nama: namaApprover.get(olehNik) || olehNik || null,
            pada: r.pada,
            alasan: r.pa_alasan || null,
            catatan: r.pa_catatan || null,
            jumlah_nik: Number(r.jumlah_nik || 0),
            niks: String(r.niks || '').split(',').filter(Boolean),
        }
    })

    const tahapan = susunTahapanDinamis(
        header,
        cfg,
        rantaiInfo,
        keputusan,
        namaApprover,
        niks.length
    )

    /* ── Lampiran (mendukung multi-foto via tpengajuan_ijin_lampiran_link) ── */
    let lampiran = null
    let lampiranList = []
    if (key === 'ijin') {
        const [lamp] = await conn.query(
            `SELECT l.lamp_id AS id, l.lamp_nama AS nama, l.lamp_mime AS mime, l.lamp_ukuran AS ukuran
             FROM tpengajuan_ijin_lampiran_link lk
             INNER JOIN tpengajuan_ijin_lampiran l ON l.lamp_id = lk.lamp_id
             WHERE lk.pj_tiket = ?
             ORDER BY l.lamp_id`,
            [nomorTiket]
        )
        lampiranList = lamp.map((x) => ({
            ...x,
            url: `/pengajuan/ijin/lampiran/${x.id}`,
        }))
        lampiran = lampiranList[0] || null
    }

    const [jumlahApproval] = await conn.query(
        `SELECT COUNT(*) AS c FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap <> 'batal'
           AND (pa_catatan IS NULL OR pa_catatan NOT LIKE ?)`,
        [cfg.key, nomorTiket, `${AUTO_ACC_PREFIX}%`]
    )
    const statusHeader = String(header[cfg.status])
    const bisaEdit =
        ['menunggu_atasan', 'menunggu_manager'].includes(statusHeader) &&
        String(header[cfg.pengaju]) === String(nik) &&
        Number(jumlahApproval[0].c) === 0 &&
        !header[cfg.hrdUbahPada]
    const approverNik = header[cfg.approverNik] ? String(header[cfg.approverNik]) : null
    const approverNode = approverNik
        ? rantaiInfo.rantai.find((n) => String(n.nik) === approverNik) || null
        : null

    // Rentang tanggal: izin dari header, lembur dari rincian (satu tiket bisa
    // memuat beberapa tanggal).
    const semuaTanggal = daftarKaryawan
        .flatMap((k) => (k.rincian || []).map((r) => teksTanggal(r.tanggal)))
        .filter(Boolean)
        .sort()
    const tanggalMulai = key === 'lembur' ? semuaTanggal[0] || null : teksTanggal(header[cfg.tanggal] || null)
    const tanggalAkhir =
        key === 'lembur'
            ? semuaTanggal[semuaTanggal.length - 1] || null
            : teksTanggal(header[cfg.tanggal2] || header[cfg.tanggal] || null)

    const [pengajuRows] = await conn.query(
        'SELECT kar_nama AS nama FROM tkaryawan WHERE kar_Nik = ? LIMIT 1',
        [header[cfg.pengaju]]
    )

    let jenisNama = null
    let keteranganHrd = null
    if (key === 'ijin') {
        const [[j], [ketRows]] = await Promise.all([
            conn.query('SELECT ji_keterangan FROM tjenisijin WHERE ji_id = ?', [header.pj_ji_id]),
            conn.query(
                'SELECT ij_keterangan FROM tijin WHERE no_tiket = ? AND ij_keterangan IS NOT NULL LIMIT 1',
                [nomorTiket]
            ),
        ])
        jenisNama = j[0]?.ji_keterangan || null
        if (ketRows[0] && ketRows[0].ij_keterangan !== null && ketRows[0].ij_keterangan !== undefined) {
            keteranganHrd = Number(ketRows[0].ij_keterangan)
        }
    } else {
        jenisNama = header.pl_jenis_kerja || null
    }

    return {
        jenis: cfg.key,
        jenis_label: cfg.label,
        jenis_nama: jenisNama,
        keterangan_hrd: keteranganHrd,
        tiket: nomorTiket,
        ...header,
        status: statusHeader,
        status_label:
            statusHeader === 'dibatalkan'
                ? (batalRows[0]?.oleh && String(batalRows[0].oleh) !== String(header[cfg.pengaju] || '')
                    ? 'Dibatalkan oleh HRD'
                    : 'Dibatalkan oleh Pengaju')
                : (STATUS_LABEL[statusHeader] || statusHeader),
        batal_alasan: batalRows[0]?.alasan || null,
        batal_oleh: batalRows[0]?.oleh || null,
        dibatalkan_oleh_hrd: Boolean(
            batalRows[0]?.oleh && String(batalRows[0].oleh) !== String(header[cfg.pengaju] || '')
        ),
        batal_pada: batalRows[0]?.pada || null,
        tanggal_mulai: tanggalMulai,
        tanggal_akhir: tanggalAkhir,
        pengaju_nama: pengajuRows[0]?.nama || null,
        daftar_karyawan: daftarKaryawan,
        tahapan,
        keputusan,
        lampiran,
        lampiran_list: lampiranList,
        bisa_edit: bisaEdit,
        approver_saat_ini: approverNode
            ? {
                  nik: approverNode.nik,
                  nama: approverNode.nama,
                  jabatan: approverNode.jab_nama,
                  jenkel: approverNode.jenkel,
                  is_manager: approverNode.is_manager,
              }
            : null,
        rantai_terputus: rantaiInfo.terputus,
        peringatan_atasan: rantaiInfo.terputusAlasan,
        /** Untuk UI: label dokumen yang diterbitkan HRD. */
        label_dokumen: cfg.nomorDok,
        ...(key === 'ijin' ? { tracking_token: buatTokenTrackingIzin(nomorTiket) } : {}),
    }
}

function toIsoLokal(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function tambahHariIso(iso, tambah) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''))
    if (!m) return null
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + tambah)
    return toIsoLokal(d)
}

function formatJamPublik(v) {
    const s = String(v || '').trim().slice(0, 5)
    return s && s !== '00:00' ? s : null
}

/**
 * Tracking publik terbatas untuk pemindaian QR Satpam (tanpa login).
 * Hanya mengembalikan informasi verifikasi gerbang; berlaku sampai H+1 tanggal akhir izin.
 */
export async function detailTrackingPublikIzin(conn, token) {
    const tiket = verifikasiTokenTrackingIzin(token)
    if (!tiket) throw gagal('Tautan tracking tidak valid', 404)

    const [hRows] = await conn.query(
        `SELECT h.pj_tiket, h.pj_status, h.pj_tipe, h.pj_pengaju_nik,
                h.pj_tanggal_buat, h.pj_ij_tanggal, h.pj_ij_tanggal2, h.pj_jam, h.pj_jam2,
                j.ji_keterangan AS jenis_nama
         FROM tpengajuan_ijin h
         LEFT JOIN tjenisijin j ON j.ji_id = h.pj_ji_id
         WHERE h.pj_tiket = ?
         LIMIT 1`,
        [tiket]
    )
    const header = hRows[0]
    if (!header) throw gagal('Data pengajuan izin tidak ditemukan', 404)

    const [dtlRows] = await conn.query(
        `SELECT d.pj_nik AS nik, d.pj_ij_nomor AS nomor_dokumen,
                k.kar_nama AS nama, p.pab_nama AS pabrik_nama, k.kar_pab_kode AS pabrik,
                dep.dep_nama AS departemen_nama, k.kar_dep_kode AS departemen
         FROM tpengajuan_ijin_dtl d
         LEFT JOIN tkaryawan k ON k.kar_Nik = d.pj_nik
         LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
         LEFT JOIN tdepartemen dep ON dep.dep_kode = k.kar_dep_kode
         WHERE d.pj_tiket = ?
         ORDER BY d.pj_nik`,
        [tiket]
    )

    const tanggalMulai = teksTanggal(header.pj_ij_tanggal)
    const tanggalAkhir = teksTanggal(header.pj_ij_tanggal2) || tanggalMulai
    const tanggalList = []

    const berlakuSampai = tambahHariIso(tanggalAkhir, 1)
    const hariIni = toIsoLokal(new Date())
    if (berlakuSampai && hariIni > berlakuSampai) {
        throw gagal('Tautan sudah kedaluwarsa / tidak berlaku', 410)
    }

    const karyawanMap = new Map()
    const dokSet = new Set()
    for (const r of dtlRows) {
        const nik = String(r.nik || '').trim()
        if (nik && !karyawanMap.has(nik)) {
            karyawanMap.set(nik, {
                nik,
                nama: r.nama || nik,
                pabrik: r.pabrik_nama || r.pabrik || '-',
                departemen: r.departemen_nama || r.departemen || '-',
            })
        }
        const dok = String(r.nomor_dokumen || '').trim()
        if (dok) dokSet.add(dok)
    }

    const status = String(header.pj_status || '')
    let statusLabel = STATUS_LABEL[status] || status
    if (status === 'dibatalkan') {
        const [batalRows] = await conn.query(
            `SELECT pa_by AS oleh FROM tpengajuan_approval
             WHERE pa_jenis = 'ijin' AND pa_tiket = ? AND pa_tahap = 'batal'
             ORDER BY pa_id DESC LIMIT 1`,
            [tiket]
        )
        const olehHrd =
            batalRows[0]?.oleh && String(batalRows[0].oleh) !== String(header.pj_pengaju_nik || '')
        statusLabel = olehHrd ? 'Dibatalkan oleh HRD' : 'Dibatalkan oleh Pengaju'
    }

    return {
        tiket: header.pj_tiket,
        nomor_dokumen: [...dokSet],
        status,
        status_label: statusLabel,
        tipe: header.pj_tipe || 'mandiri',
        jenis_izin: header.jenis_nama || 'Izin',
        tanggal_mulai: tanggalMulai,
        tanggal_akhir: tanggalAkhir,
        tanggal_list: tanggalList,
        jam_mulai: formatJamPublik(header.pj_jam),
        jam_selesai: formatJamPublik(header.pj_jam2),
        waktu_pengajuan: header.pj_tanggal_buat || null,
        berlaku_sampai: berlakuSampai,
        karyawan: [...karyawanMap.values()],
        dicek_pada: new Date().toISOString(),
    }
}
