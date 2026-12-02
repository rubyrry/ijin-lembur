import {
    JENIS,
    STATUS_LABEL,
    normalisasiJenis,
    kolomTahap,
    gagal,
} from '../helpers/approvalConfig.js'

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

const TAHAP = ['atasan', 'manager', 'hrd']
const LABEL_TAHAP = { atasan: 'Atasan', manager: 'Manager', hrd: 'HRD' }

function inClause(values) {
    return values.map(() => '?').join(', ')
}

function teksTanggal(v) {
    return v ? String(v).slice(0, 10) : null
}

function labelTahap(t) {
    return LABEL_TAHAP[t] || t
}

/** Status ringkas satu tahap dari kolom header (bukan dari UI). */
function statusTahap(header, cfg, tahap) {
    const kolom = kolomTahap(cfg, tahap)
    const status = header[kolom.status]
    const oleh = header[kolom.by] || null
    const pada = header[kolom.tgl] || null
    const catatan = header[kolom.catatan] || null

    let kode = 'menunggu'
    if (Number(status) === 1) kode = 'disetujui'
    else if (Number(status) === 2) kode = 'ditolak'
    else if (oleh || pada) kode = 'sebagian'

    const label =
        kode === 'disetujui'
            ? 'Disetujui'
            : kode === 'ditolak'
              ? 'Ditolak'
              : kode === 'sebagian'
                ? 'Diproses sebagian'
                : 'Menunggu'

    return {
        tahap,
        label: labelTahap(tahap),
        status: kode,
        status_label: label,
        oleh_nik: oleh,
        pada,
        catatan,
    }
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
async function pastikanBolehLihat(conn, cfg, header, dtl, nik) {
    const nikLogin = String(nik || '')
    if (String(header[cfg.pengaju]) === nikLogin) return
    if (dtl.some((d) => String(d[cfg.nik]) === nikLogin)) return

    const [pengajuRows] = await conn.query(
        'SELECT kar_pab_kode AS pabrik, kar_nik_atasan AS atasan_nik FROM tkaryawan WHERE kar_Nik = ?',
        [header[cfg.pengaju]]
    )
    const pengaju = pengajuRows[0]
    if (pengaju) {
        if (String(pengaju.atasan_nik || '') === nikLogin) return
        if (Number(header[cfg.statusAtasan]) === 1) {
            const [mgr] = await conn.query(
                'SELECT 1 FROM tpabrik WHERE pab_kode = ? AND manager = ? LIMIT 1',
                [pengaju.pabrik, nikLogin]
            )
            if (mgr.length > 0) return
        }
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
                ? 'h.`pj_ij_tanggal` AS tanggal_mulai, h.`pj_ij_tanggal2` AS tanggal_akhir'
                : `(SELECT MIN(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_mulai,
                   (SELECT MAX(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS tanggal_akhir`

        const [rows] = await conn.query(
            `SELECT h.*, ${tanggalSelect},
                    ${cfg.key === 'ijin'
                        ? '(SELECT tj.ji_keterangan FROM tjenisijin tj WHERE tj.ji_id = h.pj_ji_id)'
                        : 'h.pl_jenis_kerja'} AS jenis_nama,
                    k.kar_nama AS pengaju_nama,
                    (SELECT COUNT(*) FROM \`${cfg.dtl}\` d WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS jumlah_karyawan,
                    (SELECT COUNT(*) FROM tpengajuan_approval a
                      WHERE a.pa_jenis = ? AND a.pa_tiket = h.\`${cfg.tiket}\`) AS jumlah_approval,
                    ${cfg.key === 'ijin'
                        ? `(SELECT d.pj_ij_nomor FROM tpengajuan_ijin_dtl d
                            WHERE d.pj_tiket = h.pj_tiket AND d.pj_ij_nomor IS NOT NULL LIMIT 1)`
                        : `(SELECT d.pl_lem_nomor FROM tpengajuan_lembur_dtl d
                            WHERE d.pl_tiket = h.pl_tiket AND d.pl_lem_nomor IS NOT NULL LIMIT 1)`} AS nomor_dokumen,
                    ${cfg.key === 'lembur'
                        ? `EXISTS(SELECT 1 FROM tpengajuan_lembur_dtl d
                            WHERE d.pl_tiket = h.pl_tiket AND d.pl_panggilan = 1)`
                        : '0'} AS ada_panggilan
             FROM \`${cfg.header}\` h
             LEFT JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
             WHERE ${where.join(' AND ')}
             ORDER BY h.\`${cfg.tanggalBuat}\` DESC
             LIMIT ?`,
            [cfg.key, ...params, batasAmbil]
        )

        for (const r of rows) {
            const statusHeader = String(r[cfg.status])
            hasil.push({
                jenis: cfg.key,
                jenis_label: cfg.label,
                tiket: r[cfg.tiket],
                tipe: r[cfg.tipe],
                status: statusHeader,
                status_label: STATUS_LABEL[statusHeader] || statusHeader,
                tanggal_buat: r[cfg.tanggalBuat],
                tanggal_mulai: teksTanggal(r.tanggal_mulai),
                tanggal_akhir: teksTanggal(r.tanggal_akhir),
                tanggal_pengajuan: teksTanggal(r[cfg.tanggal] || r.tanggal_mulai),
                pengaju_nik: r[cfg.pengaju],
                pengaju_nama: r.pengaju_nama,
                saya_pengaju: String(r[cfg.pengaju]) === String(nik),
                jumlah_karyawan: Number(r.jumlah_karyawan || 0),
                jenis_nama: r.jenis_nama || null,
                nomor_dokumen: r.nomor_dokumen || null,
                ada_panggilan: cfg.key === 'lembur' ? Boolean(r.ada_panggilan) : false,
                bisa_edit:
                    statusHeader === 'menunggu_atasan' &&
                    String(r[cfg.pengaju]) === String(nik) &&
                    Number(r.jumlah_approval || 0) === 0,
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

    await pastikanBolehLihat(conn, cfg, header, dtl, nik)

    const niks = [...new Set(dtl.map((d) => String(d[cfg.nik])))]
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
         WHERE pa_jenis = ? AND pa_tiket = ?
         GROUP BY pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by, pa_pada
         ORDER BY pa_pada ASC, FIELD(pa_tahap, 'atasan', 'manager', 'hrd')`,
        [cfg.key, nomorTiket]
    )
    const namaApprover = await petaNamaApprover(conn, keputusanRows.map((r) => r.pa_by))
    const keputusan = keputusanRows.map((r) => {
        const olehNik = String(r.pa_by || '')
        return {
            tahap: r.pa_tahap,
            tahap_label: labelTahap(r.pa_tahap),
            status: Number(r.pa_status) === 1 ? 'setuju' : 'tolak',
            status_label: Number(r.pa_status) === 1 ? 'Setuju' : 'Tolak',
            oleh_nik: olehNik || null,
            oleh_nama: namaApprover.get(olehNik) || olehNik || null,
            pada: r.pada,
            alasan: r.pa_alasan || null,
            catatan: r.pa_catatan || null,
            jumlah_nik: Number(r.jumlah_nik || 0),
            niks: String(r.niks || '').split(',').filter(Boolean),
        }
    })

    const tahapan = TAHAP.map((t) => statusTahap(header, cfg, t))
    for (const t of tahapan) {
        t.oleh_nama = t.oleh_nik ? namaApprover.get(String(t.oleh_nik)) || t.oleh_nik : null
    }

    /* ── Lampiran (hanya izin yang memiliki tabel lampiran) ── */
    let lampiran = null
    if (key === 'ijin') {
        const [lamp] = await conn.query(
            `SELECT lamp_id AS id, lamp_nama AS nama, lamp_mime AS mime, lamp_ukuran AS ukuran
             FROM tpengajuan_ijin_lampiran
             WHERE pj_tiket = ?
             ORDER BY lamp_id LIMIT 1`,
            [nomorTiket]
        )
        if (lamp[0]) {
            lampiran = {
                ...lamp[0],
                url: `/pengajuan/ijin/lampiran/${lamp[0].id}`,
            }
        }
    }

    const [jumlahApproval] = await conn.query(
        'SELECT COUNT(*) AS c FROM tpengajuan_approval WHERE pa_jenis = ? AND pa_tiket = ?',
        [cfg.key, nomorTiket]
    )
    const statusHeader = String(header[cfg.status])
    const bisaEdit =
        statusHeader === 'menunggu_atasan' &&
        String(header[cfg.pengaju]) === String(nik) &&
        Number(jumlahApproval[0].c) === 0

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
    if (key === 'ijin') {
        const [j] = await conn.query('SELECT ji_keterangan FROM tjenisijin WHERE ji_id = ?', [header.pj_ji_id])
        jenisNama = j[0]?.ji_keterangan || null
    } else {
        jenisNama = header.pl_jenis_kerja || null
    }

    return {
        jenis: cfg.key,
        jenis_label: cfg.label,
        jenis_nama: jenisNama,
        tiket: nomorTiket,
        ...header,
        status: statusHeader,
        status_label: STATUS_LABEL[statusHeader] || statusHeader,
        tanggal_mulai: tanggalMulai,
        tanggal_akhir: tanggalAkhir,
        pengaju_nama: pengajuRows[0]?.nama || null,
        daftar_karyawan: daftarKaryawan,
        tahapan,
        keputusan,
        lampiran,
        bisa_edit: bisaEdit,
        /** Untuk UI: label dokumen yang diterbitkan HRD. */
        label_dokumen: cfg.nomorDok,
    }
}
