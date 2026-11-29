import { getDb, type Tx } from '../db/index.ts';
import type { ListAuditLogQuery } from '../dtos/auditLog.dto.ts';
import { auditLogRepository, type AuditRow } from '../repositories/auditLogRepository.ts';
import { notFound } from '../utils/AppError.ts';
import type { RequestContext } from '../utils/requestContext.ts';
import type { AuthUser, UserRole } from './tokenService.ts';

/**
 * Nama aksi mengikuti konvensi <ACTION>_<ENTITY> (mis. CREATE_MENU, UPDATE_STALL).
 * Autentikasi memakai LOGIN dan LOGOUT tanpa entitas.
 * Baseline praktikum P9: LOGIN, CREATE/UPDATE/DELETE_MENU, CREATE_ORDER, UPDATE_ORDER_STATUS.
 */
export const AUDIT_ACTIONS = [
  'LOGIN',
  'LOGOUT',
  'CREATE_MENU',
  'UPDATE_MENU',
  'DELETE_MENU',
  'CREATE_ORDER',
  'UPDATE_ORDER_STATUS',
  'CREATE_STALL',
  'UPDATE_STALL',
  'DELETE_STALL',
  'CREATE_REVIEW',
  'DELETE_REVIEW',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type AuditTable = 'USERS' | 'MENU_ITEMS' | 'ORDERS' | 'STALLS' | 'REVIEWS';

export interface AuditEntry {
  /** Pelaku. Selalu dari hasil autentikasi (token / login), tidak pernah dari body. */
  userId: number;
  action: AuditAction;
  targetTable: AuditTable;
  targetId: number;
  /** JANGAN isi password, token, atau cookie. */
  metadata?: Record<string, unknown>;
}

function toRow(entry: AuditEntry) {
  return {
    user_id: entry.userId,
    action: entry.action,
    target_table: entry.targetTable,
    target_id: entry.targetId,
    metadata: entry.metadata ? JSON.stringify(entry.metadata) : null,
  };
}

/** metadata disimpan sebagai teks JSON; saat dibaca diubah lagi jadi objek. */
function parseMetadata(raw: string | null): Record<string, unknown> | string | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : raw;
  } catch {
    return raw; // data lama yang bukan JSON tetap ditampilkan apa adanya
  }
}

/** Bentuk satu item di respons daftar dan detail (camelCase, sesuai contoh di soal). */
function toAuditItem(row: AuditRow) {
  return {
    id: row.id,
    userId: row.userId,
    userName: row.userName,
    userEmail: row.userEmail,
    action: row.action,
    targetTable: row.targetTable,
    targetId: row.targetId,
    metadata: parseMetadata(row.metadata),
    createdAt: row.createdAt,
  };
}

/** Nama field yang nilainya berbeda antara snapshot `before` dan `after`. */
export function changedFields(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  return Object.keys(after).filter((key) => (before[key] ?? null) !== (after[key] ?? null));
}

/**
 * Format metadata mutasi data, sama dengan konvensi praktikum P9:
 *   CREATE_* -> { after }                      snapshot data yang baru dibuat
 *   UPDATE_* -> { before, after, changed }     kondisi sebelum, sesudah, dan daftar field yang berubah
 *   DELETE_* -> { before }                     snapshot data yang dihapus, supaya tetap bisa ditelusuri
 */
export const snapshot = {
  created: <T extends Record<string, unknown>>(after: T) => ({ after }),
  updated: <T extends Record<string, unknown>>(before: T, after: T) => ({
    before,
    after,
    changed: changedFields(before, after),
  }),
  deleted: <T extends Record<string, unknown>>(before: T) => ({ before }),
};

/** Ambil pesan error tanpa membocorkan stack trace ke log berlebihan. */
function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export const auditLogService = {
  async list(query: ListAuditLogQuery) {
    const { rows, total } = await auditLogRepository.findPage(query);
    return {
      items: rows.map(toAuditItem),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        // dari baris yang lolos filter, dibulatkan ke atas
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  },

  async getById(id: number) {
    const row = await auditLogRepository.findById(id);
    if (!row) throw notFound('Audit log');
    return toAuditItem(row);
  },

  /**
   * Audit MUTASI DATA: wajib dipanggil di dalam transaksi yang sama dengan perubahan datanya
   * (parameter bertipe `Tx`, bukan pool). Kalau INSERT audit gagal, error dilempar ->
   * transaksi di-ROLLBACK -> perubahan data ikut batal. Tidak ada audit yang ditulis setelah commit.
   */
  async record(tx: Tx, entry: AuditEntry): Promise<void> {
    await auditLogRepository.insert(tx, toRow(entry));
  },

  /**
   * Audit LOGIN/LOGOUT: dipanggil hanya setelah autentikasi BERHASIL (userId = hasil autentikasi),
   * jadi result selalu "success". Best-effort: gagal menulis audit TIDAK boleh menggagalkan
   * autentikasi, jadi error ditangkap, dicatat di log server, lalu fungsi mengembalikan false.
   */
  async recordAuthEvent(
    action: 'LOGIN' | 'LOGOUT',
    user: Pick<AuthUser, 'id'> & { role: UserRole },
    ctx: RequestContext,
  ): Promise<boolean> {
    const entry: AuditEntry = {
      userId: user.id,
      action,
      targetTable: 'USERS',
      targetId: user.id, // target_id berisi id user
      metadata: {
        role: user.role,
        ip_address: ctx.ip_address,
        user_agent: ctx.user_agent,
        result: 'success',
      },
    };

    try {
      const db = await getDb();
      await auditLogRepository.insert(db, toRow(entry));
      return true;
    } catch (err) {
      console.error(`[audit] Gagal mencatat ${action} untuk user ${user.id} (autentikasi tetap dilanjutkan): ${errorMessage(err)}`);
      return false;
    }
  },
};
