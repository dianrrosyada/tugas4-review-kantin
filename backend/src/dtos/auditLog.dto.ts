import { z } from 'zod';

/**
 * Query GET /audit-logs (Tugas 5, bagian C).
 *
 * | Parameter   | Default      | Aturan                                                      |
 * |-------------|--------------|-------------------------------------------------------------|
 * | page        | 1            | bilangan bulat >= 1                                         |
 * | pageSize    | 20           | bilangan bulat 1..100                                       |
 * | action      | tanpa filter | maks 50 karakter, cocok persis                              |
 * | targetTable | tanpa filter | maks 50 karakter, cocok persis                              |
 * | targetId    | tanpa filter | bilangan bulat positif                                      |
 * | userId      | tanpa filter | bilangan bulat positif                                      |
 * | from        | tanpa filter | YYYY-MM-DD, tanggal nyata di kalender, awal hari (inklusif) |
 * | to          | tanpa filter | YYYY-MM-DD, tanggal nyata di kalender, akhir hari (inklusif)|
 *
 * Parameter lain ditolak 400 (strictObject), dan `from` > `to` juga ditolak 400.
 */

export const AUDIT_QUERY_PARAMS = ['page', 'pageSize', 'action', 'targetTable', 'targetId', 'userId', 'from', 'to'] as const;

/** Batas INT SQL Server, supaya id raksasa ditolak di validasi, bukan meledak di database. */
const MAX_INT = 2_147_483_647;

/**
 * Bilangan bulat dari query string. Sengaja memakai regex, bukan z.coerce:
 * coerce menerima "1.0", "0x10", atau "1e2", padahal itu bukan bilangan bulat yang wajar di URL.
 */
function integerParam(field: string, opts: { min: number; max: number; minMessage?: string }) {
  return z
    .string({ error: `${field} harus dikirim satu kali sebagai bilangan bulat` })
    .regex(/^-?\d+$/, `${field} harus berupa bilangan bulat`)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(opts.min, opts.minMessage ?? `${field} minimal ${opts.min}`)
        .max(opts.max, opts.max === MAX_INT ? `${field} terlalu besar` : `${field} maksimal ${opts.max}`),
    );
}

const positiveIdParam = (field: string) =>
  integerParam(field, { min: 1, max: MAX_INT, minMessage: `${field} harus bilangan bulat positif` });

/** Teks filter yang dicocokkan PERSIS dengan nilai di database (tidak di-trim / diubah huruf). */
const exactTextParam = (field: string, max: number) =>
  z
    .string({ error: `${field} harus dikirim satu kali sebagai teks` })
    .min(1, `${field} tidak boleh kosong`)
    .max(max, `${field} maksimal ${max} karakter`);

/** true kalau "YYYY-MM-DD" benar-benar ada di kalender (2026-02-30 -> false). */
export function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const dateParam = (field: string) =>
  z
    .string({ error: `${field} harus dikirim satu kali dengan format YYYY-MM-DD` })
    // abort: format salah -> berhenti, tidak perlu ditambah pesan "bukan tanggal kalender"
    .regex(/^\d{4}-\d{2}-\d{2}$/, { message: `${field} harus berformat YYYY-MM-DD`, abort: true })
    .refine(isCalendarDate, `${field} bukan tanggal yang ada di kalender`);

export const listAuditLogQueryDto = z
  .strictObject(
    {
      page: integerParam('page', { min: 1, max: MAX_INT }).default(1),
      pageSize: integerParam('pageSize', { min: 1, max: 100 }).default(20),
      action: exactTextParam('action', 50).optional(),
      targetTable: exactTextParam('targetTable', 50).optional(),
      targetId: positiveIdParam('targetId').optional(),
      userId: positiveIdParam('userId').optional(),
      from: dateParam('from').optional(),
      to: dateParam('to').optional(),
    },
    {
      error: (issue) => {
        if (issue.code === 'unrecognized_keys') {
          return `Parameter tidak dikenal: ${issue.keys.join(', ')}. Parameter yang diizinkan: ${AUDIT_QUERY_PARAMS.join(', ')}`;
        }
        return undefined;
      },
    },
  )
  .superRefine((query, ctx) => {
    // Format YYYY-MM-DD bisa dibandingkan sebagai teks.
    if (query.from && query.to && query.from > query.to) {
      ctx.addIssue({ code: 'custom', path: ['from'], message: 'from tidak boleh lebih besar dari to' });
    }
  });

export type ListAuditLogQuery = z.infer<typeof listAuditLogQueryDto>;
