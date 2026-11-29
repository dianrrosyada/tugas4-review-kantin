/** Satu catatan audit, persis seperti dikirim GET /audit-logs dan GET /audit-logs/:id (camelCase). */
export interface AuditLog {
  id: number;
  userId: number;
  /** Diambil backend dari tabel USERS lewat JOIN (tidak disimpan di AUDIT_LOGS). */
  userName: string | null;
  userEmail: string | null;
  action: string;
  targetTable: string;
  targetId: number;
  /** Objek JSON; data lama yang bukan JSON dikirim sebagai string. */
  metadata: Record<string, unknown> | string | null;
  createdAt: string;
}

export interface AuditPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** data pada respons daftar: { status, data: { items, pagination } }. */
export interface AuditLogPage {
  items: AuditLog[];
  pagination: AuditPagination;
}

/** Query GET /audit-logs. Nama parameter sama persis dengan backend. */
export interface AuditQuery {
  page: number;
  pageSize: number;
  action?: string;
  targetTable?: string;
  targetId?: number;
  userId?: number;
  from?: string;
  to?: string;
}
