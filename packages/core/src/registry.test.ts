import { describe, expect, it } from 'vitest';
import { createRegistry, DuplicateIdError } from './registry';

const items = [{ id: 'b' }, { id: 'a' }, { id: 'c' }];

describe('createRegistry', () => {
  it('looks items up by id and keeps registration order', () => {
    const registry = createRegistry(items, (item) => item.id, 'thing');
    expect(registry.get('a')).toBe(items[1]);
    expect(registry.has('c')).toBe(true);
    expect(registry.has('z')).toBe(false);
    expect(registry.get('z')).toBeUndefined();
    expect(registry.list().map((item) => item.id)).toEqual(['b', 'a', 'c']);
    expect(registry.size).toBe(3);
  });

  it('returns a frozen list', () => {
    const registry = createRegistry(items, (item) => item.id, 'thing');
    expect(Object.isFrozen(registry.list())).toBe(true);
  });

  it('throws on a duplicate id, naming the kind and id', () => {
    const build = () =>
      createRegistry([{ id: 'a' }, { id: 'a' }], (item) => item.id, 'widget type');
    expect(build).toThrow(DuplicateIdError);
    expect(build).toThrow('Duplicate widget type id "a"');
  });

  it.each(['', '   '])('throws on an empty id (%j)', (id) => {
    expect(() => createRegistry([{ id }], (item) => item.id, 'thing')).toThrow(TypeError);
  });

  it('throws on a non-string id', () => {
    expect(() =>
      createRegistry([{ id: 1 }], (item) => item.id as unknown as string, 'thing'),
    ).toThrow('non-empty string id');
  });
});
