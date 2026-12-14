import { clsx } from 'clsx';

/**
 * Joins class names and drops falsy ones. It doesn't merge them: when two classes set the same
 * property, the one later in styles.css wins, not the one later in the call. So never pass two
 * clashing classes; pick one at the call site instead (decision 199).
 */
export const cn = clsx;

/** Base classes for tileloom's own buttons, without a hover colour. */
export const buttonBase =
  'tl:inline-flex tl:items-center tl:justify-center tl:gap-1.5 tl:rounded-md tl:text-sm tl:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:disabled:pointer-events-none tl:disabled:opacity-50';

/** The hover colour of tileloom's plain buttons. */
export const buttonHover = 'tl:hover:bg-accent tl:hover:text-accent-foreground';

/** Base classes for tileloom's own buttons. */
export const buttonClass = `${buttonBase} ${buttonHover}`;

/** tileloom's filled buttons: Save, Next, Add and a form tile's submit. */
export const primaryButtonClass = `${buttonBase} tl:bg-primary tl:px-3 tl:py-1.5 tl:text-primary-foreground tl:hover:bg-primary tl:hover:text-primary-foreground tl:hover:opacity-90`;

/** `inputClass` without its background, for inputs that pick one. */
export const inputBase =
  'tl:w-full tl:rounded-md tl:border tl:border-input tl:px-2.5 tl:py-1.5 tl:text-sm tl:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:aria-invalid:border-destructive';

/** Base classes for tileloom's own text inputs and selects. */
export const inputClass =
  'tl:w-full tl:rounded-md tl:border tl:border-input tl:bg-transparent tl:px-2.5 tl:py-1.5 tl:text-sm tl:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:aria-invalid:border-destructive';
