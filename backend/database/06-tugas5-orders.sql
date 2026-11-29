/* =====================================================================
   TUGAS 5 - Baseline ORDER (D.6 "audit baseline menu dan order")
   ---------------------------------------------------------------------
   Membuat tabel ORDERS dan ORDER_ITEMS dengan kolom yang SAMA seperti
   skema Pertemuan 08 yang dipakai praktikum P9. Kalau tabelnya sudah ada
   (pernah menjalankan skrip Pertemuan 08 di database ini), tabel TIDAK
   dibuat ulang; skrip hanya memeriksa kolom yang dibutuhkan backend.

   Jalankan sebagai admin SQL Server (sa / Windows Authentication),
   setelah 05-tugas5-audit-log.sql. Aman dijalankan ulang.
   praktikum_user sudah punya hak baca/tulis lewat db_datareader/db_datawriter.
   ===================================================================== */
USE review_kantin;
GO

/* ------------------------------------------------------------ ORDERS */
IF OBJECT_ID(N'dbo.ORDERS', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ORDERS (
        id             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ORDERS PRIMARY KEY,
        order_code     NVARCHAR(30)  NOT NULL CONSTRAINT UQ_ORDERS_order_code UNIQUE,
        customer_id    INT           NOT NULL,
        customer_name  NVARCHAR(80)  NOT NULL,
        phone          NVARCHAR(20)  NOT NULL,
        payment_method NVARCHAR(20)  NOT NULL
            CONSTRAINT CK_ORDERS_payment_method CHECK (payment_method IN (N'cash', N'qris', N'transfer')),
        note           NVARCHAR(200) NULL,
        total          INT           NOT NULL CONSTRAINT CK_ORDERS_total CHECK (total >= 0),
        status         NVARCHAR(20)  NOT NULL
            CONSTRAINT DF_ORDERS_status DEFAULT (N'confirmed')
            CONSTRAINT CK_ORDERS_status CHECK (status IN (N'confirmed', N'completed', N'cancelled')),
        created_at     DATETIME2(0)  NOT NULL CONSTRAINT DF_ORDERS_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ORDERS_USERS FOREIGN KEY (customer_id) REFERENCES dbo.USERS (id)
    );
    CREATE INDEX IX_ORDERS_customer ON dbo.ORDERS (customer_id, id DESC);
    PRINT 'Tabel ORDERS dibuat.';
END
ELSE
    PRINT 'Tabel ORDERS sudah ada (dari Pertemuan 08) - dipakai apa adanya.';
GO

/* ------------------------------------------------------- ORDER_ITEMS */
-- Nama menu, warung, dan harga disimpan sebagai SNAPSHOT saat checkout, jadi riwayat pesanan
-- tidak berubah walau menu diubah atau dihapus kemudian (menu_id menjadi NULL).
IF OBJECT_ID(N'dbo.ORDER_ITEMS', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ORDER_ITEMS (
        id         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ORDER_ITEMS PRIMARY KEY,
        order_id   INT           NOT NULL,
        menu_id    INT           NULL,
        stall_id   INT           NULL,
        stall_name NVARCHAR(100) NULL,
        menu_name  NVARCHAR(100) NOT NULL,
        unit_price INT           NOT NULL CONSTRAINT CK_ORDER_ITEMS_unit_price CHECK (unit_price >= 0),
        quantity   INT           NOT NULL CONSTRAINT CK_ORDER_ITEMS_quantity CHECK (quantity BETWEEN 1 AND 20),
        subtotal   INT           NOT NULL CONSTRAINT CK_ORDER_ITEMS_subtotal CHECK (subtotal >= 0),
        CONSTRAINT FK_ORDER_ITEMS_ORDERS FOREIGN KEY (order_id)
            REFERENCES dbo.ORDERS (id) ON DELETE CASCADE,
        CONSTRAINT FK_ORDER_ITEMS_MENU_ITEMS FOREIGN KEY (menu_id)
            REFERENCES dbo.MENU_ITEMS (id) ON DELETE SET NULL
    );
    CREATE INDEX IX_ORDER_ITEMS_order ON dbo.ORDER_ITEMS (order_id);
    PRINT 'Tabel ORDER_ITEMS dibuat.';
END
ELSE
    PRINT 'Tabel ORDER_ITEMS sudah ada (dari Pertemuan 08) - dipakai apa adanya.';
GO

/* ------------------------------------------- Pemeriksaan kolom backend */
-- Kalau tabel berasal dari Pertemuan 08, pastikan semua kolom yang dipakai backend ada.
DECLARE @missing TABLE (tabel SYSNAME, kolom SYSNAME);

INSERT INTO @missing (tabel, kolom)
SELECT t.tabel, t.kolom
FROM (VALUES
    (N'ORDERS', N'order_code'), (N'ORDERS', N'customer_id'), (N'ORDERS', N'customer_name'),
    (N'ORDERS', N'phone'), (N'ORDERS', N'payment_method'), (N'ORDERS', N'note'),
    (N'ORDERS', N'total'), (N'ORDERS', N'status'), (N'ORDERS', N'created_at'),
    (N'ORDER_ITEMS', N'order_id'), (N'ORDER_ITEMS', N'menu_id'), (N'ORDER_ITEMS', N'stall_id'),
    (N'ORDER_ITEMS', N'stall_name'), (N'ORDER_ITEMS', N'menu_name'), (N'ORDER_ITEMS', N'unit_price'),
    (N'ORDER_ITEMS', N'quantity'), (N'ORDER_ITEMS', N'subtotal')
) AS t (tabel, kolom)
WHERE COL_LENGTH(N'dbo.' + t.tabel, t.kolom) IS NULL;

IF EXISTS (SELECT 1 FROM @missing)
    SELECT N'KOLOM BELUM ADA - hubungi asisten / sesuaikan tabel' AS peringatan, * FROM @missing;
ELSE
    SELECT N'OK: ORDERS dan ORDER_ITEMS siap dipakai backend' AS hasil;
GO

SELECT 'ORDERS' AS tabel, COUNT(*) AS jumlah FROM dbo.ORDERS
UNION ALL SELECT 'ORDER_ITEMS', COUNT(*) FROM dbo.ORDER_ITEMS;
GO
