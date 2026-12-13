import { Dashboard, type DashboardJson } from '@tileloom/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useId, useState, type FormEvent, type ReactNode } from 'react';
import type * as z from 'zod';
import type { FieldInfo } from '../fields';
import type { SortKey, Where } from '../plan';
import { pathTo, resolveWhere } from '../routes';
import type { BlockView, DetailView, FormView, ListView } from '../spec';
import { useChangeRecord, useRecord, useRecords, useRunAction } from './data';
import { useApp } from './provider';
import {
  buttonClass,
  fieldsOf,
  inputClass,
  labelClass,
  Link,
  primaryButtonClass,
  RecordPicker,
  routeFor,
  StateControl,
  Value,
} from './ui';

type Row = { id: string } & Record<string, unknown>;

export interface PageProps {
  params: Readonly<Record<string, string>>;
  state: Readonly<Record<string, unknown>>;
  setState(name: string, value: unknown): void;
}

function Notice({ children, role }: { children: ReactNode; role?: 'alert' }) {
  return (
    <p role={role} className="tl:py-6 tl:text-sm tl:text-muted-foreground">
      {children}
    </p>
  );
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/** A page of one entity's records, sortable by column, with paging. */
function RecordTable({
  entity,
  columns,
  where,
  sort: initialSort,
  pageSize = 25,
  search,
  label,
}: {
  entity: string;
  columns: readonly string[];
  where?: Where<Row>;
  sort?: readonly string[];
  pageSize?: number;
  search?: string;
  label: string;
}) {
  const { app, locale } = useApp();
  const [sort, setSort] = useState<readonly string[]>(initialSort ?? []);
  const [pageIndex, setPageIndex] = useState(0);
  const [lastQuery, setLastQuery] = useState({ where, search });
  // A new filter or search starts again at the first page.
  if (lastQuery.where !== where || lastQuery.search !== search) {
    setLastQuery({ where, search });
    setPageIndex(0);
  }
  const { data, error, isPending, isPlaceholderData } = useRecords(entity, {
    where,
    search: search || undefined,
    sort: sort as SortKey<Row>[],
    offset: pageIndex * pageSize,
    limit: pageSize,
  });
  const fields = fieldsOf(app, entity, columns);
  const detail = routeFor(app, 'detail', entity);
  const number = new Intl.NumberFormat(locale);
  if (error) return <Notice role="alert">{errorText(error)}</Notice>;
  const total = data?.total ?? 0;
  const first = total === 0 ? 0 : pageIndex * pageSize + 1;
  const last = Math.min(total, (pageIndex + 1) * pageSize);
  const toggle = (field: string) => {
    setSort(sort[0] === field ? [`-${field}`] : sort[0] === `-${field}` ? [] : [field]);
    setPageIndex(0);
  };
  return (
    <div className="tl:flex tl:flex-col tl:gap-2" aria-busy={isPending || isPlaceholderData}>
      <div className="tl:overflow-x-auto tl:rounded-md tl:border tl:border-border">
        <table className="tl:w-full tl:text-sm">
          <caption className="tl:sr-only">{label}</caption>
          <thead className="tl:bg-muted/50 tl:text-left">
            <tr>
              {fields.map((field) => {
                const direction =
                  sort[0] === field.name
                    ? 'ascending'
                    : sort[0] === `-${field.name}`
                      ? 'descending'
                      : undefined;
                return (
                  <th
                    key={field.name}
                    scope="col"
                    aria-sort={direction}
                    className="tl:px-3 tl:py-2 tl:font-medium"
                  >
                    <button
                      type="button"
                      className="tl:inline-flex tl:gap-1 tl:hover:underline"
                      onClick={() => toggle(field.name)}
                    >
                      {field.label}
                      <span aria-hidden="true">
                        {direction === 'ascending' ? '↑' : direction === 'descending' ? '↓' : ''}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((row) => (
              <tr key={row.id} className="tl:border-t tl:border-border">
                {fields.map((field, index) => (
                  <td key={field.name} className="tl:px-3 tl:py-2">
                    {index === 0 && detail ? (
                      <Link to={pathTo(detail.path, { id: row.id })}>
                        {row[field.name] === undefined ? row.id : String(row[field.name])}
                      </Link>
                    ) : (
                      <Value field={field} value={row[field.name]} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {data && total === 0 && <Notice>No {label.toLowerCase()} match.</Notice>}
        {isPending && <Notice>Loading…</Notice>}
      </div>
      {total > pageSize && (
        <nav aria-label={`${label} pages`} className="tl:flex tl:items-center tl:gap-2 tl:text-sm">
          <span aria-live="polite">
            {number.format(first)}–{number.format(last)} of {number.format(total)}
          </span>
          <button
            type="button"
            className={buttonClass}
            disabled={pageIndex === 0}
            onClick={() => setPageIndex(pageIndex - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={last >= total}
            onClick={() => setPageIndex(pageIndex + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}

/** The shared state a view's filters read, so the page can show their controls. */
function boundState(where: Readonly<Record<string, unknown>> | undefined): string[] {
  return Object.values(where ?? {}).flatMap((value) =>
    value && typeof value === 'object' && '$state' in value ? [String(value.$state)] : [],
  );
}

export function ListPage({
  view,
  params,
  state,
  setState,
  title,
}: PageProps & { view: ListView<never, never, string>; title: string }) {
  const { app, context } = useApp();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const entity = app.catalog.entities[view.list]!;
  const where = resolveWhere<Row>(view.where, { state, context, params });
  const stableWhere = useStableWhere(where);
  const create = routeFor(app, 'new', view.list);
  const canCreate =
    create && entity.source.create && (entity.source.allows?.('create', context) ?? true);
  return (
    <section className="tl:flex tl:flex-col tl:gap-4">
      <header className="tl:flex tl:flex-wrap tl:items-end tl:gap-3">
        <h1 className="tl:mr-auto tl:text-xl tl:font-semibold">{title}</h1>
        {boundState(view.where).map((name) => (
          <StateControl
            key={name}
            name={name}
            value={state[name]}
            onChange={(value) => setState(name, value)}
          />
        ))}
        {view.search && (
          <div className="tl:flex tl:flex-col tl:gap-1">
            <label htmlFor={searchId} className={labelClass}>
              Search
            </label>
            <input
              id={searchId}
              type="search"
              className={inputClass}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        )}
        {canCreate && (
          <Link to={create.path} className={primaryButtonClass}>
            New {entity.name.toLowerCase()}
          </Link>
        )}
      </header>
      <RecordTable
        entity={view.list}
        columns={view.columns}
        where={stableWhere}
        sort={view.sort}
        pageSize={view.pageSize}
        search={deferredSearch}
        label={entity.plural}
      />
    </section>
  );
}

/** Keeps the same object while the filter's values are the same, so paging isn't reset. */
function useStableWhere(where: Where<Row> | undefined) {
  const [kept, setKept] = useState(where);
  if (JSON.stringify(kept) !== JSON.stringify(where)) {
    setKept(where);
    return where;
  }
  return kept;
}

export function DetailPage({ view, params }: PageProps & { view: DetailView<never, never> }) {
  const { app, context } = useApp();
  const id = params.id;
  const entity = app.catalog.entities[view.detail]!;
  const { data: record, error, isPending } = useRecord(view.detail, id);
  if (error) return <Notice role="alert">{errorText(error)}</Notice>;
  if (isPending) return <Notice>Loading…</Notice>;
  if (!record) return <Notice>This {entity.name.toLowerCase()} doesn't exist.</Notice>;
  const edit = routeFor(app, 'edit', view.detail);
  const canEdit =
    edit && entity.source.update && (entity.source.allows?.('update', context) ?? true);
  return (
    <article className="tl:flex tl:flex-col tl:gap-6">
      <header className="tl:flex tl:items-center tl:gap-3">
        <h1 className="tl:mr-auto tl:text-xl tl:font-semibold">
          {String(record[entity.title] ?? record.id)}
        </h1>
        {view.actions?.map((name) => (
          <ActionButton key={name} name={name} record={record} />
        ))}
        {canEdit && (
          <Link to={pathTo(edit.path, { id: record.id })} className={buttonClass}>
            Edit
          </Link>
        )}
      </header>
      <dl className="tl:grid tl:grid-cols-[max-content_1fr] tl:gap-x-6 tl:gap-y-2 tl:text-sm">
        {fieldsOf(app, view.detail, view.fields).map((field) => (
          <div key={field.name} className="tl:contents">
            <dt className="tl:text-muted-foreground">{field.label}</dt>
            <dd>
              <Value field={field} value={record[field.name]} />
            </dd>
          </div>
        ))}
      </dl>
      {view.related?.map((related) => {
        const plural = app.catalog.entities[related.entity]!.plural;
        return (
          <section key={`${related.entity}.${related.by}`} className="tl:flex tl:flex-col tl:gap-2">
            <h2 className="tl:text-base tl:font-semibold">{plural}</h2>
            <RelatedTable
              entity={related.entity}
              by={related.by}
              id={record.id}
              columns={related.columns}
              sort={related.sort}
              label={plural}
            />
          </section>
        );
      })}
    </article>
  );
}

function ActionButton({ name, record }: { name: string; record: Row }) {
  const { app, context } = useApp();
  const action = app.catalog.actions![name]!;
  const run = useRunAction(name);
  if (action.allows && !action.allows(record, context)) return null;
  return (
    <span className="tl:flex tl:items-center tl:gap-2">
      {run.error && (
        <span role="alert" className="tl:text-sm tl:text-destructive">
          {errorText(run.error)}
        </span>
      )}
      <button
        type="button"
        className={buttonClass}
        disabled={run.isPending}
        onClick={() => run.mutate(record)}
      >
        {action.label}
      </button>
    </span>
  );
}

function RelatedTable(props: {
  entity: string;
  by: string;
  id: string;
  columns: readonly string[];
  sort?: readonly string[];
  label: string;
}) {
  const where = useStableWhere({ [props.by]: props.id });
  return <RecordTable {...props} where={where} pageSize={10} />;
}

function toInput(field: FieldInfo, value: unknown): string {
  if (value === undefined || value === null) return '';
  if (field.kind === 'datetime') return String(value).slice(0, 16);
  return String(value);
}

function fromInput(field: FieldInfo, raw: string): unknown {
  if (raw === '') return field.nullable ? null : undefined;
  if (field.kind === 'number' || field.kind === 'currency') return Number(raw);
  if (field.kind === 'boolean') return raw === 'true';
  if (field.kind === 'datetime') return new Date(`${raw}:00Z`).toISOString();
  return raw;
}

const INPUT_TYPE: Partial<Record<FieldInfo['kind'], string>> = {
  email: 'email',
  number: 'number',
  currency: 'number',
  date: 'date',
  datetime: 'datetime-local',
};

/** Creates a record, or edits the one the route's `id` names. */
export function FormPage({ view, params }: PageProps & { view: FormView<never, never> }) {
  const { app, router } = useApp();
  const id = params.id;
  const { data: record, isPending } = useRecord(view.form, id);
  if (id !== undefined && isPending) return <Notice>Loading…</Notice>;
  if (id !== undefined && !record) return <Notice>This record doesn't exist.</Notice>;
  return (
    <RecordForm
      key={id ?? 'new'}
      entity={view.form}
      names={view.fields}
      record={record ?? undefined}
      onDone={(saved) => {
        const detail = routeFor(app, 'detail', view.form);
        router.navigate({ path: detail ? pathTo(detail.path, { id: saved.id }) : '/' });
      }}
    />
  );
}

function RecordForm({
  entity,
  names,
  record,
  onDone,
}: {
  entity: string;
  names: readonly string[];
  record: Row | undefined;
  onDone: (saved: Row) => void;
}) {
  const { app } = useApp();
  const formId = useId();
  const definition = app.catalog.entities[entity]!;
  const fields = fieldsOf(app, entity, names);
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((field) => [field.name, toInput(field, record?.[field.name])])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const change = useChangeRecord(entity);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const input = Object.fromEntries(
      fields.map((field) => [field.name, fromInput(field, values[field.name] ?? '')]),
    );
    const mask = Object.fromEntries(names.map((name) => [name, true as const]));
    const schema = definition.fields.pick(mask) as z.ZodType;
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => {
            const name = String(issue.path[0]);
            const field = fields.find((candidate) => candidate.name === name);
            const missing = input[name] === undefined && field;
            return [name, missing ? `${field.label} is required.` : issue.message];
          }),
        ),
      );
      return;
    }
    setErrors({});
    const data = parsed.data as Record<string, unknown>;
    change.mutate(
      record ? { type: 'update', id: record.id, patch: data } : { type: 'create', input: data },
      { onSuccess: (saved) => onDone(saved ?? record!) },
    );
  };
  const title = record
    ? `Edit ${String(record[definition.title] ?? record.id)}`
    : `New ${definition.name.toLowerCase()}`;
  return (
    <form onSubmit={submit} noValidate className="tl:flex tl:max-w-xl tl:flex-col tl:gap-4">
      <h1 className="tl:text-xl tl:font-semibold">{title}</h1>
      {fields.map((field) => {
        const id = `${formId}-${field.name}`;
        const error = errors[field.name];
        const errorId = error ? `${id}-error` : undefined;
        const set = (value: string) => setValues({ ...values, [field.name]: value });
        let control: ReactNode;
        if (field.kind === 'ref') {
          control = (
            <RecordPicker
              entity={field.ref!}
              value={values[field.name] || undefined}
              onChange={(next) => set(next ?? '')}
              label={field.label}
              emptyLabel="Choose…"
              invalid={!!error}
              describedBy={errorId}
            />
          );
        } else if (field.kind === 'choice' || field.kind === 'boolean') {
          const options = field.kind === 'boolean' ? ['true', 'false'] : field.options!;
          control = (
            <select
              id={id}
              className={inputClass}
              aria-invalid={!!error || undefined}
              aria-describedby={errorId}
              value={values[field.name]}
              onChange={(event) => set(event.target.value)}
            >
              <option value="">Choose…</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {field.kind === 'boolean' ? (option === 'true' ? 'Yes' : 'No') : option}
                </option>
              ))}
            </select>
          );
        } else {
          control = (
            <input
              id={id}
              type={INPUT_TYPE[field.kind] ?? 'text'}
              className={inputClass}
              aria-invalid={!!error || undefined}
              aria-describedby={errorId}
              value={values[field.name]}
              onChange={(event) => set(event.target.value)}
            />
          );
        }
        return (
          <div key={field.name} className="tl:flex tl:flex-col tl:gap-1">
            {field.kind === 'ref' ? (
              <span className={labelClass}>{field.label}</span>
            ) : (
              <label htmlFor={id} className={labelClass}>
                {field.label}
              </label>
            )}
            {control}
            {error && (
              <p id={errorId} className="tl:text-sm tl:text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}
      {change.error && (
        <p role="alert" className="tl:text-sm tl:text-destructive">
          {errorText(change.error)}
        </p>
      )}
      <div>
        <button type="submit" className={primaryButtonClass} disabled={change.isPending}>
          {change.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

/**
 * A saved dashboard. Its context is the host's plus the app's shared state, so a tile can follow
 * a filter picked on another page: `bind('owner')`.
 */
export function DashboardPage({
  name,
  editable,
  title,
  state,
}: {
  name: string;
  editable?: boolean;
  title: string;
  state: Readonly<Record<string, unknown>>;
}) {
  const { dashboards, context } = useApp();
  const client = useQueryClient();
  const queryKey = ['tileloom-app', '$dashboard', name];
  const { data, error } = useQuery({
    queryKey,
    queryFn: () => dashboards!.load(name, context),
    enabled: !!dashboards,
  });
  if (!dashboards) {
    return <Notice role="alert">This page is a dashboard; pass dashboards to AppProvider.</Notice>;
  }
  if (error) return <Notice role="alert">{errorText(error)}</Notice>;
  if (!data) return <Notice>Loading…</Notice>;
  const save = dashboards.save;
  return (
    <section className="tl:flex tl:flex-col tl:gap-4">
      <h1 className="tl:text-xl tl:font-semibold">{title}</h1>
      <Dashboard
        dashboard={data}
        widgetTypes={dashboards.widgetTypes}
        dataSources={dashboards.dataSources}
        actions={dashboards.actions}
        context={{ ...context, ...state }}
        canEdit={!!editable && !!save}
        onSave={
          save
            ? async (next: DashboardJson) => {
                await save(name, next, context);
                client.setQueryData(queryKey, next);
              }
            : undefined
        }
      />
    </section>
  );
}

export function BlockPage({ view, ...props }: PageProps & { view: BlockView }) {
  const { blocks } = useApp();
  const Block = blocks[view.block];
  if (!Block) return <Notice role="alert">No block named "{view.block}".</Notice>;
  return <Block {...(view.props as object)} {...props} />;
}
