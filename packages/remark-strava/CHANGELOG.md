# remark-strava

## 1.0.2

### Patch Changes

- a9bc3b8: An activity missing from the store, or stored as a summary, is now fetched with `fetchActivity` of `strava-sync`, which writes the detailed activity to the store. The next build reads it from there and makes no request, where the activity used to be fetched again by every build.

## 1.0.1

### Patch Changes

- 5266596: JSX attributes written as expressions, such as a `style` object, now compile in MDX mode. They used to make `@mdx-js/mdx` fail when a `render` function returned them.

## 1.0.0

### Major Changes

- Mark the package as stable with a 1.0.0 release. The API does not change.

## 0.1.0

### Minor Changes

- c87bbf8: Add `remark-strava`, a remark plugin that turns the Strava activity and route links of a Markdown document into the official Strava embed, or into your own markup built from the activity, for any unified pipeline (Next.js, Astro...).

### Patch Changes

- Updated dependencies [6a2b597]
  - strava-sync@1.1.0
