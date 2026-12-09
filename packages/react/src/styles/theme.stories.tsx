import preview from '../../../../.storybook/preview';

const COLOR_TOKENS = [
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
] as const;

function ThemeTokens() {
  return (
    <div className="tl:grid tl:grid-cols-2 tl:gap-3 tl:sm:grid-cols-3">
      {COLOR_TOKENS.map((token) => (
        <div
          key={token}
          className="tl:flex tl:items-center tl:gap-3 tl:rounded-md tl:border tl:p-2"
        >
          <span
            className="tl:size-8 tl:shrink-0 tl:rounded tl:border"
            style={{ background: `var(--tl-${token})` }}
          />
          <code className="tl:text-xs">--tl-{token}</code>
        </div>
      ))}
    </div>
  );
}

const meta = preview.meta({
  title: 'Theme/Tokens',
  component: ThemeTokens,
  parameters: {
    docs: {
      description: {
        component:
          'Every color in the default theme is a `--tl-*` CSS variable. Override them on `.tl-root` or any ancestor. Use the Theme toolbar to switch between light and dark.',
      },
    },
  },
});

export const Colors = meta.story({});
