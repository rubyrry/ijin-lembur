import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import {
    telusuriRantaiAtasan,
    telusuriRantaiTiket,
    rencanakanKelompokPengajuan,
    cariAtasanBerikutnya,
    daftarBawahanRantai,
    susunTahapanDinamis,
} from '../src/helpers/rantaiAtasan.js'
import { prosesKeputusan, ringkasanApproval } from '../src/services/approvalService.js'
import { passwordAwalDariTahun } from '../src/controllers/authController.js'
import { cekAkunAktif } from '../src/middleware/auth.js'
import { JENIS } from '../src/helpers/approvalConfig.js'

/** Adapter mysql2-compatible tipis di atas SQLite in-memory untuk verifikasi logika. */
function buatDb() {
    const db = new DatabaseSync(':memory:')
    db.exec(`
        CREATE TABLE tjabatan (
            jab_kode TEXT PRIMARY KEY,
            jab_nama TEXT
        );
        CREATE TABLE tkaryawan (
            kar_Nik TEXT PRIMARY KEY,
            kar_nama TEXT,
            kar_pab_kode TEXT,
            kar_jab_kode TEXT,
            kar_nik_atasan TEXT,
            kar_status_aktif INTEGER DEFAULT 1,
            pwd_mobile_aktif INTEGER DEFAULT 1,
            kar_notelp TEXT,
            kar_jenkel TEXT
        );
        CREATE TABLE tpengajuan_lembur (
            pl_tiket TEXT PRIMARY KEY,
            pl_status TEXT,
            pl_approver_nik TEXT,
            pl_approver_level INTEGER DEFAULT 1
        );
        CREATE TABLE tpengajuan_ijin (
            pj_tiket TEXT PRIMARY KEY,
            pj_tipe TEXT DEFAULT 'pribadi',
            pj_pengaju_nik TEXT,
            pj_status TEXT,
            pj_approver_nik TEXT,
            pj_approver_level INTEGER DEFAULT 1
        );
        CREATE TABLE tpengajuan_ijin_dtl (
            pj_tiket TEXT,
            pj_nik TEXT,
            pj_ij_nomor TEXT
        );
        CREATE TABLE tpengajuan_approval (
            pa_jenis TEXT,
            pa_tiket TEXT,
            pa_nik TEXT,
            pa_tahap TEXT,
            pa_status INTEGER,
            pa_alasan TEXT,
            pa_catatan TEXT,
            pa_by TEXT,
            pa_pada TEXT DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (pa_jenis, pa_tiket, pa_nik, pa_tahap)
        );
    `)

    const insertJab = db.prepare('INSERT INTO tjabatan (jab_kode, jab_nama) VALUES (?, ?)')
    for (const [k, n] of [
        ['OPR', 'OPERATOR'],
        ['LDR', 'LEADER'],
        ['KOR', 'KOORDINATOR'],
        ['SPV', 'SUPERVISOR'],
        ['MGR', 'MANAGER'],
        ['DIR', 'DIREKTUR'],
    ]) insertJab.run(k, n)

    const insertKar = db.prepare(
        'INSERT INTO tkaryawan (kar_Nik, kar_nama, kar_pab_kode, kar_jab_kode, kar_nik_atasan, kar_status_aktif, kar_notelp) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    // Rantai 4 tingkat: OPR1 -> OPR2 -> LDR1 -> KOR1 -> MGR1 -> DIR1 (harus berhenti di MGR1!)
    insertKar.run('DIR1', 'Direktur Utama', 'HO', 'DIR', null, 1, '0811000001')
    insertKar.run('MGR1', 'Manager Produksi', 'P01', 'MGR', 'DIR1', 1, '0811000002')
    insertKar.run('KOR1', 'Koordinator', 'P01', 'KOR', 'MGR1', 1, '0811000003')
    insertKar.run('LDR1', 'Leader Shift', 'P01', 'LDR', 'KOR1', 1, '0811000004')
    insertKar.run('OPR2', 'Operator Senior', 'P01', 'OPR', 'LDR1', 1, '0811000005')
    insertKar.run('OPR1', 'Operator Junior', 'P01', 'OPR', 'OPR2', 1, '0811000006')
    insertKar.run('OPR_REKAN', 'Operator Rekan', 'P01', 'OPR', 'OPR2', 1, '0811000007')
    // Langsung ke Manager (1 tingkat): SPV1 -> MGR1
    insertKar.run('SPV1', 'Supervisor', 'P01', 'SPV', 'MGR1', 1, '0811000008')
    // Tanpa atasan langsung
    insertKar.run('TANPA_ATASAN', 'Karyawan Tanpa Atasan', 'P01', 'OPR', null, 1, '0811000009')
    // Atasan non-aktif di tengah rantai: OPR_PUTUS -> LDR_PUTUS -> NONAKTIF
    insertKar.run('NONAKTIF', 'Atasan Resign', 'P01', 'KOR', 'MGR1', 0, null)
    insertKar.run('LDR_PUTUS', 'Leader Putus', 'P01', 'LDR', 'NONAKTIF', 1, '0811000010')
    insertKar.run('OPR_PUTUS', 'Operator Putus', 'P01', 'OPR', 'LDR_PUTUS', 1, '0811000011')

    const conn = {
        async query(sql, params = []) {
            let s = sql.replace(/`/g, '').replace(/\s+FOR UPDATE\b/gi, '')
            // Konversi sintaks MySQL ON DUPLICATE KEY UPDATE ke SQLite ON CONFLICT
            s = s.replace(
                /ON DUPLICATE KEY UPDATE[\s\S]+$/i,
                'ON CONFLICT(pa_jenis, pa_tiket, pa_nik, pa_tahap) DO UPDATE SET pa_status = excluded.pa_status, pa_alasan = excluded.pa_alasan, pa_catatan = excluded.pa_catatan, pa_by = excluded.pa_by, pa_pada = CURRENT_TIMESTAMP'
            )
            const stmt = db.prepare(s)
            if (/^\s*SELECT\b/i.test(s)) {
                return [stmt.all(...params).map((r) => ({ ...r }))]
            }
            const info = stmt.run(...params)
            return [{ affectedRows: info.changes }]
        },
    }
    return { db, conn }
}

test('rantai 4 tingkat berhenti di Manager (tidak naik ke Direktur) dan proses berjenjang lengkap', async () => {
    const { db, conn } = buatDb()

    const info = await telusuriRantaiAtasan(conn, 'OPR1')
    assert.equal(info.langsungHrd, false)
    assert.equal(info.terputus, false)
    assert.deepEqual(
        info.rantai.map((r) => [r.level, r.tahap, r.nik, r.is_manager]),
        [
            [1, 'atasan_1', 'OPR2', false],
            [2, 'atasan_2', 'LDR1', false],
            [3, 'atasan_3', 'KOR1', false],
            [4, 'manager', 'MGR1', true],
        ]
    )

    // Buat tiket kolektif 2 karyawan oleh OPR1 (awal di OPR2 level 1)
    db.prepare(
        `INSERT INTO tpengajuan_ijin (pj_tiket, pj_tipe, pj_pengaju_nik, pj_status, pj_approver_nik, pj_approver_level)
         VALUES ('TIK.0001', 'kolektif', 'OPR1', 'menunggu_atasan', 'OPR2', 1)`
    ).run()
    db.prepare(`INSERT INTO tpengajuan_ijin_dtl (pj_tiket, pj_nik) VALUES ('TIK.0001', 'OPR1'), ('TIK.0001', 'OPR_REKAN')`).run()

    // LDR1 (level 2) belum boleh proses saat giliran masih di OPR2 -> 403
    await assert.rejects(
        () => prosesKeputusan(conn, { peran: 'atasan', jenis: 'ijin', tiket: 'TIK.0001', nik: 'LDR1', aksi: 'setuju' }),
        (err) => err.statusCode === 403
    )

    // Level 1 (OPR2): setuju OPR1, tolak OPR_REKAN (parsial dulu, lalu selesaikan)
    const r1a = await prosesKeputusan(conn, {
        peran: 'atasan', jenis: 'ijin', tiket: 'TIK.0001', nik: 'OPR2', aksi: 'setuju', niks: ['OPR1'],
    })
    assert.equal(r1a.lengkap, false)
    assert.equal(r1a.status, 'menunggu_atasan')
    assert.equal((await ringkasanApproval(conn, { peran: 'atasan', nik: 'OPR2' })).atasan.ijin, 1)

    const r1b = await prosesKeputusan(conn, {
        peran: 'atasan', jenis: 'ijin', tiket: 'TIK.0001', nik: 'OPR2', aksi: 'tolak', alasan: '1', niks: ['OPR_REKAN'],
    })
    assert.equal(r1b.lengkap, true)
    assert.equal(r1b.tahap, 'atasan_1')
    assert.equal(r1b.status, 'menunggu_atasan')
    assert.equal(r1b.next_approver?.nik, 'LDR1')
    assert.equal((await ringkasanApproval(conn, { peran: 'atasan', nik: 'OPR2' })).atasan.ijin, 0)
    assert.equal((await ringkasanApproval(conn, { peran: 'atasan', nik: 'LDR1' })).atasan.ijin, 1)

    // Level 2 (LDR1): hanya OPR1 yang tersisa aktif; approve -> naik ke KOR1 (level 3)
    const r2 = await prosesKeputusan(conn, {
        peran: 'atasan', jenis: 'ijin', tiket: 'TIK.0001', nik: 'LDR1', aksi: 'setuju',
    })
    assert.equal(r2.tahap, 'atasan_2')
    assert.equal(r2.total_nik, 1)
    assert.equal(r2.status, 'menunggu_atasan')
    assert.equal(r2.next_approver?.nik, 'KOR1')

    // Level 3 (KOR1): approve -> naik ke MGR1 (level 4, menunggu_manager)
    const r3 = await prosesKeputusan(conn, {
        peran: 'atasan', jenis: 'ijin', tiket: 'TIK.0001', nik: 'KOR1', aksi: 'setuju',
    })
    assert.equal(r3.tahap, 'atasan_3')
    assert.equal(r3.status, 'menunggu_manager')
    assert.equal(r3.next_approver?.nik, 'MGR1')
    assert.equal((await ringkasanApproval(conn, { peran: 'manager', nik: 'MGR1' })).manager.ijin, 1)

    // Level 4 (MGR1): approve -> langsung ke menunggu_hrd (bukan ke DIR1!)
    const r4 = await prosesKeputusan(conn, {
        peran: 'manager', jenis: 'ijin', tiket: 'TIK.0001', nik: 'MGR1', aksi: 'setuju',
    })
    assert.equal(r4.tahap, 'manager')
    assert.equal(r4.status, 'menunggu_hrd')
    assert.equal(r4.next_approver, null)

    const h = { ...db.prepare("SELECT * FROM tpengajuan_ijin WHERE pj_tiket = 'TIK.0001'").get() }
    assert.equal(h.pj_approver_nik, null)
    assert.equal(h.pj_status, 'menunggu_hrd')
    const paTahap = db.prepare("SELECT pa_tahap, pa_status FROM tpengajuan_approval WHERE pa_tiket = 'TIK.0001' ORDER BY rowid").all()
    assert.deepEqual(
        paTahap.map((x) => [x.pa_tahap, x.pa_status]),
        [['atasan_1', 1], ['atasan_1', 2], ['atasan_2', 1], ['atasan_3', 1], ['manager', 1]]
    )
})

test('Manager ajukan sendiri langsung ke HRD; bawahan langsung Manager masuk menunggu_manager', async () => {
    const { conn } = buatDb()

    const mgr = await telusuriRantaiAtasan(conn, 'MGR1')
    assert.equal(mgr.langsungHrd, true)
    assert.equal(mgr.terputus, false)
    assert.equal(mgr.rantai.length, 0)

    const spv = await telusuriRantaiAtasan(conn, 'SPV1')
    assert.equal(spv.langsungHrd, false)
    assert.equal(spv.terputus, false)
    assert.equal(spv.rantai.length, 1)
    assert.equal(spv.rantai[0].tahap, 'manager')
    assert.equal(spv.rantai[0].nik, 'MGR1')
})

test('atasan kosong/non-aktif membuat rantai terputus (tidak auto-lompat ke HRD) & tampil di tracking', async () => {
    const { db, conn } = buatDb()

    // Kasus 1: tanpa atasan langsung sama sekali
    const tanpa = await telusuriRantaiAtasan(conn, 'TANPA_ATASAN')
    assert.equal(tanpa.langsungHrd, false)
    assert.equal(tanpa.terputus, true)
    assert.equal(tanpa.rantai.length, 0)
    assert.match(tanpa.terputusAlasan, /HRD/i)

    const headerTerputus = {
        pj_status: 'menunggu_atasan',
        pj_approver_nik: null,
        pj_approver_level: 1,
    }
    const tahapan = susunTahapanDinamis(headerTerputus, JENIS.ijin, tanpa, [], new Map(), 1)
    assert.deepEqual(
        tahapan.map((t) => [t.tahap, t.status, t.status_label]),
        [
            ['terputus', 'terputus', 'Belum Diatur'],
            ['hrd', 'menunggu', 'Menunggu'],
        ]
    )

    // Bila HRD langsung menolak tiket yg rantainya terputus, tahap terputus berubah ke bypass (status menunggu)
    const tahapanDitolakHrd = susunTahapanDinamis(
        { ...headerTerputus, pj_status: 'ditolak' },
        JENIS.ijin,
        tanpa,
        [{ tahap: 'hrd', status: 'tolak', oleh_nik: 'HRD01', niks: ['TANPA_ATASAN'] }],
        new Map([['HRD01', 'Admin HRD']]),
        1
    )
    assert.equal(tahapanDitolakHrd[0].status, 'menunggu')
    assert.equal(tahapanDitolakHrd[1].status, 'ditolak')

    // Kasus 2: terputus di tengah jalan (OPR_PUTUS -> LDR_PUTUS -> NONAKTIF)
    db.prepare(
        `INSERT INTO tpengajuan_ijin (pj_tiket, pj_tipe, pj_pengaju_nik, pj_status, pj_approver_nik, pj_approver_level)
         VALUES ('TIK.0002', 'pribadi', 'OPR_PUTUS', 'menunggu_atasan', 'LDR_PUTUS', 1)`
    ).run()
    db.prepare(`INSERT INTO tpengajuan_ijin_dtl (pj_tiket, pj_nik) VALUES ('TIK.0002', 'OPR_PUTUS')`).run()

    const resPutus = await prosesKeputusan(conn, {
        peran: 'atasan', jenis: 'ijin', tiket: 'TIK.0002', nik: 'LDR_PUTUS', aksi: 'setuju',
    })
    assert.equal(resPutus.status, 'menunggu_atasan')
    assert.equal(resPutus.rantai_terputus, true)
    assert.equal(resPutus.next_approver, null)
    const h2 = { ...db.prepare("SELECT * FROM tpengajuan_ijin WHERE pj_tiket = 'TIK.0002'").get() }
    assert.equal(h2.pj_approver_nik, null)
    assert.equal(h2.pj_approver_level, 2)
})

test('daftarBawahanRantai & cariAtasanBerikutnya mencakup seluruh jenjang hingga Manager', async () => {
    const { conn } = buatDb()

    // MGR1 harus melihat semua bawahan lintas 4 tingkat (KOR1, LDR1, OPR2, OPR1, OPR_REKAN, SPV1)
    const bawahanMgr = new Set(await daftarBawahanRantai(conn, 'MGR1'))
    for (const nik of ['KOR1', 'LDR1', 'OPR2', 'OPR1', 'OPR_REKAN', 'SPV1']) {
        assert.ok(bawahanMgr.has(nik), `${nik} seharusnya masuk bawahan rantai MGR1`)
    }
    // DIR1 tidak masuk bawahan MGR1, dan TANPA_ATASAN juga tidak
    assert.equal(bawahanMgr.has('DIR1'), false)
    assert.equal(bawahanMgr.has('TANPA_ATASAN'), false)

    // MGR1 punya atasan DIR1, tapi tidak ada next setelah MGR di alur (ditangani peran='manager')
    const nextKor = await cariAtasanBerikutnya(conn, 'KOR1')
    assert.equal(nextKor.node?.nik, 'MGR1')
    assert.equal(nextKor.node?.is_manager, true)
})

test('passwordAwalDariTahun: memakai tahun lahir atau fallback 123456 bila kosong/tidak valid', () => {
    assert.equal(passwordAwalDariTahun(1995), '1995')
    assert.equal(passwordAwalDariTahun('1988'), '1988')
    assert.equal(passwordAwalDariTahun(null), '123456')
    assert.equal(passwordAwalDariTahun(undefined), '123456')
    assert.equal(passwordAwalDariTahun(0), '123456')
    assert.equal(passwordAwalDariTahun('0000'), '123456')
})

test('cekAkunAktif: menolak karyawan non-aktif, akun mobile non-aktif, dan NIK tidak ditemukan', async () => {
    const { db, conn } = buatDb()
    assert.equal((await cekAkunAktif('OPR1', conn)).ok, true)
    assert.equal((await cekAkunAktif('NONAKTIF', conn)).ok, false)
    assert.equal((await cekAkunAktif('TIDAK_ADA', conn)).ok, false)

    db.prepare("UPDATE tkaryawan SET pwd_mobile_aktif = 0 WHERE kar_Nik = 'OPR1'").run()
    const diblokir = await cekAkunAktif('OPR1', conn)
    assert.equal(diblokir.ok, false)
    assert.match(diblokir.message, /dinonaktifkan/i)
})

test('rencanakanKelompokPengajuan: auto-ACC atasan langsung & atasan lebih tinggi, dilewati di timeline', async () => {
    const { conn } = buatDb()

    // OPR2 (atasan_1 dari OPR1) ajukan untuk OPR1 -> auto-ACC atasan_1, lanjut ke LDR1 (level 2)
    const g1 = await rencanakanKelompokPengajuan(conn, 'OPR2', ['OPR1'])
    assert.equal(g1.length, 1)
    assert.equal(g1[0].status, 'menunggu_atasan')
    assert.equal(g1[0].approverNik, 'LDR1')
    assert.equal(g1[0].approverLevel, 2)
    assert.deepEqual(
        g1[0].autoAccList.map((a) => [a.nik, a.tahap]),
        [['OPR1', 'atasan_1']]
    )

    // LDR1 (atasan_2 dari OPR1) ajukan untuk OPR1 -> auto-ACC atasan_2, lanjut ke KOR1 (level 3)
    const g2 = await rencanakanKelompokPengajuan(conn, 'LDR1', ['OPR1'])
    assert.equal(g2.length, 1)
    assert.equal(g2[0].status, 'menunggu_atasan')
    assert.equal(g2[0].approverNik, 'KOR1')
    assert.equal(g2[0].approverLevel, 3)
    assert.deepEqual(
        g2[0].autoAccList.map((a) => [a.nik, a.tahap]),
        [['OPR1', 'atasan_2']]
    )

    // Timeline: atasan_1 dilewati, atasan_2 Disetujui otomatis, atasan_3 aktif (KOR1)
    const rantaiOpr1 = await telusuriRantaiTiket(conn, 'LDR1', ['OPR1'])
    const tahapan = susunTahapanDinamis(
        { pj_status: 'menunggu_atasan', pj_approver_nik: 'KOR1', pj_approver_level: 3 },
        JENIS.ijin,
        rantaiOpr1,
        [{ tahap: 'atasan_2', status: 'setuju', oleh_nik: 'LDR1', catatan: g2[0].autoAccList[0].catatan, niks: ['OPR1'] }],
        new Map([['LDR1', 'Leader Shift']]),
        1
    )
    assert.deepEqual(
        tahapan.map((t) => [t.tahap, t.status, t.status_label]),
        [
            ['atasan_1', 'dilewati', 'Dilewati'],
            ['atasan_2', 'disetujui', 'Disetujui otomatis'],
            ['atasan_3', 'menunggu', 'Menunggu'],
            ['manager', 'menunggu', 'Menunggu'],
            ['hrd', 'menunggu', 'Menunggu'],
        ]
    )

    // MGR1 ajukan untuk OPR1 -> auto-ACC manager, langsung menunggu_hrd
    const gMgr = await rencanakanKelompokPengajuan(conn, 'MGR1', ['OPR1'])
    assert.equal(gMgr.length, 1)
    assert.equal(gMgr[0].status, 'menunggu_hrd')
    assert.equal(gMgr[0].approverNik, null)
    assert.deepEqual(
        gMgr[0].autoAccList.map((a) => [a.nik, a.tahap]),
        [['OPR1', 'manager']]
    )
})

test('rencanakanKelompokPengajuan: gabung saat jalur sama (B ajukan A+B) & pecah otomatis saat beda jalur', async () => {
    const { conn } = buatDb()

    // OPR2 ajukan untuk dirinya sendiri + OPR1 (urutan OPR2 dulu) -> keduanya ke LDR1 -> 1 tiket, level 2, hanya OPR1 auto-ACC
    const gabung = await rencanakanKelompokPengajuan(conn, 'OPR2', ['OPR2', 'OPR1'])
    assert.equal(gabung.length, 1)
    assert.equal(gabung[0].status, 'menunggu_atasan')
    assert.equal(gabung[0].approverNik, 'LDR1')
    assert.equal(gabung[0].approverLevel, 2)
    assert.deepEqual(gabung[0].niks, ['OPR2', 'OPR1'])
    assert.deepEqual(
        gabung[0].autoAccList.map((a) => [a.nik, a.tahap]),
        [['OPR1', 'atasan_1']]
    )

    // LDR1 ajukan untuk OPR1 (jalur -> KOR1 dengan auto-ACC) + SPV1 (jalur -> MGR1 tanpa auto-ACC) -> pecah jadi 2 tiket
    const pecah = await rencanakanKelompokPengajuan(conn, 'LDR1', ['OPR1', 'SPV1'])
    assert.equal(pecah.length, 2)
    const pOpr = pecah.find((g) => g.niks.includes('OPR1'))
    const pSpv = pecah.find((g) => g.niks.includes('SPV1'))
    assert.equal(pOpr.status, 'menunggu_atasan')
    assert.equal(pOpr.approverNik, 'KOR1')
    assert.equal(pOpr.autoAccList.length, 1)
    assert.equal(pSpv.status, 'menunggu_manager')
    assert.equal(pSpv.approverNik, 'MGR1')
    assert.equal(pSpv.autoAccList.length, 0)
})

test('rencanakanKelompokPengajuan: Direktur langsung HRD (auto-ACC untuk bawahan, tanpa auto-ACC untuk mandiri) & rantai terputus', async () => {
    const { conn } = buatDb()

    // Direktur ajukan untuk OPR1 -> auto-ACC direktur, langsung menunggu_hrd
    const dirBawahan = await rencanakanKelompokPengajuan(conn, 'DIR1', ['OPR1'])
    assert.equal(dirBawahan.length, 1)
    assert.equal(dirBawahan[0].status, 'menunggu_hrd')
    assert.deepEqual(
        dirBawahan[0].autoAccList.map((a) => [a.nik, a.tahap]),
        [['OPR1', 'direktur']]
    )

    // Direktur ajukan mandiri -> langsung menunggu_hrd, tanpa auto-ACC
    const dirMandiri = await rencanakanKelompokPengajuan(conn, 'DIR1', ['DIR1'])
    assert.equal(dirMandiri.length, 1)
    assert.equal(dirMandiri[0].status, 'menunggu_hrd')
    assert.equal(dirMandiri[0].autoAccList.length, 0)

    // Atasan langsung di atas rantai terputus (LDR_PUTUS ajukan untuk OPR_PUTUS, atasan LDR_PUTUS = NONAKTIF)
    const putus = await rencanakanKelompokPengajuan(conn, 'LDR_PUTUS', ['OPR_PUTUS'])
    assert.equal(putus.length, 1)
    assert.equal(putus[0].status, 'menunggu_atasan')
    assert.equal(putus[0].approverNik, null)
    assert.equal(putus[0].terputus, true)
    assert.deepEqual(
        putus[0].autoAccList.map((a) => [a.nik, a.tahap]),
        [['OPR_PUTUS', 'atasan_1']]
    )
})
