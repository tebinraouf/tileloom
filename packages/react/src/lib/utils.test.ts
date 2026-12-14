import { describe, expect, it } from 'vitest';
import {
  buttonBase,
  buttonClass,
  buttonHover,
  cn,
  inputBase,
  inputClass,
  primaryButtonClass,
} from './utils';

const classes = (value: string) => value.split(' ');

describe('cn', () => {
  it('joins classes in order and merges nothing', () => {
    expect(cn('tl:p-2 tl:text-sm', 'tl:p-4')).toBe('tl:p-2 tl:text-sm tl:p-4');
    // Tailwind reads this file too, so this line also keeps tl:hover:bg-muted in styles.css.
    expect(cn('tl:hover:bg-muted', 'tl:hover:bg-accent')).toBe(
      'tl:hover:bg-muted tl:hover:bg-accent',
    );
  });

  it('leaves host classes alone', () => {
    expect(cn('tl-root tl:flex', 'p-2  my-class')).toBe('tl-root tl:flex p-2  my-class');
  });

  it('drops falsy values', () => {
    expect(cn('tl:flex', false, undefined, null, '', 'tl:gap-2')).toBe('tl:flex tl:gap-2');
  });
});

describe('the shared class strings', () => {
  it('make buttonClass from buttonBase and buttonHover', () => {
    expect(buttonClass).toBe(`${buttonBase} ${buttonHover}`);
    expect(classes(buttonHover)).toEqual(['tl:hover:bg-accent', 'tl:hover:text-accent-foreground']);
    expect(classes(buttonBase)).not.toContain('tl:hover:bg-accent');
  });

  it('give primary buttons their own hover and no accent one', () => {
    expect(classes(primaryButtonClass)).toEqual([
      ...classes(buttonBase),
      'tl:bg-primary',
      'tl:px-3',
      'tl:py-1.5',
      'tl:text-primary-foreground',
      'tl:hover:bg-primary',
      'tl:hover:text-primary-foreground',
      'tl:hover:opacity-90',
    ]);
  });

  // Hosts get inputClass through FilterBar's inputProps, so its text stays as it was.
  it('keep inputClass as it was, and inputBase is it without a background', () => {
    expect(inputClass).toBe(
      'tl:w-full tl:rounded-md tl:border tl:border-input tl:bg-transparent tl:px-2.5 tl:py-1.5 tl:text-sm tl:outline-none tl:focus-visible:ring-2 tl:focus-visible:ring-ring tl:aria-invalid:border-destructive',
    );
    expect(inputBase).toBe(inputClass.replace(' tl:bg-transparent', ''));
  });
});
