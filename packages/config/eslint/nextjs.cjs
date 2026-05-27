/**
 * Nebula Cinema · ESLint config for Next.js apps.
 */
/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: false,
  extends: [
    require.resolve('./base.cjs'),
    'next/core-web-vitals',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
    'prettier',
  ],
  settings: {
    react: { version: 'detect' },
  },
  rules: {
    'react/react-in-jsx-scope': 'off',
    'react/prop-types': 'off',
    'react-hooks/exhaustive-deps': 'warn',
  },
};
