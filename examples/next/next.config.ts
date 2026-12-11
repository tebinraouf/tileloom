import type { NextConfig } from 'next';

const config: NextConfig = {
  // The same header the Vite example's server sets. A real app adds a Content-Security-Policy here.
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }] }];
  },
  turbopack: {
    // shared/dashboard-store.ts reads a file whose path comes from DASHBOARD_FILE. Turbopack
    // can't tell which file that is and warns that it would trace the whole project. In your
    // app that file is your database, and this entry goes.
    ignoreIssue: [{ path: '**/shared/dashboard-store.ts', title: /Dynamic filesystem access/ }],
  },
};

export default config;
