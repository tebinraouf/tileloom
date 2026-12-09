import type * as z4 from 'zod/v4/core';
import { createRegistry, type Registry } from './registry';
import { RESULT_SHAPES, type ResultShape } from './results';

/** One named input of a widget type, such as a chart's `primary` series or a KPI's `target`. */
export interface InputSlot {
  /** Shown in the wizard. Defaults to the slot's key. */
  label?: string;
  /** The result shapes this slot accepts. The wizard only offers matching data sources. */
  shapes: readonly ResultShape[];
  /** Whether the widget needs at least one query in this slot. Defaults to `true`. */
  required?: boolean;
  /** The most queries this slot takes, for example 3 comparison lines. Defaults to 1. */
  max?: number;
}

export interface WidgetSize {
  w: number;
  h: number;
}

/**
 * A widget type the host app (or `@tileloom/widgets`) registers. `core` doesn't know about any
 * UI framework, so `TComponent` and `TIcon` are left open; `@tileloom/react` fixes them to a
 * React component and node.
 */
export interface WidgetTypeDefinition<
  TComponent = unknown,
  TIcon = unknown,
  O extends z4.$ZodType = z4.$ZodType,
> {
  type: string;
  name: string;
  description?: string;
  icon?: TIcon;
  inputs: Record<string, InputSlot>;
  /** Validates the widget's `options`. The wizard generates the options form from it. */
  optionsSchema?: O;
  component: TComponent;
  /** Grid size for a newly added widget, in grid units. */
  defaultSize?: WidgetSize;
  minSize?: WidgetSize;
}

// `any` keeps widget types with different options and components assignable to one list.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyWidgetType = WidgetTypeDefinition<any, any, any>;

export type WidgetTypeRegistry<T extends AnyWidgetType = AnyWidgetType> = Registry<T>;

/** Checks the slots up front, so a bad definition fails at registration, not in the wizard. */
function assertValidInputs(definition: AnyWidgetType): void {
  const slots = Object.entries(definition.inputs ?? {});
  if (slots.length === 0) {
    throw new TypeError(`Widget type "${definition.type}" needs at least one input slot.`);
  }
  for (const [key, slot] of slots) {
    const where = `Widget type "${definition.type}", slot "${key}"`;
    if (!Array.isArray(slot.shapes) || slot.shapes.length === 0) {
      throw new TypeError(`${where}: shapes must list at least one result shape.`);
    }
    const unknown = slot.shapes.filter((shape) => !RESULT_SHAPES.includes(shape));
    if (unknown.length > 0) {
      throw new TypeError(`${where}: unknown shape ${unknown.map((s) => `"${s}"`).join(', ')}.`);
    }
    if (slot.max !== undefined && (!Number.isInteger(slot.max) || slot.max < 1)) {
      throw new TypeError(`${where}: max must be a whole number of at least 1.`);
    }
  }
}

export function createWidgetTypeRegistry<T extends AnyWidgetType>(
  types: readonly T[],
): WidgetTypeRegistry<T> {
  types.forEach(assertValidInputs);
  return createRegistry(types, (definition) => definition.type, 'widget type');
}

/** Every shape any slot of the widget type accepts. */
export function acceptedShapes(definition: AnyWidgetType): ResultShape[] {
  const shapes = new Set(Object.values(definition.inputs).flatMap((slot) => slot.shapes));
  return RESULT_SHAPES.filter((shape) => shapes.has(shape));
}

/** A slot's settings with defaults applied. */
export function resolveSlot(slot: InputSlot): Required<Omit<InputSlot, 'label'>> & {
  label: string | undefined;
} {
  return {
    label: slot.label,
    shapes: slot.shapes,
    required: slot.required ?? true,
    max: slot.max ?? 1,
  };
}
