import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('lets a later tl: utility override an earlier conflicting one', () => {
    expect(cn('tl:p-2 tl:text-sm', 'tl:p-4')).toBe('tl:text-sm tl:p-4');
  });

  it('merges conflicting tl: utilities under the same variant', () => {
    expect(cn('tl:hover:bg-muted', 'tl:hover:bg-accent')).toBe('tl:hover:bg-accent');
  });

  it('leaves unprefixed host classes alone', () => {
    expect(cn('p-2', 'tl:p-4', 'my-class')).toBe('p-2 tl:p-4 my-class');
  });

  it('drops falsy values', () => {
    expect(cn('tl:flex', false, undefined, null, '', 'tl:gap-2')).toBe('tl:flex tl:gap-2');
  });
});
