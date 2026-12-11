// The same in every tileloom example (examples/*/shared). Nothing here is specific to a framework.
import * as z from 'zod';

// A made-up coffee-shop chain. Used by the page and by the server.
export const STORES = [
  { id: 'harbor', name: 'Harbor Street' },
  { id: 'oldtown', name: 'Old Town' },
] as const;
export type StoreId = (typeof STORES)[number]['id'];

export const PRODUCTS = [
  { name: 'Flat white', category: 'drinks', cents: 450 },
  { name: 'Cold brew', category: 'drinks', cents: 500 },
  { name: 'Chai latte', category: 'drinks', cents: 475 },
  { name: 'Croissant', category: 'food', cents: 350 },
  { name: 'Bagel', category: 'food', cents: 400 },
  { name: 'Muffin', category: 'food', cents: 325 },
] as const;
export type ProductName = (typeof PRODUCTS)[number]['name'];

export const CATEGORIES = [
  { value: 'all', label: 'All products' },
  { value: 'drinks', label: 'Drinks' },
  { value: 'food', label: 'Food' },
] as const;

/** The sample data covers these 91 days, both included. */
export const FIRST_DAY = '2026-09-01';
export const LAST_DAY = '2026-11-30';

export const categorySchema = z.enum(CATEGORIES.map((category) => category.value));

/** What the page passes to `<Dashboard>` as `contextSchema`. */
export const contextSchema = z.object({
  storeId: z.enum(STORES.map((store) => store.id)).meta({ title: 'store' }),
});

const quantity = 'Enter a whole number from 1 to 20.';

/** The input of the "Log a sale" action. The form tile is generated from it. */
export const logSaleInput = z.object({
  storeId: z.string().meta({ title: 'Store' }),
  product: z
    .enum(
      PRODUCTS.map((product) => product.name),
      'Choose a product from the list.',
    )
    .meta({ title: 'Product' }),
  quantity: z
    .number(quantity)
    .int(quantity)
    .min(1, quantity)
    .max(20, quantity)
    .default(1)
    .meta({ title: 'Quantity' }),
});
