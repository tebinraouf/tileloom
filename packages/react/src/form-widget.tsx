import { lazy } from 'react';
import * as z from 'zod/mini';
import { paramsSchema, type Params } from '@tileloom/core';
import { PencilLine } from 'lucide-react';
import { defineWidgetType } from './widget-type';

/** A form tile's saved `options`. */
export interface FormOptions {
  /** The id of the action the form runs. */
  action: string;
  /**
   * Inputs the viewer doesn't fill in, by the action's input key: a `$ctx` or `$var` binding,
   * or a fixed value.
   */
  inputs?: Params;
}

const optionsSchema = z.object({
  action: z.string().check(z.minLength(1)),
  inputs: z.optional(paramsSchema),
});

/**
 * The form tile: a form generated from one of the `actions` passed to `<Dashboard>`, which runs
 * that action when a viewer submits it. It reads no data, so it has no input slots. The tile
 * and TanStack Form only load when a dashboard shows one.
 */
export const formWidget = defineWidgetType({
  type: 'form',
  name: 'Form',
  description: 'A form that viewers fill in and submit. It runs one of your actions.',
  icon: <PencilLine aria-hidden size={16} />,
  inputs: {},
  optionsSchema,
  defaultSize: { w: 4, h: 6 },
  minSize: { w: 2, h: 3 },
  component: lazy(() => import('./form/FormTile')),
});
