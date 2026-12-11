import { type RouteConfig, index, prefix, route } from '@react-router/dev/routes';

// Every address the app answers.
export default [
  index('routes/home.tsx'),
  ...prefix('api', [
    route('stores/:storeId/revenue', 'routes/api/revenue.ts'),
    route('stores/:storeId/items-per-day', 'routes/api/items-per-day.ts'),
    route('stores/:storeId/top-products', 'routes/api/top-products.ts'),
    route('stores/:storeId/sales', 'routes/api/sales.ts'),
    // Any other address at or under /api, PUT /api/dashboard included: a JSON 404.
    route('*', 'routes/api/not-found.ts'),
  ]),
] satisfies RouteConfig;
