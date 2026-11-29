import { AlertCircle, FileSearch, Filter, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError, getAuditLogById } from '../lib/api';
import { actionLabel, actionTone, describeMetadata, metadataValue, targetLabel } from '../lib/audit-query';
import { formatDateTime } from '../lib/format';
import { btnPrimary, btnSecondary, btnSmall } from '../lib/ui';
import type { AuditLog } from '../types/audit';
import Modal from './Modal';

interface AuditDetailModalProps {
  auditId: number;
  onClose: () => void;
  onFilterUser: (userId: number) => void;
  onFilterTarget: (targetTable: string, targetId: number) => void;
}

interface DetailError {
  message: string;
  status: number;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-border py-2.5 last:border-b-0 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4">
      <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-text">{children}</dd>
    </div>
  );
}

const empty = <span className="text-text-muted">-</span>;

/**
 * Modal detail: SELALU memanggil GET /audit-logs/:id (bukan memakai data baris tabel),
 * sehingga yang tampil adalah data terbaru dari database, termasuk userName/userEmail hasil JOIN.
 */
function AuditDetailModal({ auditId, onClose, onFilterUser, onFilterTarget }: AuditDetailModalProps) {
  const [log, setLog] = useState<AuditLog | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<DetailError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((current) => current + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getAuditLogById(auditId);
        if (!cancelled) setLog(data);
      } catch (caught) {
        if (cancelled) return;
        setLog(null);
        setError(
          caught instanceof ApiError
            ? { message: caught.message, status: caught.status }
            : { message: 'Gagal memuat detail audit.', status: 0 },
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [auditId, reloadKey]);

  const metadataText =
    log?.metadata === null || log?.metadata === undefined
      ? null
      : typeof log.metadata === 'string'
        ? log.metadata
        : JSON.stringify(log.metadata, null, 2);

  const ipAddress = log ? metadataValue(log, 'ip_address') : null;
  const userAgent = log ? metadataValue(log, 'user_agent') : null;
  const result = log ? metadataValue(log, 'result') : null;

  return (
    <Modal
      title={`Detail audit #${auditId}`}
      description="Data diambil dari GET /api/v1/audit-logs/:id"
      icon={<FileSearch className="size-5" aria-hidden="true" />}
      size="lg"
      onClose={onClose}
    >
      {isLoading ? (
        <div className="space-y-2" role="status" aria-busy="true" aria-label="Memuat detail audit">
          {[0, 1, 2, 3, 4].map((item) => (
            <div key={item} className="h-9 animate-pulse rounded-control bg-surface-muted" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="rounded-control bg-danger-bg px-4 py-4 text-sm text-danger">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {error.status === 404
                  ? `Catatan audit #${auditId} tidak ditemukan (404).`
                  : error.status
                    ? `Gagal memuat detail (HTTP ${error.status}).`
                    : 'Gagal memuat detail.'}
              </p>
              <p className="mt-1">{error.message}</p>
            </div>
          </div>
          {error.status !== 404 ? (
            <button type="button" onClick={reload} className={`${btnSecondary} ${btnSmall} mt-3`}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Coba lagi
            </button>
          ) : null}
        </div>
      ) : log ? (
        <>
          <dl>
            <Row label="ID">{log.id}</Row>
            <Row label="Waktu">
              {formatDateTime(log.createdAt)}
              <span className="ml-2 font-mono text-xs text-text-muted">{log.createdAt}</span>
            </Row>
            <Row label="Pelaku">
              <span className="font-semibold">{log.userName ?? '(user tidak ditemukan)'}</span>
              <span className="block text-text-muted">
                {log.userEmail ?? '-'} · userId {log.userId}
              </span>
            </Row>
            <Row label="Aksi">
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${actionTone(log.action)}`}>
                {actionLabel(log.action)}
              </span>
              <span className="ml-2 font-mono text-xs text-text-muted">{log.action}</span>
            </Row>
            <Row label="Target">
              {targetLabel(log.targetTable)} · <span className="font-mono">{log.targetTable}</span> · targetId{' '}
              {log.targetId}
            </Row>
            <Row label="Ringkasan">{describeMetadata(log.metadata)}</Row>
            {result ? (
              <Row label="Result">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    result === 'success' ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'
                  }`}
                >
                  {result}
                </span>
              </Row>
            ) : null}
            <Row label="IP address">{ipAddress ? <span className="font-mono">{ipAddress}</span> : empty}</Row>
            <Row label="User agent">{userAgent ? <span className="font-mono text-xs">{userAgent}</span> : empty}</Row>
          </dl>

          <div className="mt-4">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">Metadata (JSON)</p>
            {metadataText ? (
              <pre className="max-h-72 overflow-auto rounded-control bg-surface-muted p-3 font-mono text-xs leading-relaxed text-text">
                {metadataText}
              </pre>
            ) : (
              <p className="text-sm text-text-muted">Tidak ada metadata.</p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => onFilterUser(log.userId)} className={`${btnSecondary} ${btnSmall}`}>
              <Filter className="size-4" aria-hidden="true" />
              Semua aksi user ini
            </button>
            <button
              type="button"
              onClick={() => onFilterTarget(log.targetTable, log.targetId)}
              className={`${btnSecondary} ${btnSmall}`}
            >
              <Filter className="size-4" aria-hidden="true" />
              Riwayat target ini
            </button>
            <button type="button" onClick={onClose} className={`${btnPrimary} ${btnSmall}`} data-autofocus>
              Tutup
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  );
}

export default AuditDetailModal;
