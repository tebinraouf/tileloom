/** A read-only lookup of definitions by id. Registries are built once from an array. */
export interface Registry<T> {
  get(id: string): T | undefined;
  has(id: string): boolean;
  list(): readonly T[];
  readonly size: number;
}

export class DuplicateIdError extends Error {
  constructor(
    readonly kind: string,
    readonly id: string,
  ) {
    super(`Duplicate ${kind} id "${id}". Each ${kind} must have a unique id.`);
    this.name = 'DuplicateIdError';
  }
}

/**
 * Builds a registry, keeping the input order for `list()`. Throws on an empty or duplicate id,
 * since a dashboard would otherwise silently use whichever definition came last.
 */
export function createRegistry<T>(
  items: readonly T[],
  idOf: (item: T) => string,
  kind: string,
): Registry<T> {
  const byId = new Map<string, T>();
  for (const item of items) {
    const id = idOf(item);
    if (typeof id !== 'string' || id.trim() === '') {
      throw new TypeError(`Every ${kind} needs a non-empty string id.`);
    }
    if (byId.has(id)) throw new DuplicateIdError(kind, id);
    byId.set(id, item);
  }
  const list = Object.freeze([...byId.values()]);
  return {
    get: (id) => byId.get(id),
    has: (id) => byId.has(id),
    list: () => list,
    size: list.length,
  };
}
