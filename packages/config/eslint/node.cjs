/**
 * Nebula Cinema · ESLint config for Node services (collector / realtime / scheduler).
 */
/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: false,
  extends: [require.resolve('./base.cjs'), 'prettier'],
  env: {
    node: true,
    es2022: true,
  },
  rules: {
    'no-console': 'off',
  },
};
