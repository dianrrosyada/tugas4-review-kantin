/* =====================================================================
   TUGAS 5 - Uji skenario GAGAL: penulisan audit gagal (D.3)
   ---------------------------------------------------------------------
   Cara pakai: BLOK lalu jalankan (F5) SATU LANGKAH SAJA setiap kali,
   lakukan aksi di Postman/frontend di antara langkah.
   Kalau tidak sengaja menjalankan seluruh file, hasil akhirnya tetap
   aman karena langkah terakhir mengembalikan hak INSERT.
   ===================================================================== */
USE review_kantin;
GO

/* ---------------------------------------------------------------------
   LANGKAH 1 - Matikan sementara hak INSERT praktikum_user di AUDIT_LOGS.
   Setelah ini, setiap INSERT audit dari backend akan gagal (error 229).
   --------------------------------------------------------------------- */
DENY INSERT ON dbo.AUDIT_LOGS TO praktikum_user;
SELECT MAX(id) AS id_audit_terakhir_sebelum_uji FROM dbo.AUDIT_LOGS; -- catat angkanya
GO

/* ---------------------------------------------------------------------
   (Lakukan di Postman / frontend, JANGAN restart backend)
   a) POST /api/v1/auth/logout dengan token valid
      -> HARUS tetap 200 "Logout berhasil".
      -> Console backend menampilkan:
         [audit] Gagal mencatat LOGOUT untuk user ... (autentikasi tetap dilanjutkan): The INSERT permission was denied ...
   b) (opsional) POST /api/v1/auth/login -> tetap 200 dan dapat token (audit LOGIN juga best-effort).
   c) (opsional, bukti transaksi - uji atomik praktikum P9) POST /api/v1/menu-items sebagai
      owner/admin dengan body {"stall_id":1,"name":"Uji Rollback","price":1000}
      -> 500, dan menu TIDAK tersimpan karena INSERT audit gagal di transaksi yang sama.
   d) (opsional) POST /api/v1/orders sebagai customer -> 500, dan tidak ada pesanan baru.
   --------------------------------------------------------------------- */

/* ---------------------------------------------------------------------
   LANGKAH 2 - Bukti: tidak ada audit baru, dan menu uji tidak tersimpan.
   --------------------------------------------------------------------- */
SELECT TOP (5) id, user_id, action, metadata, created_at
FROM dbo.AUDIT_LOGS
ORDER BY id DESC;                                   -- id terakhir masih sama dengan langkah 1

SELECT COUNT(*) AS jumlah_menu_uji_rollback
FROM dbo.MENU_ITEMS
WHERE name = N'Uji Rollback';                       -- harus 0 (transaksi di-rollback)

SELECT TOP (3) id, order_code, status, created_at
FROM dbo.ORDERS
ORDER BY id DESC;                                   -- tidak ada pesanan baru saat langkah (d)
GO

/* ---------------------------------------------------------------------
   LANGKAH 3 - WAJIB: kembalikan hak INSERT.
   --------------------------------------------------------------------- */
-- Praktikum P9 memakai REVOKE INSERT. Di sini GRANT karena 05 memberi GRANT eksplisit;
-- hasil akhirnya sama: praktikum_user boleh INSERT lagi.
GRANT INSERT ON dbo.AUDIT_LOGS TO praktikum_user;

EXECUTE AS USER = N'praktikum_user';
SELECT HAS_PERMS_BY_NAME('dbo.AUDIT_LOGS', 'OBJECT', 'INSERT') AS boleh_insert_lagi; -- 1
REVERT;
GO
