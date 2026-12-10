import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const twMerge = extendTailwindMerge({ prefix: 'tl' });

/** shadcn's `cn` helper, aware of tileloom's `tl:` class prefix. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Base classes for tileloom's own buttons. */
export const buttonClass =
  'tl:inline-flex tl:items-center tl:justify-center tl:gap-1.5 tl:rounded-md tl:text-sm tl:outline-none tl:hover:bg-accent tl:hover:text-accent-foreground tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:disabled:pointer-events-none tl:disabled:opacity-50';

/** Base classes for tileloom's own text inputs and selects. */
export const inputClass =
  'tl:w-full tl:rounded-md tl:border tl:border-input tl:bg-transparent tl:px-2.5 tl:py-1.5 tl:text-sm tl:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:aria-invalid:border-destructive';
