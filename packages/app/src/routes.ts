import type { Route } from './app';
import type { HostContext } from './entity';
import type { Where } from './plan';

export interface Match {
  route: Route;
  params: Record<string, string>;
}

const segments = (path: string) => path.split('/').filter(Boolean);

/**
 * Finds the route for a path. A literal segment beats a parameter, so `/deals/new` wins over
 * `/deals/:id`.
 */
export function matchRoute(routes: readonly Route[], path: string): Match | null {
  const parts = segments(path).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  let best: (Match & { score: number }) | null = null;
  for (const route of routes) {
    const pattern = segments(route.path);
    if (pattern.length !== parts.length) continue;
    const params: Record<string, string> = {};
    let score = 0;
    const ok = pattern.every((segment, index) => {
      if (segment.startsWith(':')) {
        params[segment.slice(1)] = parts[index]!;
        return true;
      }
      score += 1;
      return segment === parts[index];
    });
    if (ok && (!best || score > best.score)) best = { route, params, score };
  }
  return best && { route: best.route, params: best.params };
}

/** Fills a route's path with values: `/deals/:id` and `{ id: 'd1' }` give `/deals/d1`. */
export function pathTo(path: string, params: Record<string, string> = {}): string {
  return path.replace(/:([^/]+)/g, (_, name: string) => encodeURIComponent(params[name] ?? ''));
}

export interface BindingValues {
  state: Readonly<Record<string, unknown>>;
  context: HostContext;
  params: Readonly<Record<string, string>>;
}

/** Reads a value that may be a binding (`$state`, `$ctx`, `$param`); other values pass through. */
export function resolve(value: unknown, values: BindingValues): unknown {
  if (value === null || typeof value !== 'object') return value;
  if ('$state' in value) return values.state[value.$state as string];
  if ('$ctx' in value) return values.context[value.$ctx as string];
  if ('$param' in value) return values.params[value.$param as string];
  return value;
}

/**
 * Turns a spec's `where`, which may hold bindings, into a plan's. A binding with no value
 * leaves its field unfiltered: an Owner filter left empty shows every owner.
 */
export function resolveWhere<Row>(
  where: Readonly<Record<string, unknown>> | undefined,
  values: BindingValues,
): Where<Row> | undefined {
  if (!where) return undefined;
  const result: Record<string, unknown> = {};
  for (const [field, raw] of Object.entries(where)) {
    let value = resolve(raw, values);
    // A date range from shared state filters as a range.
    if (value && typeof value === 'object' && 'from' in value && 'to' in value) {
      value = { gte: value.from, lte: value.to };
    }
    if (value !== undefined && value !== null && value !== '') result[field] = value;
  }
  return Object.keys(result).length > 0 ? (result as Where<Row>) : undefined;
}
