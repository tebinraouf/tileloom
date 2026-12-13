import { createFileRoute } from '@tanstack/react-router';

// The app renders in __root.tsx; this only makes `/` a match.
export const Route = createFileRoute('/')({ component: () => null });
