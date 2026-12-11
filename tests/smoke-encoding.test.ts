// The examples' smoke test writes a new title into a TanStack Start save in seroval's form
// (scripts/examples/smoke.mjs, `serovalNode`). seroval itself is the judge here: what the test
// writes must be what a page would send, and must read back as the value that was put in.
import fc from 'fast-check';
import { fromJSON, toJSON } from 'seroval';
import { describe, expect, it } from 'vitest';

type SerovalJson = ReturnType<typeof toJSON>;

// A variable, so TypeScript doesn't look for types the script doesn't have.
const script = '../scripts/examples/smoke.mjs';
const { serovalNode } = (await import(script)) as { serovalNode: (text: string) => string };

/** Reads a node back the way TanStack Start's server does. */
const read = (node: string): unknown =>
  fromJSON({ ...toJSON(null), t: JSON.parse(node) as SerovalJson['t'] });

/** A node as JSON text with every id set to 0: the smoke test numbers its nodes from a million. */
const withoutIds = (node: unknown): string =>
  JSON.stringify(node, (key, value: unknown) =>
    key === 'i' && typeof value === 'number' ? 0 : value,
  );

// Any text in strings and keys: `<`, quotes, control characters, lone surrogates, U+2028.
const json = fc.jsonValue({ stringUnit: 'binary', depthSize: 'medium' });

describe('serovalNode in scripts/examples/smoke.mjs', () => {
  it('writes the node seroval writes for the same value', () => {
    fc.assert(
      fc.property(json, (value) => {
        const text = JSON.stringify(value);
        expect(withoutIds(JSON.parse(serovalNode(text)))).toBe(
          withoutIds(toJSON(JSON.parse(text)).t),
        );
      }),
    );
  });

  it('is read back by seroval as the value that went in', () => {
    fc.assert(
      fc.property(json, (value) => {
        const text = JSON.stringify(value);
        expect(read(serovalNode(text))).toStrictEqual(JSON.parse(text));
      }),
    );
  });

  it('keeps the values JSON has a second spelling for', () => {
    expect(read(serovalNode('-0'))).toBe(-0);
    expect(read(serovalNode('1e400'))).toBe(Infinity);
    expect(read(serovalNode('[-1e400]'))).toStrictEqual([-Infinity]);
    expect(read(serovalNode('"<\\/script>\\u2028\\u2029"'))).toBe(
      '</script>' + String.fromCharCode(0x2028, 0x2029),
    );
    expect(read(serovalNode('{"__proto__":{"a":[null,true,false]}}'))).toStrictEqual(
      JSON.parse('{"__proto__":{"a":[null,true,false]}}'),
    );
  });

  it("returns text that isn't JSON as it is", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        let valid = true;
        try {
          JSON.parse(text);
        } catch {
          valid = false;
        }
        fc.pre(!valid);
        expect(serovalNode(text)).toBe(text);
      }),
    );
    expect(serovalNode('"Not closed')).toBe('"Not closed');
  });
});
