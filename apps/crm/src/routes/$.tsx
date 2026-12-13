import { createFileRoute } from '@tanstack/react-router';

// The app renders in __root.tsx and reads the path itself; this only makes every path a match.
export const Route = createFileRoute('/$')({ component: () => null });
