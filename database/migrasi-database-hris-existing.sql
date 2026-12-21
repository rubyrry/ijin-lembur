-- ============================================================================
-- Migrasi Inkremental — Aplikasi Izin & Lembur (untuk Database HRIS Existing)
-- Target Engine: MariaDB 10.4+ (XAMPP / hrd2)
-- ============================================================================
-- Tujuan:
--   Hanya MENAMBAHKAN kolom, indeks, tabel baru, serta menu/hak akses HRIS
--   yang dibutuhkan aplikasi Izin & Lembur ke database HRIS yang SUDAH ADA.
--   TIDAK membuat ulang tabel bawaan HRIS (tkaryawan, tpabrik, tijin,
--   tlembur_hdr, tlembur_dtl, tmenu, thakuser, dll.) dan TIDAK mengandung
--   perintah DROP / DELETE / TRUNCATE / UPDATE data lama.
--
-- Sifat:
--   100% idempoten (ADD COLUMN IF NOT EXISTS, ADD KEY IF NOT EXISTS,
--   CREATE TABLE IF NOT EXISTS, INSERT ... WHERE NOT EXISTS) sehingga aman
--   dijalankan ulang di database yang sudah sebagian atau seluruhnya termigrasi.
--
-- Ringkasan perubahan terhadap database HRIS lama:
--   1. Tambah kolom & indeks di tabel HRIS existing:
--      - tijin       : no_tiket + idx_tijin_no_tiket
--      - tkaryawan   : password_mobile, pwd_mobile_aktif,
--                      pwd_mobile_diubah_oleh, pwd_mobile_diubah_pada
--                      + idx_tkaryawan_pwd_mobile
--      - tlembur_dtl : lemd_hari_libur
--   2. Buat tabel baru milik aplikasi Izin & Lembur (jika belum ada):
--      - tpengajuan_ijin (17 kolom), tpengajuan_ijin_dtl
--      - tpengajuan_ijin_lampiran (7 kolom BLOB), tpengajuan_ijin_lampiran_link (relasi many-to-many)
--      - tpengajuan_lembur (15 kolom), tpengajuan_lembur_dtl
--      - tpengajuan_approval, tpwd_mobile_log (penomoran dokumen memakai GET_LOCK)
--      - tlogin_verifikasi (foto wajah login BLOB & jejak retensi), tsetting_verifikasi (retensi default 7 hari), tpanduan_sip (video tutorial & user manual)
--   3. Tambah menu & hak akses baru di HRIS (khusus user HRD & super):
--      - frmApprovalHrd (Approval Final HRD)
--      - frmResetPwdMobile (Reset Password Mobile)
--      - frmFotoLogin (SIP Login — YYY)
--
-- Prasyarat & langkah lanjutan:
--   - Untuk lampiran BLOB surat dokter, pastikan konfigurasi MariaDB memakai
--     max_allowed_packet >= 16M pada bagian [mysqld] di my.ini / my.cnf.
--   - Password mobile karyawan aktif otomatis diaktifkan saat login pertama
--     (tahun lahir, atau "123456" bila kar_tgllahir kosong) dan saat input
--     karyawan baru di HRIS. Script `npm run seed-password` kini opsional.
-- ============================================================================

USE `hrd2`;
SET NAMES utf8mb4;

-- ---------------------------------------------------------------------------
-- 1) PENAMBAHAN KOLOM & INDEKS PADA TABEL HRIS EXISTING
-- ---------------------------------------------------------------------------

-- 1a. tijin: tautan nomor tiket dari aplikasi mobile (NULL untuk izin buatan HRIS)
ALTER TABLE `tijin`
  ADD COLUMN IF NOT EXISTS `no_tiket` varchar(20) NULL DEFAULT NULL
    COMMENT 'Nomor tiket pengajuan aplikasi mobile (TIK.YYYYMM.NNNN); NULL untuk izin buatan HRIS'
    AFTER `ij_keterangan`,
  ADD KEY IF NOT EXISTS `idx_tijin_no_tiket` (`no_tiket`);

-- 1b. tkaryawan: akun login mobile (hash bcrypt tahun lahir + status aktif + jejak ubah)
ALTER TABLE `tkaryawan`
  ADD COLUMN IF NOT EXISTS `password_mobile` varchar(255) NULL DEFAULT NULL
    COMMENT 'Hash bcrypt password login mobile; awal = tahun lahir'
    AFTER `kar_jurusan`,
  ADD COLUMN IF NOT EXISTS `pwd_mobile_aktif` tinyint(4) NOT NULL DEFAULT 1
    COMMENT '1 = akun mobile aktif, 0 = dinonaktifkan'
    AFTER `password_mobile`,
  ADD COLUMN IF NOT EXISTS `pwd_mobile_diubah_oleh` varchar(20) NULL DEFAULT NULL
    COMMENT 'NIK/user HRIS pengubah password terakhir (sistem saat seed)'
    AFTER `pwd_mobile_aktif`,
  ADD COLUMN IF NOT EXISTS `pwd_mobile_diubah_pada` datetime NULL DEFAULT NULL
    COMMENT 'Waktu ubah password mobile terakhir'
    AFTER `pwd_mobile_diubah_oleh`,
  ADD COLUMN IF NOT EXISTS `reminder_email` varchar(100) NULL DEFAULT NULL
    COMMENT 'Alamat email khusus pengingat harian SIP (terpisah dari kar_email HRIS)'
    AFTER `kar_email`,
  ADD COLUMN IF NOT EXISTS `reminder_email_jam` tinyint(4) NOT NULL DEFAULT 0
    COMMENT 'Jam kirim email reminder WIB: 0=nonaktif, 8=08.00, 9=09.00'
    AFTER `reminder_email`,
  ADD COLUMN IF NOT EXISTS `reminder_email_terakhir` date NULL DEFAULT NULL
    COMMENT 'Tanggal terakhir email reminder berhasil dikirim (anti kirim ganda)'
    AFTER `reminder_email_jam`,
  ADD KEY IF NOT EXISTS `idx_tkaryawan_pwd_mobile` (`pwd_mobile_aktif`);

-- 1c. tlembur_dtl: penanda lembur hari libur
ALTER TABLE `tlembur_dtl`
  ADD COLUMN IF NOT EXISTS `lemd_hari_libur` tinyint(1) NOT NULL DEFAULT 0
    COMMENT '0 hari kerja, 1 lembur hari libur'
    AFTER `lemd_panggilan`;

-- ---------------------------------------------------------------------------
-- 2) TABEL BARU MILIK APLIKASI IZIN & LEMBUR (JIKA BELUM ADA)
-- ---------------------------------------------------------------------------

-- 2a. Header pengajuan izin (ramping 16 kolom; detail jejak tahap di tpengajuan_approval)
CREATE TABLE IF NOT EXISTS `tpengajuan_ijin` (
  `pj_tiket`              varchar(20)  NOT NULL COMMENT 'TIK.YYYYMM.NNNN',
  `pj_tipe`               varchar(10)  NOT NULL DEFAULT 'mandiri' COMMENT 'mandiri | kolektif',
  `pj_pengaju_nik`        varchar(20)  NOT NULL COMMENT 'NIK karyawan yang mengajukan',
  `pj_tanggal_buat`       datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `pj_ji_id`              int(11)      NOT NULL COMMENT 'tjenisijin.ji_id',
  `pj_ij_tanggal`         date         NOT NULL,
  `pj_ij_tanggal2`        date         NOT NULL,
  `pj_jam`                time         NOT NULL DEFAULT '00:00:00',
  `pj_jam2`               time         NOT NULL DEFAULT '00:00:00',
  `pj_alasan`             varchar(100) NOT NULL DEFAULT '',
  `pj_status`             varchar(20)  NOT NULL DEFAULT 'menunggu_atasan'
                          COMMENT 'menunggu_atasan | menunggu_manager | menunggu_hrd | diterima | ditolak | dibatalkan | sebagian',
  `pj_approver_nik`       varchar(20)  NULL DEFAULT NULL COMMENT 'NIK atasan/manager aktif yang sedang menunggu memproses',
  `pj_approver_level`     tinyint(4)   NOT NULL DEFAULT 1 COMMENT 'Urutan tingkat atasan saat ini (1, 2, 3, ...)',
  `pj_hrd_ubah_pada`      datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir HRD mengubah data pengajuan',
  `pj_hrd_ubah_ringkasan` varchar(255) NULL DEFAULT NULL COMMENT 'Ringkasan perubahan data oleh HRD (untuk notifikasi)',
  `pj_diedit_pada`        datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan',
  `pj_login_verifikasi_id` bigint(20)  NULL DEFAULT NULL COMMENT 'FK logis ke tlogin_verifikasi.lv_id sesi login pengaju',
  PRIMARY KEY (`pj_tiket`),
  KEY `idx_pj_pengaju` (`pj_pengaju_nik`),
  KEY `idx_pj_status` (`pj_status`),
  KEY `idx_pj_approver` (`pj_approver_nik`, `pj_status`),
  KEY `idx_pj_tanggal` (`pj_ij_tanggal`),
  KEY `idx_pj_lv` (`pj_login_verifikasi_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Header pengajuan izin - app-owned';

-- Pastikan kolom pj_diedit_pada & pj_login_verifikasi_id tersedia bila tabel dibuat dari versi sebelumnya
ALTER TABLE `tpengajuan_ijin`
  ADD COLUMN IF NOT EXISTS `pj_diedit_pada` datetime NULL DEFAULT NULL
    COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan'
    AFTER `pj_hrd_ubah_ringkasan`,
  ADD COLUMN IF NOT EXISTS `pj_login_verifikasi_id` bigint(20) NULL DEFAULT NULL
    COMMENT 'FK logis ke tlogin_verifikasi.lv_id sesi login pengaju'
    AFTER `pj_diedit_pada`,
  ADD KEY IF NOT EXISTS `idx_pj_lv` (`pj_login_verifikasi_id`),
  DROP COLUMN IF EXISTS `pj_hrd_ubah_by`;

-- 2b. Detail pengajuan izin (per NIK)
CREATE TABLE IF NOT EXISTS `tpengajuan_ijin_dtl` (
  `pj_tiket`    varchar(20) NOT NULL,
  `pj_nik`      varchar(20) NOT NULL COMMENT 'Karyawan yang didaftarkan dalam pengajuan',
  `pj_ij_nomor` varchar(20) NULL DEFAULT NULL COMMENT 'Nomor izin (IJN.YYYYMM.NNNN) setelah HRD acc final',
  PRIMARY KEY (`pj_tiket`, `pj_nik`),
  KEY `idx_pjd_ij_nomor` (`pj_ij_nomor`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Detail pengajuan izin per NIK - app-owned';

-- 2c. Lampiran izin (BLOB fisik — 1 file disimpan 1x tanpa duplikasi)
CREATE TABLE IF NOT EXISTS `tpengajuan_ijin_lampiran` (
  `lamp_id`          int(11)      NOT NULL AUTO_INCREMENT,
  `lamp_upload_nik`  varchar(20)  NOT NULL COMMENT 'NIK yang mengunggah',
  `lamp_nama`        varchar(255) NULL DEFAULT NULL COMMENT 'Nama file asli',
  `lamp_mime`        varchar(100) NULL DEFAULT NULL COMMENT 'image/jpeg, image/png, ...',
  `lamp_ukuran`      int(11)      NULL DEFAULT NULL COMMENT 'Ukuran dalam byte',
  `lamp_data`        mediumblob   NOT NULL COMMENT 'Isi file (maks 16MB)',
  `lamp_dibuat_pada` datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`lamp_id`),
  KEY `idx_lamp_upload_nik` (`lamp_upload_nik`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Lampiran izin (foto surat dokter) — BLOB fisik terpisah';

-- 2d. Tautan lampiran ke tiket izin (many-to-many: mendukung multi-foto & berbagi antar tiket pecahan)
CREATE TABLE IF NOT EXISTS `tpengajuan_ijin_lampiran_link` (
  `pj_tiket` varchar(20) NOT NULL COMMENT 'TIK.YYYYMM.NNNN',
  `lamp_id`  int(11)     NOT NULL COMMENT 'FK logis ke tpengajuan_ijin_lampiran.lamp_id',
  PRIMARY KEY (`pj_tiket`, `lamp_id`),
  KEY `idx_lamp_link_id` (`lamp_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Relasi tiket izin ke lampiran BLOB (0 duplikasi BLOB)';

-- 2e. Header pengajuan lembur (ramping 14 kolom; detail jejak tahap di tpengajuan_approval)
CREATE TABLE IF NOT EXISTS `tpengajuan_lembur` (
  `pl_tiket`              varchar(20)  NOT NULL COMMENT 'Nomor tiket: TIK.LMM.YYYYMM.NNNN',
  `pl_tipe`               varchar(10)  NOT NULL DEFAULT 'mandiri' COMMENT 'mandiri | kolektif',
  `pl_pengaju_nik`        varchar(20)  NOT NULL COMMENT 'NIK pengaju',
  `pl_tanggal_buat`       datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `pl_tanggal`            date         NULL DEFAULT NULL COMMENT 'Tanggal lembur (umumnya untuk kolektif)',
  `pl_pab_kode`           varchar(10)  NULL DEFAULT NULL COMMENT 'Kode pabrik/unit',
  `pl_bagian`             varchar(100) NULL DEFAULT NULL,
  `pl_jenis_kerja`        varchar(100) NULL DEFAULT NULL,
  `pl_status`             varchar(20)  NOT NULL DEFAULT 'menunggu_atasan'
                          COMMENT 'menunggu_atasan | menunggu_manager | menunggu_hrd | diterima | ditolak | dibatalkan | sebagian',
  `pl_approver_nik`       varchar(20)  NULL DEFAULT NULL COMMENT 'NIK atasan/manager aktif yang sedang menunggu memproses',
  `pl_approver_level`     tinyint(4)   NOT NULL DEFAULT 1 COMMENT 'Urutan tingkat atasan saat ini (1, 2, 3, ...)',
  `pl_hrd_ubah_pada`      datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir HRD mengubah data pengajuan',
  `pl_hrd_ubah_ringkasan` varchar(255) NULL DEFAULT NULL COMMENT 'Ringkasan perubahan data oleh HRD (untuk notifikasi)',
  `pl_diedit_pada`        datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan',
  `pl_login_verifikasi_id` bigint(20)  NULL DEFAULT NULL COMMENT 'FK logis ke tlogin_verifikasi.lv_id sesi login pengaju',
  PRIMARY KEY (`pl_tiket`),
  KEY `idx_pl_pengaju` (`pl_pengaju_nik`),
  KEY `idx_pl_status` (`pl_status`),
  KEY `idx_pl_approver` (`pl_approver_nik`, `pl_status`),
  KEY `idx_pl_tanggal` (`pl_tanggal`),
  KEY `idx_pl_lv` (`pl_login_verifikasi_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Header pengajuan lembur - app-owned';

-- Pastikan kolom pl_diedit_pada & pl_login_verifikasi_id tersedia bila tabel dibuat dari versi sebelumnya
ALTER TABLE `tpengajuan_lembur`
  ADD COLUMN IF NOT EXISTS `pl_diedit_pada` datetime NULL DEFAULT NULL
    COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan'
    AFTER `pl_hrd_ubah_ringkasan`,
  ADD COLUMN IF NOT EXISTS `pl_login_verifikasi_id` bigint(20) NULL DEFAULT NULL
    COMMENT 'FK logis ke tlogin_verifikasi.lv_id sesi login pengaju'
    AFTER `pl_diedit_pada`,
  ADD KEY IF NOT EXISTS `idx_pl_lv` (`pl_login_verifikasi_id`),
  DROP COLUMN IF EXISTS `pl_hrd_ubah_by`;

-- 2e. Detail pengajuan lembur (per NIK per tanggal)
CREATE TABLE IF NOT EXISTS `tpengajuan_lembur_dtl` (
  `pl_tiket`      varchar(20)  NOT NULL COMMENT 'FK logis ke tpengajuan_lembur.pl_tiket',
  `pl_nik`        varchar(20)  NOT NULL COMMENT 'NIK karyawan yang lembur',
  `pl_tanggal`    date         NOT NULL COMMENT 'Tanggal lembur',
  `pl_jammulai`   time         NOT NULL DEFAULT '00:00:00',
  `pl_jamakhir`   time         NOT NULL DEFAULT '00:00:00',
  `pl_keterangan` varchar(200) NOT NULL DEFAULT '',
  `pl_panggilan`  int(11)      NOT NULL DEFAULT 0 COMMENT '0 lembur biasa, 1 lembur panggilan',
  `pl_hari_libur` tinyint(1)   NOT NULL DEFAULT 0 COMMENT '0 hari kerja, 1 lembur hari libur',
  `pl_lem_nomor`  varchar(20)  NULL DEFAULT NULL COMMENT 'Nomor SPL (LEM.YYYYMM.NNNN) setelah HRD acc final',
  PRIMARY KEY (`pl_tiket`, `pl_nik`, `pl_tanggal`),
  KEY `idx_pld_tiket` (`pl_tiket`),
  KEY `idx_pld_nik` (`pl_nik`),
  KEY `idx_pld_lem_nomor` (`pl_lem_nomor`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Detail pengajuan lembur per NIK/tanggal - app-owned';

-- Pastikan kolom pl_hari_libur tersedia bila tabel tpengajuan_lembur_dtl sudah dibuat dari versi sebelumnya
ALTER TABLE `tpengajuan_lembur_dtl`
  ADD COLUMN IF NOT EXISTS `pl_hari_libur` tinyint(1) NOT NULL DEFAULT 0
    COMMENT '0 hari kerja, 1 lembur hari libur'
    AFTER `pl_panggilan`;

-- 2f. Jejak keputusan approval per NIK per tahap (1 = setuju, 2 = tolak)
CREATE TABLE IF NOT EXISTS `tpengajuan_approval` (
  `pa_id`      bigint(20)   NOT NULL AUTO_INCREMENT,
  `pa_jenis`   varchar(10)  NOT NULL COMMENT 'ijin | lembur',
  `pa_tiket`   varchar(20)  NOT NULL COMMENT 'Nomor tiket pengajuan',
  `pa_nik`     varchar(20)  NOT NULL COMMENT 'NIK karyawan yang diputuskan',
  `pa_tahap`   varchar(10)  NOT NULL COMMENT 'atasan | atasan_1..N | manager | direktur | hrd',
  `pa_status`  tinyint(4)   NOT NULL COMMENT '1 = setuju, 2 = tolak',
  `pa_alasan`  varchar(50)  NULL DEFAULT NULL COMMENT 'Alasan penolakan (1. Tidak Sesuai / 2. Melewati Jam)',
  `pa_catatan` varchar(200) NULL DEFAULT NULL,
  `pa_by`      varchar(30)  NULL DEFAULT NULL COMMENT 'NIK/identitas approver',
  `pa_pada`    datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`pa_id`),
  UNIQUE KEY `uq_pa_keputusan` (`pa_jenis`, `pa_tiket`, `pa_nik`, `pa_tahap`),
  KEY `idx_pa_tiket` (`pa_jenis`, `pa_tiket`),
  KEY `idx_pa_tahap_status` (`pa_jenis`, `pa_tahap`, `pa_status`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Jejak approval per NIK (atasan/manager/hrd) - app-owned';

-- 2g. Riwayat reset/perubahan password mobile karyawan (dipakai HRIS Reset Password Mobile)
CREATE TABLE IF NOT EXISTS `tpwd_mobile_log` (
  `lg_id`         int(11)      NOT NULL AUTO_INCREMENT,
  `lg_nik`        varchar(20)  NOT NULL COMMENT 'Pemilik akun (tkaryawan.kar_Nik)',
  `lg_oleh`       varchar(20)  NOT NULL COMMENT 'User HRIS / NIK pengubah, atau "sistem" saat seed awal',
  `lg_waktu`      datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `lg_keterangan` varchar(100) NOT NULL DEFAULT '',
  PRIMARY KEY (`lg_id`),
  KEY `idx_pwd_log_nik` (`lg_nik`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Riwayat perubahan/reset password mobile karyawan';

-- 2h. Log verifikasi foto wajah saat login SIP (BLOB terpisah + audit hapus)
CREATE TABLE IF NOT EXISTS `tlogin_verifikasi` (
  `lv_id`                bigint(20)   NOT NULL AUTO_INCREMENT,
  `lv_nik`               varchar(20)  NOT NULL COMMENT 'NIK karyawan yang login (tkaryawan.kar_Nik)',
  `lv_waktu_login`       datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Waktu verifikasi sesi login',
  `lv_status`            varchar(30)  NOT NULL DEFAULT 'ada_foto'
                         COMMENT 'ada_foto | dilewati_tanpa_kamera | dilewati_izin_ditolak | dilewati_pengguna | foto_dihapus',
  `lv_alasan_lewati`     varchar(200) NULL DEFAULT NULL COMMENT 'Keterangan bila capture kamera dilewati',
  `lv_consent_pada`      datetime     NULL DEFAULT NULL COMMENT 'Waktu pengguna menyetujui pemberitahuan pengambilan foto',
  `lv_foto_blob`         mediumblob   NULL DEFAULT NULL COMMENT 'Foto wajah terkompresi (NULL bila dilewati atau sudah dibersihkan)',
  `lv_foto_mime`         varchar(50)  NULL DEFAULT NULL COMMENT 'image/jpeg, image/webp, image/png',
  `lv_foto_ukuran`       int(11)      NULL DEFAULT NULL COMMENT 'Ukuran file foto dalam byte',
  `lv_foto_dihapus_pada` datetime     NULL DEFAULT NULL COMMENT 'Waktu foto BLOB dihapus manual admin atau retensi otomatis',
  `lv_foto_dihapus_oleh` varchar(30)  NULL DEFAULT NULL COMMENT 'User HRIS penghapus atau sistem_retensi',
  `lv_user_agent`        varchar(255) NULL DEFAULT NULL COMMENT 'Ringkasan browser/perangkat saat login',
  `lv_ip`                varchar(45)  NULL DEFAULT NULL COMMENT 'Alamat IP saat login',
  PRIMARY KEY (`lv_id`),
  KEY `idx_lv_nik_waktu` (`lv_nik`, `lv_waktu_login`),
  KEY `idx_lv_waktu` (`lv_waktu_login`),
  KEY `idx_lv_status` (`lv_status`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Log verifikasi foto wajah saat login SIP (Sistem Izin Pegawai)';

-- 2i. Pengaturan verifikasi & masa retensi foto login (default 7 hari)
CREATE TABLE IF NOT EXISTS `tsetting_verifikasi` (
  `sv_kunci`      varchar(50)  NOT NULL,
  `sv_nilai`      varchar(255) NOT NULL,
  `sv_updated_by` varchar(30)  NULL DEFAULT NULL,
  `sv_updated_at` datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`sv_kunci`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Pengaturan verifikasi & retensi foto login SIP (Sistem Izin Pegawai)';

INSERT INTO `tsetting_verifikasi` (`sv_kunci`, `sv_nilai`, `sv_updated_by`)
SELECT 'retensi_foto_login_hari', '7', 'sistem'
WHERE NOT EXISTS (
  SELECT 1 FROM `tsetting_verifikasi` WHERE `sv_kunci` = 'retensi_foto_login_hari'
);

-- 2j. Panduan & video tutorial SIP (tautan eksternal atau PDF BLOB, dikelola dari HRIS)
CREATE TABLE IF NOT EXISTS `tpanduan_sip` (
  `pd_kunci`       varchar(30)  NOT NULL COMMENT 'video_tutorial | user_manual',
  `pd_judul`       varchar(100) NOT NULL DEFAULT '',
  `pd_tipe`        varchar(10)  NOT NULL DEFAULT 'link' COMMENT 'link | pdf',
  `pd_url`         varchar(500) NULL DEFAULT NULL COMMENT 'URL Google Drive / YouTube / tautan eksternal',
  `pd_file_nama`   varchar(255) NULL DEFAULT NULL COMMENT 'Nama file PDF asli bila tipe = pdf',
  `pd_file_mime`   varchar(100) NULL DEFAULT NULL COMMENT 'application/pdf',
  `pd_file_ukuran` int(11)      NULL DEFAULT NULL COMMENT 'Ukuran file PDF dalam byte',
  `pd_file_blob`   mediumblob   NULL DEFAULT NULL COMMENT 'Isi file PDF (maks 10MB)',
  `pd_updated_by`  varchar(30)  NULL DEFAULT NULL,
  `pd_updated_at`  datetime     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`pd_kunci`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Video tutorial & user manual SIP (dikelola dari HRIS)';

-- ---------------------------------------------------------------------------
-- 3) PENAMBAHAN MENU & HAK AKSES HRIS (JIKA BELUM ADA)
--    Hanya user HRD dan super (yang ada di tuser):
--    - frmApprovalHrd & frmResetPwdMobile: edit=Y
--    - frmFotoLogin (SIP Login): insert=Y, edit=Y, delete=Y
-- ---------------------------------------------------------------------------

INSERT INTO `tmenu` (`men_id`, `men_nama`, `men_keterangan`, `men_modul`)
SELECT COALESCE((SELECT MAX(`men_id`) FROM (SELECT `men_id` FROM `tmenu`) AS `m`), 0) + 1,
       'frmApprovalHrd', 'Approval Final HRD', 1
WHERE NOT EXISTS (
  SELECT 1 FROM `tmenu` WHERE `men_nama` = 'frmApprovalHrd'
);

INSERT INTO `tmenu` (`men_id`, `men_nama`, `men_keterangan`, `men_modul`)
SELECT COALESCE((SELECT MAX(`men_id`) FROM (SELECT `men_id` FROM `tmenu`) AS `m`), 0) + 1,
       'frmResetPwdMobile', 'Reset Password Mobile', 1
WHERE NOT EXISTS (
  SELECT 1 FROM `tmenu` WHERE `men_nama` = 'frmResetPwdMobile'
);

INSERT INTO `tmenu` (`men_id`, `men_nama`, `men_keterangan`, `men_modul`)
SELECT COALESCE((SELECT MAX(`men_id`) FROM (SELECT `men_id` FROM `tmenu`) AS `m`), 0) + 1,
       'frmFotoLogin', 'SIP Login', 1
WHERE NOT EXISTS (
  SELECT 1 FROM `tmenu` WHERE `men_nama` = 'frmFotoLogin'
);

UPDATE `tmenu`
SET `men_keterangan` = 'SIP Login'
WHERE `men_nama` = 'frmFotoLogin' AND COALESCE(`men_keterangan`, '') <> 'SIP Login';

INSERT INTO `thakuser` (`hak_user_kode`, `hak_men_id`, `hak_men_insert`, `hak_men_edit`, `hak_men_delete`)
SELECT `u`.`user_kode`, `m`.`men_id`, 'N', 'Y', 'N'
FROM `tmenu` `m`
JOIN `tuser` `u` ON `u`.`user_kode` IN ('HRD', 'super')
WHERE `m`.`men_nama` IN ('frmApprovalHrd', 'frmResetPwdMobile')
  AND NOT EXISTS (
    SELECT 1 FROM `thakuser` `h`
    WHERE `h`.`hak_user_kode` = `u`.`user_kode` AND `h`.`hak_men_id` = `m`.`men_id`
  );

INSERT INTO `thakuser` (`hak_user_kode`, `hak_men_id`, `hak_men_insert`, `hak_men_edit`, `hak_men_delete`)
SELECT `u`.`user_kode`, `m`.`men_id`, 'Y', 'Y', 'Y'
FROM `tmenu` `m`
JOIN `tuser` `u` ON `u`.`user_kode` IN ('HRD', 'super')
WHERE `m`.`men_nama` = 'frmFotoLogin'
  AND NOT EXISTS (
    SELECT 1 FROM `thakuser` `h`
    WHERE `h`.`hak_user_kode` = `u`.`user_kode` AND `h`.`hak_men_id` = `m`.`men_id`
  );
