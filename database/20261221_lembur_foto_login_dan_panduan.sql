-- ============================================================================
-- Migrasi Inkremental Terbaru — Database `hrd2`
-- (Gabungan Lembur Hari Libur + Verifikasi Foto Login SIP + Panduan/Tutorial SIP)
-- ============================================================================
-- Mencakup:
--   1. Tambah kolom Lembur Hari Libur:
--      - tpengajuan_lembur_dtl.pl_hari_libur
--      - tlembur_dtl.lemd_hari_libur
--   2. Hapus kolom redundant (semua perubahan HRD di HRIS tampil sebagai 'HRD'):
--      - tpengajuan_ijin.pj_hrd_ubah_by
--      - tpengajuan_lembur.pl_hrd_ubah_by
--   3. Buat tabel Verifikasi Foto Login SIP (Sistem Izin Pegawai) & Pengaturan Retensi:
--      - tlogin_verifikasi (simpan foto BLOB sesi login / status lewati + audit hapus)
--      - tsetting_verifikasi (pengaturan retensi foto, default 7 hari)
--   4. Buat tabel Panduan & Video Tutorial SIP:
--      - tpanduan_sip (tautan video tutorial & user manual berupa link GDrive atau file PDF BLOB)
--   5. Tambah kolom tautan sesi login pada pengajuan Izin & Lembur, serta preferensi reminder email:
--      - tpengajuan_ijin.pj_login_verifikasi_id (+ indeks)
--      - tpengajuan_lembur.pl_login_verifikasi_id (+ indeks)
--      - tkaryawan.reminder_email_jam (8 = 08.00, 9 = 09.00, 0 = nonaktif), reminder_email_terakhir
--   6. Tambah menu & hak akses HRIS (YYY khusus user HRD & super):
--      - frmFotoLogin (SIP Login)
--
-- Idempoten (aman dijalankan ulang di MySQL 8+ maupun MariaDB 10.4+).
-- ============================================================================

USE `hrd2`;
SET NAMES utf8mb4;

-- ---------------------------------------------------------------------------
-- 1) KOLOM LEMBUR HARI LIBUR
-- ---------------------------------------------------------------------------

SET @sql1 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tpengajuan_lembur_dtl'
              AND COLUMN_NAME = 'pl_hari_libur'
        ),
        'SELECT "Kolom tpengajuan_lembur_dtl.pl_hari_libur sudah ada" AS info',
        'ALTER TABLE tpengajuan_lembur_dtl ADD COLUMN pl_hari_libur TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''0 hari kerja, 1 lembur hari libur'' AFTER pl_panggilan'
    )
);
PREPARE stmt1 FROM @sql1;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

SET @sql2 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tlembur_dtl'
              AND COLUMN_NAME = 'lemd_hari_libur'
        ),
        'SELECT "Kolom tlembur_dtl.lemd_hari_libur sudah ada" AS info',
        'ALTER TABLE tlembur_dtl ADD COLUMN lemd_hari_libur TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''0 hari kerja, 1 lembur hari libur'' AFTER lemd_panggilan'
    )
);
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

-- ---------------------------------------------------------------------------
-- 2) HAPUS KOLOM REDUNDANT pj_hrd_ubah_by & pl_hrd_ubah_by
-- ---------------------------------------------------------------------------

SET @sql3 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tpengajuan_ijin'
              AND COLUMN_NAME = 'pj_hrd_ubah_by'
        ),
        'ALTER TABLE tpengajuan_ijin DROP COLUMN pj_hrd_ubah_by',
        'SELECT "Kolom tpengajuan_ijin.pj_hrd_ubah_by sudah tidak ada" AS info'
    )
);
PREPARE stmt3 FROM @sql3;
EXECUTE stmt3;
DEALLOCATE PREPARE stmt3;

SET @sql4 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tpengajuan_lembur'
              AND COLUMN_NAME = 'pl_hrd_ubah_by'
        ),
        'ALTER TABLE tpengajuan_lembur DROP COLUMN pl_hrd_ubah_by',
        'SELECT "Kolom tpengajuan_lembur.pl_hrd_ubah_by sudah tidak ada" AS info'
    )
);
PREPARE stmt4 FROM @sql4;
EXECUTE stmt4;
DEALLOCATE PREPARE stmt4;

-- ---------------------------------------------------------------------------
-- 3) TABEL VERIFIKASI FOTO LOGIN SIP & PENGATURAN RETENSI
-- ---------------------------------------------------------------------------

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

UPDATE `tsetting_verifikasi`
SET `sv_nilai` = '7', `sv_updated_by` = 'sistem', `sv_updated_at` = NOW()
WHERE `sv_kunci` = 'retensi_foto_login_hari' AND `sv_nilai` = '90' AND `sv_updated_by` = 'sistem';

-- ---------------------------------------------------------------------------
-- 4) TABEL PANDUAN & VIDEO TUTORIAL SIP (DIKELOLA DARI HRIS)
-- ---------------------------------------------------------------------------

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
-- 5) TAUTAN SESI LOGIN KE PENGAJUAN IZIN & LEMBUR
-- ---------------------------------------------------------------------------

SET @sql5 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tpengajuan_ijin'
              AND COLUMN_NAME = 'pj_login_verifikasi_id'
        ),
        'SELECT "Kolom tpengajuan_ijin.pj_login_verifikasi_id sudah ada" AS info',
        'ALTER TABLE tpengajuan_ijin ADD COLUMN pj_login_verifikasi_id BIGINT(20) NULL DEFAULT NULL COMMENT ''FK logis ke tlogin_verifikasi.lv_id sesi login pengaju'' AFTER pj_diedit_pada'
    )
);
PREPARE stmt5 FROM @sql5;
EXECUTE stmt5;
DEALLOCATE PREPARE stmt5;

SET @sql5i = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tpengajuan_ijin'
              AND INDEX_NAME = 'idx_pj_lv'
        ),
        'SELECT "Indeks idx_pj_lv sudah ada" AS info',
        'ALTER TABLE tpengajuan_ijin ADD KEY idx_pj_lv (pj_login_verifikasi_id)'
    )
);
PREPARE stmt5i FROM @sql5i;
EXECUTE stmt5i;
DEALLOCATE PREPARE stmt5i;

SET @sql6 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tpengajuan_lembur'
              AND COLUMN_NAME = 'pl_login_verifikasi_id'
        ),
        'SELECT "Kolom tpengajuan_lembur.pl_login_verifikasi_id sudah ada" AS info',
        'ALTER TABLE tpengajuan_lembur ADD COLUMN pl_login_verifikasi_id BIGINT(20) NULL DEFAULT NULL COMMENT ''FK logis ke tlogin_verifikasi.lv_id sesi login pengaju'' AFTER pl_diedit_pada'
    )
);
PREPARE stmt6 FROM @sql6;
EXECUTE stmt6;
DEALLOCATE PREPARE stmt6;

SET @sql6i = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tpengajuan_lembur'
              AND INDEX_NAME = 'idx_pl_lv'
        ),
        'SELECT "Indeks idx_pl_lv sudah ada" AS info',
        'ALTER TABLE tpengajuan_lembur ADD KEY idx_pl_lv (pl_login_verifikasi_id)'
    )
);
PREPARE stmt6i FROM @sql6i;
EXECUTE stmt6i;
DEALLOCATE PREPARE stmt6i;

-- Preferensi pengingat email harian atasan/manager pada tkaryawan
SET @sql6b = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tkaryawan'
              AND COLUMN_NAME = 'reminder_email'
        ),
        'SELECT "Kolom tkaryawan.reminder_email sudah ada" AS info',
        'ALTER TABLE tkaryawan ADD COLUMN reminder_email VARCHAR(100) NULL DEFAULT NULL COMMENT ''Alamat email khusus pengingat harian SIP (terpisah dari kar_email HRIS)'' AFTER kar_email'
    )
);
PREPARE stmt6b FROM @sql6b;
EXECUTE stmt6b;
DEALLOCATE PREPARE stmt6b;

SET @sql7 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tkaryawan'
              AND COLUMN_NAME = 'reminder_email_jam'
        ),
        'SELECT "Kolom tkaryawan.reminder_email_jam sudah ada" AS info',
        'ALTER TABLE tkaryawan ADD COLUMN reminder_email_jam TINYINT(4) NOT NULL DEFAULT 0 COMMENT ''Jam kirim email reminder WIB: 0=nonaktif, 8=08.00, 9=09.00'' AFTER reminder_email'
    )
);
PREPARE stmt7 FROM @sql7;
EXECUTE stmt7;
DEALLOCATE PREPARE stmt7;

SET @sql8 = (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'tkaryawan'
              AND COLUMN_NAME = 'reminder_email_terakhir'
        ),
        'SELECT "Kolom tkaryawan.reminder_email_terakhir sudah ada" AS info',
        'ALTER TABLE tkaryawan ADD COLUMN reminder_email_terakhir DATE NULL DEFAULT NULL COMMENT ''Tanggal terakhir email reminder berhasil dikirim (anti kirim ganda)'' AFTER reminder_email_jam'
    )
);
PREPARE stmt8 FROM @sql8;
EXECUTE stmt8;
DEALLOCATE PREPARE stmt8;

-- ---------------------------------------------------------------------------
-- 6) MENU & HAK AKSES HRIS: frmFotoLogin (SIP Login) — YYY untuk HRD & super
-- ---------------------------------------------------------------------------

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
SELECT `u`.`user_kode`, `m`.`men_id`, 'Y', 'Y', 'Y'
FROM `tmenu` `m`
JOIN `tuser` `u` ON `u`.`user_kode` IN ('HRD', 'super')
WHERE `m`.`men_nama` = 'frmFotoLogin'
  AND NOT EXISTS (
    SELECT 1 FROM `thakuser` `h`
    WHERE `h`.`hak_user_kode` = `u`.`user_kode` AND `h`.`hak_men_id` = `m`.`men_id`
  );

-- Verifikasi hasil:
SHOW COLUMNS FROM tpengajuan_lembur_dtl LIKE 'pl_hari_libur';
SHOW COLUMNS FROM tlembur_dtl LIKE 'lemd_hari_libur';
SHOW COLUMNS FROM tpengajuan_ijin LIKE 'pj_login_verifikasi_id';
SHOW COLUMNS FROM tpengajuan_lembur LIKE 'pl_login_verifikasi_id';
SHOW TABLES LIKE 'tlogin_verifikasi';
SHOW TABLES LIKE 'tsetting_verifikasi';
SHOW TABLES LIKE 'tpanduan_sip';
SELECT * FROM tsetting_verifikasi;
SELECT m.men_id, m.men_nama, m.men_keterangan, h.hak_user_kode, h.hak_men_insert, h.hak_men_edit, h.hak_men_delete
  FROM tmenu m LEFT JOIN thakuser h ON h.hak_men_id = m.men_id
  WHERE m.men_nama = 'frmFotoLogin';
