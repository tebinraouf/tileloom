import preview from '../../../../.storybook/preview';

// Class names are written out in full so Tailwind's scanner finds them.
const SWATCHES = [
  ['background', 'tl:bg-background'],
  ['card', 'tl:bg-card'],
  ['popover', 'tl:bg-popover'],
  ['primary', 'tl:bg-primary'],
  ['secondary', 'tl:bg-secondary'],
  ['muted', 'tl:bg-muted'],
  ['accent', 'tl:bg-accent'],
  ['destructive', 'tl:bg-destructive'],
  ['border', 'tl:bg-border'],
  ['input', 'tl:bg-input'],
  ['ring', 'tl:bg-ring'],
] as const;

function ThemePreview() {
  return (
    <div className="tl:flex tl:flex-col tl:gap-6">
      <div className="tl:flex tl:flex-wrap tl:items-center tl:gap-3">
        <button
          type="button"
          className="tl:rounded-md tl:bg-primary tl:px-3 tl:py-1.5 tl:text-sm tl:text-primary-foreground"
        >
          Primary
        </button>
        <button
          type="button"
          className="tl:rounded-md tl:bg-secondary tl:px-3 tl:py-1.5 tl:text-sm tl:text-secondary-foreground"
        >
          Secondary
        </button>
        <button
          type="button"
          className="tl:rounded-md tl:border tl:border-input tl:px-3 tl:py-1.5 tl:text-sm tl:hover:bg-accent"
        >
          Outline
        </button>
      </div>
      <div className="tl:max-w-sm tl:rounded-lg tl:border tl:bg-card tl:p-4 tl:text-card-foreground">
        <p className="tl:font-medium">Orders this week</p>
        <p className="tl:text-3xl tl:font-semibold">1,284</p>
        <p className="tl:text-sm tl:text-muted-foreground">Up 12% from last week</p>
      </div>
      <div className="tl:grid tl:grid-cols-2 tl:gap-2 tl:sm:grid-cols-4">
        {SWATCHES.map(([token, className]) => (
          <div key={token} className="tl:flex tl:items-center tl:gap-2">
            <span className={`tl:size-6 tl:shrink-0 tl:rounded tl:border ${className}`} />
            <code className="tl:text-xs">--tl-{token}</code>
          </div>
        ))}
      </div>
    </div>
  );
}

const meta = preview.meta({
  title: 'Theme/Host theming',
  component: ThemePreview,
  parameters: {
    docs: {
      description: {
        component:
          "tileloom has no theme of its own. With nothing configured it inherits the page's text color and font, mixes neutral tints from the text color, and uses the system colors Canvas and CanvasText for buttons and popovers. Set any `--tl-*` variable on the dashboard or an ancestor to change it, or import `@tileloom/react/themes/shadcn.css` to use an app's shadcn tokens. Switch the Host page toolbar to compare.",
      },
    },
  },
});

export const Default = meta.story({});
