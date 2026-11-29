import type { AuditLog, AuditQuery } from '../types/audit';

export const AUDIT_PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_AUDIT_PAGE_SIZE = 20;

/**
 * Label aksi & target (seperti lib/audit.ts praktikum P9). Nilai yang dikirim ke backend tetap kodenya,
 * karena filter `action` / `targetTable` dicocokkan persis.
 */
const ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Login',
  LOGOUT: 'Logout',
  CREATE_MENU: 'Tambah menu',
  UPDATE_MENU: 'Ubah menu',
  DELETE_MENU: 'Hapus menu',
  CREATE_ORDER: 'Buat pesanan',
  UPDATE_ORDER_STATUS: 'Ubah status pesanan',
  CREATE_STALL: 'Tambah warung',
  UPDATE_STALL: 'Ubah warung',
  DELETE_STALL: 'Hapus warung',
  CREATE_REVIEW: 'Tulis review',
  DELETE_REVIEW: 'Hapus review',
  CREATE_USER: 'Tambah user',
  RESOLVE_FLAG: 'Selesaikan laporan',
  DISMISS_FLAG: 'Abaikan laporan',
};

const TARGET_LABELS: Record<string, string> = {
  USERS: 'Pengguna',
  MENU_ITEMS: 'Menu',
  ORDERS: 'Pesanan',
  STALLS: 'Warung',
  REVIEWS: 'Review',
  FLAGS: 'Laporan',
};

export const AUDIT_ACTION_OPTIONS = Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label }));
export const AUDIT_TABLE_OPTIONS = Object.entries(TARGET_LABELS).map(([value, label]) => ({ value, label }));

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

export function targetLabel(targetTable: string): string {
  return TARGET_LABELS[targetTable] ?? targetTable;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;
const MAX_INT = 2_147_483_647;

export function isPositiveIntText(value: string): boolean {
  return POSITIVE_INT_PATTERN.test(value) && Number(value) <= MAX_INT;
}

function readPositiveInt(params: URLSearchParams, key: string): number | undefined {
  const raw = params.get(key)?.trim() ?? '';
  return isPositiveIntText(raw) ? Number(raw) : undefined;
}

function readText(params: URLSearchParams, key: string): string | undefined {
  const raw = params.get(key)?.trim() ?? '';
  return raw && raw.length <= 50 ? raw : undefined;
}

function readDate(params: URLSearchParams, key: string): string | undefined {
  const raw = params.get(key)?.trim() ?? '';
  return DATE_PATTERN.test(raw) ? raw : undefined;
}

/**
 * URL halaman (/audit-logs?userId=1&page=2) -> query GET /audit-logs.
 * URL jadi sumber kebenaran, jadi filter bisa di-refresh dan dibagikan.
 * Nilai yang jelas tidak valid dibuang di sini; validasi akhir tetap di backend (400).
 */
export function parseAuditQuery(params: URLSearchParams): AuditQuery {
  const page = readPositiveInt(params, 'page') ?? 1;
  const pageSizeRaw = readPositiveInt(params, 'pageSize');
  const pageSize = AUDIT_PAGE_SIZES.includes(pageSizeRaw as (typeof AUDIT_PAGE_SIZES)[number])
    ? (pageSizeRaw as number)
    : DEFAULT_AUDIT_PAGE_SIZE;

  return {
    page,
    pageSize,
    action: readText(params, 'action'),
    targetTable: readText(params, 'targetTable'),
    targetId: readPositiveInt(params, 'targetId'),
    userId: readPositiveInt(params, 'userId'),
    from: readDate(params, 'from'),
    to: readDate(params, 'to'),
  };
}

export function hasActiveAuditFilters(query: AuditQuery): boolean {
  return Boolean(
    query.action || query.targetTable || query.targetId || query.userId || query.from || query.to,
  );
}

/** Hanya kirim parameter yang terisi: backend menolak parameter yang tidak dikenal. */
export function toAuditParams(query: AuditQuery): Record<string, string | number> {
  const params: Record<string, string | number> = { page: query.page, pageSize: query.pageSize };
  if (query.action) params.action = query.action;
  if (query.targetTable) params.targetTable = query.targetTable;
  if (query.targetId) params.targetId = query.targetId;
  if (query.userId) params.userId = query.userId;
  if (query.from) params.from = query.from;
  if (query.to) params.to = query.to;
  return params;
}

/** Ambil satu nilai teks dari metadata (mis. result, ip_address) dengan aman. */
export function metadataValue(log: Pick<AuditLog, 'metadata'>, key: string): string | null {
  const { metadata } = log;
  if (!metadata || typeof metadata !== 'object') return null;
  const value = metadata[key];
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Warna badge aksi berdasarkan kata kerjanya. */
export function actionTone(action: string): string {
  if (action === 'LOGIN' || action === 'LOGOUT') return 'bg-primary-soft text-primary';
  if (action.startsWith('CREATE_')) return 'bg-success-bg text-success';
  if (action.startsWith('UPDATE_') || action.startsWith('RESOLVE_')) return 'bg-warning-bg text-warning';
  if (action.startsWith('DELETE_') || action.startsWith('DISMISS_')) return 'bg-danger-bg text-danger';
  return 'bg-surface-muted text-text-muted';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

/** Nama data dari snapshot `after` / `before` (menu, warung) atau rating (review). */
function snapshotName(metadata: Record<string, unknown>): string | null {
  for (const key of ['after', 'before']) {
    const value = metadata[key];
    if (isRecord(value)) {
      if (typeof value.name === 'string') return value.name;
      if (typeof value.rating === 'number') return `Rating ${value.rating}`;
    }
  }
  return null;
}

/** Ringkasan satu baris untuk kolom "Ringkasan" (seperti describeMetadata di praktikum P9). */
export function describeMetadata(metadata: unknown): string {
  if (typeof metadata === 'string') return metadata;
  if (!isRecord(metadata)) return 'Tidak ada detail';

  if (typeof metadata.orderCode === 'string') {
    if (typeof metadata.before === 'string' && typeof metadata.after === 'string') {
      return `${metadata.orderCode}: ${metadata.before} → ${metadata.after}`;
    }
    const total = typeof metadata.total === 'number' ? ` · ${rupiah.format(metadata.total)}` : '';
    const count = typeof metadata.itemCount === 'number' ? ` · ${metadata.itemCount} item` : '';
    return `${metadata.orderCode}${total}${count}`;
  }

  const name = snapshotName(metadata);
  if (Array.isArray(metadata.changed)) {
    const fields = metadata.changed.length > 0 ? metadata.changed.join(', ') : 'tidak ada field berubah';
    return name ? `${name} · ${fields}` : `Field: ${fields}`;
  }
  if (name) return name;

  if (typeof metadata.role === 'string') {
    const result = typeof metadata.result === 'string' ? ` · ${metadata.result}` : '';
    return `Role: ${metadata.role}${result}`;
  }

  // data seed lama (sebelum Tugas 5)
  if (typeof metadata.name === 'string') return metadata.name;
  if (typeof metadata.new_status === 'string') return `Status: ${metadata.new_status}`;
  return 'Lihat detail';
}
