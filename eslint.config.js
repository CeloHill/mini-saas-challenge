import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },

  {
    files: ['api/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      // Only repositories import models, so every query goes through the layer that filters by company.
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/*.model', '**/*.model.js'],
              message: "Access data through the module's repository, not the model.",
              allowTypeImports: true,
            },
          ],
        },
      ],
      // Shortcuts that bypass the tenant plugin.
      'no-restricted-properties': [
        'error',
        { property: 'collection', message: 'Model.collection bypasses tenant isolation.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "Property[key.name='middleware']",
          message: 'The `middleware` option skips the tenant plugin hooks.',
        },
      ],
    },
  },
  {
    files: [
      'api/src/**/*.repository.ts',
      'api/src/**/*.model.ts',
      'api/src/db/**',
      'api/src/scripts/**',
      'api/test/**',
    ],
    rules: { '@typescript-eslint/no-restricted-imports': 'off' },
  },

  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },

  {
    files: ['web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
);
