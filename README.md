# Review Kantin – Tugas 5: Validasi, Error Handling & Audit Log

Aplikasi web untuk melihat dan mengelola warung kantin. Frontend **React (TypeScript)** berkomunikasi
dengan backend **Express.js + SQL Server** (Tugas 2 dan Tugas 3) memakai **Axios** (Tugas 4).
Tugas 5 menambahkan **audit log** yang append-only: LOGIN/LOGOUT beserta IP & user agent, endpoint
detail + filter, proteksi database, dan halaman audit untuk admin. Rincian ada di
[bagian Tugas 5](#tugas-5-validasi-error-handling--audit-log).

## Teknologi

| Bagian   | Teknologi |
|----------|-----------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, lucide-react |
| HTTP     | **Axios** (satu-satunya metode komunikasi HTTP; tidak memakai Fetch API) |
| Backend  | Express 5, Drizzle ORM, SQL Server, zod, JWT, bcrypt (dari Tugas 3) |

## Struktur repository

```
backend/     Backend Tugas 2 + 3 (+ CORS Tugas 4, + audit log Tugas 5)
frontend/    Frontend React (Tugas 4, + halaman Audit Log Tugas 5)
```

Struktur `frontend/src` mengikuti praktikum pertemuan 7:

```
components/  Komponen UI (header, kartu, filter, pagination, state panel, dialog, form field, route guard)
context/     AuthProvider (sesi login) dan ToastProvider (notifikasi)
hooks/       useStalls, useStall, useAuth, useToast
lib/         api.ts (Axios), auth-storage.ts, permissions.ts, validation.ts, query.ts, format.ts, ui.ts
pages/       Daftar warung, detail, form tambah/ubah, login, registrasi
types/       Tipe data TypeScript
```

## Prasyarat

- Node.js 20.19 atau lebih baru (disarankan versi 22 LTS)
- SQL Server (lokal) dengan akses untuk menjalankan skrip di `backend/database/`

## Instalasi dan menjalankan

### 1. Database

Jalankan berurutan di SQL Server Management Studio / Azure Data Studio (folder `backend/database/`):

1. `00-setup-mixed-mode.sql` (bila perlu mengaktifkan mixed mode)
2. `01-create-database-and-user.sql`
3. `02-schema.sql`
4. `03-seed.sql`
5. `04-seed-password-hashes.sql` (mengganti password seed dengan hash bcrypt agar akun uji bisa login)
6. `05-tugas5-audit-log.sql` (**Tugas 5**: created_at UTC, index, trigger append-only, DENY UPDATE/DELETE).
7. `06-tugas5-orders.sql` (**Tugas 5**: tabel ORDERS & ORDER_ITEMS untuk baseline order; dilewati kalau sudah ada dari Pertemuan 08).

Langkah 6 dan 7 dijalankan sebagai admin SQL Server (sa / Windows Authentication). Skrip pengujian Tugas 5
(dijalankan saat menguji, bukan saat instalasi): `07-tugas5-uji-audit.sql` dan `08-tugas5-uji-audit-gagal.sql`.

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Isi `backend/.env`:

| Variabel | Keterangan |
|----------|------------|
| `DB_USER`, `DB_PASSWORD` | Login SQL Server dari skrip `01-...sql` |
| `JWT_SECRET` | **Wajib.** String acak: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CORS_ORIGIN` | Origin frontend, default `http://localhost:5173` |

```bash
npm run dev                  # http://localhost:3000  (cek /health, dokumentasi di /docs)
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env         # Windows: copy .env.example .env
npm run dev                  # http://localhost:5173
```

`frontend/.env`:

| Variabel | Keterangan |
|----------|------------|
| `VITE_API_BASE_URL` | Base URL API termasuk prefix, default `http://localhost:3000/api/v1` |

Perintah lain: `npm run build` (type-check + build produksi), `npm run lint`.

> Jangan unggah `.env` ke GitHub. Repository hanya berisi `.env.example` tanpa nilai rahasia.

## Akun uji

Password semua akun: `rahasia123`.

| Role     | Email                | Keterangan |
|----------|----------------------|------------|
| admin    | `admin@kantin.test`  | Semua aksi warung |
| owner    | `tini@kantin.test`   | Pemilik Warung Bu Tini (id 1) |
| owner    | `slamet@kantin.test` | Pemilik Kedai Pak Slamet (id 3) |
| customer | `bagas@student.test` | Hanya melihat warung |

Akun baru lewat halaman Daftar otomatis berperan **customer**.

## Fitur dan endpoint

| Fitur | Endpoint | Halaman |
|-------|----------|---------|
| Daftar warung + cari, filter, urut, pagination | `GET /stalls` | `/` |
| Detail warung | `GET /stalls/:id` | `/stalls/:id` |
| Tambah warung | `POST /stalls` | `/stalls/new` |
| Ubah warung | `PUT /stalls/:id` | `/stalls/:id/edit` |
| Hapus warung | `DELETE /stalls/:id` | tombol Hapus (daftar dan detail) |
| Registrasi | `POST /auth/register` | `/register` |
| Login | `POST /auth/login` | `/login` |
| Informasi pengguna | `GET /auth/me` | dipanggil saat aplikasi dibuka; tampil di header |
| Logout | `POST /auth/logout` | tombol Keluar: mencatat audit LOGOUT, lalu token JWT dihapus dari sisi client |
| Audit log (admin) | `GET /audit-logs`, `GET /audit-logs/:id` | `/audit-logs` (menu **Audit Log** di header) |

### Hak akses di tampilan

| Aksi | Tamu | Customer | Owner | Admin |
|------|:----:|:--------:|:-----:|:-----:|
| Lihat daftar dan detail | ✓ | ✓ | ✓ | ✓ |
| Tambah warung | – | – | ✓ | ✓ |
| Ubah warung | – | – | hanya miliknya | semua |
| Hapus warung | – | – | – | ✓ |
| Halaman Audit Log (Tugas 5) | – | – | – | ✓ |

Tampilan hanya menyembunyikan tombol sesuai role. **Penjaga sebenarnya tetap backend**, yang menjawab
401 (belum login / token tidak valid) dan 403 (login tapi tidak berhak). Frontend menanganinya:

- **401** saat token tersimpan: token dihapus, pengguna dikembalikan ke kondisi tamu, tampil notifikasi "Sesi berakhir".
- **401** saat membuka halaman terlindungi tanpa login: diarahkan ke `/login` lalu kembali ke tujuan setelah masuk.
- **403**: panel "Tidak punya akses" atau pesan dari backend pada form/notifikasi.
- **400**: pesan validasi backend (`errors[]`) ditempel pada field yang bersangkutan.
- **Jaringan putus**: pesan "Tidak dapat terhubung ke server" dengan tombol coba lagi.

## Integrasi Axios

Semua request ada di `frontend/src/lib/api.ts`:

- `axios.create` dengan `baseURL` dari `VITE_API_BASE_URL` dan timeout 15 detik.
- Request interceptor menyisipkan header `Authorization: Bearer <token>` otomatis.
- Response interceptor mengubah semua kegagalan menjadi `ApiError` (status + pesan + detail validasi) dan
  membersihkan sesi saat 401.
- Query parameter (`params`) untuk `GET /stalls`, path parameter untuk `/stalls/:id`, request body untuk POST/PUT.
- Tugas 5: `getAuditLogs` (query `page`, `pageSize`, `action`, `targetTable`, `targetId`, `userId`, `from`, `to`;
  hanya parameter yang terisi yang dikirim), `getAuditLogById`, dan `logoutUser` (`POST /auth/logout`).

## Pemecahan masalah

| Gejala | Penyebab / solusi |
|--------|-------------------|
| "Tidak dapat terhubung ke server" | Backend belum jalan atau `VITE_API_BASE_URL` salah. Restart `npm run dev` frontend setelah mengubah `.env`. |
| Error CORS di konsol browser | `CORS_ORIGIN` di `backend/.env` harus sama dengan alamat frontend (mis. `http://localhost:5173`). Restart backend. |
| Backend menolak start | `JWT_SECRET` di `backend/.env` kosong. |
| Login selalu "Email atau password salah" | Skrip `04-seed-password-hashes.sql` belum dijalankan. |
| Tidak ada catatan LOGIN/LOGOUT baru | Lihat console backend. Kalau muncul `[audit] Gagal mencatat ...`, cek hak INSERT `praktikum_user` (langkah 3 di `08-tugas5-uji-audit-gagal.sql`). |
| Tambah/ubah/hapus menu, warung, review, atau checkout menjawab 500 | Audit ditulis di transaksi yang sama. Kalau INSERT ke AUDIT_LOGS ditolak, perubahan data ikut dibatalkan. Pastikan hak INSERT sudah dikembalikan. |
| Menu Audit Log tidak muncul | Hanya tampil untuk akun **admin** (`admin@kantin.test`). |

Dokumentasi API lengkap (Swagger): `http://localhost:3000/docs`. README backend asli (Tugas 3): [`backend/README.md`](backend/README.md).

---

## Tugas 5: Validasi, Error Handling & Audit Log

> Semua endpoint memakai prefix **`/api/v1`** sejak Tugas 2 (dipakai frontend). Mulai Tugas 5, prefix **`/api`** juga
> dibuka sebagai alias dengan router yang sama, jadi URL persis seperti di soal (`GET /api/audit-logs`,
> `GET /api/audit-logs/:id`) juga berjalan.

### Ringkasan pemenuhan ketentuan

| Ketentuan | Implementasi |
|---|---|
| B.1 Audit LOGOUT + ip_address, user_agent, result di LOGIN & LOGOUT; target_id = id user | `POST /auth/logout` baru. `authService.login/logout` memanggil `auditLogService.recordAuthEvent` dengan `getRequestContext(req)` (`req.ip`, header `User-Agent`). `target_table = USERS`, `target_id = user_id`. |
| B.2 `GET /audit-logs/:id` admin-only, 404 | `auditLogRouter` → `auditLogController.getById` → 404 "Audit log tidak ditemukan". |
| B.3 Filter targetId & userId | `listAuditLogQueryDto` (Zod) + `buildWhere` di `auditLogRepository` (semua filter AND). |
| B.4 Tolak UPDATE/DELETE di database | `05-tugas5-audit-log.sql`: trigger `TR_AUDIT_LOGS_AppendOnly` (INSTEAD OF UPDATE, DELETE → THROW 50010) **dan** `DENY UPDATE, DELETE, ALTER` untuk `praktikum_user`. |
| B.5 Frontend filter + modal detail | Halaman `/audit-logs`: filter aksi, tabel target, targetId, userId, tanggal; pagination + jumlah baris; kolom ringkasan; tombol muat ulang; modal detail memanggil `GET /audit-logs/:id` dan menampilkan metadata, ip_address, user_agent. |
| Bonus STALLS & REVIEWS | `CREATE_STALL`, `UPDATE_STALL`, `DELETE_STALL`, `CREATE_REVIEW`, `DELETE_REVIEW`. |
| C.1 Audit hanya ditulis backend; userName/userEmail dari JOIN | `POST /audit-logs` **dihapus**. `userId` dari token/hasil login. `userName`, `userEmail` dari `LEFT JOIN USERS` saat dibaca. |
| C.2 Mutasi dalam transaksi yang sama; login/logout best-effort | `withTransaction()` di `src/db/index.ts`. `auditLogService.record(tx, …)` hanya menerima objek transaksi. `recordAuthEvent` menangkap error (`console.error`). |
| C.3 Parameterized query, Zod, pagination di DB | Drizzle (parameter `@par0…`), `OFFSET … FETCH NEXT`, `COUNT(*)` dengan filter yang sama. |
| C.4 Konvensi aksi | `LOGIN`, `LOGOUT`, `CREATE_MENU`, `UPDATE_MENU`, `DELETE_MENU`, `CREATE_ORDER`, `UPDATE_ORDER_STATUS`, `CREATE_STALL`, `UPDATE_STALL`, `DELETE_STALL`, `CREATE_REVIEW`, `DELETE_REVIEW`. |
| C.5 Bentuk respons | Daftar `{ status, data: { items, pagination: { page, pageSize, total, totalPages } } }`, detail `{ status, data }`. |
| D.6 Baseline menu & order | Menu: `CREATE/UPDATE/DELETE_MENU`. Order (baru, mengikuti praktikum P8/P9): `POST /orders` → `CREATE_ORDER`, `PATCH /orders/:id/status` → `UPDATE_ORDER_STATUS`. |

### Kesesuaian dengan praktikum Pertemuan 9 (Hands-on 1)

| Materi praktikum | Di proyek ini |
|---|---|
| `withTransaction` (commit/rollback, abaikan rollback yang gagal) | `src/db/index.ts` (Drizzle), error asli tetap dilempar |
| `AuditLogService.record` di transaksi, `recordLogin` best-effort | `auditLogService.record(tx, …)` dan `recordAuthEvent(...)` (LOGIN + LOGOUT) |
| Metadata `{ after }`, `{ before, after, changed }`, `{ before }` | Sama untuk menu, warung, review (`snapshot.created/updated/deleted`) |
| `CREATE_ORDER { orderCode, total, itemCount, status, items }`, `UPDATE_ORDER_STATUS { orderCode, before, after }` | Sama (`orderService`) |
| `created_at` UTC (`SYSUTCDATETIME`), frontend menampilkan zona waktu browser | Sama (`05-tugas5-audit-log.sql`); `from`/`to` = hari lokal yang dikonversi ke UTC |
| Index `IX_AUDIT_LOGS_created_at`, `_user_created`, `_action_target_created` | Sama + `IX_AUDIT_LOGS_target` untuk filter targetId |
| `GET /audit-logs` admin-only, strict query, 400 untuk tanggal salah / `from` > `to` | Sama + `targetId`, `userId`, `GET /audit-logs/:id` (Tugas 5) |
| Halaman riwayat: filter, label aksi, ringkasan, pagination, modal JSON, loading/empty/error + coba lagi | Sama + filter targetId/userId, buka detail per ID |

Perbedaan yang disengaja: autentikasi tetap memakai **Bearer token** (Tugas 3/4), bukan cookie; format error tetap
format Tugas 3 (`status`, `message`, `errors[]`); body memakai snake_case seperti endpoint lain di proyek ini.

### Alur request sampai audit tersimpan

**Logout (best-effort):**

```
Frontend (tombol Keluar) -> POST /api/v1/auth/logout + Authorization: Bearer <token>
  -> authenticate (token tidak valid -> 401)
  -> authController.logout: getUser(req) + getRequestContext(req) {ip_address, user_agent}
  -> authService.logout -> auditLogService.recordAuthEvent('LOGOUT', ...)
       try  INSERT INTO AUDIT_LOGS (user_id, action='LOGOUT', target_table='USERS', target_id=<id user>,
                                    metadata='{"role","ip_address","user_agent","result":"success"}')
       catch -> console.error, logout TETAP lanjut
  -> 200 "Logout berhasil" -> frontend menghapus token di localStorage
```

**Mutasi data (satu transaksi), contoh `PATCH /orders/:id/status`:**

```
authenticate -> authorize('admin') -> validate(params, body)
  -> orderService.updateStatus -> withTransaction(tx):
        SELECT pesanan (404 kalau tidak ada; 409 kalau status bukan 'confirmed')   (tx)
        UPDATE ORDERS SET status=... WHERE id=... AND status='confirmed'          (tx)
        INSERT AUDIT_LOGS action='UPDATE_ORDER_STATUS'
               metadata={ orderCode, before:'confirmed', after:'completed' }       (tx)
     COMMIT hanya jika semuanya berhasil; error apa pun -> ROLLBACK semuanya
  -> 200
```

### Format metadata

| Aksi | Isi `metadata` |
|---|---|
| `LOGIN` / `LOGOUT` | `role`, `ip_address`, `user_agent`, `result` (`success`) |
| `CREATE_MENU` / `CREATE_STALL` / `CREATE_REVIEW` | `{ after }`: snapshot data baru |
| `UPDATE_MENU` / `UPDATE_STALL` | `{ before, after, changed }`: kondisi sebelum, sesudah, daftar field yang berubah |
| `DELETE_MENU` / `DELETE_STALL` / `DELETE_REVIEW` | `{ before }`: snapshot data yang dihapus |
| `CREATE_ORDER` | `{ orderCode, total, itemCount, status, items: [{ menuName, quantity, subtotal }] }` |
| `UPDATE_ORDER_STATUS` | `{ orderCode, before, after }` |

Password, hash, token, dan cookie **tidak pernah** masuk audit. LOGIN dan LOGOUT hanya dicatat setelah autentikasi
berhasil, karena soal C.1 meminta `userId` diambil dari hasil autentikasi (sama seperti praktikum P9). Login gagal
cukup dijawab 401 tanpa catatan audit.

### Endpoint order (baseline D.6)

| Method | Path | Akses | Audit |
|---|---|---|---|
| POST | `/orders` | customer | `CREATE_ORDER` (harga & total dihitung server) |
| GET | `/orders` | admin (semua), customer (miliknya) | – |
| GET | `/orders/:id` | admin, customer pemilik | – |
| PATCH | `/orders/:id/status` | admin | `UPDATE_ORDER_STATUS` (`confirmed` → `completed`/`cancelled`) |

Body checkout: `{ "customer_name", "phone", "payment_method": "cash"|"qris"|"transfer", "note"?, "items": [{ "menu_item_id", "quantity" }] }`.
Halaman frontend untuk pesanan tidak dibuat; pengujian lewat Postman / REST Client, hasil auditnya tampil di halaman Audit Log.

### Parameter `GET /api/v1/audit-logs`

`page` (≥1, default 1), `pageSize` (1–100, default 20), `action` dan `targetTable` (≤50 karakter, cocok persis),
`targetId` dan `userId` (bilangan bulat positif), `from` dan `to` (`YYYY-MM-DD`, tanggal nyata, inklusif, menurut
hari lokal server). Ditolak 400: nilai di luar aturan, `from` > `to`, parameter yang tidak dikenal.
Urutan `created_at DESC, id DESC`. `totalPages = ceil(total / pageSize)` dari baris yang lolos filter (0 kalau kosong).

### Cara menguji (Pengujian Wajib D.1–D.8)

Request siap pakai ada di `backend/docs/requests.http` bagian 7 (VS Code REST Client), atau gunakan Postman.

| No | Pengujian | Cara |
|---|---|---|
| D.1 | LOGIN/LOGOUT tercatat dengan role, ip_address, user_agent | Login lalu klik **Keluar** di frontend (atau request 7.13). Cek tabel `AUDIT_LOGS` dengan `07-tugas5-uji-audit.sql` bagian A. |
| D.2 | Detail 200 dan 404 | Request 7.4 dan 7.5, atau kotak **Buka detail ID** di halaman audit (isi 999999). |
| D.3 | Audit logout gagal, logout tetap berhasil | `08-tugas5-uji-audit-gagal.sql`: langkah 1 (DENY INSERT) → logout (tetap 200, console backend menampilkan `[audit] Gagal mencatat LOGOUT…`) → langkah 2 → langkah 3 (GRANT kembali). |
| D.4 | Filter targetId & userId | Request 7.2, 7.14, 7.21, atau form filter di frontend. |
| D.5 | 401 tanpa token, 403 owner/customer | Request 7.6, 7.7, 7.8. Di frontend, owner/customer yang membuka `/audit-logs` melihat panel 403. |
| D.6 | Audit baseline menu dan order | Menu: request 7.18–7.21. Order: request 7.25–7.29 (checkout customer, admin menyelesaikan/membatalkan). Cek `07-tugas5-uji-audit.sql` bagian A3 dan A4. |
| D.7 | Trigger/permission menolak UPDATE & DELETE | `07-tugas5-uji-audit.sql` bagian B (trigger, error 50010) dan C (permission `praktikum_user`, error 229). |
| D.8 | Frontend filter, pagination, modal | Login sebagai admin → menu **Audit Log**. |

### Catatan perubahan lain

- `created_at` audit disimpan dalam **UTC** seperti praktikum. Catatan lama (seed) tetap memakai jam lokal, jadi di
  halaman audit jamnya tampil 7 jam lebih maju; catatan baru tampil sesuai jam WIB.
- `POST /audit-logs` dihapus karena audit hanya boleh ditulis backend (soal bagian C.1).
- `PUT /menu-items/:id` tidak lagi mengisi `is_available = true` secara diam-diam saat field itu tidak dikirim
  (bug lama yang membuat audit `UPDATE_MENU` mencatat perubahan palsu).
- Seed `03-seed.sql`: aksi `CREATE_MENU_ITEM` diganti `CREATE_MENU` agar sesuai konvensi (hanya berlaku untuk instalasi baru).
