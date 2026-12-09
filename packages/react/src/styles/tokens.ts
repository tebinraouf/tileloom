/** Every color token tileloom's components read, as `--tl-<name>`. */
export const COLOR_TOKENS = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'border',
  'input',
  'ring',
  // Series colors for chart widgets. Without them, the first series uses the text color.
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
] as const;

/** All theme tokens: the colors plus the corner radius. */
export const THEME_TOKENS = [...COLOR_TOKENS, 'radius'] as const;
