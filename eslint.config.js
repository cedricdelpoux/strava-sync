import js from "@eslint/js"
import globals from "globals"

export default [
  {
    ignores: [
      ".claude/**",
      "**/coverage/**",
      "**/types/**",
      "**/node_modules/**",
      "**/example/.cache/**",
      "**/example/public/**",
      "**/examples/*/.cache/**",
      "**/examples/*/public/**",
      "**/examples/*/.next/**",
      "**/examples/*/dist/**",
      "**/examples/*/.astro/**",
    ],
  },
  js.configs.recommended,
  {
    languageOptions: {
      sourceType: "commonjs",
      globals: globals.node,
    },
  },
  {
    files: [
      "packages/strava-sync/**/*.js",
      "packages/strava-declutter/**/*.js",
      "packages/strava-match/**/*.js",
      "packages/strava-match-valhalla/**/*.js",
      "packages/strava-match-osrm/**/*.js",
      "packages/strava-tiles/**/*.js",
      "packages/remark-strava/**/*.js",
      "packages/next-strava/**/*.js",
      "packages/next-strava-declutter/**/*.js",
      "packages/next-strava-match/**/*.js",
      "packages/next-strava-tiles/**/*.js",
      "packages/astro-loader-strava/**/*.js",
      "packages/astro-loader-strava-declutter/**/*.js",
      "packages/astro-loader-strava-match/**/*.js",
      "packages/astro-loader-strava-tiles/**/*.js",
    ],
    languageOptions: {
      sourceType: "module",
    },
    rules: {
      "no-control-regex": "off",
    },
  },
  {
    files: [
      "packages/gatsby-*/test/**/*.js",
      "packages/gatsby-*/vitest.config.mjs",
    ],
    languageOptions: {
      sourceType: "module",
    },
  },
  {
    files: [
      "packages/gatsby-remark-strava/gatsby-browser.js",
      "packages/gatsby-remark-strava/test/gatsby-browser.test.js",
      "packages/remark-strava/embed.js",
      "packages/remark-strava/test/embed.test.js",
    ],
    languageOptions: {globals: {...globals.node, ...globals.browser}},
  },
  {
    files: [
      "packages/*/example/**/*.{js,mjs}",
      "packages/*/examples/**/*.{js,mjs}",
    ],
    languageOptions: {
      sourceType: "module",
      parserOptions: {ecmaFeatures: {jsx: true}},
      globals: {...globals.node, ...globals.browser},
    },
    rules: {
      "no-unused-vars": ["error", {varsIgnorePattern: "^React$"}],
    },
  },
]
