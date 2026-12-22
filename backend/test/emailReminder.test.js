import test from 'node:test'
import assert from 'node:assert/strict'
import {
    bangunKontenEmailReminder,
    validasiEmail,
    validasiJamReminder,
    waktuSekarangWib,
} from '../src/services/emailReminderService.js'

test('validasiEmail dan validasiJamReminder menerima format sah dan menolak yang salah', () => {
    assert.deepEqual(validasiEmail(''), { ok: true, email: '' })
    assert.equal(validasiEmail('bukan-email').ok, false)
    assert.deepEqual(validasiEmail('user@gmail.com'), { ok: true, email: 'user@gmail.com' })

    assert.deepEqual(validasiJamReminder(8), { ok: true, jam: 8 })
    assert.deepEqual(validasiJamReminder('9'), { ok: true, jam: 9 })
    assert.deepEqual(validasiJamReminder(0), { ok: true, jam: 0 })
    assert.equal(validasiJamReminder(10).ok, false)
})

test('waktuSekarangWib menghitung jam UTC+7 dengan benar', () => {
    // 2026-12-21T01:05:00Z == 2026-12-21 08:05 WIB (Senin = 1)
    const w = waktuSekarangWib(new Date('2026-12-21T01:05:00.000Z'))
    assert.deepEqual(w, { tanggal: '2026-12-21', jam: 8, menit: 5, hari: 1 })
})

test('bangunKontenEmailReminder merangkum jumlah izin & lembur dengan benar', () => {
    const k = bangunKontenEmailReminder({
        nama: 'Budi Santoso',
        jmlIjin: 3,
        jmlLembur: 2,
        appUrl: 'https://sip.kencana.local',
    })
    assert.match(k.subject, /3 izin dan 2 lembur/)
    assert.match(k.text, /Halo Budi Santoso/)
    assert.match(k.html, /https:\/\/sip\.kencana\.local\/approval\/atasan/)

    const hanyaLembur = bangunKontenEmailReminder({
        nama: 'Asmoro',
        jmlIjin: 0,
        jmlLembur: 2,
        appUrl: 'https://sip.kencana.local',
    })
    assert.doesNotMatch(hanyaLembur.html, /Pengajuan Izin/)
    assert.match(hanyaLembur.html, /Pengajuan Lembur \(SPL\):<\/strong> 2 pengajuan/)
    assert.match(hanyaLembur.html, /https:\/\/sip\.kencana\.local\/approval\/atasan\?jenis=lembur/)
    assert.doesNotMatch(hanyaLembur.text, /0 izin/)
})
