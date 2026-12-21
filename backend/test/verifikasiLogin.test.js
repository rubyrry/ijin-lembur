import test from 'node:test'
import assert from 'node:assert/strict'
import {
    MAX_FOTO_BYTES,
    parseRetensiHari,
    validasiVerifikasiPayload,
} from '../src/helpers/verifikasiLogin.js'

const JPEG_BUF = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
const FAKE_BUF = Buffer.from('not-an-image-at-all-12345')

test('parseRetensiHari membatasi nilai ke rentang aman 1..365 dengan default 7', () => {
    assert.equal(parseRetensiHari(undefined), 7)
    assert.equal(parseRetensiHari('abc'), 7)
    assert.equal(parseRetensiHari('0'), 1)
    assert.equal(parseRetensiHari('7'), 7)
    assert.equal(parseRetensiHari('500'), 365)
})

test('mode foto mewajibkan persetujuan (consent) dan gambar valid', () => {
    const tanpaConsent = validasiVerifikasiPayload({ mode: 'foto', consent: false, fileBuffer: JPEG_BUF })
    assert.equal(tanpaConsent.ok, false)

    const bukanGambar = validasiVerifikasiPayload({ mode: 'foto', consent: true, fileBuffer: FAKE_BUF })
    assert.equal(bukanGambar.ok, false)

    const kebesaran = validasiVerifikasiPayload({
        mode: 'foto',
        consent: true,
        fileBuffer: Buffer.concat([JPEG_BUF, Buffer.alloc(MAX_FOTO_BYTES)]),
    })
    assert.equal(kebesaran.ok, false)

    const valid = validasiVerifikasiPayload({ mode: 'foto', consent: '1', fileBuffer: JPEG_BUF })
    assert.equal(valid.ok, true)
    assert.equal(valid.status, 'ada_foto')
    assert.equal(valid.fotoMime, 'image/jpeg')
    assert.equal(valid.fotoUkuran, JPEG_BUF.length)
})

test('mode lewati menerima status sah dan fallback ke dilewati_tanpa_kamera', () => {
    const tanpaKamera = validasiVerifikasiPayload({
        mode: 'lewati',
        statusLewati: 'status_ngawur',
        alasan: 'PC kantor tanpa webcam',
        consent: false,
    })
    assert.equal(tanpaKamera.ok, true)
    assert.equal(tanpaKamera.status, 'dilewati_tanpa_kamera')
    assert.equal(tanpaKamera.fotoBuffer, null)
    assert.equal(tanpaKamera.alasan, 'PC kantor tanpa webcam')

    const ditolak = validasiVerifikasiPayload({
        mode: 'lewati',
        statusLewati: 'dilewati_izin_ditolak',
        consent: false,
    })
    assert.equal(ditolak.ok, true)
    assert.equal(ditolak.status, 'dilewati_izin_ditolak')
})
