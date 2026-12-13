import type * as z from 'zod';
import type { Page, PlanPart, QueryPlan } from './plan';

/** Values the host app supplies, such as the signed-in user. Never read from the URL. */
export type HostContext = Readonly<Record<string, unknown>>;

/**
 * Where an entity's records live (decision 175). `list` gets a plan and returns one page, so a
 * table of millions of rows only ever moves the rows it shows. Leave out what the app can't do:
 * without `update`, records have no Edit button.
 */
export interface EntitySource<Row> {
  /**
   * The parts of a plan `list` answers itself. tileloom does the rest with the rows it gets
   * back, so a source that leaves out `page` must return every row. Defaults to all four.
   */
  answers?: readonly PlanPart[];
  /** Whether the user in `context` may do this. Hides the button; the source still checks. */
  allows?(operation: 'create' | 'update' | 'remove', context: HostContext): boolean;
  list(plan: QueryPlan<Row>, context: HostContext): Promise<Page<Row>>;
  get(id: string, context: HostContext): Promise<Row | null>;
  create?(input: Partial<Row>, context: HostContext): Promise<Row>;
  update?(id: string, patch: Partial<Row>, context: HostContext): Promise<Row>;
  remove?(id: string, context: HostContext): Promise<void>;
}

// `any` lets entities with different field schemas share one record.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyFields = z.ZodObject<any>;

export interface EntityDefinition<Fields extends AnyFields = AnyFields> {
  /** What one record is called, for people: `'Deal'`. */
  name: string;
  /** What several are called: `'Deals'`. */
  plural: string;
  /**
   * The record's fields. A field that points at another entity says so in its metadata:
   * `z.string().meta({ ref: 'company' })`. Every record has a string `id`.
   */
  fields: Fields;
  /** The field shown as a record's title. */
  title: Extract<keyof z.output<Fields>, string>;
  /** The fields that text search looks in. */
  search?: readonly Extract<keyof z.output<Fields>, string>[];
  source: EntitySource<z.output<Fields>>;
}

/** Declares an entity. Only checks types; the app checks the rest when it's defined. */
export function defineEntity<Fields extends AnyFields>(
  definition: EntityDefinition<Fields>,
): EntityDefinition<Fields> {
  return definition;
}

/**
 * Something a person can do to one record, shown on its detail page (decision 174). tileloom
 * refetches the record's entity and every entity in `changes` once it has run.
 */
export interface ActionDefinition<Fields extends AnyFields = AnyFields> {
  /** The button's text: `'Mark as won'`. */
  label: string;
  /** For the catalog and the generated prompt (decision 176). */
  description: string;
  entity: EntityDefinition<Fields>;
  /** Other entities the action changes, such as the activity it logs. */
  changes?: readonly EntityDefinition<AnyFields>[];
  /** The change to show before the source answers. It's rolled back if `run` fails. */
  optimistic?(record: z.output<Fields>): Partial<z.output<Fields>>;
  /** Whether to offer the action for this record. `run` must still check. */
  allows?(record: z.output<Fields>, context: HostContext): boolean;
  run(record: z.output<Fields>, context: HostContext): Promise<unknown>;
}

/**
 * Declares an action on an entity. The entity comes first so the record's type is known while
 * the rest is checked: `optimistic: () => ({ stage: 'Won' })` keeps `'Won'` as a stage.
 */
export function defineAction<Fields extends AnyFields>(
  entity: EntityDefinition<Fields>,
  action: NoInfer<Omit<ActionDefinition<Fields>, 'entity'>>,
): ActionDefinition<Fields> {
  return { ...action, entity };
}
