import { createServerFn } from '@tanstack/react-start';
import { currentSession } from './server/session.ts';

/** Who is signed in: the user's id and role, which the app reads as `$ctx`. */
export const getSession = createServerFn().handler(() => currentSession());
