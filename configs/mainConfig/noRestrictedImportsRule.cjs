// Public entry point (README "Entry points"): consumers require this file
// directly, and the omnicalculator monorepo reads `[1].paths`. Moving it or
// changing its `[severity, { paths }]` shape is a major release.
const { ERROR } = require('../../consts/common.cjs');

module.exports = [
  ERROR,
  {
    paths: [
      {
        name: '@mui/material',
        importNames: ['styled'],
        message:
          "Please use import { styled } from '@omnicalculator/shared-components' instead",
      },
      {
        name: '@mui/material/styles',
        importNames: ['styled'],
        message:
          "Please use import { styled } from '@omnicalculator/shared-components' instead",
      },
      {
        name: '@emotion/styled',
        message:
          "Please use import { styled } from '@omnicalculator/shared-components' instead",
      },
    ],
  },
];
