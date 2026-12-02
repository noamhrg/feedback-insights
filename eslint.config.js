import eslint from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public'] },
  eslint.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      'func-style': ['error', 'expression'],
      'prefer-arrow-callback': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/types/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSTypeAliasDeclaration, TSInterfaceDeclaration',
          message: 'Declare types in src/types/ and import them.',
        },
      ],
    },
  },
  prettier,
);
