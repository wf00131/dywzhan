/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  extends: [require.resolve('@nebula/config/eslint/base.cjs')],
  parserOptions: {
    ecmaFeatures: { jsx: true },
  },
};
