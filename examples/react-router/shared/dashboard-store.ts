// The same in every tileloom example (examples/*/shared). Nothing here is specific to a framework.
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadDashboard, type Dashboard } from '@tileloom/core';
import { starterDashboard } from './starter-dashboard.ts';

// A real app stores one dashboard per user, team or customer in its database. This file is one
// dashboard for everyone.

/** The largest dashboard file the example writes or reads back, in bytes. */
export const DASHBOARD_LIMIT = 256 * 1024;

const name = process.env.DASHBOARD_FILE || 'data/dashboard.json';
const file = path.resolve(name);

function starter(reason: string) {
  console.warn(
    `${name} couldn't be used (${reason}). Serving the starter dashboard. ` +
      'The file is left as it is until someone saves.',
  );
  return { dashboard: starterDashboard, problem: true };
}

/** The saved dashboard, or the starter when nothing usable is saved. Read on every request. */
export async function readDashboard(): Promise<{ dashboard: Dashboard; problem: boolean }> {
  let text: string;
  try {
    if ((await stat(file)).size > DASHBOARD_LIMIT) return starter('larger than 256 kB');
    text = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { dashboard: starterDashboard, problem: false };
    }
    throw error;
  }
  let saved: unknown;
  try {
    // JSON.parse only: a saved dashboard is data and is never run.
    saved = JSON.parse(text);
  } catch {
    return starter('not JSON');
  }
  // Checked again on the way out, and an older version is upgraded.
  const result = loadDashboard(saved);
  if (result.ok) return { dashboard: result.dashboard, problem: false };
  const issue = result.errors[0];
  return starter(issue ? `${issue.path}: ${issue.message}` : 'not a dashboard');
}

// Saves wait for the one before, so two at once can't mix their writes and the last one wins.
let lastWrite: Promise<void> = Promise.resolve();

/**
 * Saves a dashboard if tileloom accepts it. Otherwise writes nothing and returns what is wrong,
 * or 'too large' when the file would be over the limit and couldn't be read back.
 */
export async function writeDashboard(
  input: unknown,
): Promise<{ path: string; message: string }[] | 'too large'> {
  const result = loadDashboard(input);
  if (!result.ok) return result.errors;
  // Indented so the file is easy to read, which makes it larger than the request was.
  const text = `${JSON.stringify(result.dashboard, null, 2)}\n`;
  if (Buffer.byteLength(text) > DASHBOARD_LIMIT) return 'too large';
  const write = async () => {
    await mkdir(path.dirname(file), { recursive: true });
    // Written next to the file and renamed over it, so a crash can't leave half a file.
    await writeFile(`${file}.tmp`, text);
    await rename(`${file}.tmp`, file);
  };
  // A save that failed doesn't stop the next one.
  lastWrite = lastWrite.then(write, write);
  await lastWrite;
  return [];
}
