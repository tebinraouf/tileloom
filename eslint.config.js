import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/dist',
      '**/storybook-static',
      '**/coverage',
      '**/*.gen.ts',
      '**/.next',
      '**/next-env.d.ts',
      'examples/*/build',
      'examples/*/.react-router',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['.size-limit.mjs', 'scripts/**/*.mjs', 'tests/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // The apps that tests/host-bundle.test.ts builds with Vite.
    files: ['tests/host-bundle/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    // A smoke test runs in Node and passes functions to the browser.
    files: ['**/*.{ts,tsx}', 'examples/*/server.js', 'apps/*/smoke.mjs'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // Dashboard JSON and data source results come from outside; never run them as code or HTML.
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Render text, not HTML. Data shown in widgets is untrusted.',
        },
        {
          selector:
            'AssignmentExpression > MemberExpression[property.name=/^(innerHTML|outerHTML)$/]',
          message: 'Use textContent. Data shown in widgets is untrusted.',
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: 'Use DOM APIs that take text. Data shown in widgets is untrusted.',
        },
      ],
    },
  },
  {
    // tileloom's `cn` joins classes and doesn't merge them; tailwind-merge stays out of the
    // packages and is used only by the no-clash test.
    files: ['packages/*/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'tailwind-merge',
              message:
                'Pick one of two clashing classes at the call site instead (decision 199 in docs/decisions.md).',
            },
          ],
          patterns: [
            {
              group: ['tailwind-merge/*'],
              message:
                'Pick one of two clashing classes at the call site instead (decision 199 in docs/decisions.md).',
            },
          ],
        },
      ],
    },
  },
  prettier,
);
