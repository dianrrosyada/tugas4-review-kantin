import 'dotenv/config';
import mssql from 'mssql'; // paket CommonJS: pakai default import (named import gagal di Node ESM)
import { drizzle } from 'drizzle-orm/node-mssql';

async function createDb() {
  const pool = await mssql.connect({
    server: process.env.DB_SERVER ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 1433),
    database: process.env.DB_NAME ?? 'review_kantin',
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: {
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate:
        (process.env.DB_TRUST_SERVER_CERTIFICATE ?? process.env.DB_TRUST_SERVER_CERT) !== 'false',
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  });
  return drizzle({ client: pool });
}

export type Db = Awaited<ReturnType<typeof createDb>>;

/** Objek transaksi Drizzle (parameter callback `db.transaction`). */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Koneksi biasa ATAU transaksi. Repository yang menerima parameter ini bisa dipanggil
 * di luar transaksi (pakai pool) maupun di dalam transaksi (pakai `tx`).
 */
export type DbExecutor = Db | Tx;

// Satu pool koneksi dipakai bersama (singleton). Kalau gagal konek, boleh dicoba lagi.
let dbPromise: Promise<Db> | undefined;

export function getDb(): Promise<Db> {
  dbPromise ??= createDb().catch((err) => {
    dbPromise = undefined;
    throw err;
  });
  return dbPromise;
}

/**
 * Jalankan beberapa query dalam SATU transaksi SQL Server (sama seperti `withTransaction` praktikum P9).
 * Callback selesai tanpa error -> COMMIT; ada error -> ROLLBACK lalu error dilempar ulang.
 * Dipakai supaya mutasi data dan catatan audit-nya tersimpan bersama atau batal bersama.
 *
 * Kalau SQL Server sudah membatalkan transaksi lebih dulu, perintah ROLLBACK dari driver bisa ikut
 * gagal. Error rollback itu diabaikan dan yang dilempar tetap error ASLI dari callback.
 */
export async function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  let failedInWork = false;
  let workError: unknown;

  try {
    return await db.transaction(async (tx) => {
      try {
        return await work(tx);
      } catch (err) {
        failedInWork = true;
        workError = err;
        throw err;
      }
    });
  } catch (err) {
    if (failedInWork) throw workError;
    throw err;
  }
}
