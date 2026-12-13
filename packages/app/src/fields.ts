import * as z from 'zod';
import type { AnyFields } from './entity';

export type FieldKind =
  'text' | 'email' | 'number' | 'currency' | 'boolean' | 'date' | 'datetime' | 'choice' | 'ref';

export interface FieldInfo {
  name: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  /** Whether an empty value is `null` (`.nullable()`) rather than left out (`.optional()`). */
  nullable: boolean;
  /** For `choice`: the allowed values. */
  options?: string[];
  /** For `ref`: the entity it points at. */
  ref?: string;
  /** For `currency`: the ISO code, from `.meta({ currency })`. Defaults to USD. */
  currency?: string;
}

interface FieldMeta {
  ref?: string;
  format?: string;
  label?: string;
  currency?: string;
}

/** `closeDate` → `Close date`, `companyId` → `Company`. */
function labelFor(name: string): string {
  const words = name
    .replace(/Id$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What a field holds, read from its zod schema and its `.meta()`. */
export function fieldInfo(fields: AnyFields, name: string): FieldInfo {
  let schema = fields.shape[name] as z.ZodType;
  let required = true;
  let nullable = false;
  const meta: FieldMeta = { ...(z.globalRegistry.get(schema) as FieldMeta | undefined) };
  while (schema.def.type === 'optional' || schema.def.type === 'nullable') {
    required = false;
    if (schema.def.type === 'nullable') nullable = true;
    schema = (schema.def as unknown as { innerType: z.ZodType }).innerType;
    Object.assign(meta, z.globalRegistry.get(schema));
  }
  const info: FieldInfo = {
    name,
    label: meta.label ?? labelFor(name),
    kind: 'text',
    required,
    nullable,
  };
  const format = (schema.def as { format?: string }).format;
  if (meta.ref) {
    info.kind = 'ref';
    info.ref = meta.ref;
  } else if (schema.def.type === 'enum') {
    info.kind = 'choice';
    info.options = (schema as z.ZodEnum).options.map(String);
  } else if (schema.def.type === 'number') {
    info.kind = meta.format === 'currency' ? 'currency' : 'number';
    if (meta.currency) info.currency = meta.currency;
  } else if (schema.def.type === 'boolean') {
    info.kind = 'boolean';
  } else if (format === 'date' || format === 'datetime' || format === 'email') {
    info.kind = format;
  }
  return info;
}
