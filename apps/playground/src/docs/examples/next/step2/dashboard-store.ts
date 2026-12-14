import { loadDashboard, type Dashboard } from '@tileloom/core';
import { starter } from './dashboard';

// Server-only. Stands in for your database: one dashboard for everyone, kept in the server's
// memory. It survives a reload and is gone when the server restarts.
let saved: Dashboard = starter;

export function readDashboard(): Dashboard {
  return saved;
}

export function writeDashboard(input: unknown): void {
  // The input comes from the browser, so check it is a dashboard before keeping it.
  const result = loadDashboard(input);
  if (!result.ok) throw new Error('That is not a dashboard.');
  saved = result.dashboard;
}
