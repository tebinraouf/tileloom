import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import { bind, bindVariable } from './bindings';
import { defineDataSource } from './data-sources';
import {
  executeQuery,
  InvalidParamsError,
  InvalidResultError,
  MissingContextError,
  MissingVariableError,
} from './query';

const orders = defineDataSource({
  id: 'orders',
  name: 'Orders',
  returns: 'scalar',
  paramsSchema: z.object({ customerId: z.string(), days: z.number().default(30) }),
  query: vi.fn(async (params: { customerId: string; days: number }) => ({
    value: params.days,
    label: params.customerId,
  })),
});

describe('executeQuery', () => {
  it('resolves bindings, applies schema defaults, and tags the result with its shape', async () => {
    const result = await executeQuery({
      source: orders,
      params: { customerId: bind('customerId') },
      context: { customerId: 'c-1' },
    });
    expect(result).toEqual({ shape: 'scalar', data: { value: 30, label: 'c-1' } });
    expect(orders.query).toHaveBeenLastCalledWith(
      { customerId: 'c-1', days: 30 },
      { signal: expect.any(AbortSignal), context: { customerId: 'c-1' } },
    );
  });

  it('passes the given signal and context to the data source', async () => {
    const controller = new AbortController();
    const context = { customerId: 'c-2', tenant: 't' };
    await executeQuery({
      source: orders,
      params: { customerId: 'x' },
      context,
      signal: controller.signal,
    });
    expect(orders.query).toHaveBeenLastCalledWith(expect.anything(), {
      signal: controller.signal,
      context,
    });
  });

  it('throws MissingContextError listing every missing key', async () => {
    const run = executeQuery({
      source: orders,
      params: { customerId: bind('customerId'), days: bind('range.days') },
    });
    await expect(run).rejects.toThrow(MissingContextError);
    await expect(run).rejects.toMatchObject({ missing: ['customerId', 'range.days'] });
  });

  it('resolves variable bindings from the variables it is given', async () => {
    const result = await executeQuery({
      source: orders,
      params: { customerId: bind('customerId'), days: bindVariable('days') },
      context: { customerId: 'c-1', days: 1 },
      variables: { days: 7, customerId: 'not this' },
    });
    expect(result).toEqual({ shape: 'scalar', data: { value: 7, label: 'c-1' } });
  });

  it('throws MissingVariableError naming each variable without a value', async () => {
    const run = executeQuery({
      source: orders,
      params: { customerId: bindVariable('customer'), days: bindVariable('period.from') },
      context: { customer: 'c-1' },
    });
    await expect(run).rejects.toThrow(MissingVariableError);
    await expect(run).rejects.toMatchObject({
      name: 'MissingVariableError',
      message: 'Waiting for variables: customer, period.',
      missing: ['customer', 'period'],
    });
  });

  it('throws MissingContextError when context and variables are both missing', async () => {
    const run = executeQuery({
      source: orders,
      params: { customerId: bind('customerId'), days: bindVariable('days') },
    });
    await expect(run).rejects.toThrow(MissingContextError);
    await expect(run).rejects.toMatchObject({
      message: 'Waiting for context: customerId.',
      missing: ['customerId'],
    });
  });

  it('throws InvalidParamsError with readable issues', async () => {
    const run = executeQuery({ source: orders, params: { customerId: 5, days: 'x' } });
    await expect(run).rejects.toThrow(InvalidParamsError);
    await expect(run).rejects.toMatchObject({
      dataSourceId: 'orders',
      issues: [
        'customerId: Invalid input: expected string, received number',
        'days: Invalid input: expected number, received string',
      ],
    });
  });

  it('reports an issue on the whole params object without a path', async () => {
    const source = defineDataSource({
      id: 'picky',
      name: 'Picky',
      returns: 'scalar',
      paramsSchema: z.object({}).refine(() => false, 'Never valid'),
      query: async () => ({ value: 1 }),
    });
    await expect(executeQuery({ source })).rejects.toMatchObject({ issues: ['Never valid'] });
  });

  it('passes params through unchanged when the source has no schema', async () => {
    const query = vi.fn(async () => ({ value: 1 }));
    const source = defineDataSource({ id: 'free', name: 'Free', returns: 'scalar', query });
    await executeQuery({ source, params: { anything: [1, 2] } });
    expect(query).toHaveBeenCalledWith({ anything: [1, 2] }, expect.anything());
  });

  it('does not call the data source when the signal is already aborted', async () => {
    const query = vi.fn(async () => ({ value: 1 }));
    const source = defineDataSource({ id: 's', name: 'S', returns: 'scalar', query });
    const controller = new AbortController();
    controller.abort(new Error('unmounted'));
    await expect(executeQuery({ source, signal: controller.signal })).rejects.toThrow('unmounted');
    expect(query).not.toHaveBeenCalled();
  });

  it('validates the result only when asked', async () => {
    const source = defineDataSource({
      id: 'broken',
      name: 'Broken',
      returns: 'table',
      query: async () => ({ columns: [{ key: 'n', type: 'number' }], rows: [{ n: 'one' }] }),
    });
    await expect(executeQuery({ source })).resolves.toMatchObject({ shape: 'table' });
    const run = executeQuery({ source, validate: true });
    await expect(run).rejects.toThrow(InvalidResultError);
    await expect(run).rejects.toMatchObject({ issues: ['rows[0].n: expected number, got "one"'] });
  });

  it('lets errors from the data source through unchanged', async () => {
    const failure = new Error('HTTP 503');
    const source = defineDataSource({
      id: 'down',
      name: 'Down',
      returns: 'scalar',
      query: async () => {
        throw failure;
      },
    });
    await expect(executeQuery({ source })).rejects.toBe(failure);
  });
});
