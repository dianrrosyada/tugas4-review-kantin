import { and, count, desc, eq, sql } from 'drizzle-orm';
import { getDb, type DbExecutor } from '../db/index.ts';
import { auditLogs, users } from '../db/schema.ts';
import type { ListAuditLogQuery } from '../dtos/auditLog.dto.ts';

/**
 * Kolom yang dibaca untuk daftar & detail. `userName` dan `userEmail` TIDAK disimpan di AUDIT_LOGS:
 * diambil dari tabel USERS lewat JOIN saat data dibaca (Tugas 5 bagian C.1).
 */
const auditColumns = {
  id: auditLogs.id,
  userId: auditLogs.user_id,
  userName: users.name,
  userEmail: users.email,
  action: auditLogs.action,
  targetTable: auditLogs.target_table,
  targetId: auditLogs.target_id,
  metadata: auditLogs.metadata,
  createdAt: auditLogs.created_at,
};

export type AuditRow = {
  id: number;
  userId: number;
  userName: string | null;
  userEmail: string | null;
  action: string;
  targetTable: string;
  targetId: number;
  metadata: string | null;
  createdAt: Date;
};

/**
 * created_at disimpan dalam UTC (SYSUTCDATETIME), sedangkan from/to adalah tanggal lokal pengguna (WIB).
 * Sama seperti praktikum P9: awal hari lokal (00:00 WIB) diubah ke UTC, mis. "2026-11-27" -> "2026-11-26T17:00:00".
 * `addDays = 1` dipakai untuk batas atas eksklusif (awal hari berikutnya). Null kalau melewati tahun 9999.
 */
function localDayStartAsUtc(date: string, addDays = 0): string | null {
  const [year, month, day] = date.split('-').map(Number);
  const local = new Date(year, month - 1, day + addDays, 0, 0, 0);
  if (local.getUTCFullYear() > 9999) return null;
  return local.toISOString().slice(0, 19); // YYYY-MM-DDTHH:MM:SS (UTC)
}

/** Semua filter digabung dengan AND. Nilai selalu dikirim sebagai parameter (bukan string concat). */
function buildWhere(q: ListAuditLogQuery) {
  const fromUtc = q.from ? localDayStartAsUtc(q.from) : null;
  const toExclusiveUtc = q.to ? localDayStartAsUtc(q.to, 1) : null;

  return and(
    q.action !== undefined ? eq(auditLogs.action, q.action) : undefined,
    q.targetTable !== undefined ? eq(auditLogs.target_table, q.targetTable) : undefined,
    q.targetId !== undefined ? eq(auditLogs.target_id, q.targetId) : undefined,
    q.userId !== undefined ? eq(auditLogs.user_id, q.userId) : undefined,
    // from: mulai pukul 00:00:00 hari itu (inklusif)
    fromUtc !== null ? sql`${auditLogs.created_at} >= CAST(${fromUtc} AS DATETIME2(0))` : undefined,
    // to: sampai akhir hari itu (inklusif) = sebelum pukul 00:00 hari berikutnya
    toExclusiveUtc !== null ? sql`${auditLogs.created_at} < CAST(${toExclusiveUtc} AS DATETIME2(0))` : undefined,
  );
}

export const auditLogRepository = {
  /** Filter + urutan + pagination dilakukan DI DATABASE (OFFSET ... FETCH NEXT), bukan di JavaScript. */
  async findPage(q: ListAuditLogQuery): Promise<{ rows: AuditRow[]; total: number }> {
    const db = await getDb();
    const where = buildWhere(q);

    const rows = await db
      .select(auditColumns)
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.user_id))
      .where(where)
      .orderBy(desc(auditLogs.created_at), desc(auditLogs.id))
      .offset((q.page - 1) * q.pageSize)
      .fetch(q.pageSize);

    // total dihitung dari baris yang LOLOS filter, bukan seluruh isi tabel.
    const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(auditLogs).where(where);

    return { rows, total: Number(total) };
  },

  async findById(id: number): Promise<AuditRow | undefined> {
    const db = await getDb();
    const rows = await db
      .select(auditColumns)
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.user_id))
      .where(eq(auditLogs.id, id));
    return rows[0];
  },

  /**
   * Satu-satunya operasi tulis ke AUDIT_LOGS: INSERT (append-only).
   * Tidak ada fungsi update/delete. `exec` bisa berupa transaksi (mutasi data) atau pool (login/logout).
   */
  async insert(exec: DbExecutor, data: typeof auditLogs.$inferInsert): Promise<void> {
    await exec.insert(auditLogs).values(data);
  },
};
