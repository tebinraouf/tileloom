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
