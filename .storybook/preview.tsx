import { definePreview } from '@storybook/react-vite';
import addonDocs from '@storybook/addon-docs';
import addonA11y from '@storybook/addon-a11y';
import { HOSTS, type HostName } from './hosts';
import './preview.css';

export default definePreview({
  addons: [addonDocs(), addonA11y()],
  globalTypes: {
    host: {
      description: 'The host page tileloom is embedded in',
      toolbar: {
        title: 'Host page',
        icon: 'browser',
        items: Object.entries(HOSTS).map(([value, host]) => ({ value, title: host.title })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { host: 'light' },
  decorators: [
    (Story, context) => {
      const host = HOSTS[(context.globals.host as HostName | undefined) ?? 'light'] ?? HOSTS.light;
      return (
        <div style={{ ...host.style, padding: '1.5rem', minHeight: '100vh' }}>
          <div className="tl-root">
            <Story />
          </div>
        </div>
      );
    },
  ],
  parameters: {
    layout: 'fullscreen',
    a11y: { test: 'error' },
  },
});
