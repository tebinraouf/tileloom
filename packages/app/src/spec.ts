import type * as z from 'zod';
import type { ActionDefinition, AnyFields, EntityDefinition } from './entity';
import type { Condition, SortKey } from './plan';

// ---------------------------------------------------------------------------------------------
// The catalog: the app's code, registered once under names (decision 176).
// ---------------------------------------------------------------------------------------------

/** A block's props, as a zod schema. Its React component is registered with the provider. */
export interface BlockDefinition<Props extends z.ZodType = z.ZodType> {
  description: string;
  props: Props;
}

// `any`: actions on different entities share one record.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAction = ActionDefinition<any>;

export interface Catalog<
  Entities extends Record<string, EntityDefinition<AnyFields>>,
  Blocks extends Record<string, BlockDefinition> = Record<never, BlockDefinition>,
  Actions extends Record<string, AnyAction> = Record<never, AnyAction>,
> {
  entities: Entities;
  /** Components the spec can place on a page by name (decision 178). */
  blocks?: Blocks;
  /** What people can do to a record, by name (decision 174). */
  actions?: Actions;
}

export type AnyCatalog = Catalog<
  Record<string, EntityDefinition<AnyFields>>,
  Record<string, BlockDefinition>,
  Record<string, AnyAction>
>;

export function defineCatalog<
  const Entities extends Record<string, EntityDefinition<AnyFields>>,
  const Blocks extends Record<string, BlockDefinition> = Record<never, BlockDefinition>,
  const Actions extends Record<string, AnyAction> = Record<never, AnyAction>,
>(catalog: Catalog<Entities, Blocks, Actions>): Catalog<Entities, Blocks, Actions> {
  return catalog;
}

type EntityName<C extends AnyCatalog> = Extract<keyof C['entities'], string>;
type BlockName<C extends AnyCatalog> = Extract<keyof NonNullable<C['blocks']>, string>;
type Actions<C extends AnyCatalog> = NonNullable<C['actions']>;
/** The actions registered for entity `E`. */
type ActionOf<C extends AnyCatalog, E extends EntityName<C>> = {
  [A in Extract<keyof Actions<C>, string>]: Actions<C>[A]['entity'] extends C['entities'][E]
    ? A
    : never;
}[Extract<keyof Actions<C>, string>];
type RowOf<C extends AnyCatalog, E extends EntityName<C>> = z.output<C['entities'][E]['fields']>;
type FieldOf<C extends AnyCatalog, E extends EntityName<C>> = Extract<keyof RowOf<C, E>, string>;

// ---------------------------------------------------------------------------------------------
// The spec: plain data that names what's in the catalog (decision 170).
// ---------------------------------------------------------------------------------------------

/** A value read from the spec's shared state, from the host's context, or from the URL path. */
export type Binding<StateName extends string> =
  { $state: StateName } | { $ctx: string } | { $param: string };

/** Shared state, each value with a scope (decision 173). */
export type StateDeclaration<C extends AnyCatalog> = {
  label: string;
  /** `app`: kept while moving between pages. `page`: back to its default on each visit. */
  scope: 'app' | 'page';
  /** Kept in the URL, so a link opens the same view. Never use it for anything private. */
  url?: boolean;
} & (
  | { type: 'text'; default?: string }
  | { type: 'number'; default?: number }
  | {
      type: 'select';
      options: readonly { value: string; label: string }[];
      default?: string;
    }
  | { type: 'dateRange'; default?: { from: string; to: string } }
  | {
      [E in EntityName<C>]: { type: 'record'; entity: E; default?: string | { $ctx: string } };
    }[EntityName<C>]
);

type WhereSpec<Row, S extends string> = { [K in keyof Row]?: Condition<Row[K]> | Binding<S> };

/** A table of one entity's records. Rows open the entity's detail page. */
export type ListView<C extends AnyCatalog, E extends EntityName<C>, S extends string> = {
  list: E;
  columns: readonly FieldOf<C, E>[];
  where?: WhereSpec<RowOf<C, E>, S>;
  sort?: readonly SortKey<RowOf<C, E>>[];
  /** Show a search box over the entity's `search` fields. */
  search?: boolean;
  pageSize?: number;
};

/** One record's fields, with lists of the records that point at it. */
export type DetailView<C extends AnyCatalog, E extends EntityName<C>> = {
  detail: E;
  fields: readonly FieldOf<C, E>[];
  related?: readonly RelatedList<C>[];
  /** Buttons for the catalog's actions on this entity. */
  actions?: readonly ActionOf<C, E>[];
};

type RelatedList<C extends AnyCatalog> = {
  [R in EntityName<C>]: {
    entity: R;
    /** The field on the related entity that holds this record's id. */
    by: FieldOf<C, R>;
    columns: readonly FieldOf<C, R>[];
    sort?: readonly SortKey<RowOf<C, R>>[];
  };
}[EntityName<C>];

/** A form that creates or edits one record. */
export type FormView<C extends AnyCatalog, E extends EntityName<C>> = {
  form: E;
  fields: readonly FieldOf<C, E>[];
};

/** A dashboard the app's users can edit and save (decision 172). */
export type DashboardView = {
  dashboard: string;
  editable?: boolean;
  /**
   * Keep the dashboard's filter values in the URL, so a link reopens it filtered (decision 114).
   * A variable named like a shared state value stays out of the URL.
   */
  filtersInUrl?: boolean;
};

/** A registered component with its props, checked against the catalog's schema. */
export type BlockView<C extends AnyCatalog = AnyCatalog> = {
  [B in BlockName<C>]: { block: B; props: z.input<NonNullable<C['blocks']>[B]['props']> };
}[BlockName<C>];

export type View<C extends AnyCatalog, S extends string> =
  | { [E in EntityName<C>]: ListView<C, E, S> | DetailView<C, E> | FormView<C, E> }[EntityName<C>]
  | DashboardView
  | BlockView<C>;

export type PageSpec<C extends AnyCatalog, S extends string> = {
  /** The path under the app's base, with `:name` for a parameter: `/deals/:id`. */
  path: string;
  title: string;
  view: View<C, S>;
};

/** The list, detail and form pages of an entity in one entry, each replaceable. */
export type ResourceSpec<C extends AnyCatalog, S extends string> = {
  [E in EntityName<C>]: {
    entity: E;
    /** Defaults to the plural name in lowercase: `/deals`. */
    path?: string;
    list: Omit<ListView<C, E, S>, 'list'>;
    detail: Omit<DetailView<C, E>, 'detail'>;
    /** Without it, records can't be created or edited here. */
    form?: Omit<FormView<C, E>, 'form'>;
  };
}[EntityName<C>];

export type AppSpec<C extends AnyCatalog, S extends string = string, P extends string = string> = {
  title: string;
  state?: Record<S, StateDeclaration<C>>;
  resources?: Record<string, ResourceSpec<C, S>>;
  pages?: Record<string, PageSpec<C, S>>;
  /** The pages and resources in the navigation, in order. */
  nav: readonly P[];
};
