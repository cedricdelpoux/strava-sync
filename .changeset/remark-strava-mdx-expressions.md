---
"remark-strava": patch
---

JSX attributes written as expressions, such as a `style` object, now compile in MDX mode. They used to make `@mdx-js/mdx` fail when a `render` function returned them.
