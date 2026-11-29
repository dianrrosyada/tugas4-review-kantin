/* =====================================================================
   TUGAS 5 - Penyesuaian tabel AUDIT_LOGS (jalankan SETELAH 01..04)
   ---------------------------------------------------------------------
   Jalankan sebagai admin SQL Server (sa / Windows Authentication),
   BUKAN sebagai praktikum_user, karena berisi DDL dan GRANT/DENY.
   Skrip aman dijalankan ulang (idempotent).

   Isi:
     0) created_at disimpan dalam UTC (sama dengan praktikum P9 01-audit-log-schema.sql)
     1) CHECK metadata harus JSON valid
     2) Index untuk filter & urutan GET /audit-logs (nama sama dengan praktikum P9)
     3) Trigger append-only: tolak UPDATE dan DELETE
     4) Permission: user aplikasi hanya SELECT + INSERT di AUDIT_LOGS
     5) Verifikasi

   Kolom AUDIT_LOGS dari Tugas 2 (id, user_id, action, target_table,
   target_id, metadata, created_at) sudah memadai: ip_address, user_agent,
   role, dan result disimpan di dalam kolom metadata (JSON) sesuai contoh
   respons di soal. userName/userEmail TIDAK disimpan (diambil dari USERS).
   ===================================================================== */
USE review_kantin;
GO

/* ------------------------------------------- 0) created_at dalam UTC */
-- Mengikuti praktikum P9: default created_at = SYSUTCDATETIME(); frontend menampilkan zona waktu browser.
-- Baris lama tetap memakai nilai lamanya (tabel append-only, tidak diubah).
DECLARE @df SYSNAME, @definition NVARCHAR(MAX);

SELECT @df = dc.name, @definition = dc.definition
FROM sys.default_constraints dc
JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
WHERE dc.parent_object_id = OBJECT_ID(N'dbo.AUDIT_LOGS') AND c.name = N'created_at';

IF @df IS NOT NULL AND @definition NOT LIKE N'%sysutcdatetime%'
BEGIN
    DECLARE @drop NVARCHAR(400) = N'ALTER TABLE dbo.AUDIT_LOGS DROP CONSTRAINT ' + QUOTENAME(@df) + N';';
    EXEC sys.sp_executesql @drop;
    SET @df = NULL;
END

IF @df IS NULL
BEGIN
    ALTER TABLE dbo.AUDIT_LOGS
        ADD CONSTRAINT DF_AUDIT_LOGS_created_at DEFAULT SYSUTCDATETIME() FOR created_at;
    PRINT 'Default AUDIT_LOGS.created_at = SYSUTCDATETIME().';
END
GO

/* ------------------------------------------------ 1) metadata = JSON */
-- Backend selalu menulis metadata sebagai JSON (JSON.stringify).
-- Kalau ada data lama yang bukan JSON (mis. hasil uji POST /audit-logs Tugas 3),
-- constraint dipasang WITH NOCHECK: data lama dibiarkan, data baru tetap diperiksa.
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_AUDIT_LOGS_metadata_json')
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.AUDIT_LOGS WHERE metadata IS NOT NULL AND ISJSON(metadata) = 0)
        ALTER TABLE dbo.AUDIT_LOGS WITH NOCHECK
            ADD CONSTRAINT CK_AUDIT_LOGS_metadata_json CHECK (metadata IS NULL OR ISJSON(metadata) = 1);
    ELSE
        ALTER TABLE dbo.AUDIT_LOGS WITH CHECK
            ADD CONSTRAINT CK_AUDIT_LOGS_metadata_json CHECK (metadata IS NULL OR ISJSON(metadata) = 1);
    PRINT 'CHECK CK_AUDIT_LOGS_metadata_json dibuat.';
END
GO

/* --------------------------------------------------------- 2) Index */
-- Tiga index pertama SAMA dengan praktikum P9 (kalau sudah dibuat di sana, dilewati).
-- Urutan default daftar: created_at DESC, id DESC
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_created_at' AND object_id = OBJECT_ID('dbo.AUDIT_LOGS'))
    CREATE INDEX IX_AUDIT_LOGS_created_at ON dbo.AUDIT_LOGS (created_at DESC, id DESC);

-- Filter userId (aktivitas satu user)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_user_created' AND object_id = OBJECT_ID('dbo.AUDIT_LOGS'))
    CREATE INDEX IX_AUDIT_LOGS_user_created ON dbo.AUDIT_LOGS (user_id, created_at DESC);

-- Filter action + targetTable
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_action_target_created' AND object_id = OBJECT_ID('dbo.AUDIT_LOGS'))
    CREATE INDEX IX_AUDIT_LOGS_action_target_created ON dbo.AUDIT_LOGS (action, target_table, created_at DESC);

-- Tugas 5: filter targetTable + targetId (riwayat satu data)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_target' AND object_id = OBJECT_ID('dbo.AUDIT_LOGS'))
    CREATE INDEX IX_AUDIT_LOGS_target ON dbo.AUDIT_LOGS (target_table, target_id, created_at DESC);

-- Versi awal skrip ini memakai nama IX_AUDIT_LOGS_user_id (isinya sama dengan IX_AUDIT_LOGS_user_created).
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_user_id' AND object_id = OBJECT_ID('dbo.AUDIT_LOGS'))
    DROP INDEX IX_AUDIT_LOGS_user_id ON dbo.AUDIT_LOGS;
GO

/* ------------------------------------------- 3) Trigger append-only */
-- INSTEAD OF: perintah UPDATE/DELETE tidak pernah dijalankan; trigger langsung melempar error.
-- Berlaku untuk SIAPA PUN, termasuk sa / db_owner (lapis kedua setelah permission).
CREATE OR ALTER TRIGGER dbo.TR_AUDIT_LOGS_AppendOnly
ON dbo.AUDIT_LOGS
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 50010, 'AUDIT_LOGS bersifat append-only.', 1;
END;
GO

/* ------------------------------------------------- 4) Permission */
-- praktikum_user adalah anggota db_datawriter (punya UPDATE/DELETE di semua tabel).
-- DENY mengalahkan GRANT dari role, jadi khusus AUDIT_LOGS user aplikasi hanya bisa SELECT + INSERT.
-- ALTER juga ditolak: mencegah TRUNCATE TABLE dan DISABLE TRIGGER lewat koneksi aplikasi.
-- Ganti nama di bawah kalau DB_USER di backend/.env berbeda.
DECLARE @app_user SYSNAME = N'praktikum_user';

IF DATABASE_PRINCIPAL_ID(@app_user) IS NULL
BEGIN
    PRINT 'PERINGATAN: user ' + @app_user + ' tidak ditemukan. Jalankan 01-create-database-and-user.sql dulu.';
END
ELSE
BEGIN
    DECLARE @sql NVARCHAR(MAX) =
        N'GRANT SELECT, INSERT ON dbo.AUDIT_LOGS TO ' + QUOTENAME(@app_user) + N';' +
        N'DENY UPDATE, DELETE, ALTER ON dbo.AUDIT_LOGS TO ' + QUOTENAME(@app_user) + N';';
    EXEC sys.sp_executesql @sql;
    PRINT 'Permission AUDIT_LOGS untuk ' + @app_user + ': SELECT, INSERT = GRANT; UPDATE, DELETE, ALTER = DENY.';
END
GO

/* ------------------------------------------------- 5) Verifikasi */
-- a) Trigger aktif
SELECT name AS trigger_name, is_instead_of_trigger, is_disabled
FROM sys.triggers
WHERE parent_id = OBJECT_ID('dbo.AUDIT_LOGS');

-- b) Hak akses eksplisit pada AUDIT_LOGS
SELECT dp.name AS principal, p.permission_name, p.state_desc
FROM sys.database_permissions p
JOIN sys.database_principals dp ON dp.principal_id = p.grantee_principal_id
WHERE p.major_id = OBJECT_ID('dbo.AUDIT_LOGS')
ORDER BY dp.name, p.permission_name;

-- c) Index, constraint, dan default created_at
SELECT name AS index_name FROM sys.indexes
WHERE object_id = OBJECT_ID('dbo.AUDIT_LOGS') AND name IS NOT NULL;

SELECT name AS check_name, is_not_trusted FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.AUDIT_LOGS');

SELECT dc.name AS default_name, dc.definition
FROM sys.default_constraints dc
WHERE dc.parent_object_id = OBJECT_ID('dbo.AUDIT_LOGS');  -- harus (sysutcdatetime())
GO

PRINT 'Tugas 5: AUDIT_LOGS siap (append-only).';
GO
