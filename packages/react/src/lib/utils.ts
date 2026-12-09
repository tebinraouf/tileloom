import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const twMerge = extendTailwindMerge({ prefix: 'tl' });

/** shadcn's `cn` helper, aware of tileloom's `tl:` class prefix. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
