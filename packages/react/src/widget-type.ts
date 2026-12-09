import type { ComponentType, ReactNode } from 'react';
import type * as z4 from 'zod/v4/core';
import type { JsonValue, ShapedResult, WidgetInstance, WidgetTypeDefinition } from '@tileloom/core';

/** What a widget type's component receives once every query of the widget has loaded. */
export interface WidgetProps<O = Record<string, JsonValue>> {
  widget: WidgetInstance;
  /** The widget's options, parsed by the type's `optionsSchema` (so its defaults apply). */
  options: O;
  /** Results by input slot, in the order the queries are saved. */
  data: Record<string, ShapedResult[]>;
  /** True while a background refresh runs. The previous data stays on screen meanwhile. */
  isRefreshing: boolean;
}

/** A widget type for `@tileloom/react`: the component is a React component and the icon a node. */
export type ReactWidgetType<O extends z4.$ZodType = z4.$ZodType> = WidgetTypeDefinition<
  ComponentType<WidgetProps<z4.output<O>>>,
  ReactNode,
  O
>;

/** Infers the component's `options` type from `optionsSchema`. */
export function defineWidgetType<O extends z4.$ZodType = z4.$ZodType<Record<string, JsonValue>>>(
  definition: ReactWidgetType<O>,
): ReactWidgetType<O> {
  return definition;
}
