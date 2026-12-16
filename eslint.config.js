import js from '@eslint/js';

export default [
  { ignores: ['dist/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  {
    rules: {
      // The type check knows every name that exists, in the page and in Node.
      'no-undef': 'off',
      eqeqeq: 'error',
      'no-eval': 'error',
      'prefer-const': 'error',
    },
  },
];
