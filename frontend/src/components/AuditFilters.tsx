import { Filter, RotateCcw } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { AUDIT_ACTION_OPTIONS, AUDIT_TABLE_OPTIONS, isPositiveIntText } from '../lib/audit-query';
import { btnPrimary, btnSecondary, cardClass, inputClass, inputErrorClass, labelClass } from '../lib/ui';
import type { AuditQuery } from '../types/audit';

export interface AuditFilterValues {
  action: string;
  targetTable: string;
  targetId: string;
  userId: string;
  from: string;
  to: string;
}

type FilterErrors = Partial<Record<keyof AuditFilterValues, string>>;

interface AuditFiltersProps {
  query: AuditQuery;
  hasFilters: boolean;
  onApply: (values: AuditFilterValues) => void;
  onReset: () => void;
}

function toValues(query: AuditQuery): AuditFilterValues {
  return {
    action: query.action ?? '',
    targetTable: query.targetTable ?? '',
    targetId: query.targetId ? String(query.targetId) : '',
    userId: query.userId ? String(query.userId) : '',
    from: query.from ?? '',
    to: query.to ?? '',
  };
}

/** Validasi ringan di browser supaya pengguna langsung tahu salahnya. Backend tetap memvalidasi ulang (400). */
function validate(values: AuditFilterValues): FilterErrors {
  const errors: FilterErrors = {};
  if (values.action.trim().length > 50) errors.action = 'Maksimal 50 karakter';
  if (values.targetId.trim() && !isPositiveIntText(values.targetId.trim())) {
    errors.targetId = 'Harus bilangan bulat positif';
  }
  if (values.userId.trim() && !isPositiveIntText(values.userId.trim())) {
    errors.userId = 'Harus bilangan bulat positif';
  }
  if (values.from && values.to && values.from > values.to) {
    errors.from = 'Tanggal "dari" tidak boleh setelah tanggal "sampai"';
  }
  return errors;
}

/**
 * Form filter audit log. Filter diterapkan saat tombol "Terapkan" ditekan (bukan setiap ketikan),
 * lalu disimpan di URL oleh halaman. Komponen di-remount (lewat key) saat URL berubah dari luar.
 */
function AuditFilters({ query, hasFilters, onApply, onReset }: AuditFiltersProps) {
  const id = useId();
  const [values, setValues] = useState<AuditFilterValues>(() => toValues(query));
  const [errors, setErrors] = useState<FilterErrors>({});

  function update(field: keyof AuditFilterValues, value: string): void {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onApply({
      action: values.action.trim(),
      targetTable: values.targetTable,
      targetId: values.targetId.trim(),
      userId: values.userId.trim(),
      from: values.from,
      to: values.to,
    });
  }

  const field = (name: keyof AuditFilterValues) => ({
    id: `${id}-${name}`,
    value: values[name],
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined,
    className: `${inputClass} ${errors[name] ? inputErrorClass : ''}`,
  });

  const errorText = (name: keyof AuditFilterValues) =>
    errors[name] ? (
      <p id={`${id}-${name}-error`} className="mt-1 text-xs font-medium text-danger">
        {errors[name]}
      </p>
    ) : null;

  return (
    <form onSubmit={handleSubmit} noValidate className={`${cardClass} p-5`} aria-label="Filter audit log">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div>
          <label htmlFor={`${id}-action`} className={labelClass}>
            Aksi
          </label>
          <select {...field('action')} onChange={(event) => update('action', event.target.value)}>
            <option value="">Semua aksi</option>
            {/* aksi dari URL yang tidak ada di daftar tetap bisa dipilih */}
            {values.action && !AUDIT_ACTION_OPTIONS.some((option) => option.value === values.action) ? (
              <option value={values.action}>{values.action}</option>
            ) : null}
            {AUDIT_ACTION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.value})
              </option>
            ))}
          </select>
          {errorText('action')}
        </div>

        <div>
          <label htmlFor={`${id}-targetTable`} className={labelClass}>
            Tabel target
          </label>
          <select {...field('targetTable')} onChange={(event) => update('targetTable', event.target.value)}>
            <option value="">Semua tabel</option>
            {values.targetTable && !AUDIT_TABLE_OPTIONS.some((option) => option.value === values.targetTable) ? (
              <option value={values.targetTable}>{values.targetTable}</option>
            ) : null}
            {AUDIT_TABLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.value})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${id}-targetId`} className={labelClass}>
            Target ID
          </label>
          <input
            {...field('targetId')}
            type="text"
            inputMode="numeric"
            placeholder="mis. 1"
            onChange={(event) => update('targetId', event.target.value)}
          />
          {errorText('targetId')}
        </div>

        <div>
          <label htmlFor={`${id}-userId`} className={labelClass}>
            User ID (pelaku)
          </label>
          <input
            {...field('userId')}
            type="text"
            inputMode="numeric"
            placeholder="mis. 1"
            onChange={(event) => update('userId', event.target.value)}
          />
          {errorText('userId')}
        </div>

        <div>
          <label htmlFor={`${id}-from`} className={labelClass}>
            Dari tanggal
          </label>
          <input {...field('from')} type="date" onChange={(event) => update('from', event.target.value)} />
          {errorText('from')}
        </div>

        <div>
          <label htmlFor={`${id}-to`} className={labelClass}>
            Sampai tanggal
          </label>
          <input {...field('to')} type="date" onChange={(event) => update('to', event.target.value)} />
          {errorText('to')}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onReset} disabled={!hasFilters} className={btnSecondary}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Reset
        </button>
        <button type="submit" className={btnPrimary}>
          <Filter className="size-4" aria-hidden="true" />
          Terapkan filter
        </button>
      </div>
    </form>
  );
}

export default AuditFilters;
