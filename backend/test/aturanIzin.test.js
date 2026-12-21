import test from 'node:test'
import assert from 'node:assert/strict'
import { hitungTanggalH1Kerja, validasiAturanIzin } from '../src/helpers/aturanIzin.js'

test('hitungTanggalH1Kerja melewati Minggu dan hari libur nasional', () => {
    // Sabtu 2026-12-19 -> Minggu 2026-12-20 dilewati -> Senin 2026-12-21
    assert.equal(hitungTanggalH1Kerja('2026-12-19', []), '2026-12-21')
    // Jika Senin 2026-12-21 juga libur -> Selasa 2026-12-22
    assert.equal(hitungTanggalH1Kerja('2026-12-19', ['2026-12-21']), '2026-12-22')
    // Jumat 2026-12-18 -> Sabtu 2026-12-19 dihitung hari kerja
    assert.equal(hitungTanggalH1Kerja('2026-12-18', []), '2026-12-19')
})

test('Izin Terlambat (1): wajib jam, maksimal hari H (tidak bisa H+1)', () => {
    const noJam = validasiAturanIzin({
        jenisId: 1, tanggal: '2026-12-17', jam: '00:00:00', departemen: 'PRD',
        sekarangWib: { tanggal: '2026-12-17', menit: 9 * 60 },
    })
    assert.equal(noJam.ok, false)

    const hariH = validasiAturanIzin({
        jenisId: 1, tanggal: '2026-12-17', jam: '08:20:00', departemen: 'PRD',
        sekarangWib: { tanggal: '2026-12-17', menit: 16 * 60 },
    })
    assert.equal(hariH.ok, true)

    const besoknya = validasiAturanIzin({
        jenisId: 1, tanggal: '2026-12-16', jam: '08:20:00', departemen: 'PRD',
        sekarangWib: { tanggal: '2026-12-17', menit: 8 * 60 },
    })
    assert.equal(besoknya.ok, false)
    assert.match(besoknya.pesan, /maksimal pada hari H/i)
    assert.doesNotMatch(besoknya.pesan, /016\/EKS\/HRD-KP\/V\/2024/)
})

test('Izin 1/2 Hari (2): wajib jam & jam2, hari H boleh sebelum jam2, lewat jam2 ditolak', () => {
    const kosong = validasiAturanIzin({
        jenisId: 2, tanggal: '2026-12-17', jam: '08:00:00', jam2: '00:00:00',
        sekarangWib: { tanggal: '2026-12-17', menit: 7 * 60 },
    })
    assert.equal(kosong.ok, false)

    const sebelum = validasiAturanIzin({
        jenisId: 2, tanggal: '2026-12-17', jam: '08:00:00', jam2: '12:00:00',
        sekarangWib: { tanggal: '2026-12-17', menit: 11 * 60 + 59 },
    })
    assert.equal(sebelum.ok, true)

    const lewat = validasiAturanIzin({
        jenisId: 2, tanggal: '2026-12-17', jam: '08:00:00', jam2: '12:00:00',
        sekarangWib: { tanggal: '2026-12-17', menit: 12 * 60 },
    })
    assert.equal(lewat.ok, false)
})

test('Izin Meninggalkan Pekerjaan (4): maks 2 jam & hari H sebelum jam2', () => {
    const lebih2Jam = validasiAturanIzin({
        jenisId: 4, tanggal: '2026-12-17', jam: '09:00:00', jam2: '11:01:00',
        sekarangWib: { tanggal: '2026-12-17', menit: 8 * 60 },
    })
    assert.equal(lebih2Jam.ok, false)
    assert.match(lebih2Jam.pesan, /maksimal 2 jam/i)

    const pas2JamHariH = validasiAturanIzin({
        jenisId: 4, tanggal: '2026-12-17', jam: '09:00:00', jam2: '11:00:00',
        sekarangWib: { tanggal: '2026-12-17', menit: 10 * 60 + 30 },
    })
    assert.equal(pas2JamHariH.ok, true)

    const lewatJam2 = validasiAturanIzin({
        jenisId: 4, tanggal: '2026-12-17', jam: '09:00:00', jam2: '11:00:00',
        sekarangWib: { tanggal: '2026-12-17', menit: 11 * 60 },
    })
    assert.equal(lewatJam2.ok, false)
})

test('Izin Tidak Masuk (3): H+1 hari kerja 10.00 WIB (14.00 WIB khusus MKTR) dari tanggal akhir', () => {
    // Rentang 2026-12-17 s/d 2026-12-19 (Sabtu) -> H+1 hari kerja = Senin 2026-12-21
    const prdOk = validasiAturanIzin({
        jenisId: 3, tanggal: '2026-12-17', tanggal2: '2026-12-19', departemen: 'PRD',
        sekarangWib: { tanggal: '2026-12-21', menit: 10 * 60 },
    })
    assert.equal(prdOk.ok, true)

    const prdLewat = validasiAturanIzin({
        jenisId: 3, tanggal: '2026-12-17', tanggal2: '2026-12-19', departemen: 'PRD',
        sekarangWib: { tanggal: '2026-12-21', menit: 10 * 60 + 1 },
    })
    assert.equal(prdLewat.ok, false)
    assert.match(prdLewat.pesan, /10\.00 WIB/)
    assert.match(prdLewat.pesan, /016\/EKS\/HRD-KP\/V\/2024/)

    const mktrOk = validasiAturanIzin({
        jenisId: 3, tanggal: '2026-12-17', tanggal2: '2026-12-19', departemen: 'MKTR',
        sekarangWib: { tanggal: '2026-12-21', menit: 14 * 60 },
    })
    assert.equal(mktrOk.ok, true)

    const mktrLewat = validasiAturanIzin({
        jenisId: 3, tanggal: '2026-12-17', tanggal2: '2026-12-19', departemen: 'MKTR',
        sekarangWib: { tanggal: '2026-12-21', menit: 14 * 60 + 1 },
    })
    assert.equal(mktrLewat.ok, false)
    assert.match(mktrLewat.pesan, /14\.00 WIB/)
})
