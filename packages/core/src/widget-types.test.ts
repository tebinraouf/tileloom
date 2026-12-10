import { describe, expect, it } from 'vitest';
import {
  acceptedShapes,
  createWidgetTypeRegistry,
  resolveSlot,
  type WidgetTypeDefinition,
} from './widget-types';

const kpi: WidgetTypeDefinition<string> = {
  type: 'kpi',
  name: 'KPI',
  component: 'KpiComponent',
  inputs: {
    value: { shapes: ['scalar'] },
    target: { shapes: ['scalar'], required: false },
  },
};

const line: WidgetTypeDefinition<string> = {
  type: 'line',
  name: 'Line chart',
  component: 'LineComponent',
  inputs: {
    primary: { shapes: ['series', 'table'] },
    compare: { shapes: ['series'], required: false, max: 3 },
  },
};

describe('createWidgetTypeRegistry', () => {
  it('registers widget types by type', () => {
    const registry = createWidgetTypeRegistry([kpi, line]);
    expect(registry.get('line')?.component).toBe('LineComponent');
  });

  it('rejects duplicate types', () => {
    expect(() => createWidgetTypeRegistry([kpi, kpi])).toThrow('Duplicate widget type id "kpi"');
  });

  it('accepts a widget type without input slots, such as a form tile', () => {
    const registry = createWidgetTypeRegistry([{ ...kpi, inputs: {} }]);
    expect(registry.get('kpi')?.inputs).toEqual({});
    expect(acceptedShapes(registry.get('kpi')!)).toEqual([]);
  });

  it('rejects a slot without shapes or with an unknown shape', () => {
    expect(() => createWidgetTypeRegistry([{ ...kpi, inputs: { value: { shapes: [] } } }])).toThrow(
      'slot "value": shapes must list',
    );
    expect(() =>
      createWidgetTypeRegistry([
        // @ts-expect-error not a result shape
        { ...kpi, inputs: { value: { shapes: ['matrix'] } } },
      ]),
    ).toThrow('unknown shape "matrix"');
  });

  it.each([0, 1.5, -1])('rejects max %s', (max) => {
    expect(() =>
      createWidgetTypeRegistry([{ ...kpi, inputs: { value: { shapes: ['scalar'], max } } }]),
    ).toThrow('max must be a whole number');
  });
});

describe('acceptedShapes', () => {
  it('lists the shapes any slot accepts, in canonical order', () => {
    expect(acceptedShapes(line)).toEqual(['series', 'table']);
    expect(acceptedShapes(kpi)).toEqual(['scalar']);
  });
});

describe('resolveSlot', () => {
  it('applies defaults', () => {
    expect(resolveSlot({ shapes: ['scalar'] })).toEqual({
      label: undefined,
      shapes: ['scalar'],
      required: true,
      max: 1,
    });
    expect(resolveSlot({ label: 'Compare', shapes: ['series'], required: false, max: 3 })).toEqual({
      label: 'Compare',
      shapes: ['series'],
      required: false,
      max: 3,
    });
  });
});
