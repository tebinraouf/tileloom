// What each record holds. Shared by the browser (forms, tables) and the server, which checks
// every write against the same schema.
import * as z from 'zod';

export const userFields = z.object({ id: z.string(), name: z.string(), email: z.email() });

export const companyFields = z.object({
  id: z.string(),
  name: z.string().min(1),
  domain: z.string().min(1),
  industry: z.enum(['Software', 'Retail', 'Health', 'Finance', 'Manufacturing']),
  ownerId: z.string().meta({ ref: 'user' }),
});

export const contactFields = z.object({
  id: z.string(),
  name: z.string().min(1),
  email: z.email(),
  title: z.string(),
  companyId: z.string().meta({ ref: 'company' }),
  ownerId: z.string().meta({ ref: 'user' }),
});

export const dealFields = z.object({
  id: z.string(),
  name: z.string().min(1),
  companyId: z.string().meta({ ref: 'company' }),
  ownerId: z.string().meta({ ref: 'user' }),
  stage: z.enum(['Lead', 'Qualified', 'Proposal', 'Won', 'Lost']),
  amount: z.number().min(0).meta({ format: 'currency' }),
  closeDate: z.iso.date(),
});

export const activityFields = z.object({
  id: z.string(),
  kind: z.enum(['Call', 'Email', 'Meeting', 'Note']),
  summary: z.string().min(1),
  dealId: z.string().meta({ ref: 'deal' }),
  ownerId: z.string().meta({ ref: 'user' }),
  at: z.iso.datetime(),
});

export const FIELDS = {
  user: userFields,
  company: companyFields,
  contact: contactFields,
  deal: dealFields,
  activity: activityFields,
} as const;

export type EntityName = keyof typeof FIELDS;
export type RowOf<E extends EntityName> = z.output<(typeof FIELDS)[E]>;
