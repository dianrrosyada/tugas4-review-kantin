import { Eye, RefreshCw, ScrollText, Search, ShieldCheck } from 'lucide-react';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import AuditDetailModal from '../components/AuditDetailModal';
import AuditFilters, { type AuditFilterValues } from '../components/AuditFilters';
import Pagination from '../components/Pagination';
import StatePanel from '../components/StatePanel';
import { useAuditLogs } from '../hooks/useAuditLogs';
import {
  actionLabel,
  actionTone,
  AUDIT_PAGE_SIZES,
  DEFAULT_AUDIT_PAGE_SIZE,
  describeMetadata,
  hasActiveAuditFilters,
  isPositiveIntText,
  metadataValue,
  parseAuditQuery,
  targetLabel,
} from '../lib/audit-query';
import { formatDateTime } from '../lib/format';
import { btnSecondary, btnSmall, cardClass, inputClass } from '../lib/ui';

const FILTER_KEYS = ['action', 'targetTable', 'targetId', 'userId', 'from', 'to'] as const;

/** Halaman audit log (admin). Semua filter + halaman disimpan di URL, data dari GET /audit-logs. */
function AuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => parseAuditQuery(searchParams), [searchParams]);
  const { items, pagination, isLoading, error, reload } = useAuditLogs(query);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [lookupId, setLookupId] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const filtersActive = hasActiveAuditFilters(query);

  // Kunci remount form filter: berubah setiap kali filter di URL berubah (mis. dari tombol di modal).
  const filterKey = FILTER_KEYS.map((key) => searchParams.get(key) ?? '').join('|');

  const applyFilters = useCallback(
    (values: Partial<AuditFilterValues>, replaceAll = true) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        if (replaceAll) FILTER_KEYS.forEach((key) => next.delete(key));
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        next.delete('page'); // filter berubah -> kembali ke halaman 1
        return next;
      });
    },
    [setSearchParams],
  );

  function handleReset(): void {
    setSearchParams((previous) => {
      const next = new URLSearchParams();
      const pageSize = previous.get('pageSize');
      if (pageSize) next.set('pageSize', pageSize);
      return next;
    });
  }

  function handlePageChange(page: number): void {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (page <= 1) next.delete('page');
      else next.set('page', String(page));
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handlePageSizeChange(value: string): void {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (Number(value) === DEFAULT_AUDIT_PAGE_SIZE) next.delete('pageSize');
      else next.set('pageSize', value);
      next.delete('page');
      return next;
    });
  }

  function handleLookup(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value = lookupId.trim();
    if (!isPositiveIntText(value)) {
      setLookupError('Masukkan ID berupa bilangan bulat positif.');
      return;
    }
    setLookupError(null);
    setDetailId(Number(value));
  }

  const from = pagination && items.length > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const to = pagination && items.length > 0 ? from + items.length - 1 : 0;
  const pageOutOfRange = !isLoading && !error && items.length === 0 && pagination !== null && pagination.total > 0;

  return (
    <>
      <section className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 font-heading text-[28px] font-bold leading-tight text-text sm:text-[32px]">
            <ScrollText className="size-7 text-primary" aria-hidden="true" />
            Audit Log
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 font-sans text-xs font-semibold text-text-muted">
              <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
              Khusus admin
            </span>
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            Jejak login/logout, perubahan menu, pesanan, warung, dan review. Catatan audit tidak dapat diubah atau
            dihapus dari aplikasi.
          </p>
          <p className="mt-1 text-text-muted" aria-live="polite">
            {isLoading
              ? 'Memuat audit log...'
              : pagination && pagination.total > 0
                ? `Menampilkan ${from}-${to} dari ${pagination.total} catatan · halaman ${pagination.page} dari ${pagination.totalPages}`
                : 'Tidak ada catatan audit yang cocok'}
          </p>
        </div>

        <form onSubmit={handleLookup} noValidate className="flex flex-col gap-1" aria-label="Buka detail berdasarkan ID">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={reload}
              disabled={isLoading}
              className={btnSecondary}
              aria-label="Muat ulang audit log"
            >
              <RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Muat ulang
            </button>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
              <input
                type="text"
                inputMode="numeric"
                value={lookupId}
                onChange={(event) => {
                  setLookupId(event.target.value);
                  setLookupError(null);
                }}
                placeholder="Buka detail ID..."
                aria-label="ID audit log"
                className={`${inputClass} w-48 pl-10`}
              />
            </div>
            <button type="submit" className={btnSecondary}>
              Buka
            </button>
          </div>
          {lookupError ? <p className="text-xs font-medium text-danger">{lookupError}</p> : null}
        </form>
      </section>

      <AuditFilters
        key={filterKey}
        query={query}
        hasFilters={filtersActive}
        onApply={(values) => applyFilters(values)}
        onReset={handleReset}
      />

      <section className="mt-6" aria-label="Daftar audit log">
        {isLoading ? (
          <StatePanel variant="loading" />
        ) : error ? (
          error.status === 403 ? (
            <StatePanel variant="forbidden" message={error.message} actionLabel="Kembali ke daftar warung" actionTo="/" />
          ) : (
            <div role="alert" className="rounded-card border border-border bg-surface px-5 py-6 shadow-card">
              <p className="font-heading text-lg font-bold text-danger">
                Audit log gagal dimuat{error.status ? ` (HTTP ${error.status})` : ''}
              </p>
              <p className="mt-1 text-sm text-text-muted">{error.message}</p>
              {error.details.length > 0 ? (
                <ul className="mt-2 list-inside list-disc text-sm text-danger">
                  {error.details.map((detail) => (
                    <li key={`${detail.field}-${detail.message}`}>
                      <span className="font-mono">{detail.field}</span>: {detail.message}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={reload} className={`${btnSecondary} ${btnSmall}`}>
                  Coba lagi
                </button>
                {filtersActive ? (
                  <button type="button" onClick={handleReset} className={`${btnSecondary} ${btnSmall}`}>
                    Reset filter
                  </button>
                ) : null}
              </div>
            </div>
          )
        ) : pageOutOfRange ? (
          <StatePanel
            variant="empty"
            title="Halaman tidak ada"
            message="Halaman ini melebihi jumlah data yang lolos filter."
            actionLabel="Ke halaman pertama"
            onAction={() => handlePageChange(1)}
          />
        ) : items.length === 0 ? (
          <StatePanel
            variant="empty"
            title={filtersActive ? 'Tidak ada catatan yang cocok' : 'Belum ada catatan audit'}
            message={
              filtersActive
                ? 'Ubah atau reset filter untuk melihat catatan lain.'
                : 'Catatan muncul setelah ada login, logout, atau perubahan data.'
            }
            actionLabel={filtersActive ? 'Reset filter' : undefined}
            onAction={filtersActive ? handleReset : undefined}
          />
        ) : (
          <>
            <div className={`${cardClass} overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
                  <thead className="bg-surface-muted text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">ID</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Waktu</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Pelaku</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Aksi</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Target</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Ringkasan</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Result</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((log) => {
                      const result = metadataValue(log, 'result');
                      return (
                        <tr key={log.id} className="border-t border-border align-top hover:bg-page">
                          <td className="px-4 py-3 font-mono text-xs text-text-muted">#{log.id}</td>
                          <td className="whitespace-nowrap px-4 py-3">{formatDateTime(log.createdAt)}</td>
                          <td className="px-4 py-3">
                            <span className="block font-semibold">{log.userName ?? '(tidak ditemukan)'}</span>
                            <span className="block text-xs text-text-muted">
                              {log.userEmail ?? '-'} · ID {log.userId}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${actionTone(log.action)}`}>
                              {actionLabel(log.action)}
                            </span>
                            <span className="mt-1 block font-mono text-[11px] text-text-muted">{log.action}</span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="block">{targetLabel(log.targetTable)}</span>
                            <span className="block font-mono text-[11px] text-text-muted">
                              {log.targetTable} #{log.targetId}
                            </span>
                          </td>
                          <td className="max-w-[260px] px-4 py-3 text-text-muted">
                            <span className="line-clamp-2 break-words">{describeMetadata(log.metadata)}</span>
                          </td>
                          <td className="px-4 py-3">
                            {result ? (
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  result === 'success' ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'
                                }`}
                              >
                                {result}
                              </span>
                            ) : (
                              <span className="text-text-muted">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDetailId(log.id)}
                              className={`${btnSecondary} ${btnSmall}`}
                              aria-label={`Lihat detail audit #${log.id}`}
                            >
                              <Eye className="size-4" aria-hidden="true" />
                              Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-text-muted">
                Baris per halaman
                <select
                  value={String(query.pageSize)}
                  onChange={(event) => handlePageSizeChange(event.target.value)}
                  className={`${inputClass} min-h-10 w-24`}
                >
                  {AUDIT_PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-sm text-text-muted">
                Total {pagination?.total ?? 0} catatan · {pagination?.totalPages ?? 0} halaman
              </p>
            </div>

            {pagination ? (
              <Pagination
                label="Halaman audit log"
                meta={{
                  page: pagination.page,
                  limit: pagination.pageSize,
                  total: pagination.total,
                  total_pages: pagination.totalPages,
                }}
                onPageChange={handlePageChange}
              />
            ) : null}
          </>
        )}
      </section>

      {detailId !== null ? (
        <AuditDetailModal
          key={detailId}
          auditId={detailId}
          onClose={() => setDetailId(null)}
          onFilterUser={(userId) => {
            setDetailId(null);
            applyFilters({ userId: String(userId) });
          }}
          onFilterTarget={(targetTable, targetId) => {
            setDetailId(null);
            applyFilters({ targetTable, targetId: String(targetId) });
          }}
        />
      ) : null}
    </>
  );
}

export default AuditLogPage;
