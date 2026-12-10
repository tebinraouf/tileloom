import fc from 'fast-check';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import * as z from 'zod';
import * as zm from 'zod/mini';
import {
  ActionError,
  createActionRegistry,
  defineAction,
  runAction,
  type ActionContext,
  type ActionOutcome,
  type AnyAction,
} from './actions';
import { DuplicateIdError } from './registry';

const orderSchema = z.object({
  product: z.string().min(1),
  quantity: z.number().int().min(1).default(1),
});

function orderAction(
  run: (input: z.output<typeof orderSchema>, context: ActionContext) => unknown,
) {
  return defineAction({
    id: 'create-order',
    name: 'Create order',
    inputSchema: orderSchema,
    invalidates: ['orders', 'revenue'],
    confirm: 'Place this order?',
    run: vi.fn(async (input, context) => run(input, context)),
  });
}

const ping = defineAction({
  id: 'ping',
  name: 'Ping',
  run: vi.fn(async (input) => input),
});

describe('createActionRegistry', () => {
  it('looks actions up by id and lists them in registration order', () => {
    const createOrder = orderAction(() => 'ok');
    const registry = createActionRegistry([createOrder, ping]);
    expect(registry.size).toBe(2);
    expect(registry.get('create-order')).toBe(createOrder);
    expect(registry.has('ping')).toBe(true);
    expect(registry.list().map((action) => action.id)).toEqual(['create-order', 'ping']);
    expect(registry.get('create-order')?.confirm).toBe('Place this order?');
  });

  it('treats an unregistered id as a miss, including names found on every object', () => {
    const registry = createActionRegistry([ping]);
    for (const id of ['nope', '__proto__', 'constructor', 'toString']) {
      expect(registry.get(id)).toBeUndefined();
      expect(registry.has(id)).toBe(false);
    }
  });

  it('rejects an empty or non-string id', () => {
    const message = 'Every action needs a non-empty string id.';
    expect(() => createActionRegistry([{ ...ping, id: ' ' }])).toThrow(new TypeError(message));
    expect(() => createActionRegistry([{ ...ping, id: 7 } as unknown as AnyAction])).toThrow(
      new TypeError(message),
    );
  });

  it('rejects a duplicate id', () => {
    const createOrder = orderAction(() => 'ok');
    const build = () => createActionRegistry([createOrder, createOrder]);
    expect(build).toThrow(DuplicateIdError);
    expect(build).toThrow('Duplicate action id "create-order". Each action must have a unique id.');
  });

  it('rejects an action without a run function', () => {
    const broken = { id: 'create-order', name: 'Create order' } as unknown as AnyAction;
    expect(() => createActionRegistry([broken])).toThrow(
      new TypeError('Action "create-order" needs a run function.'),
    );
  });

  it.each([['orders'], [['orders', '']], [['orders', ' ']], [[1]], [null], [{ 0: 'orders' }]])(
    'rejects invalidates %j',
    (invalidates) => {
      const broken = { ...ping, id: 'create-order', invalidates } as unknown as AnyAction;
      expect(() => createActionRegistry([broken])).toThrow(
        new TypeError(
          'Action "create-order": invalidates must be an array of data source ids, for example ["orders"].',
        ),
      );
    },
  );

  it('accepts an empty invalidates list and ids no data source has', () => {
    const registry = createActionRegistry([
      { ...ping, invalidates: [] },
      { ...ping, id: 'other', invalidates: ['not-a-source'] },
    ]);
    expect(registry.size).toBe(2);
  });
});

describe('ActionError', () => {
  it('carries a message and per-field messages', () => {
    const error = new ActionError('Not placed.', { product: 'Out of stock' });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ActionError');
    expect(error.message).toBe('Not placed.');
    expect(error.fieldErrors).toEqual({ product: 'Out of stock' });
    expect(new ActionError('Not placed.').fieldErrors).toEqual({});
  });
});

describe('runAction', () => {
  it('runs with the parsed input and reports what to refetch', async () => {
    const action = orderAction((input) => ({ id: 'o1', ...input }));
    const outcome = await runAction({
      action,
      input: { product: 'Tea', extra: 'dropped' },
    });
    expect(outcome).toEqual({
      status: 'success',
      data: { id: 'o1', product: 'Tea', quantity: 1 },
      invalidates: ['orders', 'revenue'],
    });
    // The default applied and the unknown key was stripped before run saw the input.
    expect(action.run).toHaveBeenCalledWith({ product: 'Tea', quantity: 1 }, expect.anything());
  });

  it('passes the context and the signal through', async () => {
    const controller = new AbortController();
    const action = orderAction(() => null);
    await runAction({
      action,
      input: { product: 'Tea' },
      context: { storeId: 's1' },
      signal: controller.signal,
    });
    expect(action.run).toHaveBeenCalledWith(expect.anything(), {
      signal: controller.signal,
      context: { storeId: 's1' },
    });
  });

  it('defaults to an empty context, a signal that never aborts and no invalidations', async () => {
    const run = vi.fn(async (_input: unknown, context: ActionContext) => context);
    const outcome = await runAction({ action: defineAction({ id: 'a', name: 'A', run }) });
    expect(outcome).toMatchObject({ status: 'success', invalidates: [] });
    const context = run.mock.calls[0]![1];
    expect(context.context).toEqual({});
    expect(context.signal.aborted).toBe(false);
  });

  it.each([[undefined], [null], [42], [{}]])(
    'resolves to an error when called with %j for options',
    async (options) => {
      const outcome = await runAction(options as never);
      expect(outcome).toEqual({
        status: 'error',
        error: new TypeError(
          'runAction needs an options object with an action, for example runAction({ action, input }).',
        ),
      });
      expect((outcome as { error: unknown }).error).toBeInstanceOf(TypeError);
    },
  );

  it('gives each success its own copy of invalidates', async () => {
    const action = orderAction(() => 'ok');
    const first = await runAction({ action, input: { product: 'Tea' } });
    if (first.status !== 'success') throw new Error(`Expected success, got ${first.status}`);
    expect(first.invalidates).toEqual(action.invalidates);
    expect(first.invalidates).not.toBe(action.invalidates);
    (first.invalidates as string[]).push('stock');
    (first.invalidates as string[]).sort();
    expect(action.invalidates).toEqual(['orders', 'revenue']);
    expect(await runAction({ action, input: { product: 'Tea' } })).toMatchObject({
      invalidates: ['orders', 'revenue'],
    });

    const [a, b] = await Promise.all([runAction({ action: ping }), runAction({ action: ping })]);
    expect(a).toMatchObject({ status: 'success', invalidates: [] });
    expect((a as { invalidates: unknown }).invalidates).not.toBe(
      (b as { invalidates: unknown }).invalidates,
    );
  });

  it.each([['orders'], [{ 0: 'orders', length: 1 }], [7], [null]])(
    'reports no invalidations when an unregistered action has invalidates %j',
    async (invalidates) => {
      const run = vi.fn(async () => 'written');
      const action = { id: 'a', name: 'A', invalidates, run } as unknown as AnyAction;
      expect(await runAction({ action })).toEqual({
        status: 'success',
        data: 'written',
        invalidates: [],
      });
      expect(run).toHaveBeenCalledTimes(1);
    },
  );

  it('works with a Zod Mini schema', async () => {
    const action = defineAction({
      id: 'rename',
      name: 'Rename',
      inputSchema: zm.object({ name: zm.string() }),
      run: async (input) => input.name.toUpperCase(),
    });
    expect(await runAction({ action, input: { name: 'tea' } })).toMatchObject({ data: 'TEA' });
    expect(await runAction({ action, input: {} })).toMatchObject({ status: 'invalid' });
  });

  it('gives an action without a schema {} whatever was passed', async () => {
    const run = vi.fn(async (input: unknown) => input);
    const action = defineAction({ id: 'ping', name: 'Ping', run });
    const passed = { admin: true };
    const outcome = await runAction({ action, input: passed });
    expect(outcome).toMatchObject({ status: 'success', data: {} });
    expect(run.mock.calls[0]![0]).not.toBe(passed);
  });

  it('reports invalid input by field without calling run', async () => {
    const action = orderAction(() => 'ok');
    const outcome = await runAction({ action, input: { product: '', quantity: 0.5 } });
    expect(outcome).toEqual({
      status: 'invalid',
      formErrors: [],
      fieldErrors: { product: [expect.any(String)], quantity: [expect.any(String)] },
    });
    expect(action.run).not.toHaveBeenCalled();
  });

  it('keeps every message for a field, in issue order', async () => {
    const action = defineAction({
      id: 'tag',
      name: 'Tag',
      inputSchema: z.object({
        code: z
          .string()
          .min(3, 'Too short.')
          .regex(/^[a-z]+$/, 'Letters only.'),
      }),
      run: async () => 'ok',
    });
    expect(await runAction({ action, input: { code: '7' } })).toMatchObject({
      fieldErrors: { code: ['Too short.', 'Letters only.'] },
    });
  });

  it('validates {} when no input is passed', async () => {
    const outcome = await runAction({ action: orderAction(() => 'ok') });
    expect(outcome).toMatchObject({
      status: 'invalid',
      fieldErrors: { product: [expect.any(String)] },
    });
  });

  it('puts issues without a path in formErrors', async () => {
    const action = defineAction({
      id: 'range',
      name: 'Range',
      inputSchema: z
        .object({ from: z.number(), to: z.number() })
        .refine((range) => range.from <= range.to, 'From must not be after To.'),
      run: async () => 'ok',
    });
    expect(await runAction({ action, input: { from: 2, to: 1 } })).toEqual({
      status: 'invalid',
      formErrors: ['From must not be after To.'],
      fieldErrors: {},
    });
    expect(await runAction({ action, input: 'not an object' })).toMatchObject({
      status: 'invalid',
      formErrors: [expect.any(String)],
      fieldErrors: {},
    });
  });

  it('keys nested issues by dot path', async () => {
    const action = defineAction({
      id: 'ship',
      name: 'Ship',
      inputSchema: z.object({
        address: z.object({ city: z.string() }),
        lines: z.array(z.object({ sku: z.string() })),
      }),
      run: async () => 'ok',
    });
    const outcome = await runAction({ action, input: { address: {}, lines: [{}] } });
    expect(outcome).toMatchObject({ status: 'invalid' });
    expect(Object.keys((outcome as { fieldErrors: object }).fieldErrors)).toEqual([
      'address.city',
      'lines.0.sku',
    ]);
  });

  it('reports an ActionError as rejected, with string and array messages', async () => {
    const action = orderAction(() => {
      throw new ActionError('The order was not placed.', {
        product: 'Out of stock',
        quantity: ['Too many', 'Ask for a quote'],
      });
    });
    expect(await runAction({ action, input: { product: 'Tea' } })).toEqual({
      status: 'rejected',
      formErrors: ['The order was not placed.'],
      fieldErrors: { product: ['Out of stock'], quantity: ['Too many', 'Ask for a quote'] },
    });
  });

  it('drops anything in fieldErrors that is not a message', async () => {
    const junk = {
      product: ['Out of stock', '', 3, null, ['nested']],
      quantity: 5,
      note: null,
      when: { nested: 'no' },
      empty: '',
      none: [],
    };
    const action = orderAction(() => {
      throw new ActionError('', junk as never);
    });
    expect(await runAction({ action, input: { product: 'Tea' } })).toEqual({
      status: 'rejected',
      formErrors: [],
      fieldErrors: { product: ['Out of stock'] },
    });
  });

  it.each([['a string'], [42], [null], [undefined], [['Out of stock']]])(
    'ignores fieldErrors that is %j',
    async (fieldErrors) => {
      const action = orderAction(() => {
        throw new ActionError('No.', fieldErrors as never);
      });
      expect(await runAction({ action, input: { product: 'Tea' } })).toEqual({
        status: 'rejected',
        formErrors: ['No.'],
        fieldErrors: {},
      });
    },
  );

  it('matches an ActionError by name, so one from another copy of core counts', async () => {
    const action = orderAction(() => {
      throw Object.assign(new Error('Sold out.'), {
        name: 'ActionError',
        fieldErrors: { product: 'Out of stock' },
      });
    });
    expect(await runAction({ action, input: { product: 'Tea' } })).toEqual({
      status: 'rejected',
      formErrors: ['Sold out.'],
      fieldErrors: { product: ['Out of stock'] },
    });
  });

  it('reports any other throw as an error, with the thrown value', async () => {
    const crash = new Error('Orders API answered 500');
    for (const thrown of [crash, 'a string', undefined, { name: 'ActionError' }]) {
      const action = orderAction(() => {
        throw thrown;
      });
      expect(await runAction({ action, input: { product: 'Tea' } })).toEqual({
        status: 'error',
        error: thrown,
      });
    }
  });

  it('reports an error when the schema itself throws', async () => {
    const crash = new Error('lookup failed');
    const action = defineAction({
      id: 'checked',
      name: 'Checked',
      inputSchema: z.object({}).refine(async () => {
        throw crash;
      }),
      run: vi.fn(async () => 'ok'),
    });
    expect(await runAction({ action, input: {} })).toEqual({ status: 'error', error: crash });
    expect(action.run).not.toHaveBeenCalled();
  });

  it('still resolves when the thrown error cannot be read', async () => {
    const hostile = Object.defineProperty(new Error('x'), 'name', {
      get() {
        throw new Error('no name for you');
      },
    });
    const action = orderAction(() => {
      throw hostile;
    });
    expect(await runAction({ action, input: { product: 'Tea' } })).toEqual({
      status: 'error',
      error: hostile,
    });
  });

  it('does not call run when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const action = orderAction(() => 'ok');
    const outcome = await runAction({
      action,
      input: { product: 'Tea' },
      signal: controller.signal,
    });
    expect(outcome).toEqual({ status: 'aborted' });
    expect(action.run).not.toHaveBeenCalled();
  });

  it('reports aborted when run throws after the signal aborted', async () => {
    const controller = new AbortController();
    const action = orderAction((_input, { signal }) => {
      controller.abort();
      signal.throwIfAborted();
    });
    const outcome = await runAction({
      action,
      input: { product: 'Tea' },
      signal: controller.signal,
    });
    expect(outcome).toEqual({ status: 'aborted' });
  });

  it('reports success when run finishes although the signal aborted meanwhile', async () => {
    const controller = new AbortController();
    const action = orderAction(() => {
      controller.abort();
      return 'written';
    });
    const outcome = await runAction({
      action,
      input: { product: 'Tea' },
      signal: controller.signal,
    });
    expect(outcome).toEqual({
      status: 'success',
      data: 'written',
      invalidates: ['orders', 'revenue'],
    });
  });

  it('keeps two runs of one action apart', async () => {
    const action = orderAction((input) => input.product);
    const [first, second] = await Promise.all([
      runAction({ action, input: { product: 'Tea' } }),
      runAction({ action, input: { product: '' } }),
    ]);
    expect(first).toMatchObject({ status: 'success', data: 'Tea' });
    expect(second).toMatchObject({ status: 'invalid' });
  });

  it("infers run's input from inputSchema and the outcome's data from run", async () => {
    const action = defineAction({
      id: 'create-order',
      name: 'Create order',
      inputSchema: orderSchema,
      async run(input, context) {
        expectTypeOf(input).toEqualTypeOf<{ product: string; quantity: number }>();
        expectTypeOf(context).toEqualTypeOf<ActionContext>();
        return { orderId: 7 };
      },
    });
    const outcome = await runAction({ action, input: { product: 'Tea' } });
    expectTypeOf(outcome).toEqualTypeOf<ActionOutcome<{ orderId: number }>>();
    if (outcome.status === 'success') expectTypeOf(outcome.data.orderId).toBeNumber();

    defineAction({
      id: 'ping',
      name: 'Ping',
      async run(input) {
        expectTypeOf(input).toEqualTypeOf<Record<string, never>>();
      },
    });
  });

  it('narrows the outcome in an if/else chain, one status at a time', () => {
    // Type-checked by `pnpm typecheck`: with `invalid` and `rejected` in one member, the last
    // branch is not `never` and this doesn't compile.
    const describeOutcome = (outcome: ActionOutcome<number>): string => {
      if (outcome.status === 'success') return String(outcome.data);
      else if (outcome.status === 'invalid') return outcome.formErrors.join(' ');
      else if (outcome.status === 'rejected') return Object.keys(outcome.fieldErrors).join(' ');
      else if (outcome.status === 'error') return String(outcome.error);
      else if (outcome.status === 'aborted') return '';
      else return outcome satisfies never;
    };
    expect(describeOutcome({ status: 'success', data: 7, invalidates: [] })).toBe('7');
    expect(describeOutcome({ status: 'invalid', formErrors: ['No.'], fieldErrors: {} })).toBe(
      'No.',
    );
    expect(describeOutcome({ status: 'rejected', formErrors: [], fieldErrors: { a: ['b'] } })).toBe(
      'a',
    );
    expect(describeOutcome({ status: 'error', error: 'boom' })).toBe('boom');
    expect(describeOutcome({ status: 'aborted' })).toBe('');
  });
});

// Property-based tests, in the style of properties.test.ts: the input to an action comes from
// dashboard JSON and form values, and an ActionError's payload from a server response.
describe('running actions with untrusted input', () => {
  const plain = Object.getOwnPropertyNames(Object.prototype).sort();
  const expectUnpolluted = () => {
    expect(Object.getOwnPropertyNames(Object.prototype).sort()).toEqual(plain);
    expect(Object.keys({})).toEqual([]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  };
  // fc.anything() rarely produces these keys by itself, so they are added on purpose.
  const hostileKey = fc.constantFrom('__proto__', 'constructor', 'prototype', 'toString');
  const hostile = fc
    .tuple(fc.dictionary(fc.string(), fc.anything()), hostileKey, fc.anything())
    .map(([object, key, value]) =>
      Object.fromEntries([...Object.entries(object), [key, { polluted: value }]]),
    );
  const untrusted = fc.oneof(fc.anything(), hostile);
  const statuses = ['success', 'invalid', 'rejected', 'error', 'aborted'];

  it('always resolves, and calls run only with input the schema accepts', async () => {
    await fc.assert(
      fc.asyncProperty(untrusted, async (input) => {
        const seen: unknown[] = [];
        const action = defineAction({
          id: 'create-order',
          name: 'Create order',
          inputSchema: orderSchema,
          invalidates: ['orders'],
          run: async (parsed) => seen.push(parsed),
        });
        const outcome = await runAction({ action, input });
        expect(statuses).toContain(outcome.status);
        expect(seen.length).toBe(outcome.status === 'success' ? 1 : 0);
        for (const parsed of seen) {
          expect(z.strictObject(orderSchema.shape).safeParse(parsed).success).toBe(true);
        }
        if (outcome.status === 'success') expect(outcome.invalidates).toEqual(['orders']);
        expectUnpolluted();
      }),
    );
  });

  it('always resolves, whatever it is called with', async () => {
    await fc.assert(
      fc.asyncProperty(untrusted, async (options) => {
        const outcome = await runAction(options as never);
        expect(statuses).toContain(outcome.status);
        expectUnpolluted();
      }),
    );
  });

  it('never passes unvalidated input to an action without a schema', async () => {
    await fc.assert(
      fc.asyncProperty(untrusted, async (input) => {
        const outcome = await runAction({
          action: defineAction({ id: 'ping', name: 'Ping', run: async (given) => given }),
          input,
        });
        expect(outcome).toEqual({ status: 'success', data: {}, invalidates: [] });
        expectUnpolluted();
      }),
    );
  });

  it('reports validation errors under own keys with non-empty messages', async () => {
    const action = defineAction({
      id: 'loose',
      name: 'Loose',
      inputSchema: z.record(z.string(), z.object({ name: z.string().min(1) })),
      run: async () => 'ok',
    });
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(hostile, fc.dictionary(fc.string(), fc.anything())),
        async (input) => {
          const outcome = await runAction({ action, input });
          if (outcome.status === 'invalid') {
            expect(Object.getPrototypeOf(outcome.fieldErrors)).toBe(Object.prototype);
            for (const messages of Object.values(outcome.fieldErrors)) {
              expect(messages.length).toBeGreaterThan(0);
              for (const message of messages) expect(typeof message).toBe('string');
            }
          }
          expectUnpolluted();
        },
      ),
    );
  });

  it('normalises any ActionError payload to own keys with non-empty string arrays', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), untrusted, async (message, payload) => {
        const action = defineAction({
          id: 'refuse',
          name: 'Refuse',
          run: async () => {
            throw new ActionError(message, payload as never);
          },
        });
        const outcome = await runAction({ action });
        if (outcome.status !== 'rejected')
          throw new Error(`Expected rejected, got ${outcome.status}`);
        expect(outcome.formErrors).toEqual(message === '' ? [] : [message]);
        expect(Object.getPrototypeOf(outcome.fieldErrors)).toBe(Object.prototype);
        for (const key of Object.keys(outcome.fieldErrors)) {
          expect(Object.hasOwn(payload as object, key)).toBe(true);
          const messages = outcome.fieldErrors[key]!;
          expect(Array.isArray(messages)).toBe(true);
          expect(messages.length).toBeGreaterThan(0);
          for (const text of messages) {
            expect(typeof text).toBe('string');
            expect(text).not.toBe('');
          }
        }
        expectUnpolluted();
      }),
    );
  });

  it('reports the definition’s invalidates on success', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.option(fc.array(fc.string({ minLength: 1 }).filter((id) => id.trim() !== '')), {
          nil: undefined,
        }),
        async (invalidates) => {
          const action = defineAction({ id: 'a', name: 'A', invalidates, run: async () => 1 });
          expect(createActionRegistry([action]).get('a')).toBe(action);
          const outcome = await runAction({ action });
          expect(outcome).toEqual({ status: 'success', data: 1, invalidates: invalidates ?? [] });
        },
      ),
    );
  });
});
