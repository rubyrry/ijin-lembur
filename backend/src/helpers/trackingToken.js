import { createHmac, timingSafeEqual } from 'node:crypto'

const PREFIX = 'izin-qr:'

function secretTracking() {
    return process.env.TRACKING_TOKEN_SECRET || process.env.JWT_SECRET || 'ijin-lembur-tracking-secret'
}

function tandaTangan(tiket) {
    return createHmac('sha256', secretTracking())
        .update(`${PREFIX}${tiket}`)
        .digest()
        .subarray(0, 18)
}

/** Buat token tracking publik bertanda tangan HMAC-SHA256 untuk nomor tiket izin. */
export function buatTokenTrackingIzin(tiket) {
    const bersih = String(tiket || '').trim()
    if (!bersih) return ''
    const payload = Buffer.from(bersih, 'utf8').toString('base64url')
    const sig = tandaTangan(bersih).toString('base64url')
    return `${payload}.${sig}`
}

/** Verifikasi token tracking publik; kembalikan nomor tiket jika sah, atau null jika tidak sah. */
export function verifikasiTokenTrackingIzin(token) {
    const raw = String(token || '').trim()
    const parts = raw.split('.')
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null

    let tiket = ''
    let sigBuf
    try {
        tiket = Buffer.from(parts[0], 'base64url').toString('utf8').trim()
        sigBuf = Buffer.from(parts[1], 'base64url')
    } catch {
        return null
    }
    if (!tiket || tiket.length > 64) return null

    const expected = tandaTangan(tiket)
    if (sigBuf.length !== expected.length) return null
    if (!timingSafeEqual(sigBuf, expected)) return null
    return tiket
}
