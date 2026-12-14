import { useId, useState, type ReactNode } from 'react';
import type { App } from '../app';
import { fieldInfo, type FieldInfo } from '../fields';
import { useRecord, useRecords } from './data';
import { hrefOf, useApp, useLinkTo } from './provider';

export const buttonClass =
  'tl:inline-flex tl:items-center tl:justify-center tl:gap-1.5 tl:rounded-md tl:border tl:border-input tl:px-3 tl:py-1.5 tl:text-sm tl:hover:bg-accent tl:hover:text-accent-foreground tl:focus-visible:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:disabled:pointer-events-none tl:disabled:opacity-50';
export const primaryButtonClass = `${buttonClass} tl:bg-primary tl:text-primary-foreground tl:border-transparent tl:hover:bg-primary/90 tl:hover:text-primary-foreground`;
export const inputClass =
  'tl:w-full tl:rounded-md tl:border tl:border-input tl:bg-transparent tl:px-2.5 tl:py-1.5 tl:text-sm tl:focus-visible:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:aria-invalid:border-destructive';
export const labelClass = 'tl:text-sm tl:font-medium';

export function fieldsOf(app: App, entity: string, names: readonly string[]): FieldInfo[] {
  const fields = app.catalog.entities[entity]!.fields;
  return names.map((name) => fieldInfo(fields, name));
}

/** The route that shows one record of an entity, or that creates or edits one. */
export function routeFor(app: App, kind: 'detail' | 'new' | 'edit', entity: string) {
  return app.routes.find((route) => {
    const view = route.view as Record<string, unknown>;
    if (kind === 'detail') return view.detail === entity;
    return view.form === entity && route.path.includes(':id') === (kind === 'edit');
  });
}

export function Link({
  to,
  className,
  current,
  children,
}: {
  to: string;
  className?: string;
  current?: boolean;
  children: ReactNode;
}) {
  const { router } = useApp();
  const linkTo = useLinkTo();
  const location = linkTo(to);
  return (
    <a
      href={hrefOf(router, location)}
      aria-current={current ? 'page' : undefined}
      // A text link has `tl-link`, so the page's own link styles still reach it (decision 194).
      className={className ?? 'tl-link tl:underline-offset-2 tl:hover:underline'}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        router.navigate(location);
      }}
    >
      {children}
    </a>
  );
}

/** A referenced record's title, linked to its page when it has one. */
function RecordTitle({ entity, id }: { entity: string; id: string }) {
  const { app } = useApp();
  const { data } = useRecord(entity, id);
  const definition = app.catalog.entities[entity]!;
  const title = data ? String(data[definition.title] ?? id) : id;
  const detail = routeFor(app, 'detail', entity);
  return detail ? (
    <Link to={detail.path.replace(':id', encodeURIComponent(id))}>{title}</Link>
  ) : (
    title
  );
}

export function Value({ field, value }: { field: FieldInfo; value: unknown }) {
  const { locale } = useApp();
  if (value === undefined || value === null || value === '') {
    return <span className="tl:text-muted-foreground">—</span>;
  }
  switch (field.kind) {
    case 'ref':
      return <RecordTitle entity={field.ref!} id={String(value)} />;
    case 'currency':
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: field.currency ?? 'USD',
        maximumFractionDigits: 0,
      }).format(Number(value));
    case 'number':
      return new Intl.NumberFormat(locale).format(Number(value));
    case 'boolean':
      return value ? 'Yes' : 'No';
    case 'date':
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date(`${String(value)}T00:00:00Z`),
      );
    case 'datetime':
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(new Date(String(value)));
    default:
      return String(value);
  }
}

const PICKER_LIMIT = 50;

/**
 * Picks one record. A short list is a select; a long one adds a search box that narrows it,
 * so a million deals never load at once.
 */
export function RecordPicker({
  entity,
  value,
  onChange,
  label,
  emptyLabel,
  invalid,
  describedBy,
}: {
  entity: string;
  value: string | undefined;
  onChange: (id: string | undefined) => void;
  label: string;
  emptyLabel: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const { app } = useApp();
  const id = useId();
  const [search, setSearch] = useState('');
  const definition = app.catalog.entities[entity]!;
  const { data } = useRecords(entity, {
    search: search || undefined,
    sort: [definition.title],
    limit: PICKER_LIMIT,
  });
  const { data: current } = useRecord(entity, value);
  const rows = data?.rows ?? [];
  const options = current && !rows.some((row) => row.id === current.id) ? [current, ...rows] : rows;
  const long = (data?.total ?? 0) > PICKER_LIMIT || search !== '';
  return (
    <div className="tl:flex tl:gap-2">
      {long && (
        <input
          type="search"
          aria-label={`Search ${definition.plural.toLowerCase()}`}
          placeholder="Search…"
          className={inputClass}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <select
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={inputClass}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        <option value="">{emptyLabel}</option>
        {options.map((row) => (
          <option key={row.id} value={row.id}>
            {String(row[definition.title] ?? row.id)}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A control for one shared state value, shown on the pages that use it. */
export function StateControl({
  name,
  value,
  onChange,
}: {
  name: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { app } = useApp();
  const id = useId();
  const declaration = app.state[name]!;
  let control: ReactNode;
  switch (declaration.type) {
    case 'record':
      control = (
        <RecordPicker
          entity={declaration.entity}
          value={value as string | undefined}
          onChange={onChange}
          label={declaration.label}
          emptyLabel="Any"
        />
      );
      break;
    case 'select':
      control = (
        <select
          id={id}
          className={inputClass}
          value={(value as string | undefined) ?? ''}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          <option value="">Any</option>
          {declaration.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
      break;
    case 'dateRange': {
      const range = value as { from: string; to: string } | undefined;
      const set = (part: 'from' | 'to', next: string) => {
        const merged = { from: range?.from ?? '', to: range?.to ?? '', [part]: next };
        onChange(merged.from && merged.to ? merged : undefined);
      };
      control = (
        <span className="tl:flex tl:gap-2">
          <input
            id={id}
            type="date"
            aria-label={`${declaration.label} from`}
            className={inputClass}
            value={range?.from ?? ''}
            onChange={(event) => set('from', event.target.value)}
          />
          <input
            type="date"
            aria-label={`${declaration.label} to`}
            className={inputClass}
            value={range?.to ?? ''}
            onChange={(event) => set('to', event.target.value)}
          />
        </span>
      );
      break;
    }
    default:
      control = (
        <input
          id={id}
          type={declaration.type === 'number' ? 'number' : 'text'}
          className={inputClass}
          value={value === undefined ? '' : String(value)}
          onChange={(event) => {
            const raw = event.target.value;
            onChange(raw === '' ? undefined : declaration.type === 'number' ? Number(raw) : raw);
          }}
        />
      );
  }
  return (
    <div className="tl:flex tl:flex-col tl:gap-1">
      {declaration.type === 'record' ? (
        <span className={labelClass}>{declaration.label}</span>
      ) : (
        <label htmlFor={id} className={labelClass}>
          {declaration.label}
        </label>
      )}
      {control}
    </div>
  );
}
