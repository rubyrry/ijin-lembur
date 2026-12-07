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
--      - tijin     : no_tiket + idx_tijin_no_tiket
--      - tkaryawan : password_mobile, pwd_mobile_aktif,
--                    pwd_mobile_diubah_oleh, pwd_mobile_diubah_pada
--                    + idx_tkaryawan_pwd_mobile
--   2. Buat tabel baru milik aplikasi Izin & Lembur (jika belum ada):
--      - tpengajuan_ijin (16 kolom), tpengajuan_ijin_dtl
--      - tpengajuan_ijin_lampiran (7 kolom BLOB), tpengajuan_ijin_lampiran_link (relasi many-to-many)
--      - tpengajuan_lembur (14 kolom), tpengajuan_lembur_dtl
--      - tpengajuan_approval, tpwd_mobile_log (penomoran dokumen memakai GET_LOCK)
--   3. Tambah menu & hak akses baru di HRIS (khusus user HRD & super):
--      - frmApprovalHrd (Approval Final HRD)
--      - frmResetPwdMobile (Reset Password Mobile)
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
  ADD KEY IF NOT EXISTS `idx_tkaryawan_pwd_mobile` (`pwd_mobile_aktif`);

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
  `pj_hrd_ubah_by`        varchar(30)  NULL DEFAULT NULL COMMENT 'User HRD terakhir yang memverifikasi/mengubah data',
  `pj_hrd_ubah_pada`      datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir HRD mengubah data pengajuan',
  `pj_hrd_ubah_ringkasan` varchar(255) NULL DEFAULT NULL COMMENT 'Ringkasan perubahan data oleh HRD (untuk notifikasi)',
  `pj_diedit_pada`        datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan',
  PRIMARY KEY (`pj_tiket`),
  KEY `idx_pj_pengaju` (`pj_pengaju_nik`),
  KEY `idx_pj_status` (`pj_status`),
  KEY `idx_pj_approver` (`pj_approver_nik`, `pj_status`),
  KEY `idx_pj_tanggal` (`pj_ij_tanggal`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Header pengajuan izin - app-owned';

-- Pastikan kolom pj_diedit_pada tersedia bila tabel tpengajuan_ijin sudah dibuat dari versi sebelumnya
ALTER TABLE `tpengajuan_ijin`
  ADD COLUMN IF NOT EXISTS `pj_diedit_pada` datetime NULL DEFAULT NULL
    COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan'
    AFTER `pj_hrd_ubah_ringkasan`;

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
  `pl_hrd_ubah_by`        varchar(30)  NULL DEFAULT NULL COMMENT 'User HRD terakhir yang memverifikasi/mengubah data',
  `pl_hrd_ubah_pada`      datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir HRD mengubah data pengajuan',
  `pl_hrd_ubah_ringkasan` varchar(255) NULL DEFAULT NULL COMMENT 'Ringkasan perubahan data oleh HRD (untuk notifikasi)',
  `pl_diedit_pada`        datetime     NULL DEFAULT NULL COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan',
  PRIMARY KEY (`pl_tiket`),
  KEY `idx_pl_pengaju` (`pl_pengaju_nik`),
  KEY `idx_pl_status` (`pl_status`),
  KEY `idx_pl_approver` (`pl_approver_nik`, `pl_status`),
  KEY `idx_pl_tanggal` (`pl_tanggal`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Header pengajuan lembur - app-owned';

-- Pastikan kolom pl_diedit_pada tersedia bila tabel tpengajuan_lembur sudah dibuat dari versi sebelumnya
ALTER TABLE `tpengajuan_lembur`
  ADD COLUMN IF NOT EXISTS `pl_diedit_pada` datetime NULL DEFAULT NULL
    COMMENT 'Waktu terakhir pengaju mengedit pengajuan sebelum diproses atasan'
    AFTER `pl_hrd_ubah_ringkasan`;

-- 2e. Detail pengajuan lembur (per NIK per tanggal)
CREATE TABLE IF NOT EXISTS `tpengajuan_lembur_dtl` (
  `pl_tiket`      varchar(20)  NOT NULL COMMENT 'FK logis ke tpengajuan_lembur.pl_tiket',
  `pl_nik`        varchar(20)  NOT NULL COMMENT 'NIK karyawan yang lembur',
  `pl_tanggal`    date         NOT NULL COMMENT 'Tanggal lembur',
  `pl_jammulai`   time         NOT NULL DEFAULT '00:00:00',
  `pl_jamakhir`   time         NOT NULL DEFAULT '00:00:00',
  `pl_keterangan` varchar(200) NOT NULL DEFAULT '',
  `pl_panggilan`  int(11)      NOT NULL DEFAULT 0 COMMENT '0 lembur biasa, 1 lembur panggilan',
  `pl_lem_nomor`  varchar(20)  NULL DEFAULT NULL COMMENT 'Nomor SPL (LEM.YYYYMM.NNNN) setelah HRD acc final',
  PRIMARY KEY (`pl_tiket`, `pl_nik`, `pl_tanggal`),
  KEY `idx_pld_tiket` (`pl_tiket`),
  KEY `idx_pld_nik` (`pl_nik`),
  KEY `idx_pld_lem_nomor` (`pl_lem_nomor`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Detail pengajuan lembur per NIK/tanggal - app-owned';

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

-- ---------------------------------------------------------------------------
-- 3) PENAMBAHAN MENU & HAK AKSES HRIS (JIKA BELUM ADA)
--    Hanya user HRD dan super (yang ada di tuser) yang diberi grant edit=Y.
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

INSERT INTO `thakuser` (`hak_user_kode`, `hak_men_id`, `hak_men_insert`, `hak_men_edit`, `hak_men_delete`)
SELECT `u`.`user_kode`, `m`.`men_id`, 'N', 'Y', 'N'
FROM `tmenu` `m`
JOIN `tuser` `u` ON `u`.`user_kode` IN ('HRD', 'super')
WHERE `m`.`men_nama` IN ('frmApprovalHrd', 'frmResetPwdMobile')
  AND NOT EXISTS (
    SELECT 1 FROM `thakuser` `h`
    WHERE `h`.`hak_user_kode` = `u`.`user_kode` AND `h`.`hak_men_id` = `m`.`men_id`
  );
