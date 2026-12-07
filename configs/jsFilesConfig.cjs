const globals = require('globals');
const { ERROR, OFF } = require('../consts/common.cjs');

module.exports = {
  files: ['**/*.js', '**/.*.js'],

  languageOptions: {
    ecmaVersion: 5,
    sourceType: 'script',
    // ecmaVersion 5 has no Promise or Symbol. ESLint 9 accepted them anyway, through
    // the TS parser's built-in type declarations; ESLint 10 doesn't. Keep allowing them.
    globals: globals.es2015,
  },

  rules: {
    '@typescript-eslint/no-var-requires': OFF,
    strict: [ERROR, 'global'],
  },
};
