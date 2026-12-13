// Who is signed in. The CRM has no sign-in: DEMO_USER picks one of two seeded users, the way the
// other examples do. A real app reads its session cookie here.

export type Role = 'manager' | 'viewer';

export interface Session {
  userId: string;
  role: Role;
}

const USERS: Record<Role, Session> = {
  manager: { userId: 'u0', role: 'manager' },
  viewer: { userId: 'u1', role: 'viewer' },
};

export function currentSession(): Session {
  const name = process.env.DEMO_USER || 'manager';
  const session = USERS[name as Role];
  if (!session) throw new Error(`DEMO_USER must be manager or viewer, not "${name}".`);
  return session;
}

/** Throws unless the signed-in user may change records. */
export function requireManager(): Session {
  const session = currentSession();
  if (session.role !== 'manager') throw new Error('Viewers can look but not change anything.');
  return session;
}
