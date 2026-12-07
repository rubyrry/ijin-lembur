/**
 * Helper rantai persetujuan berjenjang berbasis `tkaryawan.kar_nik_atasan`.
 *
 * Aturan bisnis:
 * - Pengaju berjabatan MANAGER (`MGR`) atau DIREKTUR (`DIR`) -> langsung ke HRD.
 * - Karyawan lain -> naik mengikuti `kar_nik_atasan` dari tingkat ke tingkat
 *   hingga bertemu atasan berjabatan MANAGER (`MGR`) atau DIREKTUR (`DIR`),
 *   lalu diteruskan ke HRD (berhenti di Manager, tidak naik ke Direktur).
 * - Jika rantai terputus (atasan kosong / tidak ditemukan / non-aktif) sebelum
 *   mencapai Manager: TIDAK otomatis dilempar ke HRD; tiket berhenti menunggu
 *   HRD mengatur atasan langsung (namun HRD tetap bisa memproses dari HRIS).
 */

const MAX_LEVEL = 10

export const AUTO_ACC_PREFIX = 'Disetujui otomatis ('

export function isCatatanAutoAcc(catatan) {
    return String(catatan || '').startsWith(AUTO_ACC_PREFIX)
}

export function isJabatanDirektur(row) {
    const kode = String(row?.jab_kode ?? row?.kar_jab_kode ?? row?.jabatan ?? '')
        .trim()
        .toUpperCase()
    const nama = String(row?.jab_nama ?? row?.jabatan_nama ?? '')
        .trim()
        .toUpperCase()
    return kode === 'DIR' || nama.includes('DIREKTUR')
}

export function isJabatanManager(row) {
    const kode = String(row?.jab_kode ?? row?.kar_jab_kode ?? row?.jabatan ?? '')
        .trim()
        .toUpperCase()
    const nama = String(row?.jab_nama ?? row?.jabatan_nama ?? '')
        .trim()
        .toUpperCase()
    return kode === 'MGR' || kode === 'DIR' || nama.includes('MANAGER') || nama.includes('DIREKTUR')
}

export function formatJabatan(nama, fallback = 'Atasan') {
    const bersih = String(nama || '').trim()
    if (!bersih) return fallback
    return bersih
        .toLowerCase()
        .split(/\s+/)
        .map((w) => (w === 'spv' ? 'SPV' : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(' ')
}

async function ambilKaryawanNode(conn, nik) {
    const [rows] = await conn.query(
        `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.kar_pab_kode AS pabrik,
                k.kar_jab_kode AS jab_kode, j.jab_nama AS jab_nama,
                k.kar_nik_atasan AS atasan_nik, k.kar_status_aktif AS aktif,
                k.kar_jenkel AS jenkel, k.kar_notelp AS telp
         FROM tkaryawan k
         LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
         WHERE k.kar_Nik = ?
         LIMIT 1`,
        [String(nik || '').trim()]
    )
    return rows[0] || null
}

/**
 * Telusuri rantai `kar_nik_atasan` dari seorang karyawan hingga mencapai Manager.
 * Dipakai saat membuat pengajuan, menampilkan profil/peringatan, dan menyusun tahapan tracking.
 */
export async function telusuriRantaiAtasan(conn, pengajuNik) {
    const pengaju = await ambilKaryawanNode(conn, pengajuNik)
    if (!pengaju) {
        return {
            pengaju: null,
            langsungHrd: false,
            rantai: [],
            terputus: true,
            terputusAlasan: 'Data karyawan tidak ditemukan. Hubungi HRD.',
            atasanLangsung: null,
            managerAkhir: null,
        }
    }

    if (isJabatanManager(pengaju)) {
        return {
            pengaju,
            langsungHrd: true,
            rantai: [],
            terputus: false,
            terputusAlasan: null,
            atasanLangsung: null,
            managerAkhir: null,
        }
    }

    const rantai = []
    const visited = new Set([String(pengaju.nik)])
    let curNik = String(pengaju.atasan_nik || '').trim()
    let pemilik = pengaju
    let terputus = false
    let terputusAlasan = null
    let atasanLangsungMentah = null

    for (let step = 1; step <= MAX_LEVEL; step++) {
        if (!curNik) {
            terputus = true
            terputusAlasan =
                step === 1
                    ? 'Atasan langsung belum diatur. Mohon minta HRD mengatur atasan langsung Anda.'
                    : `Atasan langsung dari ${pemilik.nama || pemilik.nik} belum diatur. Mohon minta HRD mengatur atasan langsung.`
            break
        }
        if (visited.has(curNik)) {
            terputus = true
            terputusAlasan = 'Rantai atasan melingkar. Mohon minta HRD memperbaiki data atasan langsung.'
            break
        }
        visited.add(curNik)

        const node = await ambilKaryawanNode(conn, curNik)
        if (step === 1) atasanLangsungMentah = node
        if (!node || Number(node.aktif) !== 1) {
            const ket = !node ? 'tidak ditemukan' : 'sudah tidak aktif'
            terputus = true
            terputusAlasan =
                step === 1
                    ? `Atasan langsung (${node?.nama || curNik}) ${ket}. Mohon minta HRD mengatur atasan langsung Anda.`
                    : `Atasan langsung dari ${pemilik.nama || pemilik.nik} (${node?.nama || curNik}) ${ket}. Mohon minta HRD memperbarui data atasan.`
            break
        }

        const isMgr = isJabatanManager(node)
        const tahap = isMgr ? 'manager' : `atasan_${step}`
        rantai.push({
            level: step,
            tahap,
            is_manager: isMgr,
            nik: String(node.nik),
            nama: node.nama || String(node.nik),
            jab_kode: node.jab_kode || null,
            jab_nama: node.jab_nama || (isMgr ? 'Manager' : 'Atasan'),
            jenkel: node.jenkel ?? null,
            telp: node.telp || null,
            aktif: true,
        })

        if (isMgr) break
        pemilik = node
        curNik = String(node.atasan_nik || '').trim()
    }

    if (!terputus && rantai.length > 0 && !rantai[rantai.length - 1].is_manager) {
        terputus = true
        terputusAlasan = 'Rantai atasan melebihi batas tingkat dan belum mencapai Manager. Hubungi HRD.'
    }

    const managerAkhir = rantai.find((x) => x.is_manager) || null
    return {
        pengaju,
        langsungHrd: false,
        rantai,
        terputus,
        terputusAlasan,
        atasanLangsung: rantai[0] || (atasanLangsungMentah ? {
            nik: String(atasanLangsungMentah.nik),
            nama: atasanLangsungMentah.nama,
            jab_nama: atasanLangsungMentah.jab_nama,
            aktif: Number(atasanLangsungMentah.aktif) === 1,
        } : null),
        managerAkhir,
    }
}

/**
 * Cari atasan langsung aktif dari approver saat ini (satu tingkat ke atas).
 * Dipakai saat approver menyetujui untuk menentukan penerima tahap berikutnya.
 */
export async function cariAtasanBerikutnya(conn, approverNik, hindariNiks = new Set()) {
    const cur = await ambilKaryawanNode(conn, approverNik)
    if (!cur) return { node: null, alasan: 'Data approver tidak ditemukan' }
    if (isJabatanManager(cur)) return { node: null, sampaiManager: true, alasan: null }

    const nextNik = String(cur.atasan_nik || '').trim()
    if (!nextNik) {
        return {
            node: null,
            terputus: true,
            alasan: `Atasan langsung dari ${cur.nama || cur.nik} belum diatur. Mohon minta HRD mengatur atasan langsung.`,
        }
    }
    if (hindariNiks.has(nextNik) || nextNik === String(cur.nik)) {
        return {
            node: null,
            terputus: true,
            alasan: 'Rantai atasan melingkar. Mohon minta HRD memperbaiki data atasan langsung.',
        }
    }

    const next = await ambilKaryawanNode(conn, nextNik)
    if (!next || Number(next.aktif) !== 1) {
        const ket = !next ? 'tidak ditemukan' : 'sudah tidak aktif'
        return {
            node: null,
            terputus: true,
            alasan: `Atasan langsung dari ${cur.nama || cur.nik} (${next?.nama || nextNik}) ${ket}. Mohon minta HRD memperbarui data atasan.`,
        }
    }

    return {
        node: {
            nik: String(next.nik),
            nama: next.nama || String(next.nik),
            jab_kode: next.jab_kode || null,
            jab_nama: next.jab_nama || (isJabatanManager(next) ? 'Manager' : 'Atasan'),
            is_manager: isJabatanManager(next),
            jenkel: next.jenkel ?? null,
            telp: next.telp || null,
        },
        terputus: false,
        alasan: null,
    }
}

/**
 * Kumpulkan semua NIK bawahan (langsung maupun tidak langsung) yang rantai
 * atasannya melewati `nikApprover` (berhenti sebelum menembus Manager lain).
 */
export async function daftarBawahanRantai(conn, nikApprover) {
    const root = String(nikApprover || '').trim()
    if (!root) return []
    const hasil = new Set()
    let frontier = [root]
    const visited = new Set([root])

    for (let depth = 0; depth < MAX_LEVEL && frontier.length > 0; depth++) {
        const ph = frontier.map(() => '?').join(', ')
        const [rows] = await conn.query(
            `SELECT k.kar_Nik AS nik, k.kar_jab_kode AS jab_kode, j.jab_nama AS jab_nama
             FROM tkaryawan k
             LEFT JOIN tjabatan j ON j.jab_kode = k.kar_jab_kode
             WHERE k.kar_nik_atasan IN (${ph}) AND k.kar_status_aktif = 1`,
            frontier
        )
        const nextFrontier = []
        for (const r of rows) {
            const n = String(r.nik)
            if (visited.has(n)) continue
            visited.add(n)
            // Manager tidak naik lagi ke atasan di atasnya (Direktur), jadi berhenti di sini.
            if (isJabatanManager(r)) continue
            hasil.add(n)
            nextFrontier.push(n)
        }
        frontier = nextFrontier
    }
    return [...hasil]
}

/**
 * Telusuri rantai kanonik suatu tiket berdasarkan daftar pesertanya
 * (mengambil rantai terdalam agar seluruh jenjang termasuk auto-ACC tampil utuh).
 */
export async function telusuriRantaiTiket(conn, pengajuNik, pesertaNiks = []) {
    const unik = [...new Set((pesertaNiks || []).map((n) => String(n || '').trim()).filter(Boolean))]
    if (unik.length === 0) return telusuriRantaiAtasan(conn, pengajuNik)

    let terbaik = null
    for (const nik of unik) {
        const info = await telusuriRantaiAtasan(conn, nik)
        if (!terbaik) {
            terbaik = info
            continue
        }
        const skorBaru = (info.rantai?.length || 0) * 10 + (String(nik) !== String(pengajuNik) ? 1 : 0)
        const skorLama = (terbaik.rantai?.length || 0) * 10 + (String(terbaik.pengaju?.nik || '') !== String(pengajuNik) ? 1 : 0)
        if (skorBaru > skorLama) terbaik = info
    }
    return terbaik || telusuriRantaiAtasan(conn, pengajuNik)
}

/**
 * Rencanakan pengelompokan tiket, tahap awal, dan baris auto-ACC untuk
 * pengajuan mandiri maupun kolektif berdasarkan hierarki masing-masing peserta.
 *
 * Aturan:
 * - Peserta === pengaju: ikuti rantai pengaju sendiri tanpa auto-ACC.
 * - Peserta !== pengaju:
 *   - Pengaju DIREKTUR -> auto-ACC ('direktur'), langsung menunggu_hrd.
 *   - Pengaju ada di rantai peserta (atasan langsung/lebih tinggi/Manager) ->
 *     auto-ACC pada tahap pengaju, lanjut ke tahap di atas pengaju (atau menunggu_hrd jika Manager).
 *   - Pengaju bukan atasan peserta -> tanpa auto-ACC, peserta menempuh rantainya sendiri dari awal.
 * - Peserta dengan (status awal, approverNik awal) sama digabung ke 1 tiket;
 *   peserta dengan jalur berbeda otomatis dipecah menjadi tiket terpisah.
 */
export async function rencanakanKelompokPengajuan(conn, pengajuNik, niks = []) {
    const pNik = String(pengajuNik || '').trim()
    const unik = [...new Set((niks || []).map((n) => String(n || '').trim()).filter(Boolean))]
    const pengajuNode = await ambilKaryawanNode(conn, pNik)
    const pengajuDirektur = isJabatanDirektur(pengajuNode)

    const cache = new Map()
    const ambilInfo = async (nik) => {
        if (!cache.has(nik)) cache.set(nik, await telusuriRantaiAtasan(conn, nik))
        return cache.get(nik)
    }

    const buatLabelPesan = (status, penerima, terputus) => {
        if (status === 'menunggu_hrd') return 'menunggu persetujuan HRD'
        if (!penerima && terputus) return 'menunggu pengaturan atasan langsung oleh HRD'
        if (status === 'menunggu_manager') {
            return `menunggu persetujuan ${formatJabatan(penerima?.jab_nama, 'Manager')}`
        }
        return `menunggu persetujuan ${formatJabatan(penerima?.jab_nama, 'Atasan')}`
    }

    const peta = new Map()
    for (const nik of unik) {
        const info = await ambilInfo(nik)
        let status
        let approverNik = null
        let approverLevel = 1
        let penerima = null
        let terputus = false
        let terputusAlasan = null
        let autoAcc = null

        const adalahDiriSendiri = nik === pNik
        if (!adalahDiriSendiri && pengajuDirektur) {
            status = 'menunggu_hrd'
            approverNik = null
            approverLevel = 0
            autoAcc = {
                tahap: 'direktur',
                catatan: 'Disetujui otomatis (diajukan oleh Direktur)',
            }
        } else if (!adalahDiriSendiri) {
            const idx = (info.rantai || []).findIndex((n) => String(n.nik) === pNik)
            if (idx >= 0) {
                const nodeP = info.rantai[idx]
                autoAcc = {
                    tahap: nodeP.tahap,
                    catatan: 'Disetujui otomatis (diajukan oleh atasan)',
                }
                if (nodeP.is_manager) {
                    status = 'menunggu_hrd'
                    approverNik = null
                    approverLevel = 0
                } else if (info.rantai[idx + 1]) {
                    const next = info.rantai[idx + 1]
                    status = next.is_manager ? 'menunggu_manager' : 'menunggu_atasan'
                    approverNik = next.nik
                    approverLevel = next.level
                    penerima = next
                    terputus = info.terputus
                    terputusAlasan = info.terputusAlasan
                } else {
                    status = 'menunggu_atasan'
                    approverNik = null
                    approverLevel = nodeP.level + 1
                    terputus = true
                    terputusAlasan = info.terputusAlasan
                }
            } else if (info.langsungHrd) {
                status = 'menunggu_hrd'
                approverNik = null
                approverLevel = 0
            } else if (!info.rantai[0]) {
                status = 'menunggu_atasan'
                approverNik = null
                approverLevel = 1
                terputus = true
                terputusAlasan = info.terputusAlasan
            } else {
                const first = info.rantai[0]
                status = first.is_manager ? 'menunggu_manager' : 'menunggu_atasan'
                approverNik = first.nik
                approverLevel = first.level
                penerima = first
                terputus = info.terputus
                terputusAlasan = info.terputusAlasan
            }
        } else {
            if (info.langsungHrd) {
                status = 'menunggu_hrd'
                approverNik = null
                approverLevel = 0
            } else if (!info.rantai[0]) {
                status = 'menunggu_atasan'
                approverNik = null
                approverLevel = 1
                terputus = true
                terputusAlasan = info.terputusAlasan
            } else {
                const first = info.rantai[0]
                status = first.is_manager ? 'menunggu_manager' : 'menunggu_atasan'
                approverNik = first.nik
                approverLevel = first.level
                penerima = first
                terputus = info.terputus
                terputusAlasan = info.terputusAlasan
            }
        }

        const key = `${status}|${approverNik || ''}`
        let grp = peta.get(key)
        if (!grp) {
            grp = {
                key,
                status,
                approverNik,
                approverLevel,
                penerima,
                terputus,
                terputusAlasan,
                labelPesan: buatLabelPesan(status, penerima, terputus),
                niks: [],
                autoAccList: [],
            }
            peta.set(key, grp)
        } else {
            if (approverLevel > grp.approverLevel) grp.approverLevel = approverLevel
            if (terputus && !grp.terputus) {
                grp.terputus = true
                grp.terputusAlasan = terputusAlasan
            }
        }
        grp.niks.push(nik)
        if (autoAcc) grp.autoAccList.push({ nik, ...autoAcc })
    }

    return [...peta.values()]
}

export function labelTahapDinamis(tahap, rantai = []) {
    if (tahap === 'hrd') return 'HRD'
    if (tahap === 'direktur') return 'Direktur'
    if (tahap === 'terputus') return 'Atasan Berikutnya'
    const nonMgrCount = rantai.filter((x) => !x.is_manager).length
    const found = rantai.find(
        (x) => x.tahap === tahap || (tahap === 'atasan' && x.tahap === 'atasan_1')
    )
    if (found) {
        if (found.is_manager) {
            return String(found.jab_kode || '').toUpperCase() === 'DIR' ? 'Direktur' : 'Manager'
        }
        const jab = formatJabatan(found.jab_nama)
        return nonMgrCount <= 1 ? jab : `Atasan ${found.level} (${jab})`
    }
    if (tahap === 'manager') return 'Manager'
    const m = /^atasan_(\d+)$/.exec(String(tahap || ''))
    if (m) return `Atasan ${m[1]}`
    if (tahap === 'atasan') return 'Atasan'
    return String(tahap || 'Atasan')
}

export function urutanTahap(tahap) {
    if (tahap === 'atasan') return 1
    const m = /^atasan_(\d+)$/.exec(String(tahap || ''))
    if (m) return Number(m[1])
    if (tahap === 'manager') return 50
    if (tahap === 'direktur') return 60
    if (tahap === 'terputus') return 80
    if (tahap === 'hrd') return 99
    return 40
}

/**
 * Susun daftar tahapan dinamis untuk Tracking Mobile & Detail HRIS.
 * Menangani rantai 1..N tingkat, tiket legacy (`pa_tahap = 'atasan'`),
 * rantai terputus, dan bypass HRD.
 */
export function susunTahapanDinamis(header, cfg, rantaiInfo, keputusan, namaMap, totalNik) {
    const rantai = rantaiInfo?.rantai || []
    const statusHeader = String(header[cfg.status] || '')
    const approverNik = header[cfg.approverNik] ? String(header[cfg.approverNik]) : null
    const approverLevel = Number(header[cfg.approverLevel] || 1)
    const nonMgrCount = rantai.filter((x) => !x.is_manager).length

    // Normalisasi legacy pa_tahap='atasan' agar menyatu ke atasan_1 bila rantai punya atasan_1.
    const punyaAtasan1 = rantai.some((x) => x.tahap === 'atasan_1')
    for (const k of keputusan) {
        if (k.tahap === 'atasan' && punyaAtasan1) {
            k.tahap = 'atasan_1'
        }
        k.tahap_label = labelTahapDinamis(k.tahap, rantai)
    }

    const stages = []
    const seenTahap = new Set()

    // 1. Masukkan semua jenjang pada rantai atasan pengaju (jika bukan langsung HRD)
    for (const node of rantai) {
        const label = node.is_manager
            ? (String(node.jab_kode || '').toUpperCase() === 'DIR' ? 'Direktur' : 'Manager')
            : nonMgrCount <= 1
                ? formatJabatan(node.jab_nama)
                : `Atasan ${node.level} (${formatJabatan(node.jab_nama)})`
        stages.push({
            tahap: node.tahap,
            label,
            level: node.level,
            is_manager: node.is_manager,
            target_nik: node.nik,
            target_nama: node.nama,
        })
        seenTahap.add(node.tahap)
    }

    // 2. Pastikan jejak keputusan historis (mis. data lama / atasan sudah berubah) tetap tampil
    for (const k of keputusan) {
        if (k.tahap === 'hrd' || seenTahap.has(k.tahap)) continue
        stages.push({
            tahap: k.tahap,
            label: labelTahapDinamis(k.tahap, rantai),
            level: urutanTahap(k.tahap),
            is_manager: k.tahap === 'manager',
            target_nik: k.oleh_nik || null,
            target_nama: k.oleh_nama || null,
        })
        seenTahap.add(k.tahap)
    }

    stages.sort((a, b) => urutanTahap(a.tahap) - urutanTahap(b.tahap))

    // 3. Jika rantai terputus sebelum mencapai Manager, tampilkan tahap peringatan
    const terputusAktif = Boolean(rantaiInfo?.terputus) && !rantaiInfo?.langsungHrd
    const headerSudahSampaiHrd = ['menunggu_hrd', 'diterima', 'sebagian'].includes(statusHeader)
    const hrdAdaKeputusan = keputusan.some((k) => k.tahap === 'hrd')
    const managerSetuju = keputusan.some((k) => k.tahap === 'manager' && k.status === 'setuju')
    if (terputusAktif && !headerSudahSampaiHrd && !hrdAdaKeputusan) {
        stages.push({
            tahap: 'terputus',
            label: rantai.length === 0 ? 'Atasan Langsung' : 'Atasan Berikutnya',
            level: 80,
            is_manager: false,
            target_nik: null,
            target_nama: null,
            terputus: true,
            catatanTerputus:
                rantaiInfo.terputusAlasan ||
                'Atasan langsung belum diatur atau tidak aktif. Mohon minta HRD mengatur atasan langsung.',
        })
    } else if (terputusAktif && hrdAdaKeputusan && !managerSetuju) {
        // HRD memproses langsung tiket yang rantainya terputus -> tampilkan sebagai dilewati HRD
        stages.push({
            tahap: 'terputus',
            label: rantai.length === 0 ? 'Atasan Langsung' : 'Atasan Berikutnya',
            level: 80,
            is_manager: false,
            target_nik: null,
            target_nama: null,
            terputusBypass: true,
        })
    }

    // 4. Selalu akhiri dengan tahap HRD
    stages.push({
        tahap: 'hrd',
        label: 'HRD',
        level: 99,
        is_manager: false,
        target_nik: null,
        target_nama: null,
    })

    // 5. Hitung status tiap tahap berdasarkan keputusan aktual & posisi header
    const ditolakKumulatif = new Set()
    const hasil = []
    const maxAutoAccOrder = keputusan.reduce(
        (mx, k) => (k.status === 'setuju' && isCatatanAutoAcc(k.catatan) ? Math.max(mx, urutanTahap(k.tahap)) : mx),
        0
    )

    for (const st of stages) {
        if (st.terputus) {
            hasil.push({
                tahap: 'terputus',
                label: st.label,
                status: 'terputus',
                status_label: 'Belum Diatur',
                oleh_nik: null,
                oleh_nama: null,
                target_nik: null,
                target_nama: null,
                pada: null,
                catatan: st.catatanTerputus,
            })
            continue
        }
        if (st.terputusBypass) {
            hasil.push({
                tahap: 'terputus',
                label: st.label,
                status: 'menunggu',
                status_label: 'Menunggu',
                oleh_nik: null,
                oleh_nama: null,
                target_nik: null,
                target_nama: null,
                pada: null,
                catatan: null,
            })
            continue
        }

        const aksiTahap = keputusan.filter((k) => k.tahap === st.tahap)
        if (st.tahap === 'hrd') {
            const terakhirHrd = aksiTahap[aksiTahap.length - 1] || null
            let kode = 'menunggu'
            if (aksiTahap.length > 0) {
                if (statusHeader === 'diterima') kode = 'disetujui'
                else if (statusHeader === 'ditolak') kode = 'ditolak'
                else kode = 'sebagian'
            }
            const byHrd = terakhirHrd?.oleh_nik || null
            hasil.push({
                tahap: 'hrd',
                label: 'HRD',
                status: kode,
                status_label:
                    kode === 'disetujui'
                        ? 'Disetujui'
                        : kode === 'ditolak'
                            ? 'Ditolak'
                            : kode === 'sebagian'
                                ? 'Diproses sebagian'
                                : 'Menunggu',
                oleh_nik: byHrd,
                oleh_nama: byHrd ? namaMap.get(String(byHrd)) || terakhirHrd?.oleh_nama || byHrd : null,
                target_nik: null,
                target_nama: null,
                pada: terakhirHrd?.pada || null,
                catatan: terakhirHrd?.catatan || null,
            })
            continue
        }

        const nikSetuju = new Set()
        const nikTolak = new Set()
        let terakhir = null
        for (const k of aksiTahap) {
            terakhir = k
            for (const n of k.niks || []) {
                if (k.status === 'setuju') nikSetuju.add(String(n))
                else nikTolak.add(String(n))
            }
        }
        const sisaAktif = Math.max(0, totalNik - ditolakKumulatif.size)
        const sudahDiputus = nikSetuju.size + nikTolak.size

        const semuaAutoAcc =
            aksiTahap.length > 0 && aksiTahap.every((k) => k.status === 'setuju' && isCatatanAutoAcc(k.catatan))

        let kode = 'menunggu'
        if (aksiTahap.length > 0) {
            const sudahLewat =
                sudahDiputus >= sisaAktif ||
                (st.is_manager && headerSudahSampaiHrd) ||
                (!st.is_manager &&
                    (statusHeader === 'menunggu_manager' ||
                        headerSudahSampaiHrd ||
                        (statusHeader === 'menunggu_atasan' && approverLevel > st.level)))
            if (!sudahLewat) {
                kode = 'sebagian'
            } else if (nikSetuju.size > 0) {
                kode = 'disetujui'
            } else {
                kode = 'ditolak'
            }
        } else if (maxAutoAccOrder > 0 && urutanTahap(st.tahap) < maxAutoAccOrder) {
            kode = 'dilewati'
        }

        for (const n of nikTolak) ditolakKumulatif.add(n)

        const isSedangMenungguIni =
            kode === 'menunggu' &&
            ((st.is_manager && statusHeader === 'menunggu_manager' && (!approverNik || approverNik === st.target_nik)) ||
                (!st.is_manager && statusHeader === 'menunggu_atasan' && approverNik === st.target_nik))

        hasil.push({
            tahap: st.tahap,
            label: st.label,
            status: kode,
            status_label:
                kode === 'disetujui'
                    ? (semuaAutoAcc ? 'Disetujui otomatis' : 'Disetujui')
                    : kode === 'dilewati'
                        ? 'Dilewati'
                        : kode === 'ditolak'
                            ? 'Ditolak'
                            : kode === 'sebagian'
                                ? 'Diproses sebagian'
                                : 'Menunggu',
            auto_acc: kode === 'disetujui' && semuaAutoAcc,
            oleh_nik: terakhir?.oleh_nik || null,
            oleh_nama: terakhir?.oleh_nama || null,
            target_nik: st.target_nik || null,
            target_nama: st.target_nama || null,
            aktif: isSedangMenungguIni,
            pada: terakhir?.pada || null,
            catatan:
                kode === 'dilewati'
                    ? 'Diajukan oleh atasan lebih tinggi'
                    : (terakhir?.catatan || null),
        })
    }

    return hasil
}
