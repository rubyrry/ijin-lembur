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
    kolomTahap,
} from '../helpers/approvalConfig.js'

/**
 * Service approval Atasan & Manager.
 *
 * Keputusan disimpan per NIK di tpengajuan_approval. Status header hanya
 * berpindah ke tahap berikutnya setelah SEMUA NIK pada tiket disetujui pada
 * tahap tersebut. Ini memungkinkan approval "pilih karyawan" (checkbox)
 * tanpa mengubah skema header.
 *
 * Semua fungsi yang mengubah data menerima `conn` yang sudah berada di dalam
 * transaksi (controller yang commit/rollback). Header selalu dikunci dengan
 * SELECT ... FOR UPDATE agar dua approval bersamaan tidak memproses tiket
 * yang sama dua kali.
 */

const STATUS_IZIN = ['menunggu_atasan', 'menunggu_manager', 'menunggu_hrd', 'diterima', 'ditolak']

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

/** Semua NIK pada tiket (dari detail). */
function nikTiket(dtl, cfg) {
    return dtl.map((d) => String(d[cfg.nik]))
}

/** Riwayat keputusan per NIK untuk satu tiket. */
export async function ambilApproval(conn, jenis, tiket) {
    const [rows] = await conn.query(
        `SELECT a.pa_nik, k.kar_nama AS pa_nama, a.pa_tahap, a.pa_status,
                a.pa_alasan, a.pa_catatan, a.pa_by, b.kar_nama AS pa_by_nama, a.pa_pada
         FROM tpengajuan_approval a
         LEFT JOIN tkaryawan k ON k.kar_Nik = a.pa_nik
         LEFT JOIN tkaryawan b ON b.kar_Nik = a.pa_by
         WHERE a.pa_jenis = ? AND a.pa_tiket = ?
         ORDER BY a.pa_tahap, a.pa_nik`,
        [jenis, tiket]
    )
    return rows
}

/** Validasi hak Atasan: pengaju tiket harus bawahan langsung NIK login. */
async function pastikanAtasan(conn, cfg, header, nikLogin) {
    const [rows] = await conn.query(
        'SELECT kar_Nik AS nik, kar_nama AS nama, kar_nik_atasan AS atasan_nik FROM tkaryawan WHERE kar_Nik = ?',
        [header[cfg.pengaju]]
    )
    if (rows.length === 0) throw gagal('Data pengaju tidak ditemukan', 404)
    const pengaju = rows[0]
    if (String(pengaju.atasan_nik || '') !== String(nikLogin)) {
        throw gagal('Pengajuan ini bukan tanggung jawab Anda sebagai atasan', 403)
    }
    return pengaju
}

/** Validasi hak Manager: pengaju & SEMUA NIK berada di pabrik yang di-manage. */
async function pastikanManager(conn, cfg, header, dtl, nikLogin) {
    const [pabrik] = await conn.query('SELECT pab_kode FROM tpabrik WHERE manager = ?', [nikLogin])
    const dikelola = new Set(pabrik.map((r) => String(r.pab_kode)))
    if (dikelola.size === 0) {
        throw gagal('Anda tidak terdaftar sebagai manager unit/pabrik mana pun', 403)
    }

    const semuaNik = [...new Set([header[cfg.pengaju], ...nikTiket(dtl, cfg)])]
    const karyawan = await ambilKaryawan(conn, semuaNik)
    const peta = new Map(karyawan.map((k) => [String(k.nik), k]))
    const luar = []
    for (const nik of semuaNik) {
        const k = peta.get(String(nik))
        if (!k) throw gagal(`NIK ${nik} tidak ditemukan pada master karyawan`, 400)
        if (!dikelola.has(String(k.pabrik))) luar.push(`${nik} (${k.pabrik || '-'})`)
    }
    if (luar.length > 0) {
        throw gagal(
            `Pengajuan memuat karyawan di luar unit yang Anda manage: ${luar.join(', ')}`,
            403
        )
    }
    return { pabrik: [...dikelola] }
}

/** Ambil nama pabrik + pengaju + manager unit untuk list/detail. */
async function infoPengaju(conn, cfg, header) {
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                p.pab_nama AS pabrik_nama, k.kar_nik_atasan AS atasan_nik,
                p.manager AS manager_nik, m.kar_nama AS manager_nama, m.kar_jenkel AS manager_jenkel
         FROM tkaryawan k
         LEFT JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
         LEFT JOIN tkaryawan m ON m.kar_Nik = p.manager
         WHERE k.kar_Nik = ?`,
        [header[cfg.pengaju]]
    )
    return rows[0] || null
}

/** Query daftar pengajuan untuk atasan/manager. */
export async function daftarApproval(conn, { peran, jenis, nik, status, dari, sampai, page = 1, perPage = 20 }) {
    const cfg = cfgJenis(jenis)
    const hal = Math.max(1, parseInt(page, 10) || 1)
    const per = Math.min(100, Math.max(1, parseInt(perPage, 10) || 20))
    const offset = (hal - 1) * per

    const defaultStatus = peran === 'atasan' ? cfg.statusAwal : cfg.statusSetelahAtasan
    const statusFilter = String(status || '').trim()
    const pakaiStatus = statusFilter && statusFilter !== 'all' ? statusFilter : defaultStatus
    if (!STATUS_IZIN.includes(pakaiStatus)) throw gagal('Status tidak valid', 400)

    const where = [`h.\`${cfg.status}\` = ?`]
    const params = [pakaiStatus]

    if (peran === 'atasan') {
        where.push('k.kar_nik_atasan = ?')
        params.push(String(nik))
    } else if (peran === 'manager') {
        // Manager hanya melihat pengajuan karyawan di pabrik/unitnya yang sudah di-ACC atasan.
        where.push('p.manager = ?')
        params.push(String(nik))
        where.push(`h.\`${cfg.statusAtasan}\` = 1`)
    } else {
        throw gagal('Peran approval tidak valid', 400)
    }

    if (String(status || '').trim() === 'all') {
        where.shift()
        params.shift()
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

    // Rentang tanggal untuk daftar: izin memakai kolom header, lembur diambil
    // dari detail karena satu tiket bisa memuat beberapa tanggal.
    const tanggalSelect =
        cfg.key === 'ijin'
            ? 'h.`pj_ij_tanggal` AS tanggal_mulai, h.`pj_ij_tanggal2` AS tanggal_akhir'
            : `(SELECT MIN(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`pl_tiket\` = h.\`${cfg.tiket}\`) AS tanggal_mulai,
               (SELECT MAX(dt.\`pl_tanggal\`) FROM \`${cfg.dtl}\` dt WHERE dt.\`pl_tiket\` = h.\`${cfg.tiket}\`) AS tanggal_akhir`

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
                p.pab_nama AS pengaju_pabrik_nama, p.manager AS pengaju_manager_nik,
                (SELECT COUNT(*) FROM \`${cfg.dtl}\` d WHERE d.\`${cfg.tiket}\` = h.\`${cfg.tiket}\`) AS jumlah_karyawan,
                (SELECT COUNT(*) FROM tpengajuan_approval a
                  WHERE a.pa_jenis = ? AND a.pa_tiket = h.\`${cfg.tiket}\`
                    AND a.pa_tahap = ? AND a.pa_status = 1) AS jumlah_disetujui,
                (SELECT COUNT(*) FROM tpengajuan_approval a
                  WHERE a.pa_jenis = ? AND a.pa_tiket = h.\`${cfg.tiket}\`
                    AND a.pa_tahap = ? AND a.pa_status = 2) AS jumlah_ditolak,
                ${cfg.key === 'lembur'
                    ? `EXISTS(SELECT 1 FROM tpengajuan_lembur_dtl d
                        WHERE d.pl_tiket = h.pl_tiket AND d.pl_panggilan = 1)`
                    : '0'} AS ada_panggilan
         FROM \`${cfg.header}\` h ${joinPengaju}
         WHERE ${where.join(' AND ')}
         ORDER BY h.\`${cfg.tanggalBuat}\` DESC
         LIMIT ? OFFSET ?`,
        [cfg.key, peran, cfg.key, peran, ...params, per, offset]
    )

    for (const r of rows) {
        r[`${cfg.status}_label`] = STATUS_LABEL[r[cfg.status]] || r[cfg.status]
        r.ada_panggilan = cfg.key === 'lembur' ? Boolean(r.ada_panggilan) : false
        r.atasan_sekaligus_manager =
            peran === 'atasan' && String(r.pengaju_manager_nik || '').trim() === String(nik)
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

/** Detail pengajuan + daftar karyawan + jejak approval. */
export async function detailApproval(conn, { peran, jenis, tiket, nik }) {
    const cfg = cfgJenis(jenis)
    const header = await ambilHeader(conn, cfg, tiket)
    const dtl = await ambilDtl(conn, cfg, tiket)

    if (peran === 'atasan') {
        await pastikanAtasan(conn, cfg, header, nik)
    } else if (peran === 'manager') {
        await pastikanManager(conn, cfg, header, dtl, nik)
        if (Number(header[cfg.statusAtasan]) !== 1) {
            throw gagal('Pengajuan ini belum disetujui atasan', 403)
        }
    } else if (peran !== 'hrd') {
        throw gagal('Peran approval tidak valid', 400)
    }
    const pengaju = await infoPengaju(conn, cfg, header)

    const karyawan = await ambilKaryawan(conn, nikTiket(dtl, cfg))
    const peta = new Map(karyawan.map((k) => [String(k.nik), k]))

    /**
     * Lembur: detail berisi satu baris per NIK per tanggal (PK gabungan), jadi
     * daftar karyawan harus digabung per NIK dan rincian tanggal/jam dikirim
     * terpisah agar UI bisa menampilkannya tanpa duplikasi checkbox.
     */
    let daftarKaryawan
    if (jenis === 'lembur') {
        const petaRincian = new Map()
        for (const d of dtl) {
            const nik = String(d[cfg.nik])
            if (!petaRincian.has(nik)) petaRincian.set(nik, [])
            petaRincian.get(nik).push({
                tanggal: d.pl_tanggal || null,
                jam_mulai: d.pl_jammulai || null,
                jam_akhir: d.pl_jamakhir || null,
                keterangan: d.pl_keterangan || '',
                panggilan: Number(d.pl_panggilan) === 1,
                nomor_dokumen: d.pl_lem_nomor || null,
            })
        }
        daftarKaryawan = [...petaRincian.entries()].map(([nik, rincian]) => {
            const k = peta.get(nik) || {}
            return {
                nik,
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
                        // Tabel detail izin tidak menyimpan tanggal/jam; nilainya
                        // ada di header pengajuan.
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

    // Lampiran hanya tersedia untuk izin (tabel tpengajuan_ijin_lampiran).
    // Disertakan agar halaman approval dapat menampilkan bukti (mis. surat dokter).
    let lampiran = null
    if (jenis === 'ijin') {
        const [lamp] = await conn.query(
            `SELECT lamp_id AS id, lamp_nama AS nama, lamp_mime AS mime, lamp_ukuran AS ukuran
             FROM tpengajuan_ijin_lampiran
             WHERE pj_tiket = ?
             ORDER BY lamp_id LIMIT 1`,
            [tiket]
        )
        if (lamp[0]) {
            lampiran = {
                ...lamp[0],
                url: `/pengajuan/ijin/lampiran/${lamp[0].id}`,
            }
        }
    }

    return {
        ...header,
        jenis_nama: jenisNama,
        status_label: STATUS_LABEL[header[cfg.status]] || header[cfg.status],
        pengaju,
        daftar_karyawan: daftarKaryawan,
        approval: await ambilApproval(conn, cfg.key, tiket),
        lampiran,
    }
}

/** Ringkasan jumlah menunggu untuk atasan/manager. */
export async function ringkasanApproval(conn, { peran, nik }) {
    const hasil = { atasan: { ijin: 0, lembur: 0, total: 0 }, manager: { ijin: 0, lembur: 0, total: 0 } }
    if (peran === 'atasan' || !peran) {
        for (const key of ['ijin', 'lembur']) {
            const cfg = JENIS[key]
            const [r] = await conn.query(
                `SELECT COUNT(*) AS c FROM \`${cfg.header}\` h
                 INNER JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
                 WHERE h.\`${cfg.status}\` = ? AND k.kar_nik_atasan = ?`,
                [cfg.statusAwal, String(nik)]
            )
            hasil.atasan[key] = Number(r[0].c)
        }
        hasil.atasan.total = hasil.atasan.ijin + hasil.atasan.lembur
    }
    if (peran === 'manager' || !peran) {
        for (const key of ['ijin', 'lembur']) {
            const cfg = JENIS[key]
            const [r] = await conn.query(
                `SELECT COUNT(*) AS c FROM \`${cfg.header}\` h
                 INNER JOIN tkaryawan k ON k.kar_Nik = h.\`${cfg.pengaju}\`
                 INNER JOIN tpabrik p ON p.pab_kode = k.kar_pab_kode
                 WHERE h.\`${cfg.status}\` = ? AND p.manager = ?`,
                [cfg.statusSetelahAtasan, String(nik)]
            )
            hasil.manager[key] = Number(r[0].c)
        }
        hasil.manager.total = hasil.manager.ijin + hasil.manager.lembur
    }
    return hasil
}

/**
 * Proses keputusan Atasan/Manager. WAJIB dipanggil di dalam transaksi.
 *
 * @param conn koneksi dalam transaksi
 * @param {object} opsi { peran, jenis, tiket, nik, aksi, alasan, catatan, niks }
 */
export async function prosesKeputusan(conn, { peran, jenis, tiket, nik, aksi, alasan, catatan, niks }) {
    const cfg = cfgJenis(jenis)
    const tahap = peran
    if (!['atasan', 'manager'].includes(tahap)) throw gagal('Peran approval tidak valid', 400)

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
    const statusWajib = statusTahap(cfg, tahap)
    if (String(header[cfg.status]) !== statusWajib) {
        throw gagal(
            `Pengajuan berstatus '${header[cfg.status]}' — tidak bisa diproses pada tahap ${tahap}. ` +
                `Status yang diharapkan: '${statusWajib}'.`,
            409
        )
    }

    const dtl = await ambilDtl(conn, cfg, tiket, true)
    if (dtl.length === 0) throw gagal('Pengajuan tidak memiliki daftar karyawan', 400)
    const semuaNik = nikTiket(dtl, cfg)

    if (tahap === 'atasan') await pastikanAtasan(conn, cfg, header, nik)
    else await pastikanManager(conn, cfg, header, dtl, nik)

    // Pilih karyawan: default semua NIK pada tiket.
    let dipilih = semuaNik
    if (Array.isArray(niks) && niks.length > 0) {
        dipilih = [...new Set(niks.map((n) => String(n || '').trim()).filter(Boolean))]
        if (dipilih.length === 0) throw gagal('Daftar NIK yang dipilih kosong', 400)
        const bukan = dipilih.filter((n) => !semuaNik.includes(n))
        if (bukan.length > 0) {
            throw gagal(`NIK tidak ada pada pengajuan ini: ${bukan.join(', ')}`, 400)
        }
    }

    // Cek keputusan yang sudah ada untuk tahap ini.
    const [sudah] = await conn.query(
        `SELECT pa_nik, pa_status FROM tpengajuan_approval
         WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap = ? AND pa_nik IN (${inClause(dipilih)})
         FOR UPDATE`,
        [cfg.key, tiket, tahap, ...dipilih]
    )
    const petaSudah = new Map(sudah.map((r) => [String(r.pa_nik), Number(r.pa_status)]))
    const statusBaru = aksiNorm === 'setuju' ? 1 : 2
    for (const n of dipilih) {
        const s = petaSudah.get(String(n))
        if (s && s !== statusBaru) {
            throw gagal(`NIK ${n} sudah diputuskan dengan hasil berbeda pada tahap ${tahap}`, 409)
        }
    }

    const catatanSimpan =
        aksiNorm === 'tolak'
            ? catatanPenolakan(alasanNorm, catatan)
            : potong(catatan, 200)

    // Simpan/ubah keputusan per NIK (idempoten untuk keputusan yang sama).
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
                tahap,
                statusBaru,
                aksiNorm === 'tolak' ? alasanNorm.label : null,
                potong(catatan, 200) || null,
                potong(nik, 30),
            ]
        )
    }

    const kolom = kolomTahap(cfg, tahap)
    let statusHeader = header[cfg.status]
    let lengkap = false

    if (aksiNorm === 'tolak') {
        statusHeader = 'ditolak'
        await conn.query(
            `UPDATE \`${cfg.header}\`
             SET \`${cfg.status}\` = ?, \`${kolom.status}\` = 2,
                 \`${kolom.by}\` = ?, \`${kolom.tgl}\` = NOW(), \`${kolom.catatan}\` = ?
             WHERE \`${cfg.tiket}\` = ?`,
            [statusHeader, potong(nik, 20), catatanSimpan, tiket]
        )
    } else {
        const [hitung] = await conn.query(
            `SELECT
                (SELECT COUNT(*) FROM \`${cfg.dtl}\` WHERE \`${cfg.tiket}\` = ?) AS total,
                (SELECT COUNT(*) FROM tpengajuan_approval
                  WHERE pa_jenis = ? AND pa_tiket = ? AND pa_tahap = ? AND pa_status = 1) AS setuju`,
            [tiket, cfg.key, tiket, tahap]
        )
        const total = Number(hitung[0].total)
        const setuju = Number(hitung[0].setuju)
        lengkap = total > 0 && setuju >= total

        if (lengkap) {
            let jugaManager = false
            if (tahap === 'atasan') {
                try {
                    await pastikanManager(conn, cfg, header, dtl, nik)
                    jugaManager = true
                } catch {
                    jugaManager = false
                }
            }

            if (jugaManager) {
                const kolomMgr = kolomTahap(cfg, 'manager')
                const catatanMgr = catatanSimpan || 'Disetujui otomatis (Atasan sekaligus Manager)'
                for (const n of [...new Set(semuaNik)]) {
                    await conn.query(
                        `INSERT INTO tpengajuan_approval
                            (pa_jenis, pa_tiket, pa_nik, pa_tahap, pa_status, pa_alasan, pa_catatan, pa_by)
                         VALUES (?, ?, ?, 'manager', 1, NULL, ?, ?)
                         ON DUPLICATE KEY UPDATE
                            pa_status = VALUES(pa_status),
                            pa_catatan = VALUES(pa_catatan),
                            pa_by = VALUES(pa_by),
                            pa_pada = CURRENT_TIMESTAMP`,
                        [cfg.key, tiket, n, potong(catatanMgr, 200), potong(nik, 30)]
                    )
                }
                statusHeader = cfg.statusSetelahManager
                await conn.query(
                    `UPDATE \`${cfg.header}\`
                     SET \`${cfg.status}\` = ?,
                         \`${kolom.status}\` = 1, \`${kolom.by}\` = ?, \`${kolom.tgl}\` = NOW(), \`${kolom.catatan}\` = ?,
                         \`${kolomMgr.status}\` = 1, \`${kolomMgr.by}\` = ?, \`${kolomMgr.tgl}\` = NOW(), \`${kolomMgr.catatan}\` = ?
                     WHERE \`${cfg.tiket}\` = ?`,
                    [
                        statusHeader,
                        potong(nik, 20), catatanSimpan || null,
                        potong(nik, 20), potong(catatanMgr, 200),
                        tiket,
                    ]
                )
            } else {
                statusHeader = tahap === 'atasan' ? cfg.statusSetelahAtasan : cfg.statusSetelahManager
                await conn.query(
                    `UPDATE \`${cfg.header}\`
                     SET \`${cfg.status}\` = ?, \`${kolom.status}\` = 1,
                         \`${kolom.by}\` = ?, \`${kolom.tgl}\` = NOW(), \`${kolom.catatan}\` = ?
                     WHERE \`${cfg.tiket}\` = ?`,
                    [statusHeader, potong(nik, 20), catatanSimpan || null, tiket]
                )
            }
        } else {
            // Sebagian disetujui: status header tetap di tahap ini.
            await conn.query(
                `UPDATE \`${cfg.header}\`
                 SET \`${kolom.by}\` = ?, \`${kolom.tgl}\` = NOW(), \`${kolom.catatan}\` = ?
                 WHERE \`${cfg.tiket}\` = ?`,
                [potong(nik, 20), catatanSimpan || `Disetujui sebagian (${setuju}/${total})`, tiket]
            )
        }

        return {
            jenis: cfg.key,
            tiket,
            tahap,
            aksi: aksiNorm,
            status: statusHeader,
            status_label: STATUS_LABEL[statusHeader] || statusHeader,
            lengkap,
            total_nik: total,
            disetujui: setuju,
            diproses: dipilih,
            catatan: catatanSimpan || null,
        }
    }

    return {
        jenis: cfg.key,
        tiket,
        tahap,
        aksi: aksiNorm,
        status: statusHeader,
        status_label: STATUS_LABEL[statusHeader] || statusHeader,
        lengkap: false,
        diproses: dipilih,
        alasan: alasanNorm ? alasanNorm.label : null,
        catatan: catatanSimpan || null,
    }
}
