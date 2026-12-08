# Omni Calculator eslint config ⚙️

This is eslint configuration meant to be used across different projects and/or repositories within [Omni Calculator](https://www.omnicalculator.com) company.

## Usage

### Prerequisites
- [eslint](https://www.npmjs.com/package/eslint) — version 10.x must be installed in your project.
- [Node.js](https://nodejs.org) — version ^26.14.0 (`engines` in `package.json`). On older Node, installing this package prints an "Unsupported engine" warning, and fails where `engine-strict` is on.

### Installation
Simply install omnicalculator-eslint-config with your favorite package manager as **development dependency**
```bash
npm install -D omnicalculator-eslint-config

#or
pnpm i -D omnicalculator-eslint-config

#or
yarn add -D  omnicalculator-eslint-config
```

### Usage
Use this configuration preset in you `eslint.config.js` file. If you do not need to extend this configuration simply reexport:
```js
// eslint.config.js
const omniCalculatorEslintConfig = require('omnicalculator-eslint-config');

module.exports = omniCalculatorEslintConfig;
```

In case you need to extend this configuration simply add your config at the end to exported array:
```js
// eslint.config.js
const omniCalculatorEslintConfig = require('omnicalculator-eslint-config');

module.exports = [
  ...omniCalculatorEslintConfig,
  {
    files: ['**/legacy'],
    rules: { complexity: 'off'},
  }
];

```

### Entry points
These are the only paths you should `require`. Every other file in the package is internal. The path and shape of each entry point change only in a major release.

- `omnicalculator-eslint-config`: the flat config array shown above.
- `omnicalculator-eslint-config/configs/mainConfig/noRestrictedImportsRule.cjs`: our `no-restricted-imports` entry, shaped `[severity, { paths }]`. A `no-restricted-imports` setting in your own config replaces ours. Spread our `paths` into yours to keep them:

```js
// eslint.config.js
const omniCalculatorEslintConfig = require('omnicalculator-eslint-config');
const omniNoRestrictedImports = require('omnicalculator-eslint-config/configs/mainConfig/noRestrictedImportsRule.cjs');

module.exports = [
  ...omniCalculatorEslintConfig,
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...omniNoRestrictedImports[1].paths,
            { name: 'lodash', message: 'Import from lodash-es instead.' },
          ],
        },
      ],
    },
  },
];
```

### Custom rules
We provide the following custom rules that can be configured with eslint options.

#### omnicalculator/nullish-utils
Enforces the usage of `isNullish` and `isDefined` utility functions for checking nullish and non-nullish values.

Options:
```
{
  utilsImportPath: {
    type: 'string',
    description:
      'Path to utils that will be used for importing isNullish and isDefined utils',
  }
}
```



## Development

### Prerequisites

- [Node.js](https://nodejs.org) — version ^26.14.0
- [pnpm](https://pnpm.io/) — version ^12.16.1

These match `engines` in `package.json`, which the GitHub workflows also read their Node version from. Change them together.


### Install

Install dependencies with:

```sh
$ pnpm install
```

### Running

Once you installed depedencies you are good to start development, no other action is required.


## Version update

- Open a PR. If it has no version label, it gets ```minor``` automatically.
- Change the **label** to ```major``` or ```patch``` if that fits better. The `Check PR Labels` check requires exactly one of ```major```, ```minor``` or ```patch```.
- After the PR is merged, the Bump Version workflow bumps `version` in `package.json` according to the label, then pushes the version commit and a `vX.Y.Z` tag to `main`. If `main` moved while the workflow ran, the push is rejected and the job fails instead of overwriting it. Re-run the job.


## Publication

To publish next version of this npm package just follow github instructions on [creating and publishing release](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository#creating-a-release) in github GUI. Make sure the tag you created corresponds to the current version in package.json.

