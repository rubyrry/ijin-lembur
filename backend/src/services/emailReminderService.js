import nodemailer from 'nodemailer'
import pool from '../config/database.js'

export const JAM_REMINDER_SAH = new Set([0, 8, 9])

export function validasiEmail(raw) {
    const s = String(raw ?? '').trim()
    if (!s) return { ok: true, email: '' }
    if (s.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) {
        return { ok: false, pesan: 'Format alamat email tidak valid.' }
    }
    return { ok: true, email: s }
}

export function validasiJamReminder(raw) {
    const n = parseInt(String(raw ?? ''), 10)
    if (!Number.isInteger(n) || !JAM_REMINDER_SAH.has(n)) {
        return { ok: false, pesan: 'Pilihan jam pengingat hanya 08:00, 09:00, atau Nonaktif.' }
    }
    return { ok: true, jam: n }
}

/** Hitung tanggal, jam, menit, dan hari (0=Minggu) dalam WIB (UTC+7). */
export function waktuSekarangWib(now = new Date()) {
    const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000)
    const y = wib.getUTCFullYear()
    const m = String(wib.getUTCMonth() + 1).padStart(2, '0')
    const d = String(wib.getUTCDate()).padStart(2, '0')
    return {
        tanggal: `${y}-${m}-${d}`,
        jam: wib.getUTCHours(),
        menit: wib.getUTCMinutes(),
        hari: wib.getUTCDay(),
    }
}

export function bangunKontenEmailReminder({ nama, jmlIjin, jmlLembur, appUrl = '', isTest = false }) {
    const namaTampil = String(nama || 'Bapak/Ibu').trim()
    const ijin = Number(jmlIjin || 0)
    const lembur = Number(jmlLembur || 0)
    const bagian = []
    if (ijin > 0) bagian.push(`${ijin} izin`)
    if (lembur > 0) bagian.push(`${lembur} lembur`)
    const ringkas = bagian.length ? bagian.join(' dan ') : '0 pengajuan (email uji coba)'

    const prefix = isTest ? '[TES] ' : ''
    const subject = `${prefix}[SIP] Pengingat Persetujuan: ${ringkas} menunggu tindakan Anda`
    const urlBersih = String(appUrl || '').trim().replace(/\/+$/, '')
    const queryJenis = ijin === 0 && lembur > 0 ? '?jenis=lembur' : ''
    const tautan = urlBersih ? `${urlBersih}/approval/atasan${queryJenis}` : ''

    const text = [
        `Halo ${namaTampil},`,
        '',
        isTest
            ? `Ini adalah email uji coba pengingat harian SIP. Saat ini antrean persetujuan Anda: ${ringkas}.`
            : `Ada pengajuan karyawan yang perlu Anda setujui: ${ringkas}.`,
        'Silakan segera buka aplikasi SIP (Sistem Izin Pegawai) untuk meninjau dan memproses pengajuan tersebut.',
        ...(tautan ? ['', `Buka aplikasi: ${tautan}`] : []),
        '',
        'Email ini dikirim otomatis pada hari kerja (tidak dikirim pada hari Minggu & hari libur).',
    ].join('\n')

    const barisHtml = []
    if (ijin > 0) barisHtml.push(`<div style="margin:2px 0">&bull; <strong>Pengajuan Izin:</strong> ${ijin} pengajuan</div>`)
    if (lembur > 0) barisHtml.push(`<div style="margin:2px 0">&bull; <strong>Pengajuan Lembur (SPL):</strong> ${lembur} pengajuan</div>`)
    const ringkasanHtml = barisHtml.length
        ? barisHtml.join('\n      ')
        : '<div style="margin:2px 0">Belum ada pengajuan yang menunggu persetujuan saat ini.</div>'

    const tombolHtml = tautan
        ? `<p style="margin:22px 0 8px"><a href="${tautan}" style="display:inline-block;padding:11px 20px;background:#134471;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;font-size:14px">Buka Aplikasi SIP</a></p>`
        : ''

    const html = `
<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:540px;margin:0 auto;padding:20px;color:#0f172a;background:#f8fafc;border-radius:12px">
  <div style="background:#134471;color:#ffffff;padding:14px 18px;border-radius:10px 10px 0 0">
    <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85">Portal Karyawan</div>
    <div style="font-size:17px;font-weight:800;margin-top:2px">SIP — Sistem Izin Pegawai</div>
  </div>
  <div style="background:#ffffff;padding:20px 18px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 10px 10px">
    <p style="margin:0 0 12px;font-size:14px">Halo <strong>${namaTampil}</strong>,</p>
    <p style="margin:0 0 14px;font-size:14px;line-height:1.55">
      ${isTest ? 'Ini adalah <strong>email uji coba</strong> pengingat harian SIP. ' : ''}Berikut ringkasan pengajuan karyawan yang perlu Anda setujui saat ini:
    </p>
    <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:12px 14px;margin-bottom:14px;font-size:14px">
      ${ringkasanHtml}
    </div>
    <p style="margin:0 0 6px;font-size:13.5px;color:#334155">
      Silakan segera buka aplikasi SIP untuk meninjau dan memproses pengajuan tersebut.
    </p>
    ${tombolHtml}
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0 10px" />
    <p style="margin:0;font-size:11.5px;color:#64748b">
      Email pengingat harian ini dikirim otomatis pada hari kerja (melewati Minggu &amp; hari libur). Anda dapat mengubah alamat email atau jam pengingat di menu Profil SIP.
    </p>
  </div>
</div>`.trim()

    return { subject, text, html }
}

export function isSmtpAktif() {
    const enabled = String(process.env.SMTP_ENABLED || '').toLowerCase() === 'true'
    return enabled && Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
}

function buatTransporter() {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
        const err = new Error('Konfigurasi SMTP belum lengkap di file .env (SMTP_HOST, SMTP_USER, SMTP_PASS).')
        err.statusCode = 400
        throw err
    }
    const port = parseInt(process.env.SMTP_PORT || '465', 10) || 465
    const secure = process.env.SMTP_SECURE !== undefined
        ? String(process.env.SMTP_SECURE).toLowerCase() === 'true'
        : port === 465
    return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    })
}

async function isHariLiburAtauMinggu(conn, tglIso, hari) {
    if (hari === 0) return true
    const [rows] = await conn.query(
        'SELECT 1 FROM tharilibur WHERE hl_tanggal = ? LIMIT 1',
        [tglIso]
    )
    return rows.length > 0
}

export async function kirimEmailTesUntukNik(nik) {
    const [rows] = await pool.query(
        `SELECT kar_Nik, kar_nama, reminder_email,
                (SELECT COUNT(*) FROM tpengajuan_ijin WHERE pj_approver_nik = tkaryawan.kar_Nik AND pj_status IN ('menunggu_atasan','menunggu_manager')) AS jml_ijin,
                (SELECT COUNT(*) FROM tpengajuan_lembur WHERE pl_approver_nik = tkaryawan.kar_Nik AND pl_status IN ('menunggu_atasan','menunggu_manager')) AS jml_lembur
         FROM tkaryawan WHERE kar_Nik = ? LIMIT 1`,
        [String(nik || '').trim()]
    )
    if (!rows.length) {
        const err = new Error('Data karyawan tidak ditemukan')
        err.statusCode = 404
        throw err
    }
    const u = rows[0]
    const email = String(u.reminder_email || '').trim()
    const cek = validasiEmail(email)
    if (!email || !cek.ok) {
        const err = new Error('Simpan alamat email yang valid terlebih dahulu sebelum mengirim email tes.')
        err.statusCode = 400
        throw err
    }

    const transporter = buatTransporter()
    const konten = bangunKontenEmailReminder({
        nama: u.kar_nama,
        jmlIjin: Number(u.jml_ijin || 0),
        jmlLembur: Number(u.jml_lembur || 0),
        appUrl: process.env.SIP_PUBLIC_URL || '',
        isTest: true,
    })
    await transporter.sendMail({
        from: process.env.SMTP_FROM || `SIP - Sistem Izin Pegawai <${process.env.SMTP_USER}>`,
        to: email,
        subject: konten.subject,
        text: konten.text,
        html: konten.html,
    })
    return { email, jml_ijin: Number(u.jml_ijin || 0), jml_lembur: Number(u.jml_lembur || 0) }
}

let sedangJalan = false

export async function jalankanReminderJam(jamTarget, { paksa = false } = {}) {
    if (!paksa && !isSmtpAktif()) return { terkirim: 0, dilewati: 'smtp_nonaktif' }
    if (sedangJalan) return { terkirim: 0, dilewati: 'sedang_berjalan' }
    sedangJalan = true
    try {
        const w = waktuSekarangWib()
        if (!paksa && (await isHariLiburAtauMinggu(pool, w.tanggal, w.hari))) {
            return { terkirim: 0, dilewati: 'hari_libur' }
        }

        const [penerima] = await pool.query(
            `SELECT k.kar_Nik AS nik, k.kar_nama AS nama, k.reminder_email AS email,
                    (SELECT COUNT(*) FROM tpengajuan_ijin pi
                     WHERE pi.pj_approver_nik = k.kar_Nik
                       AND pi.pj_status IN ('menunggu_atasan', 'menunggu_manager')) AS jml_ijin,
                    (SELECT COUNT(*) FROM tpengajuan_lembur pl
                     WHERE pl.pl_approver_nik = k.kar_Nik
                       AND pl.pl_status IN ('menunggu_atasan', 'menunggu_manager')) AS jml_lembur
             FROM tkaryawan k
             WHERE k.kar_status_aktif = 1
               AND k.reminder_email IS NOT NULL AND TRIM(k.reminder_email) LIKE '%@%'
               AND COALESCE(k.reminder_email_jam, 0) = ?
               AND (k.reminder_email_terakhir IS NULL OR k.reminder_email_terakhir < ?)
             HAVING (jml_ijin + jml_lembur) > 0`,
            [jamTarget, w.tanggal]
        )

        if (!penerima.length) return { terkirim: 0 }

        const transporter = buatTransporter()
        const from = process.env.SMTP_FROM || `SIP - Sistem Izin Pegawai <${process.env.SMTP_USER}>`
        const appUrl = process.env.SIP_PUBLIC_URL || ''
        let terkirim = 0

        for (const p of penerima) {
            const cek = validasiEmail(p.email)
            if (!cek.ok || !cek.email) continue
            try {
                const konten = bangunKontenEmailReminder({
                    nama: p.nama,
                    jmlIjin: Number(p.jml_ijin || 0),
                    jmlLembur: Number(p.jml_lembur || 0),
                    appUrl,
                })
                await transporter.sendMail({
                    from,
                    to: cek.email,
                    subject: konten.subject,
                    text: konten.text,
                    html: konten.html,
                })
                await pool.query(
                    'UPDATE tkaryawan SET reminder_email_terakhir = ? WHERE kar_Nik = ?',
                    [w.tanggal, p.nik]
                )
                terkirim += 1
            } catch (err) {
                console.warn(`[reminder-email] Gagal kirim ke ${p.nik} (${cek.email}):`, err.message)
            }
        }
        return { terkirim }
    } finally {
        sedangJalan = false
    }
}

/** Jalankan pengecekan setiap 60 detik; kirim otomatis pada pukul 08:00 dan 09:00 WIB. */
export function mulaiSchedulerReminderEmail() {
    let slotTerakhir = ''
    setInterval(() => {
        if (!isSmtpAktif()) return
        const w = waktuSekarangWib()
        if ((w.jam === 8 || w.jam === 9) && w.menit <= 2) {
            const slot = `${w.tanggal}-${w.jam}`
            if (slot === slotTerakhir) return
            slotTerakhir = slot
            jalankanReminderJam(w.jam).catch((err) =>
                console.warn('[reminder-email] Gagal menjalankan scheduler:', err.message)
            )
        }
    }, 60 * 1000).unref()
}
