// The same in every tileloom example (examples/*/shared). Nothing here is specific to a framework.
import { STORES, type StoreId } from './catalog.ts';

export interface User {
  id: string;
  name: string;
  role: 'manager' | 'viewer';
  storeId: StoreId;
}

/** What the page is told about the signed-in user: who it is for and what it may show. */
export interface Session {
  user: User & { storeName: string };
  canEdit: boolean;
  actions: string[];
}

// Made-up users. This example has no sign-in.
const USERS: Record<string, User> = {
  manager: { id: 'demo-manager', name: 'Demo Manager', role: 'manager', storeId: 'harbor' },
  viewer: { id: 'demo-viewer', name: 'Demo Viewer', role: 'viewer', storeId: 'harbor' },
};

/**
 * The signed-in user. Here that is whoever the server was started as: `DEMO_USER=viewer`.
 *
 * A real app reads its session cookie or token from the request here and looks the user up.
 * Never take the user's id, role or store from the request body, the query string or a header
 * the browser sets.
 */
export function currentUser(): User {
  const name = process.env.DEMO_USER || 'manager';
  const user = Object.hasOwn(USERS, name) ? USERS[name] : undefined;
  if (!user) {
    throw new Error(
      `DEMO_USER is "${name}". Use "manager" or "viewer", or leave it unset for the manager.`,
    );
  }
  return user;
}

/** What a user may do. The page uses it to decide what to show, the server to decide what to allow. */
export function permissions(user: User): { canEdit: boolean; actions: string[] } {
  return user.role === 'manager'
    ? { canEdit: true, actions: ['log-sale'] }
    : { canEdit: false, actions: [] };
}

/** The session the page gets for a user. The server works it out; the page never sends it back. */
export function sessionFor(user: User): Session {
  const storeName = STORES.find((store) => store.id === user.storeId)?.name ?? user.storeId;
  return { user: { ...user, storeName }, ...permissions(user) };
}
