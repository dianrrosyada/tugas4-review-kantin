/* =====================================================================
   TUGAS 5 - Skrip PENGUJIAN audit log (jalankan sebagai admin SQL Server)
   ---------------------------------------------------------------------
   Prasyarat: 05 dan 06 sudah dijalankan, backend sudah dipakai untuk
   login/logout, mengubah menu, checkout & ubah status pesanan
   (dan bonus: warung/review).

   created_at disimpan dalam UTC. Kolom created_at_wib = created_at + 7 jam
   (untuk dicocokkan dengan jam di halaman Audit Log). Baris lama dari seed
   tersimpan dengan jam lokal, jadi kolom WIB-nya ikut bergeser 7 jam.

   Hasil tiap bagian tampil di tab Results SSMS -> screenshot untuk laporan.
   Skrip ini TIDAK mengubah isi AUDIT_LOGS (semua UPDATE/DELETE pasti ditolak).
   ===================================================================== */
USE review_kantin;
GO

/* ---------------------------------------------------------------------
   A. Bukti catatan audit BENAR-BENAR tersimpan di database
      (D.1 LOGIN/LOGOUT + ip/user_agent, D.6 audit menu & order, bonus STALLS/REVIEWS)
   --------------------------------------------------------------------- */
SELECT TOP (30)
    a.id,
    a.user_id,
    u.name  AS user_name,      -- dari JOIN, tidak disimpan di AUDIT_LOGS
    u.email AS user_email,
    a.action,
    a.target_table,
    a.target_id,
    CASE WHEN ISJSON(a.metadata) = 1 THEN JSON_VALUE(a.metadata, '$.role')       END AS role,
    CASE WHEN ISJSON(a.metadata) = 1 THEN JSON_VALUE(a.metadata, '$.ip_address') END AS ip_address,
    CASE WHEN ISJSON(a.metadata) = 1 THEN JSON_VALUE(a.metadata, '$.user_agent') END AS user_agent,
    CASE WHEN ISJSON(a.metadata) = 1 THEN JSON_VALUE(a.metadata, '$.result')     END AS result,
    a.metadata,
    a.created_at,
    DATEADD(HOUR, 7, a.created_at) AS created_at_wib
FROM dbo.AUDIT_LOGS a
LEFT JOIN dbo.USERS u ON u.id = a.user_id
ORDER BY a.created_at DESC, a.id DESC;
GO

-- A2. Khusus LOGIN / LOGOUT (D.1)
SELECT TOP (10) id, user_id, action, target_table, target_id, metadata, created_at
FROM dbo.AUDIT_LOGS
WHERE action IN (N'LOGIN', N'LOGOUT')
ORDER BY created_at DESC, id DESC;

-- A3. D.6 baseline praktikum: audit MENU (CREATE/UPDATE/DELETE_MENU)
SELECT TOP (10) id, user_id, action, target_table, target_id, metadata, created_at
FROM dbo.AUDIT_LOGS
WHERE target_table = N'MENU_ITEMS'
ORDER BY created_at DESC, id DESC;

-- A4. D.6 baseline praktikum: audit ORDER (CREATE_ORDER, UPDATE_ORDER_STATUS)
--     dicocokkan dengan isi tabel ORDERS (order_code & status harus sama dengan metadata)
SELECT TOP (10) a.id, a.user_id, a.action, a.target_id,
    CASE WHEN ISJSON(a.metadata) = 1 THEN JSON_VALUE(a.metadata, '$.orderCode') END AS order_code_di_audit,
    CASE WHEN ISJSON(a.metadata) = 1 THEN JSON_VALUE(a.metadata, '$.before')    END AS status_before,
    CASE WHEN ISJSON(a.metadata) = 1 THEN JSON_VALUE(a.metadata, '$.after')     END AS status_after,
    o.order_code AS order_code_di_orders,
    o.status     AS status_sekarang,
    o.total,
    a.created_at
FROM dbo.AUDIT_LOGS a
LEFT JOIN dbo.ORDERS o ON o.id = a.target_id
WHERE a.target_table = N'ORDERS'
ORDER BY a.created_at DESC, a.id DESC;

-- A5. Bonus: STALLS & REVIEWS
SELECT TOP (10) id, user_id, action, target_table, target_id, metadata, created_at
FROM dbo.AUDIT_LOGS
WHERE target_table IN (N'STALLS', N'REVIEWS')
ORDER BY created_at DESC, id DESC;

-- A6. Jumlah aktivitas per aksi (sama dengan 03-audit-samples.sql praktikum)
SELECT action, COUNT(*) AS total
FROM dbo.AUDIT_LOGS
GROUP BY action
ORDER BY total DESC, action;
GO

/* ---------------------------------------------------------------------
   B. Trigger menolak UPDATE dan DELETE (D.7) - dijalankan sebagai admin DB.
      Admin (sa/dbo) melewati permission, jadi yang menolak di sini adalah TRIGGER
      -> error 50010 'AUDIT_LOGS bersifat append-only.'
   --------------------------------------------------------------------- */
DECLARE @jumlah_sebelum INT = (SELECT COUNT(*) FROM dbo.AUDIT_LOGS);
DECLARE @hasil TABLE (uji NVARCHAR(100), error_number INT NULL, error_message NVARCHAR(4000));

BEGIN TRY
    UPDATE dbo.AUDIT_LOGS SET action = N'DIUBAH' WHERE id = (SELECT MIN(id) FROM dbo.AUDIT_LOGS);
    INSERT INTO @hasil VALUES (N'UPDATE oleh admin DB', NULL, N'TIDAK DITOLAK - periksa trigger!');
END TRY
BEGIN CATCH
    INSERT INTO @hasil VALUES (N'UPDATE oleh admin DB', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;

BEGIN TRY
    DELETE FROM dbo.AUDIT_LOGS WHERE id = (SELECT MIN(id) FROM dbo.AUDIT_LOGS);
    INSERT INTO @hasil VALUES (N'DELETE oleh admin DB', NULL, N'TIDAK DITOLAK - periksa trigger!');
END TRY
BEGIN CATCH
    INSERT INTO @hasil VALUES (N'DELETE oleh admin DB', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;

SELECT * FROM @hasil;
SELECT @jumlah_sebelum AS jumlah_sebelum, (SELECT COUNT(*) FROM dbo.AUDIT_LOGS) AS jumlah_sesudah; -- harus sama
GO

/* ---------------------------------------------------------------------
   C. Permission user aplikasi (praktikum_user) - D.7 lapis permission.
      EXECUTE AS meniru koneksi backend. Yang menolak di sini adalah PERMISSION
      -> error 229 'The UPDATE/DELETE permission was denied ...'
   --------------------------------------------------------------------- */
EXECUTE AS USER = N'praktikum_user';

SELECT
    USER_NAME() AS sebagai_user,
    HAS_PERMS_BY_NAME('dbo.AUDIT_LOGS', 'OBJECT', 'SELECT') AS boleh_select,  -- 1
    HAS_PERMS_BY_NAME('dbo.AUDIT_LOGS', 'OBJECT', 'INSERT') AS boleh_insert,  -- 1
    HAS_PERMS_BY_NAME('dbo.AUDIT_LOGS', 'OBJECT', 'UPDATE') AS boleh_update,  -- 0
    HAS_PERMS_BY_NAME('dbo.AUDIT_LOGS', 'OBJECT', 'DELETE') AS boleh_delete;  -- 0

DECLARE @hasil_app TABLE (uji NVARCHAR(100), error_number INT NULL, error_message NVARCHAR(4000));

BEGIN TRY
    UPDATE dbo.AUDIT_LOGS SET action = N'DIUBAH' WHERE id = (SELECT MIN(id) FROM dbo.AUDIT_LOGS);
    INSERT INTO @hasil_app VALUES (N'UPDATE oleh praktikum_user', NULL, N'TIDAK DITOLAK - periksa DENY!');
END TRY
BEGIN CATCH
    INSERT INTO @hasil_app VALUES (N'UPDATE oleh praktikum_user', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;

BEGIN TRY
    DELETE FROM dbo.AUDIT_LOGS WHERE id = (SELECT MIN(id) FROM dbo.AUDIT_LOGS);
    INSERT INTO @hasil_app VALUES (N'DELETE oleh praktikum_user', NULL, N'TIDAK DITOLAK - periksa DENY!');
END TRY
BEGIN CATCH
    INSERT INTO @hasil_app VALUES (N'DELETE oleh praktikum_user', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;

SELECT * FROM @hasil_app;

REVERT; -- kembali menjadi admin
GO

SELECT USER_NAME() AS kembali_sebagai; -- dbo
GO
