-- ============================================================================
-- Setup Database Baru — Aplikasi Izin & Lembur + Integrasi HRIS (Satu File)
-- ============================================================================
-- Tujuan:
--   Script tunggal untuk menyiapkan SELURUH skema database yang dibutuhkan
--   aplikasi mobile Izin & Lembur beserta integrasinya di portal HRIS
--   (Approval Final HRD & Reset Password Mobile) saat pindah ke database baru.
--
-- Cakupan lengkap (gabungan semua migrasi):
--   1. Tabel referensi HRIS minimal (aman bila HRIS sudah ada: IF NOT EXISTS)
--      tkaryawan, tpabrik, tijin, tjenisijin, tlembur_hdr, tlembur_dtl,
--      tharilibur, tabsensi, tmenu, thakuser
--   2. Kolom tambahan pada tabel HRIS:
--      - tijin.no_tiket
--      - tkaryawan.password_mobile, pwd_mobile_aktif, pwd_mobile_diubah_oleh/pada
--      - tlembur_dtl.lemd_hari_libur
--   3. Tabel pengajuan Izin & Lembur (+ kolom approver, sesi login & lampiran BLOB many-to-many):
--      - tpengajuan_ijin (17 kolom), tpengajuan_ijin_dtl
--      - tpengajuan_ijin_lampiran (7 kolom BLOB), tpengajuan_ijin_lampiran_link
--      - tpengajuan_lembur (15 kolom), tpengajuan_lembur_dtl
--   4. Tabel workflow, audit & verifikasi login:
--      - tpengajuan_approval, tpwd_mobile_log (penomoran IJN/LEM memakai GET_LOCK + SELECT MAX)
--      - tlogin_verifikasi (foto wajah login BLOB & jejak retensi), tsetting_verifikasi (retensi default 7 hari), tpanduan_sip (video tutorial & user manual)
--   5. Hak akses HRIS (tmenu & thakuser — khusus user HRD & super):
--      - frmApprovalHrd (Approval Final HRD)
--      - frmResetPwdMobile (Reset Password Mobile)
--      - frmFotoLogin (SIP Login — YYY)
--
-- Catatan penting:
--   - Idempoten (CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS,
--     INSERT ... WHERE NOT EXISTS) sehingga aman dijalankan ulang.
--   - Tidak ada DROP/DELETE/UPDATE data existing.
--   - Untuk lampiran surat dokter BLOB, pastikan max_allowed_packet >= 16M
--     pada konfigurasi MySQL/MariaDB ([mysqld] max_allowed_packet=16M).
--   - Password mobile karyawan aktif otomatis diaktifkan saat login pertama
--     (tahun lahir, atau "123456" bila kar_tgllahir kosong) dan saat input
--     karyawan baru di HRIS. Script `npm run seed-password` kini opsional.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------------
-- 1) TABEL REFERENSI HRIS (MINIMAL)
--    Pada database HRIS yang sudah ada, tabel-tabel ini dilewati otomatis.
-- ---------------------------------------------------------------------------

-- 1a. tkaryawan
CREATE TABLE IF NOT EXISTS `tkaryawan` (
  `kar_Nik` varchar(20) NOT NULL DEFAULT '',
  `kar_nama` varchar(100) NOT NULL DEFAULT '',
  `kar_status_aktif` int(11) NOT NULL DEFAULT 0,
  `kar_tempatlahir` varchar(100) NOT NULL DEFAULT '',
  `kar_kode_absensi` varchar(30) NOT NULL DEFAULT '',
  `kar_tgllahir` date DEFAULT NULL,
  `kar_jenkel` int(11) NOT NULL DEFAULT 0,
  `kar_status_kawin` varchar(100) NOT NULL DEFAULT '',
  `kar_warganegara` varchar(100) NOT NULL DEFAULT '',
  `kar_agama` varchar(100) NOT NULL DEFAULT '',
  `kar_gol_darah` varchar(2) NOT NULL DEFAULT '',
  `kar_alamat` varchar(200) NOT NULL DEFAULT '',
  `kar_status_tinggal` varchar(100) NOT NULL DEFAULT '',
  `kar_notelp` varchar(20) NOT NULL DEFAULT '',
  `kar_noidentitas` varchar(40) NOT NULL DEFAULT '',
  `kar_pab_kode` varchar(5) NOT NULL DEFAULT '',
  `kar_dep_kode` varchar(10) NOT NULL DEFAULT '',
  `kar_jab_kode` varchar(10) NOT NULL DEFAULT '',
  `kar_golongan` varchar(100) NOT NULL DEFAULT '',
  `kar_status_kerja` int(11) NOT NULL DEFAULT 0,
  `kar_tglPKWT1` date DEFAULT NULL,
  `kar_tglPKWT2` date DEFAULT NULL,
  `kar_bagian` varchar(100) NOT NULL DEFAULT '',
  `kar_nik_atasan` varchar(20) NOT NULL DEFAULT '',
  `kar_tgl_masuk` date DEFAULT NULL,
  `kar_sistem_gaji` varchar(50) NOT NULL DEFAULT '',
  `kar_status_BPJS` int(11) NOT NULL DEFAULT 0,
  `kar_no_BPJS` varchar(50) NOT NULL DEFAULT '',
  `kar_namapasangan` varchar(50) NOT NULL DEFAULT '',
  `kar_hubungan` int(11) NOT NULL DEFAULT 0,
  `kar_status_hidup` int(11) NOT NULL DEFAULT 0,
  `kar_tgllahir2` date DEFAULT NULL,
  `kar_pk_id` int(11) NOT NULL DEFAULT 0,
  `kar_keterangan_kerja` varchar(50) NOT NULL DEFAULT '',
  `kar_alamat2` varchar(200) NOT NULL DEFAULT '',
  `kar_telp2` varchar(20) NOT NULL DEFAULT '',
  `kar_status_premi` tinyint(4) NOT NULL DEFAULT 0,
  `kar_GAPOK` double NOT NULL DEFAULT 0,
  `kar_T_MAKAN` double NOT NULL DEFAULT 0,
  `kar_T_HADIR` double NOT NULL DEFAULT 0,
  `kar_T_JABATAN` double NOT NULL DEFAULT 0,
  `kar_T_TRANSPORT` double NOT NULL DEFAULT 0,
  `kar_T_LAIN` double NOT NULL DEFAULT 0,
  `kar_T_BPJS` double NOT NULL DEFAULT 0,
  `kar_tgl_keluar` date DEFAULT NULL,
  `kar_rekeningbank` varchar(30) NOT NULL DEFAULT '',
  `kar_foto` longblob DEFAULT NULL,
  `kar_absensi_mobile` int(11) NOT NULL DEFAULT 0,
  `kar_no_NAKER` varchar(30) NOT NULL DEFAULT '',
  `kar_size` varchar(10) NOT NULL DEFAULT '',
  `kar_ibukandung` varchar(30) DEFAULT NULL,
  `kar_email` varchar(100) DEFAULT NULL,
  `kar_iskhusus` int(11) DEFAULT 0,
  `kar_tanpamasakerja` int(11) DEFAULT 0,
  `kar_pendidikanterakhir` varchar(100) DEFAULT NULL,
  `kar_jurusan` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`kar_Nik`),
  KEY `kar_kode_absensi` (`kar_kode_absensi`),
  KEY `kar_Nik` (`kar_Nik`),
  KEY `kar_aktif` (`kar_status_aktif`),
  KEY `kar_pabrik` (`kar_pab_kode`),
  KEY `kar_jabatan` (`kar_jab_kode`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1b. tpabrik
CREATE TABLE IF NOT EXISTS `tpabrik` (
  `pab_kode` varchar(10) NOT NULL DEFAULT '',
  `pab_nama` varchar(100) DEFAULT NULL,
  `pab_path` varchar(200) DEFAULT NULL,
  `pab_pabrik` varchar(10) DEFAULT NULL,
  `pab_status` int(11) DEFAULT 0,
  `pab_face` varchar(2) DEFAULT 'N',
  `pab_ip` varchar(20) DEFAULT '',
  PRIMARY KEY (`pab_kode`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1c. tijin (dokumen izin resmi HRIS)
CREATE TABLE IF NOT EXISTS `tijin` (
  `ij_nomor` varchar(20) NOT NULL,
  `ij_ji_id` int(11) DEFAULT NULL,
  `ij_tanggal` date DEFAULT NULL,
  `ij_nik` varchar(20) DEFAULT NULL,
  `ij_jam` time DEFAULT NULL,
  `ij_alasan` varchar(100) DEFAULT NULL,
  `ij_jam2` time DEFAULT NULL,
  `ij_keterangan` int(11) DEFAULT 3,
  PRIMARY KEY (`ij_nomor`),
  KEY `ij_nik` (`ij_nik`),
  KEY `ij_ji_id` (`ij_ji_id`),
  KEY `ij_nomor` (`ij_nomor`),
  KEY `ij_tanggal` (`ij_tanggal`),
  KEY `ij_keterangan` (`ij_keterangan`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1d. tjenisijin (master jenis izin HRIS)
CREATE TABLE IF NOT EXISTS `tjenisijin` (
  `ji_id` int(11) NOT NULL DEFAULT 0,
  `ji_keterangan` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`ji_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1e. tlembur_hdr (SPL Header HRIS)
CREATE TABLE IF NOT EXISTS `tlembur_hdr` (
  `lem_nomor` varchar(20) NOT NULL DEFAULT '',
  `lem_tanggal` date DEFAULT NULL,
  `lem_bagian` varchar(40) DEFAULT NULL,
  `lem_jeniskerja` varchar(100) DEFAULT NULL,
  `lem_pab_kode` varchar(10) DEFAULT NULL,
  PRIMARY KEY (`lem_nomor`),
  KEY `lem_tanggal` (`lem_tanggal`),
  KEY `lem_nomor` (`lem_nomor`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1f. tlembur_dtl (SPL Detail HRIS)
CREATE TABLE IF NOT EXISTS `tlembur_dtl` (
  `lemd_lem_nomor` varchar(20) NOT NULL DEFAULT '',
  `lemd_kar_nik` varchar(20) NOT NULL DEFAULT '',
  `lemd_jammulai` time DEFAULT NULL,
  `lemd_jamakhir` time DEFAULT NULL,
  `lemd_keterangan` varchar(200) DEFAULT NULL,
  `lemd_panggilan` int(11) DEFAULT 0,
  `lemd_hari_libur` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`lemd_lem_nomor`,`lemd_kar_nik`),
  KEY `lemd_kar_nik` (`lemd_kar_nik`),
  KEY `lemd_lem_nomor` (`lemd_lem_nomor`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1g. tharilibur
CREATE TABLE IF NOT EXISTS `tharilibur` (
  `hl_tanggal` date NOT NULL,
  `hl_keterangan` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`hl_tanggal`),
  KEY `idx_hl_tanggal` (`hl_tanggal`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1h. tabsensi
CREATE TABLE IF NOT EXISTS `tabsensi` (
  `tanggal` date NOT NULL,
  `nik` varchar(30) NOT NULL DEFAULT '' COMMENT 'Kode absensi (relasi ke tkaryawan.kar_kode_absensi)',
  `scan1` time DEFAULT NULL,
  `scan2` time DEFAULT NULL,
  PRIMARY KEY (`tanggal`, `nik`),
  KEY `idx_tabsensi_tanggal` (`tanggal`),
  KEY `idx_tabsensi_nik` (`nik`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- 1i. tmenu & thakuser (hak akses HRIS)
CREATE TABLE IF NOT EXISTS `tmenu` (
  `men_id`         int(11)     NOT NULL DEFAULT 0,
  `men_nama`       varchar(30) DEFAULT NULL,
  `men_keterangan` varchar(30) DEFAULT NULL,
  `men_modul`      int(11)     DEFAULT 1,
  PRIMARY KEY (`men_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

CREATE TABLE IF NOT EXISTS `thakuser` (
  `hak_user_kode`  varchar(10) DEFAULT '0',
  `hak_men_id`     int(11)     DEFAULT 0,
  `hak_men_insert` char(1)     DEFAULT '0',
  `hak_men_edit`   char(1)     DEFAULT '0',
  `hak_men_delete` char(1)     DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- ---------------------------------------------------------------------------
-- 2) KOLOM TAMBAHAN PADA TABEL HRIS
--    Hanya ADD COLUMN IF NOT EXISTS (aman untuk tabel existing).
-- ---------------------------------------------------------------------------

-- 2a. tijin.no_tiket — tautan dokumen izin ke tiket pengajuan mobile.
ALTER TABLE `tijin`
  ADD COLUMN IF NOT EXISTS `no_tiket` varchar(20) NULL DEFAULT NULL
    COMMENT 'Nomor tiket pengajuan aplikasi mobile (TIK.YYYYMM.NNNN); NULL untuk izin buatan HRIS' AFTER `ij_keterangan`,
  ADD KEY IF NOT EXISTS `idx_tijin_no_tiket` (`no_tiket`);

-- 2b. tkaryawan kolom akun mobile — hash bcrypt + status & jejak ubah password.
ALTER TABLE `tkaryawan`
  ADD COLUMN IF NOT EXISTS `password_mobile` varchar(255) NULL DEFAULT NULL
    COMMENT 'Hash bcrypt password login mobile; awal = tahun lahir' AFTER `kar_jurusan`,
  ADD COLUMN IF NOT EXISTS `pwd_mobile_aktif` tinyint(4) NOT NULL DEFAULT 1
    COMMENT '1 = akun mobile aktif' AFTER `password_mobile`,
  ADD COLUMN IF NOT EXISTS `pwd_mobile_diubah_oleh` varchar(20) NULL DEFAULT NULL
    COMMENT 'NIK/user HRIS pengubah password terakhir (sistem saat seed)' AFTER `pwd_mobile_aktif`,
  ADD COLUMN IF NOT EXISTS `pwd_mobile_diubah_pada` datetime NULL DEFAULT NULL
    COMMENT 'Waktu ubah password mobile terakhir' AFTER `pwd_mobile_diubah_oleh`,
  ADD COLUMN IF NOT EXISTS `reminder_email` varchar(100) NULL DEFAULT NULL
    COMMENT 'Alamat email khusus pengingat harian SIP (terpisah dari kar_email HRIS)' AFTER `kar_email`,
  ADD COLUMN IF NOT EXISTS `reminder_email_jam` tinyint(4) NOT NULL DEFAULT 0
    COMMENT 'Jam kirim email reminder WIB: 0=nonaktif, 8=08.00, 9=09.00' AFTER `reminder_email`,
  ADD COLUMN IF NOT EXISTS `reminder_email_terakhir` date NULL DEFAULT NULL
    COMMENT 'Tanggal terakhir email reminder berhasil dikirim (anti kirim ganda)' AFTER `reminder_email_jam`,
  ADD KEY IF NOT EXISTS `idx_tkaryawan_pwd_mobile` (`pwd_mobile_aktif`);

-- 2c. tlembur_dtl.lemd_hari_libur — penanda lembur hari libur.
ALTER TABLE `tlembur_dtl`
  ADD COLUMN IF NOT EXISTS `lemd_hari_libur` tinyint(1) NOT NULL DEFAULT 0
    COMMENT '0 hari kerja, 1 lembur hari libur' AFTER `lemd_panggilan`;

-- ---------------------------------------------------------------------------
-- 3) TABEL APLIKASI — PENGAJUAN IZIN & LEMBUR
-- ---------------------------------------------------------------------------

-- 3a. Header pengajuan izin (ramping 16 kolom; jejak tahap di tpengajuan_approval)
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

ALTER TABLE `tpengajuan_ijin`
  ADD COLUMN IF NOT EXISTS `pj_login_verifikasi_id` bigint(20) NULL DEFAULT NULL
    COMMENT 'FK logis ke tlogin_verifikasi.lv_id sesi login pengaju' AFTER `pj_diedit_pada`,
  ADD KEY IF NOT EXISTS `idx_pj_lv` (`pj_login_verifikasi_id`);

-- 3b. Detail pengajuan izin (per NIK)
CREATE TABLE IF NOT EXISTS `tpengajuan_ijin_dtl` (
  `pj_tiket`    varchar(20) NOT NULL,
  `pj_nik`      varchar(20) NOT NULL COMMENT 'Karyawan yang didaftarkan dalam pengajuan',
  `pj_ij_nomor` varchar(20) NULL DEFAULT NULL COMMENT 'Nomor izin (IJN.YYYYMM.NNNN) setelah HRD acc final',
  PRIMARY KEY (`pj_tiket`, `pj_nik`),
  KEY `idx_pjd_ij_nomor` (`pj_ij_nomor`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Detail pengajuan izin per NIK - app-owned';

-- 3c. Lampiran izin (BLOB fisik — 1 file disimpan 1x tanpa duplikasi)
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

-- 3d. Tautan lampiran ke tiket izin (many-to-many: mendukung multi-foto & berbagi antar tiket pecahan)
CREATE TABLE IF NOT EXISTS `tpengajuan_ijin_lampiran_link` (
  `pj_tiket` varchar(20) NOT NULL COMMENT 'TIK.YYYYMM.NNNN',
  `lamp_id`  int(11)     NOT NULL COMMENT 'FK logis ke tpengajuan_ijin_lampiran.lamp_id',
  PRIMARY KEY (`pj_tiket`, `lamp_id`),
  KEY `idx_lamp_link_id` (`lamp_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci
  COMMENT='Relasi tiket izin ke lampiran BLOB (0 duplikasi BLOB)';

-- 3e. Header pengajuan lembur (ramping 14 kolom; jejak tahap di tpengajuan_approval)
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

ALTER TABLE `tpengajuan_lembur`
  ADD COLUMN IF NOT EXISTS `pl_login_verifikasi_id` bigint(20) NULL DEFAULT NULL
    COMMENT 'FK logis ke tlogin_verifikasi.lv_id sesi login pengaju' AFTER `pl_diedit_pada`,
  ADD KEY IF NOT EXISTS `idx_pl_lv` (`pl_login_verifikasi_id`);

-- 3e. Detail pengajuan lembur (per NIK per tanggal)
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

ALTER TABLE `tpengajuan_lembur_dtl`
  ADD COLUMN IF NOT EXISTS `pl_hari_libur` tinyint(1) NOT NULL DEFAULT 0
    COMMENT '0 hari kerja, 1 lembur hari libur' AFTER `pl_panggilan`;

-- ---------------------------------------------------------------------------
-- 4) TABEL PENDUKUNG WORKFLOW & AUDIT
-- ---------------------------------------------------------------------------

-- 4a. Jejak keputusan approval per NIK per tahap (1 = setuju, 2 = tolak).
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

-- 4b. Riwayat reset/perubahan password mobile karyawan (dipakai HRIS Reset Password Mobile).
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

-- 4c. Log verifikasi foto wajah saat login SIP (BLOB terpisah + audit hapus).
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

-- 4d. Pengaturan verifikasi & masa retensi foto login (default 7 hari).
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

-- 4e. Panduan & video tutorial SIP (tautan eksternal atau PDF BLOB, dikelola dari HRIS).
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
-- 5) HAK AKSES HRIS — APPROVAL FINAL HRD, RESET PASSWORD MOBILE & SIP LOGIN
--    Hanya user HRD dan super di tuser:
--    - frmApprovalHrd & frmResetPwdMobile: insert=N, edit=Y, delete=N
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

INSERT INTO `thakuser` (`hak_user_kode`, `hak_men_id`, `hak_men_insert`, `hak_men_edit`, `hak_men_delete`)
SELECT `u`.`kode`, `m`.`men_id`, 'N', 'Y', 'N'
FROM `tmenu` `m`
JOIN (SELECT 'HRD' AS `kode` UNION ALL SELECT 'super') `u`
WHERE `m`.`men_nama` IN ('frmApprovalHrd', 'frmResetPwdMobile')
  AND NOT EXISTS (
    SELECT 1 FROM `thakuser` `h`
    WHERE `h`.`hak_user_kode` = `u`.`kode` AND `h`.`hak_men_id` = `m`.`men_id`
  );

INSERT INTO `thakuser` (`hak_user_kode`, `hak_men_id`, `hak_men_insert`, `hak_men_edit`, `hak_men_delete`)
SELECT `u`.`kode`, `m`.`men_id`, 'Y', 'Y', 'Y'
FROM `tmenu` `m`
JOIN (SELECT 'HRD' AS `kode` UNION ALL SELECT 'super') `u`
WHERE `m`.`men_nama` = 'frmFotoLogin'
  AND NOT EXISTS (
    SELECT 1 FROM `thakuser` `h`
    WHERE `h`.`hak_user_kode` = `u`.`kode` AND `h`.`hak_men_id` = `m`.`men_id`
  );

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- Selesai.
-- Verifikasi cepat (opsional):
--   SHOW TABLES LIKE 'tpengajuan_%';
--   SHOW TABLES LIKE 'tpwd_mobile_log';
--   SHOW COLUMNS FROM tijin LIKE 'no_tiket';
--   SHOW COLUMNS FROM tkaryawan LIKE 'pwd_mobile%';
--   SELECT m.men_id, m.men_nama, h.hak_user_kode, h.hak_men_edit
--     FROM tmenu m LEFT JOIN thakuser h ON h.hak_men_id = m.men_id
--     WHERE m.men_nama IN ('frmApprovalHrd', 'frmResetPwdMobile');
-- ============================================================================
