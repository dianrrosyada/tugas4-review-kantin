import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, getAuditLogs } from '../lib/api';
import type { ApiErrorDetail } from '../types/stall';
import type { AuditLog, AuditPagination, AuditQuery } from '../types/audit';

export interface AuditLoadError {
  message: string;
  status: number;
  details: ApiErrorDetail[];
}

/** Ambil daftar audit log (GET /audit-logs). `query` harus stabil (useMemo). */
export function useAuditLogs(query: AuditQuery) {
  const [items, setItems] = useState<AuditLog[]>([]);
  const [pagination, setPagination] = useState<AuditPagination | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<AuditLoadError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestIdRef = useRef(0);

  const reload = useCallback(() => setReloadKey((current) => current + 1), []);

  useEffect(() => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    let cancelled = false;
    const isCurrent = () => !cancelled && requestId === requestIdRef.current;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);

      try {
        const result = await getAuditLogs(query);
        if (!isCurrent()) return;
        setItems(result.items);
        setPagination(result.pagination);
      } catch (caught) {
        if (!isCurrent()) return;
        setItems([]);
        setPagination(null);
        if (caught instanceof ApiError) {
          setError({ message: caught.message, status: caught.status, details: caught.details });
        } else {
          setError({ message: 'Gagal memuat audit log.', status: 0, details: [] });
        }
      } finally {
        if (isCurrent()) setIsLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [query, reloadKey]);

  return { items, pagination, isLoading, error, reload };
}
