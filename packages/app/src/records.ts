import type { AnyFields, EntityDefinition, HostContext } from './entity';
import { runPlan, type Page, type PlanPart, type QueryPlan } from './plan';

const ALL: readonly PlanPart[] = ['where', 'search', 'sort', 'page'];

/**
 * Lists an entity's records. The source answers the parts of the plan it declares; tileloom
 * runs the rest over the rows it returns. A part can only go to the source when every part
 * before it did: sorting at the source before filtering here would sort the wrong rows.
 */
export async function listRecords<Row extends object>(
  entity: EntityDefinition<AnyFields>,
  plan: QueryPlan<Row>,
  context: HostContext,
): Promise<Page<Row>> {
  const answers = new Set(entity.source.answers ?? ALL);
  const asked: QueryPlan<Row> = {};
  const rest: QueryPlan<Row> = {};
  let pushed = true;
  const take = (part: PlanPart, present: boolean, copy: (to: QueryPlan<Row>) => void) => {
    if (!present) return;
    pushed = pushed && answers.has(part);
    copy(pushed ? asked : rest);
  };
  take('where', plan.where !== undefined, (to) => (to.where = plan.where));
  take('search', !!plan.search, (to) => (to.search = plan.search));
  take('sort', !!plan.sort?.length, (to) => (to.sort = plan.sort));
  take('page', plan.offset !== undefined || plan.limit !== undefined, (to) => {
    if (plan.offset !== undefined) to.offset = plan.offset;
    if (plan.limit !== undefined) to.limit = plan.limit;
  });
  const page = (await entity.source.list(asked, context)) as Page<Row>;
  if (pushed) return page;
  // shortcut: runs on the main thread; move to a Web Worker when a source returns more than
  // about 100k rows here (decision 175).
  return runPlan(page.rows, rest, (entity.search ?? []) as (keyof Row)[]);
}
